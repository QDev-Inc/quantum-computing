"use client";

import { useCallback, useRef, useState } from "react";
import { markPeeked } from "@/lib/review-peek";
import {
  clearKept,
  loadKeptMark,
  loadKeptPick,
  loadKeptSource,
  writeKeptMark,
  writeKeptPick,
  writeKeptSource,
  type KeptKind,
  type KeptPick,
} from "@/lib/kept-work";
import type { AnswerCheck, Attempt } from "@/lib/answer-check";

/**
 * The widget side of kept-work: what to show when a lesson widget mounts, and
 * what to keep as the learner works.
 *
 * The hooks read storage ONCE, in a state initializer. Every caller mounts
 * client-side (widget-fence loads them with `ssr: false`), and a page that
 * renders one on the server passes `enabled: false`. Reading once also means a
 * restored answer cannot change under a learner who leaves the page open.
 *
 * `enabled` is false on /review and for fixture mounts: nothing is read and
 * nothing is written, so a review is always a blank attempt.
 *
 * `fit` is kept-work's `fitHash` of the fence: the parts that decide whether
 * an old record still belongs to this widget, without the translated text.
 *
 * A record withheld because its card is due can be asked for (`showKept`).
 * Asking marks the card as peeked first, so the attempt that follows is
 * graded as assisted by the mechanism every widget already reads.
 */

export interface KeptPickState {
  /** The pick to show as the learner's last answer, until they try again. */
  restored: KeptPick | null;
  /** An answer is stored but withheld because the card is due for review. */
  due: boolean;
  /** Show the withheld answer. The card is marked as peeked first. */
  showKept: () => void;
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
  fit: hash,
  optionCount,
  cardId,
  enabled,
}: {
  kind: KeptKind;
  id: string;
  fit: string;
  optionCount: number;
  cardId: string;
  enabled: boolean;
}): KeptPickState {
  const [initial] = useState(() => (enabled ? loadKeptPick(kind, id, hash, optionCount, cardId) : null));
  const [retries, setRetries] = useState(0);
  const [asked, setAsked] = useState(false);
  const retry = useCallback(() => setRetries((n) => n + 1), []);
  const showKept = useCallback(() => {
    markPeeked(cardId);
    setAsked(true);
  }, [cardId]);
  const keep = useCallback(
    (pick: number[], correct: boolean) => {
      if (enabled) writeKeptPick(kind, id, hash, { pick, correct });
    },
    [enabled, kind, id, hash],
  );
  const shown = initial !== null && (initial.kind === "restored" || asked);
  return {
    restored: retries === 0 && initial !== null && shown ? initial.value : null,
    due: initial?.kind === "due" && !asked,
    showKept,
    answerSeen: retries > 0,
    retries,
    retry,
    keep,
  };
}

export interface KeptMarkState {
  /** The answer to show as the learner's last, until they try again. */
  restored: { attempt: Attempt | null } | null;
  due: boolean;
  showKept: () => void;
  /** As for a prediction: a commit made now is graded as assisted. */
  answerSeen: boolean;
  retries: number;
  retry: () => void;
  /** Keep a committed answer. */
  keep: (attempt: Attempt | null, correct: boolean) => void;
  /** Whether the first answer of this run was right; null before there is one. */
  first: boolean | null;
}

/** useKeptPick for a marked question (marked-question.tsx), filed under its review card. */
export function useKeptMark({
  cardId,
  fit: hash,
  check,
  enabled,
}: {
  cardId: string;
  fit: string;
  check: AnswerCheck;
  enabled: boolean;
}): KeptMarkState {
  const [initial] = useState(() => (enabled ? loadKeptMark(cardId, hash, check) : null));
  const [retries, setRetries] = useState(0);
  const [asked, setAsked] = useState(false);
  const [answered, setAnswered] = useState<boolean | null>(null);
  const shown = initial !== null && (initial.kind === "restored" || asked);
  const first = shown ? initial.value.first : answered;
  const retry = useCallback(() => setRetries((n) => n + 1), []);
  const showKept = useCallback(() => {
    markPeeked(cardId);
    setAsked(true);
  }, [cardId]);
  const keep = useCallback(
    (attempt: Attempt | null, correct: boolean) => {
      const run = first ?? correct;
      setAnswered(run);
      if (enabled) writeKeptMark(cardId, hash, { attempt, first: run });
    },
    [cardId, hash, enabled, first],
  );
  return {
    restored: retries === 0 && shown ? { attempt: initial.value.attempt } : null,
    due: initial?.kind === "due" && !asked,
    showKept,
    answerSeen: retries > 0,
    retries,
    retry,
    keep,
    first,
  };
}

export interface KeptSourceState {
  code: string;
  /** Set the editor's text and keep it. */
  setCode: (code: string) => void;
  /** Back to the starter; the kept copy is removed. */
  reset: () => void;
  /**
   * Record that `code` was graded as solved. Ignored when the editor has
   * moved on since (a slow grader): the newer draft is what is kept.
   */
  markSolved: (code: string) => void;
  /**
   * "restored": the editor opened on the learner's last version.
   * "due": a version is stored but withheld, because the card is due.
   * Cleared by the first edit or reset.
   */
  note: "restored" | "due" | null;
  /** Put the withheld version in the editor. The card is marked as peeked first. */
  showKept: () => void;
  /**
   * true while the editor holds text carried over from before the card's
   * current due day. A solve from it is graded as assisted: the card can come
   * due while a restored solution sits in the editor. Reset clears it.
   */
  carriedOver: () => boolean;
}

export function useKeptSource({
  kind,
  id,
  fit: hash,
  starter,
  cardId,
  enabled,
}: {
  kind: KeptKind;
  id: string;
  /** A changed fence drops what was kept for the old one. */
  fit: string;
  starter: string;
  /** The review card this editor grades, when it grades one. */
  cardId?: string;
  enabled: boolean;
}): KeptSourceState {
  const [initial] = useState(() => (enabled ? loadKeptSource(kind, id, hash, cardId) : null));
  const restoredCode = initial?.kind === "restored" ? initial.value.code : null;
  const [code, setCodeState] = useState(restoredCode ?? starter);
  const [note, setNote] = useState<"restored" | "due" | null>(
    restoredCode !== null && restoredCode !== starter ? "restored" : initial?.kind === "due" ? "due" : null,
  );
  // The latest text, for the no-change guard: an editor can report its own
  // value back on mount, and that is not an edit.
  const latest = useRef(code);
  const carried = useRef(initial?.kind === "restored" && initial.carried === true);
  const carriedOver = useCallback(() => carried.current, []);

  const showKept = useCallback(() => {
    if (initial?.kind !== "due") return;
    if (cardId !== undefined) markPeeked(cardId);
    latest.current = initial.value.code;
    setCodeState(initial.value.code);
    setNote("restored");
  }, [initial, cardId]);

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
    carried.current = false;
    latest.current = starter;
    setCodeState(starter);
    setNote(null);
    if (enabled) clearKept(kind, id);
  }, [enabled, kind, id, starter]);

  const markSolved = useCallback(
    (solvedCode: string) => {
      if (enabled && solvedCode === latest.current) {
        writeKeptSource(kind, id, hash, { code: solvedCode, solved: true });
      }
    },
    [enabled, kind, id, hash],
  );

  return { code, setCode, reset, markSolved, note, showKept, carriedOver };
}
