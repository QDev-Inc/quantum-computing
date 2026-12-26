// The lesson tutor's wire protocol, from the browser's side. The other side is
// lambda/tutor/tutor-handler.mjs, and docs/agent-access.md describes it for
// anyone else who wants to call it.
//
// The response is HTTP 200 and text, committed before any work is done, so
// everything after that is told inside the text: a refusal after
// TUTOR_ERROR_SENTINEL, and what the answer cost after TUTOR_META_SENTINEL. While
// the model is still thinking the server writes newlines, to keep the connection
// open, so what comes before the first word is trimmed.

import {
  TUTOR_CODES,
  TUTOR_ERROR_SENTINEL,
  TUTOR_META_SENTINEL,
  type TutorServerCode,
} from "@/lib/tutor";
import { sha256Hex } from "@/lib/sha256";

/** Why there is no answer: the server's codes, and two only this side can see. */
export type TutorCode = TutorServerCode | "unreachable" | "interrupted";

export class TutorRefusal extends Error {
  constructor(
    readonly code: TutorCode,
    /** With not_enough_credits: how many credits the question needs before it starts. */
    readonly needed?: number,
  ) {
    super(code);
    this.name = "TutorRefusal";
  }
}

/** What the member may do now: the answer to a status request. */
export interface TutorAccount {
  access: "plan" | "credits" | "trial" | "trial_off" | "none" | "paused";
  tier: string;
  credits: number;
  creditsOwed: number;
  models: { id: string; label: string }[];
  defaultModel: string | null;
  trialLeft?: number;
}

/** What a finished answer cost, as the server reported it. Never worked out here. */
export interface TutorReceipt {
  model: string;
  label: string;
  /** The answer reached its length limit. */
  cutShort: boolean;
  credits: number;
  balance?: number;
  trialLeft?: number;
}

/**
 * The longest silence before a stream counts as dead, measured again from every
 * chunk. The server writes at least every 15 seconds until the first word and
 * gives up on a request after 90, so a live answer never waits this long.
 */
const STREAM_IDLE_TIMEOUT_MS = 60_000;

/** Both markers start like this; no answer contains it. */
const MARKER = "<<TUTOR-";

/** The answer in what has arrived so far, without a marker or the start of one. */
function answerIn(text: string): string {
  let end = text.indexOf(MARKER);
  if (end === -1) {
    end = text.length;
    for (let k = MARKER.length - 1; k > 0; k--) {
      if (text.endsWith(MARKER.slice(0, k))) {
        end -= k;
        break;
      }
    }
  }
  return text.slice(0, end).trimStart();
}

/** Throw the refusal in a response's text, if it holds one. */
function throwRefusal(text: string): void {
  const at = text.indexOf(TUTOR_ERROR_SENTINEL);
  if (at === -1) return;
  let code: unknown;
  let needed: unknown;
  try {
    ({ code, needed } = JSON.parse(text.slice(at + TUTOR_ERROR_SENTINEL.length)) as { code?: unknown; needed?: unknown });
  } catch {
    // Cut in the middle. Something failed, and that is all there is to say.
  }
  throw new TutorRefusal(
    typeof code === "string" && Object.hasOwn(TUTOR_CODES, code) ? (code as TutorServerCode) : "failed",
    typeof needed === "number" ? needed : undefined,
  );
}

/**
 * Whether a 429 is the request limit's (lambda/tutor/edge.yaml), which passes in a
 * minute. Lambda answers 429 too, when it has no capacity or has been stopped by
 * hand, and then waiting a minute does nothing.
 */
async function isRequestLimit(res: Response): Promise<boolean> {
  if (res.status !== 429) return false;
  try {
    return (JSON.parse(await res.text()) as { error?: unknown }).error === "rate_limited";
  } catch {
    return false;
  }
}

/**
 * A fresh ID token for every request: one kept from earlier may have expired, and
 * Amplify renews it here. The import is lazy so the sign-in code stays out of
 * every page's first load, as in billing-client.ts.
 */
async function idToken(): Promise<string> {
  let token: string | undefined;
  try {
    const { fetchAuthSession } = await import("aws-amplify/auth");
    token = (await fetchAuthSession()).tokens?.idToken?.toString();
  } catch (e) {
    console.warn("tutor: no session", e);
  }
  if (!token) throw new TutorRefusal("sign_in");
  return token;
}

/** Send one request and read it to the end, passing on the answer as it grows. */
async function exchange(
  body: Record<string, unknown>,
  signal: AbortSignal,
  onAnswer: (text: string) => void = () => {},
): Promise<string> {
  const url = process.env.NEXT_PUBLIC_TUTOR_URL;
  if (!url) throw new TutorRefusal("unavailable");
  const token = await idToken();

  const idle = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const alive = () => {
    clearTimeout(timer);
    timer = setTimeout(() => idle.abort(), STREAM_IDLE_TIMEOUT_MS);
  };
  const forward = () => idle.abort();
  if (signal.aborted) idle.abort();
  signal.addEventListener("abort", forward);

  let text = "";
  try {
    alive();
    const payload = JSON.stringify(body);
    const headers: Record<string, string> = {
      "content-type": "application/json",
      // Not Authorization: CloudFront's own signature takes that header.
      "x-tutor-auth": token,
    };
    // CloudFront Origin Access Control needs the body's SHA-256. crypto.subtle is
    // missing only outside HTTPS, where there is no CloudFront either.
    if (typeof crypto !== "undefined" && crypto.subtle) {
      headers["x-amz-content-sha256"] = await sha256Hex(payload);
    }
    const res = await fetch(url, { method: "POST", headers, body: payload, signal: idle.signal });
    if (!res.ok || !res.body) {
      console.warn(`tutor request failed (${res.status})`);
      if (await isRequestLimit(res)) throw new TutorRefusal("rate_limited");
      // 403 is a set-up fault on our side: nothing the member sends again gets through.
      const ours = res.status >= 500 || res.status === 429 || res.status === 403;
      throw new TutorRefusal(ours ? "unavailable" : "failed");
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      alive();
      text += decoder.decode(value, { stream: true });
      onAnswer(answerIn(text));
    }
  } catch (e) {
    if (e instanceof TutorRefusal || signal.aborted) throw e;
    // The connection failed, before the answer or part way through it.
    throw new TutorRefusal(answerIn(text) || idle.signal.aborted ? "interrupted" : "unreachable");
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", forward);
  }
  throwRefusal(text);
  return text;
}

/** What the signed-in member may ask, and with which balance. */
export async function readTutorAccount(signal: AbortSignal): Promise<TutorAccount> {
  const text = await exchange({ status: true }, signal);
  try {
    return JSON.parse(text) as TutorAccount;
  } catch {
    throw new TutorRefusal("failed");
  }
}

/**
 * Ask one question. Resolves with what it cost once the whole answer is here, and
 * throws a TutorRefusal otherwise. `onAnswer` gets the whole answer so far.
 */
export async function askTutor(
  request: { slug: string; question: string; model?: string },
  signal: AbortSignal,
  onAnswer: (text: string) => void,
): Promise<TutorReceipt> {
  // The server charges a request id once, however often the request arrives.
  const requestId = typeof crypto !== "undefined" ? crypto.randomUUID?.() : undefined;
  const text = await exchange({ ...request, requestId }, signal, onAnswer);
  const at = text.indexOf(TUTOR_META_SENTINEL);
  try {
    if (at !== -1) return JSON.parse(text.slice(at + TUTOR_META_SENTINEL.length)) as TutorReceipt;
  } catch {
    // Cut inside the last line.
  }
  // A whole answer always ends with its receipt.
  throw new TutorRefusal("interrupted");
}
