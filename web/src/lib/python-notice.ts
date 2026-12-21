// The Python runtime words its own notices in English: they are built in a
// module with no reader (pyodide-runtime.ts), thrown as Error messages and
// kept as constants two widgets share. This reads one back as a dictionary
// key, so the widget that shows it can follow the reader's language.
//
// A message that is not one of the runtime's own (a Python traceback, a
// browser error) comes back unchanged.

import type { TFunction } from "@/i18n/types";
import {
  BOOT_UNREACHABLE_MESSAGE,
  CRASH_MESSAGE,
  RESET_MESSAGE,
  PY_BOOT_FAILURE_PREFIX,
  PY_BOOT_NOTICE,
  PY_BOOT_SLOW_NOTICE,
  PY_RUNNING_NOTICE,
  PY_RUNNING_SLOW_NOTICE,
} from "./pyodide-runtime";

/** The runtime's fixed sentences, and the key each one is stored under. */
export const RUNTIME_NOTICE_KEYS: Readonly<Record<string, string>> = {
  [PY_BOOT_NOTICE]: "widgets.py.booting",
  [PY_BOOT_SLOW_NOTICE]: "widgets.py.bootingSlow",
  [PY_RUNNING_NOTICE]: "widgets.py.running",
  [PY_RUNNING_SLOW_NOTICE]: "widgets.py.runningSlow",
  [RESET_MESSAGE]: "widgets.py.reset",
  [CRASH_MESSAGE]: "widgets.py.crashed",
  [BOOT_UNREACHABLE_MESSAGE]: "widgets.py.unreachable",
};

const TIMEOUT = /^Execution stopped after (\d+) seconds?, so the Python environment was shut down and reset\./;

export function runtimeNotice(t: TFunction, message: string): string {
  // Own keys only: a message that happens to be "constructor" must not read
  // a member of Object.prototype as its dictionary key.
  if (Object.hasOwn(RUNTIME_NOTICE_KEYS, message)) return t(RUNTIME_NOTICE_KEYS[message]);
  const timeout = TIMEOUT.exec(message);
  if (timeout) return t("widgets.py.timeout", undefined, Number(timeout[1]));
  if (message.startsWith(PY_BOOT_FAILURE_PREFIX)) {
    // The reason is one of the runtime's own sentences when both origins
    // failed, and the browser's words otherwise.
    const reason = message.slice(PY_BOOT_FAILURE_PREFIX.length);
    return t("widgets.py.bootFailure", { error: runtimeNotice(t, reason) });
  }
  return message;
}
