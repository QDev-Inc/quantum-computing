// What the tabs of one browser tell each other about being signed in.
//
// The tokens are kept per tab (amplify-auth-bridge.tsx), so that nothing else on
// this origin, the notebooks included, can read them. Two things follow that a
// person would not expect, and this module answers both:
//
//   A new tab is signed out while another one is signed in. It asks on a
//   channel, and a signed-in tab answers, so the page can say so. Only "is
//   someone signed in" is ever said there: no token and no account id.
//
//   Signing out in one tab used to leave the others signed in, which is wrong on
//   a shared computer. A sign-out is written down with its time, and a tab whose
//   session is older than that ends it: at once if it is open, and when it is
//   next shown or loaded if it was asleep.
//
// Both keys are outside `qc:*` and `ql-*`, so they are never synced or put in a
// backup.

const CHANNEL = "qc-session";
/** localStorage: when somebody last signed out of Learn in this browser. */
const ENDED_KEY = "qc-session:ended";
/** sessionStorage: when this tab's session began. */
const BEGAN_KEY = "qc-session:began";

type Message = "who" | "here" | "gone";

function read(storage: () => Storage, key: string): number {
  try {
    return Number(storage().getItem(key)) || 0;
  } catch {
    return 0;
  }
}

const local = () => window.localStorage;
const tab = () => window.sessionStorage;

/** This tab has a session. `fresh` when it has just signed in, so an older mark is replaced. */
export function noteSessionBegan(fresh: boolean): void {
  if (!fresh && read(tab, BEGAN_KEY)) return;
  try {
    window.sessionStorage.setItem(BEGAN_KEY, String(Date.now()));
  } catch {
    // Blocked storage holds no session either.
  }
}

export function forgetSessionBegan(): void {
  try {
    window.sessionStorage.removeItem(BEGAN_KEY);
  } catch {
    /* nothing was kept */
  }
}

/** The person signed out here: every other tab's session is over too. */
export function endSessionEverywhere(): void {
  forgetSessionBegan();
  try {
    window.localStorage.setItem(ENDED_KEY, String(Date.now()));
  } catch {
    /* other tabs cannot be told */
  }
}

/** Somebody signed out in another tab after this tab's session began. */
export function sessionWasEnded(): boolean {
  const began = read(tab, BEGAN_KEY);
  return began > 0 && read(local, ENDED_KEY) >= began;
}

export interface SessionTabs {
  /** Say whether this tab is signed in. Signed out, it asks the others. */
  announce(signedIn: boolean): void;
  close(): void;
}

/**
 * `onElsewhere` hears whether another tab is signed in while this one is not;
 * `onEnded` that another tab signed out and this one's session is over.
 */
export function watchTabs(onElsewhere: (elsewhere: boolean) => void, onEnded: () => void): SessionTabs {
  const channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(CHANNEL);
  const say = (m: Message) => channel?.postMessage(m);
  let signedIn = false;

  const onMessage = ({ data }: MessageEvent<Message>) => {
    if (signedIn) {
      if (data === "who") say("here");
      return;
    }
    if (data === "here") onElsewhere(true);
    if (data === "gone") {
      // There may be a third tab.
      onElsewhere(false);
      say("who");
    }
  };
  const onStorage = (e: StorageEvent) => {
    if (e.key === ENDED_KEY && sessionWasEnded()) onEnded();
  };
  const onPageHide = () => {
    const was = signedIn;
    signedIn = false; // loading again, or coming back, announces anew
    if (was) say("gone");
  };
  channel?.addEventListener("message", onMessage);
  window.addEventListener("storage", onStorage);
  window.addEventListener("pagehide", onPageHide);

  return {
    announce(now) {
      const was = signedIn;
      signedIn = now;
      onElsewhere(false);
      if (was && !now) say("gone");
      say(now ? "here" : "who");
    },
    close() {
      onPageHide();
      channel?.close();
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("pagehide", onPageHide);
    },
  };
}
