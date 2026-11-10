import { type GiftRecord } from "../GiftGrid";
import { unstable_cache } from "next/cache";
import { airtableRequest } from "./airtable";
import { GIFTS_CACHE_SECONDS, GIFTS_CACHE_TAG } from "./giftCache";
import { giftImageBlobPath, listGiftImageBlobs } from "./giftImageBlob";
import { createImageProxyUrl } from "./imageProxy";

type GiftListPage = {
  records?: GiftRecord[];
  offset?: string;
};

async function loadGifts(): Promise<GiftRecord[]> {
  const records: GiftRecord[] = [];
  let offset: string | undefined;

  do {
    const search = new URLSearchParams({ pageSize: "100" });
    if (offset) search.set("offset", offset);

    const response = await airtableRequest(
      `${encodeURIComponent("Gifts")}?${search.toString()}`
    );
    const data = (await response.json()) as GiftListPage;

    if (!response.ok) {
      console.error("Airtable Gifts request failed", {
        status: response.status,
        statusText: response.statusText,
      });
      throw new Error(`Could not load gifts from Airtable (${response.status})`);
    }

    records.push(...(data.records ?? []));
    offset = data.offset;
  } while (offset);

  const activeRecords = records
    .filter((gift) => gift.fields.Active !== false)
    .sort(
      (a, b) =>
        (a.fields["Display Order"] ?? 9999) -
        (b.fields["Display Order"] ?? 9999)
    );

  let blobsByPath = new Map<string, { url: string }>();

  try {
    blobsByPath = await listGiftImageBlobs();
  } catch (error) {
    console.error("Could not list synchronized gift images", {
      message: error instanceof Error ? error.message : "Unknown Blob error",
    });
  }

  return activeRecords.map((gift) => {
    if (!gift.fields.Image?.[0]?.url) return gift;

    const [firstImage, ...otherImages] = gift.fields.Image;
    const blobPath = giftImageBlobPath(gift.id, firstImage);
    const stableImageUrl = blobPath ? blobsByPath.get(blobPath)?.url : undefined;

    return {
      ...gift,
      fields: {
        ...gift.fields,
        Image: [
          {
            ...firstImage,
            url: stableImageUrl ?? createImageProxyUrl(firstImage.url),
          },
          ...otherImages,
        ],
      },
    };
  });
}

export const getGifts = unstable_cache(loadGifts, [GIFTS_CACHE_TAG], {
  revalidate: GIFTS_CACHE_SECONDS,
  tags: [GIFTS_CACHE_TAG],
});
