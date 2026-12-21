/**
 * Whether this browser shows the runnable cells as a plain textarea instead
 * of Monaco. A preference for this browser, like `ql-read:`: kept outside
 * `qc:*` so it neither syncs nor goes into a progress backup.
 */
export const EDITOR_PLAIN_KEY = "ql-editor-plain";
const EVENT = "ql-editor-plain-change";
let memory = false;

export function readEditorPlain(): boolean {
  try {
    return localStorage.getItem(EDITOR_PLAIN_KEY) === "1";
  } catch {
    return memory;
  }
}

export function setEditorPlain(on: boolean): void {
  try {
    if (on) localStorage.setItem(EDITOR_PLAIN_KEY, "1");
    else localStorage.removeItem(EDITOR_PLAIN_KEY);
  } catch {
    memory = on;
  }
  if (typeof window !== "undefined") window.dispatchEvent(new Event(EVENT));
}

/** For useSyncExternalStore: every cell on the page follows one switch. */
export function subscribeEditorPlain(onChange: () => void): () => void {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}
