export type BlobImageSyncFailure = {
  giftName: string;
  reason: "attachment_without_id" | "upload_failed";
};

export type BlobImageSyncResult = {
  mode: "dry-run" | "sync";
  totalGifts: number;
  withPrimaryAttachment: number;
  withoutAttachment: number;
  alreadySynchronized: number;
  pendingUploads: number;
  attachmentsWithoutId: number;
  giftsWithMultipleAttachments: number;
  uploaded: number;
  uploadFailed: number;
  batchLimit: number;
  batchAttempted: number;
  remainingUploads: number;
  nextCursor: string | null;
  hasMoreInCurrentPass: boolean;
  failures: BlobImageSyncFailure[];
};
