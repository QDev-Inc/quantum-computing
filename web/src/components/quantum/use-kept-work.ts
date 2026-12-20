"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import {
  clearKept,
  loadKeptPick,
  loadKeptSource,
  sourceHash,
  writeKeptPick,
  writeKeptSource,
  type KeptKind,
  type KeptPick,
} from "@/lib/kept-work";

/**
 * The widget side of kept-work: what to show when a lesson widget mounts, and
 * what to keep as the learner works.
 *
 * Both hooks read storage ONCE, in a state initializer. Every caller mounts
 * client-side (widget-fence loads them with `ssr: false`), and a page that
 * renders one on the server passes `enabled: false`. Reading once also means a
 * restored answer cannot change under a learner who leaves the page open.
 *
 * `enabled` is false on /review and for fixture mounts: nothing is read and
 * nothing is written, so a review is always a blank attempt.
 */

export interface KeptPickState {
  /** The pick to show as the learner's last answer, until they try again. */
  restored: KeptPick | null;
  /** An answer is stored but withheld because the card is due for review. */
  due: boolean;
  /**
   * The answer was on screen before this attempt (a restored answer, or this
   * visit's own reveal). A commit after that is graded as assisted.
   */
  answerSeen: boolean;
  /** How many times "Try again" was pressed; a focus effect keys on it. */
  retries: number;
  /** Start a fresh attempt. */
  retry: () => void;
  /** Keep a locked-in pick. */
  keep: (pick: number[], correct: boolean) => void;
}

export function useKeptPick({
  kind,
  id,
  source,
  optionCount,
  cardId,
  enabled,
}: {
  kind: KeptKind;
  id: string;
  source: string;
  optionCount: number;
  cardId: string;
  enabled: boolean;
}): KeptPickState {
  const hash = useMemo(() => sourceHash(source), [source]);
  const [initial] = useState(() => (enabled ? loadKeptPick(kind, id, hash, optionCount, cardId) : null));
  const [retries, setRetries] = useState(0);
  const retry = useCallback(() => setRetries((n) => n + 1), []);
  const keep = useCallback(
    (pick: number[], correct: boolean) => {
      if (enabled) writeKeptPick(kind, id, hash, { pick, correct });
    },
    [enabled, kind, id, hash],
  );
  return {
    restored: retries === 0 && initial?.kind === "restored" ? initial.value : null,
    due: initial?.kind === "due",
    answerSeen: retries > 0,
    retries,
    retry,
    keep,
  };
}

export interface KeptSourceState {
  code: string;
  /** Set the editor's text and keep it. */
  setCode: (code: string) => void;
  /** Back to the starter; the kept copy is removed. */
  reset: () => void;
  /** Record that the current text was graded as solved. */
  markSolved: (code: string) => void;
  /**
   * "restored": the editor opened on the learner's last version.
   * "due": a solved version is stored but withheld, because the card is due.
   * Cleared by the first edit or reset.
   */
  note: "restored" | "due" | null;
}

export function useKeptSource({
  kind,
  id,
  source,
  starter,
  cardId,
  enabled,
}: {
  kind: KeptKind;
  id: string;
  /** The fence source: a changed fence drops what was kept for the old one. */
  source: string;
  starter: string;
  /** The review card this editor grades, when it grades one. */
  cardId?: string;
  enabled: boolean;
}): KeptSourceState {
  const hash = useMemo(() => sourceHash(source), [source]);
  const [initial] = useState(() => (enabled ? loadKeptSource(kind, id, hash, cardId) : null));
  const restoredCode = initial?.kind === "restored" ? initial.value.code : null;
  const [code, setCodeState] = useState(restoredCode ?? starter);
  const [note, setNote] = useState<"restored" | "due" | null>(
    restoredCode !== null && restoredCode !== starter ? "restored" : initial?.kind === "due" ? "due" : null,
  );
  // The latest text, for the no-change guard: an editor can report its own
  // value back on mount, and that is not an edit.
  const latest = useRef(code);

  const setCode = useCallback(
    (next: string) => {
      if (next === latest.current) return;
      latest.current = next;
      setCodeState(next);
      setNote(null);
      if (!enabled) return;
      if (next === starter) clearKept(kind, id);
      else writeKeptSource(kind, id, hash, { code: next, solved: false });
    },
    [enabled, kind, id, hash, starter],
  );

  const reset = useCallback(() => {
    latest.current = starter;
    setCodeState(starter);
    setNote(null);
    if (enabled) clearKept(kind, id);
  }, [enabled, kind, id, starter]);

  const markSolved = useCallback(
    (solvedCode: string) => {
      if (enabled) writeKeptSource(kind, id, hash, { code: solvedCode, solved: true });
    },
    [enabled, kind, id, hash],
  );

  return { code, setCode, reset, markSolved, note };
}
