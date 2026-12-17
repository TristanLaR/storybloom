import type { FunctionArgs } from "convex/server";
import type { api } from "../../../../convex/_generated/api";
import { draftText, hasPlanContent, type Plan } from "./plan";

type Save = (input: FunctionArgs<typeof api.drafts.save>) => Promise<number>;
type SaveResult = (input: FunctionArgs<typeof api.drafts.savePreview>) => Promise<number>;
export type SyncStatus = "saving" | "saved" | "failed" | "idle";
export type DraftWriter = ReturnType<typeof draftWriter>;

// One write at a time per mounted book. Collapse intermediate keystrokes while
// the server is busy, and never overwrite a newer revision from another tab.
export function draftWriter(
  account: NonNullable<Plan["account"]>,
  initialVersion: number,
  persist: Save,
  storeResult: SaveResult,
  notify: (state: SyncStatus) => void,
) {
  let version = initialVersion;
  let lastData = "";
  let pending: Promise<void> = Promise.resolve();
  let latest = 0;
  let failed = false;
  let hasCover = false;
  let uploadNeeded = initialVersion === 0;
  let retryResult: FunctionArgs<typeof api.drafts.savePreview> | undefined;
  function enqueue(plan: Plan, step: number, cover: string) {
    if (!plan.agreed || !hasPlanContent(plan, step)) return;
    const data = draftText({ ...plan, account: undefined, draftCoverId: undefined }, step);
    if (!failed && data === lastData && hasCover === !!cover) return;
    const serial = ++latest;
    lastData = data;
    hasCover = !!cover;
    notify("saving");
    pending = pending
      .then(async () => {
        if (serial !== latest) return;
        // If the server could not reach storage, retry only the save with
        // the signed-in client. Never rerun the model to recover a result.
        if (retryResult) {
          const saved = await storeResult(retryResult);
          // A late result is already in history. Do not upload it again.
          retryResult = undefined;
          if (saved <= version) throw new Error("Draft changed");
          version = saved;
        }
        const importing =
          uploadNeeded &&
          (cover.startsWith("data:image/jpeg;base64,") || cover.startsWith("blob:"));
        version = await persist({ key: account.key, version, data, clearCover: !cover });
        if (!cover) uploadNeeded = true;
        if (importing) {
          const jpeg = await (await fetch(cover)).arrayBuffer();
          const saved = await storeResult({
            key: account.key,
            version,
            kind: "cover",
            comparison: false,
            input: "Imported preview",
            jpeg,
          });
          if (saved <= version) throw new Error("Draft changed");
          version = saved;
          uploadNeeded = false;
        }
        failed = false;
        if (serial === latest) notify("saved");
      })
      .catch(() => {
        failed = true;
        notify("failed");
      });
  }

  async function flush() {
    let wait;
    do {
      wait = pending;
      await wait;
    } while (wait !== pending);
    if (failed || !version)
      throw new Error("Couldn’t save this draft. Reopen it from My books and try again.");
    return version;
  }
  return {
    account,
    enqueue,
    flush,
    async prepare(token: string | null, comparison: boolean) {
      if (!token) throw new Error("Sign in again before generating.");
      return {
        headers: {
          Authorization: "Bearer " + token,
          "X-StoryBloom-Draft": account.key,
          "X-StoryBloom-Version": String(await flush()),
          "X-StoryBloom-Comparison": comparison ? "1" : "0",
        },
        complete(
          next: number,
          result: {
            kind: "cover" | "title" | "story";
            input: string;
            jpeg?: ArrayBuffer;
            text?: string;
            manuscript?: string[];
            pictures?: Plan["pictures"];
          },
        ) {
          if (result.kind === "cover") uploadNeeded = false;
          if (next === 0) retryResult = { ...result, comparison, key: account.key, version };
          if (next === -1) {
            failed = true;
            notify("failed");
            throw new Error(
              "This draft changed in another tab. Your new version is in My books under Creation history.",
            );
          }
          if (!Number.isSafeInteger(next) || next <= version) {
            failed = true;
            notify("failed");
            return;
          }
          version = next;
        },
      };
    },
  };
}
