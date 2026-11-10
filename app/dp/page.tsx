"use client";

import { FormEvent, useState } from "react";
import { useLanguage } from "../i18n/LanguageProvider";
import {
  type BlobImageSyncFailure,
  type BlobImageSyncResult,
} from "../lib/blobImageSyncTypes";
import {
  type ImageSyncFailureReason,
  type ImageSyncResult,
} from "../lib/imageSyncTypes";

type ActionStatus =
  | "idle"
  | "refreshing"
  | "importing"
  | "blob-dry-run"
  | "blob-sync";

export default function DpPage() {
  const { t } = useLanguage();
  const [password, setPassword] = useState("");
  const [authenticated, setAuthenticated] = useState(false);
  const [status, setStatus] = useState<ActionStatus>("idle");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [syncResult, setSyncResult] = useState<ImageSyncResult | null>(null);
  const [blobResult, setBlobResult] = useState<BlobImageSyncResult | null>(null);
  const [blobDryRunReady, setBlobDryRunReady] = useState(false);
  const [blobCursor, setBlobCursor] = useState<string | null>(null);

  const isBusy = status !== "idle";

  function setRequestError(responseStatus: number) {
    setError(
      responseStatus === 401
        ? t.dp.unauthorized
        : responseStatus === 503
          ? t.dp.unavailable
          : t.dp.genericError
    );
  }

  async function refreshGifts(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isBusy) return;

    setStatus("refreshing");
    setError("");
    setMessage("");
    setSyncResult(null);
    setBlobResult(null);
    setBlobDryRunReady(false);
    setBlobCursor(null);

    try {
      const response = await fetch("/api/dp/refresh-gifts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });

      if (!response.ok) {
        setRequestError(response.status);
        return;
      }

      setAuthenticated(true);
      setMessage(t.dp.success);
    } catch {
      setError(t.dp.genericError);
    } finally {
      setStatus("idle");
    }
  }

  async function importRetailerImages() {
    if (isBusy) return;

    setStatus("importing");
    setError("");
    setMessage("");
    setSyncResult(null);
    setBlobResult(null);
    setBlobDryRunReady(false);
    setBlobCursor(null);

    try {
      const response = await fetch("/api/dp/sync-images", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });

      if (!response.ok) {
        setRequestError(response.status);
        return;
      }

      const data = (await response.json()) as {
        result?: ImageSyncResult;
      };

      if (!data.result) {
        setError(t.dp.genericError);
        return;
      }

      setAuthenticated(true);
      setMessage(t.dp.syncSuccess);
      setSyncResult(data.result);
    } catch {
      setError(t.dp.genericError);
    } finally {
      setStatus("idle");
    }
  }

  async function synchronizeBlobImages(mode: "dry-run" | "sync") {
    if (isBusy || (mode === "sync" && !blobDryRunReady)) return;
    if (mode === "sync" && !window.confirm(t.dp.blobSyncConfirm)) return;

    setStatus(mode === "dry-run" ? "blob-dry-run" : "blob-sync");
    setError("");
    setMessage("");
    setSyncResult(null);

    if (mode === "dry-run") {
      setBlobResult(null);
      setBlobDryRunReady(false);
      setBlobCursor(null);
    }

    try {
      const response = await fetch("/api/dp/sync-blob-images", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          password,
          mode,
          ...(mode === "sync"
            ? {
                confirmation: "SYNC_GIFT_IMAGES_TO_BLOB",
                ...(blobCursor ? { cursor: blobCursor } : {}),
              }
            : {}),
        }),
      });

      if (!response.ok) {
        setRequestError(response.status);
        return;
      }

      const data = (await response.json()) as {
        result?: BlobImageSyncResult;
      };

      if (!data.result) {
        setError(t.dp.genericError);
        return;
      }

      setAuthenticated(true);
      setBlobResult(data.result);

      if (mode === "dry-run") {
        setBlobDryRunReady(true);
        setMessage(t.dp.blobDryRunSuccess);
      } else {
        const hasMoreInCurrentPass = data.result.hasMoreInCurrentPass;
        setBlobDryRunReady(hasMoreInCurrentPass);
        setBlobCursor(
          hasMoreInCurrentPass ? data.result.nextCursor : null
        );
        setMessage(
          hasMoreInCurrentPass
            ? t.dp.blobBatchSuccess
            : data.result.remainingUploads > 0
              ? t.dp.blobPassCompleteWithPending
              : t.dp.blobSyncSuccess
        );
      }
    } catch {
      setError(t.dp.genericError);
    } finally {
      setStatus("idle");
    }
  }

  function failureReason(reason: ImageSyncFailureReason) {
    if (reason === "fetch_failed") {
      return t.dp.syncSummary.fetchFailedReason;
    }
    if (reason === "no_image") return t.dp.syncSummary.noImageReason;
    return t.dp.syncSummary.airtableUpdateFailedReason;
  }

  function blobFailureReason(reason: BlobImageSyncFailure["reason"]) {
    return reason === "attachment_without_id"
      ? t.dp.blobSummary.attachmentWithoutIdReason
      : t.dp.blobSummary.uploadFailedReason;
  }

  return (
    <main className="flex min-h-[calc(100dvh-3.5rem)] items-center justify-center bg-[#faf7f5] px-5 py-12 text-[#352e2b] sm:min-h-[calc(100dvh-4rem)] sm:px-8">
      <section className="w-full max-w-md rounded-3xl border border-[#e2d6d0] bg-[#fffdfb] p-7 sm:p-9">
        <p className="text-xs font-medium uppercase tracking-[0.16em] text-[#9d7b70]">
          {t.dp.eyebrow}
        </p>
        <h1 className="mt-3 text-2xl font-medium tracking-[-0.02em]">
          {t.dp.title}
        </h1>
        <p className="mt-3 text-sm leading-6 text-[#796d67]">
          {t.dp.description}
        </p>

        <form className="mt-7" onSubmit={refreshGifts}>
          {!authenticated && (
            <>
              <label htmlFor="dp-password" className="block text-sm font-medium">
                {t.dp.password}
              </label>
              <input
                id="dp-password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="mt-2 w-full rounded-xl border border-[#d9ccc5] bg-white px-4 py-3 text-sm outline-none transition focus:border-[#9d7b70] focus:ring-2 focus:ring-[#9d7b70]/15"
              />
            </>
          )}

          <button
            type="submit"
            disabled={isBusy}
            className="mt-5 inline-flex min-h-11 w-full items-center justify-center rounded-full bg-[#352e2b] px-6 py-3 text-sm font-medium text-[#fffaf6] transition hover:bg-[#514641] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8f6d62] disabled:cursor-wait disabled:opacity-70"
          >
            {status === "refreshing" ? t.dp.refreshing : t.dp.refresh}
          </button>

          <button
            type="button"
            disabled={isBusy || !password}
            onClick={importRetailerImages}
            className="mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-full border border-[#d9ccc5] bg-white px-6 py-3 text-sm font-medium text-[#514641] transition hover:bg-[#f8f3f1] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8f6d62] disabled:cursor-wait disabled:opacity-70"
          >
            {status === "importing" ? t.dp.syncingImages : t.dp.syncImages}
          </button>
          <p className="mt-2 text-xs leading-5 text-[#8b7d76]">
            {t.dp.retailerImportHelp}
          </p>

          <div className="mt-7 border-t border-[#e2d6d0] pt-6">
            <h2 className="text-base font-medium">{t.dp.blobSyncTitle}</h2>
            <p className="mt-2 text-xs leading-5 text-[#8b7d76]">
              {t.dp.blobSyncDescription}
            </p>

            <button
              type="button"
              disabled={isBusy || !password}
              onClick={() => synchronizeBlobImages("dry-run")}
              className="mt-4 inline-flex min-h-11 w-full items-center justify-center rounded-full border border-[#d9ccc5] bg-white px-6 py-3 text-sm font-medium text-[#514641] transition hover:bg-[#f8f3f1] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8f6d62] disabled:cursor-wait disabled:opacity-70"
            >
              {status === "blob-dry-run"
                ? t.dp.blobDryRunning
                : t.dp.blobDryRun}
            </button>

            <button
              type="button"
              disabled={
                isBusy ||
                !password ||
                !blobDryRunReady ||
                !blobResult ||
                !(blobResult.mode === "sync"
                  ? blobResult.remainingUploads
                  : blobResult.pendingUploads)
              }
              onClick={() => synchronizeBlobImages("sync")}
              className="mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-full bg-[#352e2b] px-6 py-3 text-sm font-medium text-[#fffaf6] transition hover:bg-[#514641] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8f6d62] disabled:cursor-not-allowed disabled:opacity-45"
            >
              {status === "blob-sync"
                ? t.dp.blobSyncing
                : blobResult?.mode === "sync" && blobResult.remainingUploads > 0
                  ? t.dp.blobSyncNextBatch
                  : t.dp.blobSync}
            </button>
            {!blobDryRunReady && (
              <p className="mt-2 text-xs leading-5 text-[#8b7d76]">
                {t.dp.blobDryRunRequired}
              </p>
            )}
          </div>
        </form>

        <div aria-live="polite" className="mt-5 min-h-10 text-sm leading-6">
          {message && <p className="font-medium text-[#58705d]">{message}</p>}
          {error && <p className="text-[#9d615d]">{error}</p>}

          {syncResult && (
            <div className="mt-4 border-t border-[#e2d6d0] pt-4 text-[#796d67]">
              <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1">
                <dt>{t.dp.syncSummary.checked}</dt><dd>{syncResult.checked}</dd>
                <dt>{t.dp.syncSummary.alreadyHadImage}</dt><dd>{syncResult.alreadyHadImage}</dd>
                <dt>{t.dp.syncSummary.imagesAdded}</dt><dd>{syncResult.imagesAdded}</dd>
                <dt>{t.dp.syncSummary.invalidProductUrl}</dt><dd>{syncResult.invalidProductUrl}</dd>
                <dt>{t.dp.syncSummary.fetchFailed}</dt><dd>{syncResult.fetchFailed}</dd>
                <dt>{t.dp.syncSummary.noImageFound}</dt><dd>{syncResult.noImageFound}</dd>
                <dt>{t.dp.syncSummary.airtableUpdateFailed}</dt><dd>{syncResult.airtableUpdateFailed}</dd>
              </dl>

              {syncResult.failures.length > 0 && (
                <div className="mt-4">
                  <p className="font-medium text-[#514641]">
                    {t.dp.syncSummary.failedGifts}
                  </p>
                  <ul className="mt-1 list-disc space-y-1 pl-5">
                    {syncResult.failures.map((failure, index) => (
                      <li
                        key={`${failure.giftName}-${failure.reason}-${index}`}
                        className="break-words [overflow-wrap:anywhere]"
                      >
                        {failure.giftName}: {failureReason(failure.reason)}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {blobResult && (
            <div className="mt-4 border-t border-[#e2d6d0] pt-4 text-[#796d67]">
              <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1">
                <dt>{t.dp.blobSummary.totalGifts}</dt><dd>{blobResult.totalGifts}</dd>
                <dt>{t.dp.blobSummary.withPrimaryAttachment}</dt><dd>{blobResult.withPrimaryAttachment}</dd>
                <dt>{t.dp.blobSummary.withoutAttachment}</dt><dd>{blobResult.withoutAttachment}</dd>
                <dt>{t.dp.blobSummary.alreadySynchronized}</dt><dd>{blobResult.alreadySynchronized}</dd>
                <dt>{t.dp.blobSummary.pendingUploads}</dt><dd>{blobResult.pendingUploads}</dd>
                <dt>{t.dp.blobSummary.attachmentsWithoutId}</dt><dd>{blobResult.attachmentsWithoutId}</dd>
                <dt>{t.dp.blobSummary.giftsWithMultipleAttachments}</dt><dd>{blobResult.giftsWithMultipleAttachments}</dd>
                <dt>{t.dp.blobSummary.uploaded}</dt><dd>{blobResult.uploaded}</dd>
                <dt>{t.dp.blobSummary.uploadFailed}</dt><dd>{blobResult.uploadFailed}</dd>
                <dt>{t.dp.blobSummary.batchAttempted}</dt><dd>{blobResult.batchAttempted}</dd>
                <dt>{t.dp.blobSummary.remainingUploads}</dt><dd>{blobResult.remainingUploads}</dd>
              </dl>

              {blobResult.failures.length > 0 && (
                <div className="mt-4">
                  <p className="font-medium text-[#514641]">
                    {t.dp.blobSummary.failedGifts}
                  </p>
                  <ul className="mt-1 list-disc space-y-1 pl-5">
                    {blobResult.failures.map((failure, index) => (
                      <li
                        key={`${failure.giftName}-${failure.reason}-${index}`}
                        className="break-words [overflow-wrap:anywhere]"
                      >
                        {failure.giftName}: {blobFailureReason(failure.reason)}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
