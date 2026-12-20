/**
 * @jest-environment jsdom
 */
import { gradeCard } from "@/lib/review-store";
import { requestPersistentStorage, resetPersistRequestForTests } from "@/lib/storage-persist";

function withStorageManager(persist: unknown) {
  Object.defineProperty(navigator, "storage", { value: persist === undefined ? undefined : { persist }, configurable: true });
}

beforeEach(() => {
  localStorage.clear();
  resetPersistRequestForTests();
});

describe("requestPersistentStorage", () => {
  it("is not asked for until a card is graded, then asked once", () => {
    const persist = jest.fn(() => Promise.resolve(true));
    withStorageManager(persist);
    expect(persist).not.toHaveBeenCalled();
    gradeCard("a", "good", 0);
    expect(persist).toHaveBeenCalledTimes(1);
    gradeCard("b", "again", 0);
    gradeCard("a", "good", 86_400_000 * 9);
    expect(persist).toHaveBeenCalledTimes(1);
  });

  it("leaves grading alone when the browser refuses or fails", async () => {
    const persist = jest.fn(() => Promise.reject(new Error("denied")));
    withStorageManager(persist);
    expect(gradeCard("a", "good", 0).reps).toBe(1);
    await Promise.resolve();
    withStorageManager(() => {
      throw new Error("no");
    });
    resetPersistRequestForTests();
    expect(() => requestPersistentStorage()).not.toThrow();
  });

  it("does nothing in a browser with no storage manager", () => {
    withStorageManager(undefined);
    expect(() => requestPersistentStorage()).not.toThrow();
    expect(gradeCard("a", "good", 0).reps).toBe(1);
  });
});
