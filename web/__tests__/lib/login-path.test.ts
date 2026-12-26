/**
 * @jest-environment jsdom
 */
import { currentPath, failureReason, isSignInError, loginPath } from "@/lib/login-path";

describe("loginPath", () => {
  it.each([
    [undefined, undefined, "/login"],
    ["/pricing?plan=plus", undefined, "/login?next=%2Fpricing%3Fplan%3Dplus"],
    ["/learn/01-foundations", "cancelled", "/login?error=cancelled&next=%2Flearn%2F01-foundations"],
    [null, "timeout", "/login?error=timeout"],
    // Never an address off this site.
    ["//evil.example.com/x", undefined, "/login"],
    ["https://evil.example.com", "failed", "/login?error=failed"],
  ] as const)("next=%s error=%s is %s", (next, error, path) => {
    expect(loginPath(next, error)).toBe(path);
  });

  it("reads the whole address of the page: the query and the hash too", () => {
    window.history.replaceState({}, "", "/playground?x=1#c=abc");
    expect(currentPath()).toBe("/playground?x=1#c=abc");
    expect(loginPath(currentPath())).toBe("/login?next=%2Fplayground%3Fx%3D1%23c%3Dabc");
    window.history.replaceState({}, "", "/");
  });

  it("knows its own reasons and nothing else", () => {
    expect(isSignInError(failureReason("?error=access_denied"))).toBe(true);
    for (const v of [null, "", "google", "notStarted"]) expect(isSignInError(v)).toBe(false);
  });
});
