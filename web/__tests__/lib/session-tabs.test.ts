/**
 * @jest-environment jsdom
 */
import { endSessionEverywhere, noteSessionBegan, sessionWasEnded, watchTabs } from "@/lib/session-tabs";

/** The browser's channel, for tabs that live in one test: every other one hears a message. */
class Channel extends EventTarget {
  static open = new Set<Channel>();
  constructor(readonly name: string) {
    super();
    Channel.open.add(this);
  }
  postMessage(data: unknown) {
    for (const c of Channel.open) if (c !== this) c.dispatchEvent(new MessageEvent("message", { data }));
  }
  close() {
    Channel.open.delete(this);
  }
}

const tab = () => {
  const elsewhere = jest.fn();
  const ended = jest.fn();
  return { ...watchTabs(elsewhere, ended), elsewhere, ended, last: () => elsewhere.mock.calls.at(-1)?.[0] };
};

beforeEach(() => {
  Channel.open.clear();
  localStorage.clear();
  sessionStorage.clear();
  Object.assign(globalThis, { BroadcastChannel: Channel });
});
afterEach(() => {
  Reflect.deleteProperty(globalThis, "BroadcastChannel");
});

test("a new signed-out tab learns that another one is signed in, and the signed-in one is told nothing", () => {
  const a = tab();
  a.announce(true);
  const b = tab();
  b.announce(false);
  expect(b.last()).toBe(true);
  expect(a.last()).toBe(false);
});

test("a tab already open hears a sign-in next to it", () => {
  const b = tab();
  b.announce(false);
  expect(b.last()).toBe(false);
  tab().announce(true);
  expect(b.last()).toBe(true);
});

test("it is over when the last signed-in tab closes or signs out, not before", () => {
  const [a, b, c] = [tab(), tab(), tab()];
  a.announce(true);
  b.announce(true);
  c.announce(false);
  a.close();
  expect(c.last()).toBe(true);
  b.announce(false);
  expect(c.last()).toBe(false);
  expect(b.last()).toBe(false);
});

test("no account id and no token is ever said: only these words", () => {
  const said: unknown[] = [];
  new Channel("qc-session").addEventListener("message", (e) => said.push((e as MessageEvent).data));
  const a = tab();
  a.announce(true);
  a.announce(false);
  a.close();
  expect(said).toEqual(["here", "gone", "who"]);
});

test("a sign-out ends the sessions that began before it and no other", () => {
  const now = jest.spyOn(Date, "now");
  try {
    now.mockReturnValue(1000);
    noteSessionBegan(false);
    expect(sessionWasEnded()).toBe(false);

    // Another tab signs out: its own mark goes, and this tab still has one.
    now.mockReturnValue(2000);
    endSessionEverywhere();
    expect(sessionWasEnded()).toBe(false); // the tab that signed out has nothing to end
    sessionStorage.setItem("qc-session:began", "1000");
    expect(sessionWasEnded()).toBe(true);

    now.mockReturnValue(3000);
    noteSessionBegan(false); // reading a session again does not make it newer
    expect(sessionWasEnded()).toBe(true);
    noteSessionBegan(true);
    expect(sessionWasEnded()).toBe(false);
  } finally {
    now.mockRestore();
  }
});

test("works where the browser has no channel", () => {
  Reflect.deleteProperty(globalThis, "BroadcastChannel");
  const a = tab();
  expect(() => (a.announce(true), a.announce(false), a.close())).not.toThrow();
});
