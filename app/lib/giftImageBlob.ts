import "server-only";

import { list, put, type ListBlobResultBlob } from "@vercel/blob";

const GIFT_IMAGE_PREFIX = "gift-images/";
const BLOB_LIST_PAGE_SIZE = 1000;
const MAX_IMAGE_BYTES = 12 * 1024 * 1024;
const IMAGE_FETCH_TIMEOUT_MS = 20_000;

const CONTENT_TYPE_EXTENSIONS = new Map([
  ["image/avif", "avif"],
  ["image/gif", "gif"],
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
]);

export type GiftImageAttachment = {
  id?: string;
  url?: string;
  filename?: string;
  type?: string;
  size?: number;
};

export function isGiftImageBlobConfigured() {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN);
}

function extensionForAttachment(attachment: GiftImageAttachment) {
  const contentType = attachment.type?.split(";", 1)[0].trim().toLowerCase();
  const contentTypeExtension = contentType
    ? CONTENT_TYPE_EXTENSIONS.get(contentType)
    : undefined;

  if (contentTypeExtension) return contentTypeExtension;

  const filenameExtension = attachment.filename
    ?.toLowerCase()
    .match(/\.([a-z0-9]{2,5})$/)?.[1];

  if (filenameExtension === "jpeg") return "jpg";
  if (
    filenameExtension &&
    ["avif", "gif", "jpg", "png", "webp"].includes(filenameExtension)
  ) {
    return filenameExtension;
  }

  return "jpg";
}

export function giftImageBlobPath(
  giftId: string,
  attachment: GiftImageAttachment
) {
  const attachmentId = attachment.id?.trim();

  if (
    !/^rec[a-zA-Z0-9]+$/.test(giftId) ||
    !/^att[a-zA-Z0-9]+$/.test(attachmentId ?? "")
  ) {
    return null;
  }

  return `${GIFT_IMAGE_PREFIX}${giftId}/${attachmentId}.${extensionForAttachment(attachment)}`;
}

export async function listGiftImageBlobs() {
  const blobsByPath = new Map<string, ListBlobResultBlob>();

  if (!isGiftImageBlobConfigured()) return blobsByPath;

  let cursor: string | undefined;

  do {
    const page = await list({
      prefix: GIFT_IMAGE_PREFIX,
      limit: BLOB_LIST_PAGE_SIZE,
      cursor,
    });

    for (const blob of page.blobs) {
      blobsByPath.set(blob.pathname, blob);
    }

    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);

  return blobsByPath;
}

export async function uploadGiftImageBlob(
  giftId: string,
  attachment: GiftImageAttachment
) {
  if (!isGiftImageBlobConfigured()) {
    throw new Error("Vercel Blob is not configured");
  }

  const pathname = giftImageBlobPath(giftId, attachment);
  const sourceUrl = attachment.url;

  if (!pathname || !sourceUrl) {
    throw new Error("Gift image attachment is incomplete");
  }

  const upstream = await fetch(sourceUrl, {
    cache: "no-store",
    redirect: "follow",
    signal: AbortSignal.timeout(IMAGE_FETCH_TIMEOUT_MS),
    headers: {
      Accept: "image/avif,image/webp,image/png,image/jpeg,image/gif,*/*;q=0.1",
    },
  });

  if (!upstream.ok || !upstream.body) {
    throw new Error(`Gift image download failed (${upstream.status})`);
  }

  const contentType = upstream.headers
    .get("content-type")
    ?.split(";", 1)[0]
    .trim()
    .toLowerCase();

  if (!contentType || !CONTENT_TYPE_EXTENSIONS.has(contentType)) {
    throw new Error("Gift image has an unsupported content type");
  }

  const declaredSize = Number(upstream.headers.get("content-length") ?? 0);

  if (
    (Number.isFinite(declaredSize) && declaredSize > MAX_IMAGE_BYTES) ||
    (attachment.size && attachment.size > MAX_IMAGE_BYTES)
  ) {
    throw new Error("Gift image is too large");
  }

  return put(pathname, upstream.body, {
    access: "public",
    addRandomSuffix: false,
    allowOverwrite: false,
    cacheControlMaxAge: 31_536_000,
    contentType,
    multipart: declaredSize > 4 * 1024 * 1024,
  });
}
