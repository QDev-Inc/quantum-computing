/**
 * Ask the browser to keep this site's storage.
 *
 * Everything a learner has done lives in this browser's storage, and a browser
 * may clear a site's storage on its own (under storage pressure, or after a
 * period without visits). `navigator.storage.persist()` asks it not to. The
 * browser decides: some grant it silently, some ask the learner, some refuse.
 * A refusal changes nothing, which is why this is only ever a request.
 *
 * Asked once per page load, at the first graded card: the moment there is
 * something worth keeping, and a moment the learner has just acted.
 */

let asked = false;

export function requestPersistentStorage(): void {
  if (asked) return;
  asked = true;
  try {
    const storage = typeof navigator === "undefined" ? undefined : navigator.storage;
    if (!storage || typeof storage.persist !== "function") return;
    // The answer is not needed, and a rejection must not surface as an error.
    void Promise.resolve(storage.persist()).catch(() => {});
  } catch {
    /* no storage manager: nothing to ask */
  }
}

/** Test hook: whether the request was made is module state. */
export function resetPersistRequestForTests(): void {
  asked = false;
}
