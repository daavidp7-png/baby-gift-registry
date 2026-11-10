import "server-only";

import { timingSafeEqual } from "node:crypto";
import { airtableRequest } from "../../../lib/airtable";
import {
  type BlobImageSyncFailure,
  type BlobImageSyncResult,
} from "../../../lib/blobImageSyncTypes";
import { invalidateGiftCache } from "../../../lib/giftCache";
import {
  giftImageBlobPath,
  isGiftImageBlobConfigured,
  listGiftImageBlobs,
  uploadGiftImageBlob,
  type GiftImageAttachment,
} from "../../../lib/giftImageBlob";

const UPLOAD_CONCURRENCY = 4;
const UPLOAD_BATCH_SIZE = 4;
const SYNC_CONFIRMATION = "SYNC_GIFT_IMAGES_TO_BLOB";

export const maxDuration = 60;

type AirtableGift = {
  id: string;
  fields: {
    "Gift Name"?: string;
    Image?: GiftImageAttachment[];
  };
};

type AirtableGiftPage = {
  records?: AirtableGift[];
  offset?: string;
};

type SyncCandidate = {
  gift: AirtableGift;
  attachment: GiftImageAttachment;
  pathname: string;
};

function passwordsMatch(submitted: string, expected: string) {
  const submittedBuffer = Buffer.from(submitted);
  const expectedBuffer = Buffer.from(expected);

  return (
    submittedBuffer.length === expectedBuffer.length &&
    timingSafeEqual(submittedBuffer, expectedBuffer)
  );
}

function giftName(gift: AirtableGift) {
  return gift.fields["Gift Name"]?.trim() || gift.id;
}

async function mapWithConcurrency<T>(
  values: T[],
  concurrency: number,
  mapper: (value: T) => Promise<void>
) {
  let nextIndex = 0;

  async function worker() {
    while (nextIndex < values.length) {
      const index = nextIndex;
      nextIndex += 1;
      await mapper(values[index]);
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(concurrency, values.length) }, worker)
  );
}

async function readAllGiftAttachments() {
  const gifts: AirtableGift[] = [];
  let offset: string | undefined;

  do {
    const search = new URLSearchParams({ pageSize: "100" });
    search.append("fields[]", "Gift Name");
    search.append("fields[]", "Image");
    if (offset) search.set("offset", offset);

    const response = await airtableRequest(
      `${encodeURIComponent("Gifts")}?${search.toString()}`
    );
    const data = (await response.json()) as AirtableGiftPage;

    if (!response.ok) {
      console.error("Blob image sync Airtable read failed", {
        status: response.status,
        statusText: response.statusText,
      });
      throw new Error(`Could not read Gift attachments (${response.status})`);
    }

    gifts.push(...(data.records ?? []));
    offset = data.offset;
  } while (offset);

  return gifts;
}

function analyzeGifts(
  gifts: AirtableGift[],
  existingBlobPaths: Set<string>,
  mode: BlobImageSyncResult["mode"]
) {
  const failures: BlobImageSyncFailure[] = [];
  const candidates: SyncCandidate[] = [];
  let withPrimaryAttachment = 0;
  let withoutAttachment = 0;
  let alreadySynchronized = 0;
  let attachmentsWithoutId = 0;
  let giftsWithMultipleAttachments = 0;

  for (const gift of gifts) {
    const attachments = gift.fields.Image ?? [];

    if (attachments.length > 1) giftsWithMultipleAttachments += 1;

    const primaryAttachment = attachments[0];

    if (!primaryAttachment?.url) {
      withoutAttachment += 1;
      continue;
    }

    withPrimaryAttachment += 1;
    const pathname = giftImageBlobPath(gift.id, primaryAttachment);

    if (!pathname) {
      attachmentsWithoutId += 1;
      failures.push({
        giftName: giftName(gift),
        reason: "attachment_without_id",
      });
      continue;
    }

    if (existingBlobPaths.has(pathname)) {
      alreadySynchronized += 1;
      continue;
    }

    candidates.push({ gift, attachment: primaryAttachment, pathname });
  }

  const result: BlobImageSyncResult = {
    mode,
    totalGifts: gifts.length,
    withPrimaryAttachment,
    withoutAttachment,
    alreadySynchronized,
    pendingUploads: candidates.length,
    attachmentsWithoutId,
    giftsWithMultipleAttachments,
    uploaded: 0,
    uploadFailed: 0,
    batchLimit: UPLOAD_BATCH_SIZE,
    batchAttempted: 0,
    remainingUploads: candidates.length,
    nextCursor: null,
    hasMoreInCurrentPass: false,
    failures,
  };

  candidates.sort((a, b) => a.pathname.localeCompare(b.pathname));

  return { candidates, result };
}

export async function POST(request: Request) {
  const expectedPassword = process.env.DP_ADMIN_PASSWORD;

  if (!expectedPassword) {
    console.error("DP_ADMIN_PASSWORD is not configured");
    return Response.json({ error: "unavailable" }, { status: 503 });
  }

  let body: {
    password?: unknown;
    mode?: unknown;
    confirmation?: unknown;
    cursor?: unknown;
  };

  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  if (
    typeof body.password !== "string" ||
    !passwordsMatch(body.password, expectedPassword)
  ) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  if (!isGiftImageBlobConfigured()) {
    console.error("BLOB_READ_WRITE_TOKEN is not configured");
    return Response.json({ error: "blob_unavailable" }, { status: 503 });
  }

  if (body.mode !== "dry-run" && body.mode !== "sync") {
    return Response.json({ error: "invalid_request" }, { status: 400 });
  }

  if (body.mode === "sync" && body.confirmation !== SYNC_CONFIRMATION) {
    return Response.json({ error: "confirmation_required" }, { status: 400 });
  }

  if (
    body.cursor !== undefined &&
    (typeof body.cursor !== "string" ||
      body.cursor.length > 512 ||
      !body.cursor.startsWith("gift-images/"))
  ) {
    return Response.json({ error: "invalid_request" }, { status: 400 });
  }

  let gifts: AirtableGift[];
  let existingBlobPaths: Set<string>;

  try {
    gifts = await readAllGiftAttachments();
    existingBlobPaths = new Set((await listGiftImageBlobs()).keys());
  } catch (error) {
    console.error("Blob image sync could not start", {
      message: error instanceof Error ? error.message : "Unknown sync error",
    });
    return Response.json({ error: "sync_failed" }, { status: 502 });
  }

  const { candidates, result } = analyzeGifts(
    gifts,
    existingBlobPaths,
    body.mode
  );

  if (body.mode === "dry-run") {
    return Response.json({ ok: true, result });
  }

  const cursor = typeof body.cursor === "string" ? body.cursor : undefined;
  const candidatesInCurrentPass = cursor
    ? candidates.filter((candidate) => candidate.pathname > cursor)
    : candidates;
  const batch = candidatesInCurrentPass.slice(0, UPLOAD_BATCH_SIZE);
  result.batchAttempted = batch.length;

  await mapWithConcurrency(batch, UPLOAD_CONCURRENCY, async (candidate) => {
    try {
      await uploadGiftImageBlob(candidate.gift.id, candidate.attachment);
      existingBlobPaths.add(candidate.pathname);
      result.uploaded += 1;
    } catch (error) {
      console.error(`Blob upload failed for Gift ${candidate.gift.id}`, {
        message: error instanceof Error ? error.message : "Unknown Blob error",
      });
      result.uploadFailed += 1;
      result.failures.push({
        giftName: giftName(candidate.gift),
        reason: "upload_failed",
      });
    }
  });

  result.remainingUploads = candidates.length - result.uploaded;
  const nextCursor = batch.at(-1)?.pathname ?? null;
  result.nextCursor = nextCursor;
  result.hasMoreInCurrentPass = nextCursor
    ? candidates.some((candidate) => candidate.pathname > nextCursor)
    : false;

  if (result.uploaded > 0) invalidateGiftCache();

  return Response.json({ ok: true, result });
}
