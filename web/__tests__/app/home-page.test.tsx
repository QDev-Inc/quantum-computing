/**
 * @jest-environment jsdom
 */
// web/__tests__/app/home-page.test.tsx
import "@testing-library/jest-dom";
import { cleanup, render, screen, within } from "@testing-library/react";
import HomePage, { metadata } from "@/app/page";
import { getSections } from "@/lib/sections";
import { GLOSSARY } from "@/lib/glossary";
import { SITE_NAME, OG_IMAGE } from "@/lib/site";

jest.mock("@/components/transition-link", () => {
  const React = require("react");
  return {
    __esModule: true,
    TransitionLink: ({ href, children, ...props }: { href: string; children: React.ReactNode }) =>
      React.createElement("a", { href, ...props }, children),
  };
});
jest.mock("@/lib/content", () => ({
  __esModule: true,
  getContentSummary: jest.fn().mockResolvedValue("Hands-on lessons."),
}));

const COGNITO_ENV = {
  NEXT_PUBLIC_COGNITO_USER_POOL_ID: "us-east-2_TestPool",
  NEXT_PUBLIC_COGNITO_CLIENT_ID: "testclientid",
  NEXT_PUBLIC_COGNITO_DOMAIN: "auth.example.com",
  NEXT_PUBLIC_AWS_REGION: "us-east-2",
} as const;

function setAuthEnv(configured: boolean) {
  for (const [key, value] of Object.entries(COGNITO_ENV)) {
    if (configured) process.env[key] = value;
    else delete process.env[key];
  }
}

// The other backends the home page describes. Each claim about one shows only
// when its setting is present (lib/live-features.ts).
const TUTOR_URL = "https://tutor.example.com/";
const SYNC_URL = "https://sync.example.com/";

function setFeatureEnv({ tutor = false, sync = false }: { tutor?: boolean; sync?: boolean }) {
  if (tutor) process.env.NEXT_PUBLIC_TUTOR_URL = TUTOR_URL;
  else delete process.env.NEXT_PUBLIC_TUTOR_URL;
  if (tutor) process.env.NEXT_PUBLIC_TUTOR_METERED = "1";
  else delete process.env.NEXT_PUBLIC_TUTOR_METERED;
  if (sync) process.env.NEXT_PUBLIC_SYNC_URL = SYNC_URL;
  else delete process.env.NEXT_PUBLIC_SYNC_URL;
}

async function renderHome() {
  render(await HomePage());
}

describe("HomePage (welcome page)", () => {
  beforeEach(() => {
    // The playground mock reads the reduced-motion media query through
    // usePrefersReducedMotion; jsdom has no matchMedia. `matches: true`
    // keeps it on its static final frame, so assertions see the real
    // numbers without animation timing in the way.
    window.matchMedia = jest.fn().mockReturnValue({
      matches: true,
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
    }) as unknown as typeof window.matchMedia;
  });
  afterEach(() => {
    setAuthEnv(false);
    setFeatureEnv({});
  });

  it("exports SEO metadata describing the platform", () => {
    expect(String(metadata.description)).toMatch(/quantum computing/i);
    // The description is fixed at build time and read without the page, so it
    // may only claim what every build has: no tutor, no on-site QPU access.
    expect(String(metadata.description)).not.toMatch(/tutor|QPU access/i);
    expect(String(metadata.description)).toMatch(/braket/i);
    // Public funnel route: must never inherit the walled pages' noindex.
    expect(metadata.robots).toBeUndefined();
  });

  it("exports canonical + Open Graph + Twitter metadata", () => {
    expect(metadata.alternates?.canonical).toBe("/");
    const og = metadata.openGraph as Record<string, unknown>;
    expect(og.title).toBe(SITE_NAME);
    expect(og.url).toBe("/");
    expect(og.type).toBe("website");
    expect(og.description).toBe(metadata.description);
    // Next.js REPLACES (never merges) a page-level openGraph object, so the
    // home route must re-declare the layout's siteName and the STRUCTURED
    // image — losing width/height/alt here once shipped green (see A1-9).
    expect(og.siteName).toBe(SITE_NAME);
    const [image] = og.images as (typeof OG_IMAGE)[];
    expect(image).toEqual(OG_IMAGE);
    expect(image.url).toBe("/og.jpg");
    expect(image.width).toBe(1200);
    expect(image.height).toBe(630);
    expect(image.alt).toBeTruthy();
    const twitter = metadata.twitter as Record<string, unknown>;
    expect(twitter.card).toBe("summary_large_image");
    expect(twitter.description).toBe(metadata.description);
    expect(twitter.images as string[]).toContain("/og.jpg");
  });

  it("renders the hero headline (with the gold |0⟩ ket) and kicker", async () => {
    await renderHome();
    expect(
      screen.getByRole("heading", { level: 1, name: /master quantum computing from \|0⟩ to production/i })
    ).toBeInTheDocument();
    expect(screen.getByText(/learn quantum computing, hands-on/i)).toBeInTheDocument();
  });

  it("with accounts and sync on, still opens with the first lesson, and offers the account where it helps", async () => {
    setAuthEnv(true);
    setFeatureEnv({ sync: true });
    await renderHome();
    // The hero: the lesson first, sign-in beside it.
    expect(screen.getAllByRole("link", { name: /^start the first lesson$/i })).toHaveLength(1);
    expect(screen.getAllByRole("link", { name: /^sign in$/i })).toHaveLength(1);
    // The account band: the account.
    expect(screen.getAllByRole("link", { name: "Sign in or create an account" })).toHaveLength(1);
    for (const link of screen.getAllByRole("link", { name: /^sign in/i })) {
      expect(link).toHaveAttribute("href", "/login");
    }
    expect(
      screen.getByRole("heading", { name: /create a free account, keep everything in sync/i })
    ).toBeInTheDocument();
  });

  it("leads with the account in both places where one is asked for", async () => {
    setAuthEnv(true);
    process.env.NEXT_PUBLIC_REQUIRE_ACCOUNT = "1";
    try {
      await renderHome();
      expect(screen.getAllByRole("link", { name: "Sign in or create an account" })).toHaveLength(2);
      expect(screen.queryByRole("link", { name: /start the first lesson/i })).not.toBeInTheDocument();
    } finally {
      delete process.env.NEXT_PUBLIC_REQUIRE_ACCOUNT;
    }
  });

  it("leads with the first lesson, not a sign-up badge, when auth is not configured", async () => {
    setAuthEnv(false);
    await renderHome();
    // A first visit needs a way in above the fold. The primary slot in the
    // head and in the account band opens the on-ramp whose placement quiz
    // routes a learner on.
    const starts = screen.getAllByRole("link", { name: /^start the first lesson$/i });
    expect(starts).toHaveLength(2);
    for (const link of starts) {
      expect(link).toHaveAttribute("href", "/learn/00-prereqs");
      expect(link).toHaveClass("surface-accent");
    }
    // No "Sign-up coming soon" either: a backend that is off is never
    // advertised (docs/agent-access.md, R2).
    expect(screen.queryByText(/sign-up coming soon/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /^sign in/i })).not.toBeInTheDocument();
    // With no accounts there is nothing to sync, so the band says where
    // progress really lives instead of promising sync.
    expect(
      screen.getByRole("heading", { name: /your progress stays in this browser/i })
    ).toBeInTheDocument();
    expect(screen.queryByText(/in sync|sincroniz/i)).not.toBeInTheDocument();
    expect(screen.getByText(/no account and no credit card/i)).toBeInTheDocument();
  });

  it("promises sync only when the sync backend is configured too", async () => {
    setAuthEnv(true);
    await renderHome();
    expect(
      screen.getByRole("heading", { name: /your progress stays in this browser/i })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: /keep everything in sync/i })
    ).not.toBeInTheDocument();
  });

  it("describes the platform pillars with links to each surface", async () => {
    await renderHome();
    expect(screen.getByRole("link", { name: /open the playground/i })).toHaveAttribute(
      "href",
      "/playground"
    );
    expect(screen.getByRole("link", { name: /read the hardware lesson/i })).toHaveAttribute(
      "href",
      "/learn/02-hardware"
    );
    expect(screen.getByRole("link", { name: /spaced-repetition review/i })).toHaveAttribute(
      "href",
      "/review"
    );
    expect(screen.getByRole("link", { name: /a glossary that teaches/i })).toHaveAttribute(
      "href",
      "/glossary"
    );
  });

  it("asks what a newcomer can already do and names the lesson for each answer", async () => {
    await renderHome();
    const block = screen.getByRole("region", { name: "Where to start" });
    const rows = within(block).getAllByRole("listitem");
    expect(rows.map((r) => within(r).getByRole("link").getAttribute("href"))).toEqual([
      "/learn/00-linear-algebra",
      "/learn/00-prereqs",
      "/learn/01-foundations",
    ]);
    // Each row's squares repeat its sentence as a form: filled for what the
    // reader can do.
    expect(rows.map((r) => r.querySelectorAll('[data-can-do] [class*="bg-(--text-primary)"]').length)).toEqual([0, 1, 2]);
    expect(within(block).getByRole("link", { name: "Take the placement quiz" })).toHaveAttribute(
      "href",
      "/learn/00-prereqs#placement-quiz",
    );
    // It sits above the learning path, and the page head leads to it.
    const path = document.getElementById("curriculum")!;
    expect(block.compareDocumentPosition(path) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole("link", { name: "Find where to start" })).toHaveAttribute("href", "#where-to-start");
    // Nothing else on the page says "start here": two lessons used to.
    expect(document.body.textContent).not.toMatch(/start here/i);
  });

  it("renders every curriculum section card plus the glossary card at #curriculum", async () => {
    await renderHome();
    const sections = getSections();
    for (const section of sections) {
      // Every link that carries the section's name must point at the section.
      const links = screen.getAllByRole("link", { name: new RegExp(section.title, "i") });
      expect(links.length).toBeGreaterThanOrEqual(1);
      for (const link of links) {
        expect(link).toHaveAttribute("href", `/learn/${section.slug}`);
      }
    }
    expect(
      screen.getByRole("link", { name: /glossary, an a to z reference/i })
    ).toHaveAttribute("href", "/glossary");
    expect(document.getElementById("curriculum")).toBeInTheDocument();
  });

  it("derives the head's counts from the manifest and keeps its claims honest", async () => {
    await renderHome();
    const sections = getSections();
    const notebookTotal = sections.reduce((n, s) => n + s.notebookCount, 0);
    // The counts derive from the manifest, so the line can never lie.
    expect(
      screen.getByText(`${sections.length} sections · ${notebookTotal} notebooks`)
    ).toBeInTheDocument();
    // Hardware runs are not currently available, so the head states the
    // in-browser simulator, which is live. This pin keeps an aspirational
    // "QPU live" line from creeping in.
    expect(screen.queryByText(/qpu live/i)).not.toBeInTheDocument();
    expect(screen.getByText(/simulator live · in-browser/i)).toBeInTheDocument();
    // The status labels under the actions.
    for (const badge of ["Free", "In-browser", "No install"]) {
      expect(screen.getByText(badge)).toBeInTheDocument();
    }
    // The glossary count appears on its toolkit card, sourced from the real
    // glossary.
    expect(screen.getByText(new RegExp(`${GLOSSARY.length} terms`))).toBeInTheDocument();
  });

  it("leaves the tutor out entirely while the tutor is not deployed", async () => {
    await renderHome();
    expect(
      screen.queryByRole("heading", { name: /an ai tutor that knows exactly where you are/i })
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/ai tutor|ask the margin/i)).not.toBeInTheDocument();
    expect(screen.getByText(/a path to real quantum hardware/i)).toBeInTheDocument();
  });

  it("leaves the tutor out while only its address is set, or nobody can sign in", async () => {
    setFeatureEnv({ tutor: true });
    await renderHome(); // no accounts
    expect(screen.queryByText(/ai tutor|ask the margin/i)).not.toBeInTheDocument();
    cleanup();
    setAuthEnv(true);
    delete process.env.NEXT_PUBLIC_TUTOR_METERED;
    await renderHome();
    expect(screen.queryByText(/ai tutor|ask the margin/i)).not.toBeInTheDocument();
  });

  it("presents the AI tutor band, and says what questions cost", async () => {
    setAuthEnv(true);
    setFeatureEnv({ tutor: true });
    await renderHome();
    expect(screen.getByText(/an ai tutor in the margin/i)).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /an ai tutor that knows exactly where you are/i })
    ).toBeInTheDocument();
    expect(screen.getByText(/a free account has 10 questions; after that, questions cost credits/i)).toBeInTheDocument();
    expect(screen.queryByText(/included free/i)).not.toBeInTheDocument();
    // The real binding is metaKey OR ctrlKey — the copy must not be Mac-only.
    expect(screen.getByText(/press Cmd-K or Ctrl-K/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /meet it inside any lesson/i })).toHaveAttribute(
      "href",
      "#curriculum"
    );
  });

  it("keeps the curriculum band's promise consistent with the account wall", async () => {
    setAuthEnv(true);
    process.env.NEXT_PUBLIC_REQUIRE_ACCOUNT = "1";
    try {
      await renderHome();
      // The wall asks signed-out visitors for an account before opening a
      // section, so the page must not simultaneously promise account-free entry.
      expect(screen.queryByText(/no account required/i)).not.toBeInTheDocument();
      expect(
        screen.getByText(/no installation, no setup, just a free account/i)
      ).toBeInTheDocument();
    } finally {
      delete process.env.NEXT_PUBLIC_REQUIRE_ACCOUNT;
    }
  });

  it.each([false, true])("asks for no account to read a lesson, with sign-in on: %s", async (signIn) => {
    setAuthEnv(signIn);
    await renderHome();
    // Sign-in raises no wall (auth-wall.tsx), so "just a free account" would
    // ask for something no lesson needs.
    expect(screen.queryByText(/just a free account/i)).not.toBeInTheDocument();
    expect(screen.getByText(/no installation, no setup, no account/i)).toBeInTheDocument();
  });

  it("describes hardware runs as the learner's own AWS account, which every build supports", async () => {
    await renderHome();
    expect(screen.getByText(/from your own AWS account/i)).toBeInTheDocument();
  });

  it("replaces the tutor toolkit card with the self-grading challenges card", async () => {
    await renderHome();
    expect(screen.getByText(/challenges that grade themselves/i)).toBeInTheDocument();
  });

  it("has no hero image and names each 3D figure for assistive technology", async () => {
    await renderHome();
    const images = Array.from(document.querySelectorAll("img"));
    // The head is type on the canvas: no photograph behind it.
    expect(images.find((img) => img.getAttribute("src")?.includes("hero-fog"))).toBeUndefined();
    // The two feature figures are three.js scenes. Each frame is one image to
    // assistive technology, with a description of what it shows.
    for (const name of [/dilution refrigerator/i, /bloch sphere/i]) {
      const figure = screen.getByRole("img", { name });
      expect(figure.getAttribute("aria-label")!.length).toBeGreaterThan(40);
      // A still of the scene is in the markup, so there is something to see
      // before three.js loads and where WebGL is missing. It is decorative
      // inside the named frame, and loads lazily.
      const still = figure.querySelector("img")!;
      expect(still).toHaveAttribute("alt", "");
      expect(still).toHaveAttribute("loading", "lazy");
      expect(still.getAttribute("src")).toMatch(/^\/welcome\/(fridge|bloch)\.webp$/);
    }
  });

  it("does not start a 3D scene where WebGL is missing", async () => {
    await renderHome();
    // jsdom has no WebGL, which is also the case for some real browsers. The
    // frame keeps its still and offers no motion control for a figure that
    // is not moving.
    expect(document.querySelector("canvas")).toBeNull();
    expect(screen.queryByRole("button", { name: /pause motion/i })).not.toBeInTheDocument();
  });

  it("renders the playground band as a live, inert demo instead of a photo", async () => {
    await renderHome();
    // The old circuit photograph is gone — the band demonstrates the product.
    expect(
      document.querySelector('img[src="/welcome/circuit.webp"]')
    ).not.toBeInTheDocument();
    // The demo types real qsim source; under the reduced-motion mock it sits
    // on its finished frame, so all three program lines are visible...
    const editorLine = screen.getByText("CNOT");
    expect(editorLine).toBeInTheDocument();
    // ...and the probabilities are simulate()'s real output for the final
    // circuit (H 0 / CNOT 0 1 / RY 1 0.79): cos²(0.395)/2 ≈ 42.6% on |00⟩
    // and |11⟩, sin²(0.395)/2 ≈ 7.4% on |01⟩ and |10⟩.
    expect(screen.getAllByText("42.6%")).toHaveLength(2);
    expect(screen.getAllByText("7.4%")).toHaveLength(2);
    // The whole card is decoration: hidden from AT and — because the embedded
    // CircuitDiagram is normally focusable — inert, so keyboard users can
    // never land inside hidden content.
    const card = editorLine.closest("[aria-hidden='true']");
    expect(card).not.toBeNull();
    expect(card).toHaveAttribute("inert");
  });
});
