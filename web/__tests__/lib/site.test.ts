import { SITE_URL, SITE_NAME, OG_IMAGE } from "@/lib/site";

describe("SITE_URL", () => {
  it("is the canonical learn.quantumdev.io origin", () => {
    // Pinned to the literal, not re-derived, so a revert to an old origin
    // fails this test instead of silently passing.
    expect(SITE_URL).toBe("https://learn.quantumdev.io");
  });

  it("never points at a retired origin", () => {
    expect(SITE_URL).not.toContain("altivum.ai");
    expect(SITE_URL).not.toContain("quantumlearner.dev");
    expect(SITE_URL).not.toContain("quantumenv.dev");
  });
});

describe("SITE_NAME / OG_IMAGE", () => {
  it("keeps the brand name and OG image shape stable across the domain flip", () => {
    expect(SITE_NAME).toBe("Quantum Learner");
    expect(OG_IMAGE.url).toBe("/og.jpg");
    expect(OG_IMAGE.alt).toContain(SITE_NAME);
  });
});
