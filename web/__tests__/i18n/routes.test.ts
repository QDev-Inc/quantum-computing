import { existsSync, readdirSync, statSync } from "fs";
import path from "path";
import {
  ES_PREFIX,
  STATIC_TWIN_PATHS,
  hasSpanishTwin,
  localizePath,
  pathLocale,
  stripLocale,
} from "@/i18n";
import { isPublicPath } from "@/components/auth/auth-wall";

const APP = path.join(__dirname, "../../src/app");

describe("pathLocale", () => {
  it("reads Spanish from /es and anything under it", () => {
    for (const p of ["/es", "/es/", "/es/glossary", "/es/glossary/qubit", "/es/pricing/"]) {
      expect(pathLocale(p)).toBe("es");
    }
  });

  it("says nothing about any other path", () => {
    for (const p of ["/", "/glossary", "/essay", "/escape/room", "/learn/es", "", null, undefined]) {
      expect(pathLocale(p)).toBeNull();
    }
  });
});

describe("stripLocale", () => {
  it("returns the English path of a Spanish URL", () => {
    expect(stripLocale("/es")).toBe("/");
    expect(stripLocale("/es/")).toBe("/");
    expect(stripLocale("/es/glossary")).toBe("/glossary");
    expect(stripLocale("/es/glossary/qubit/")).toBe("/glossary/qubit");
  });

  it("leaves an English path alone, minus a trailing slash", () => {
    expect(stripLocale("/")).toBe("/");
    expect(stripLocale("/pricing")).toBe("/pricing");
    expect(stripLocale("/pricing/")).toBe("/pricing");
    expect(stripLocale("/essay")).toBe("/essay");
  });
});

describe("hasSpanishTwin", () => {
  it("is true for the public pages and every glossary term", () => {
    for (const p of ["/", "/pricing", "/privacy", "/changelog", "/glossary", "/glossary/qubit"]) {
      expect(hasSpanishTwin(p)).toBe(true);
    }
  });

  it("is false for the walled pages and the pages kept in one language", () => {
    for (const p of [
      "/learn/01-foundations",
      "/playground",
      "/review",
      "/workspace",
      "/login",
      "/founding-ten",
      "/glossaryx",
      "/pricing/extra",
    ]) {
      expect(hasSpanishTwin(p)).toBe(false);
    }
  });
});

describe("localizePath", () => {
  it("adds /es to a path with a twin when the reader is in Spanish", () => {
    expect(localizePath("/", "es")).toBe("/es");
    expect(localizePath("/glossary", "es")).toBe("/es/glossary");
    expect(localizePath("/glossary/qubit", "es")).toBe("/es/glossary/qubit");
  });

  it("removes /es in English, and is a no-op on an already-correct path", () => {
    expect(localizePath("/es", "en")).toBe("/");
    expect(localizePath("/es/glossary/qubit", "en")).toBe("/glossary/qubit");
    expect(localizePath("/glossary", "en")).toBe("/glossary");
    expect(localizePath("/es/glossary", "es")).toBe("/es/glossary");
  });

  it("keeps the query string and the fragment", () => {
    expect(localizePath("/#curriculum", "es")).toBe("/es#curriculum");
    expect(localizePath("/changelog#2026-12-12-x", "es")).toBe("/es/changelog#2026-12-12-x");
    expect(localizePath("/glossary?q=qubit#q", "es")).toBe("/es/glossary?q=qubit#q");
    expect(localizePath("/es/pricing?checkout=success", "en")).toBe("/pricing?checkout=success");
  });

  it("returns a path with no twin unchanged, in either language", () => {
    for (const href of ["/learn/01-foundations", "/login?next=%2Fpricing", "/playground", "/founding-ten"]) {
      expect(localizePath(href, "es")).toBe(href);
      expect(localizePath(href, "en")).toBe(href);
    }
  });

  it("never touches something that is not a site-relative path", () => {
    for (const href of ["#curriculum", "https://quantumdev.io/", "//cdn.example/x", "mailto:a@b.c", ""]) {
      expect(localizePath(href, "es")).toBe(href);
    }
  });
});

/** Every route under src/app/es, as the URL path it serves ("[term]" kept). */
function spanishRoutes(dir = path.join(APP, "es"), prefix = ES_PREFIX): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return spanishRoutes(full, `${prefix}/${name}`);
    return name === "page.tsx" ? [prefix] : [];
  });
}

describe("the twin list and the pages on disk agree", () => {
  it("every static twin has a page under src/app/es, and an English page beside it", () => {
    for (const english of STATIC_TWIN_PATHS) {
      const rel = english === "/" ? "" : english;
      expect(existsSync(path.join(APP, "es", rel, "page.tsx"))).toBe(true);
      expect(existsSync(path.join(APP, rel, "page.tsx"))).toBe(true);
    }
  });

  it("no page exists under src/app/es that the twin list does not know", () => {
    const routes = spanishRoutes();
    expect(routes.length).toBeGreaterThan(STATIC_TWIN_PATHS.length);
    for (const route of routes) {
      // A dynamic segment stands for any value; "x" is as good as any.
      const sample = route.replace(/\[[^\]]+\]/g, "x");
      expect(hasSpanishTwin(stripLocale(sample))).toBe(true);
      // Same route, English side.
      expect(existsSync(path.join(APP, stripLocale(route), "page.tsx"))).toBe(true);
    }
  });

  it("every twin is public: a Spanish URL never lands on the sign-up wall", () => {
    for (const english of [...STATIC_TWIN_PATHS, "/glossary/qubit"]) {
      expect(isPublicPath(english)).toBe(true);
      expect(isPublicPath(localizePath(english, "es"))).toBe(true);
    }
  });

  it("a Spanish URL with no page behind it is not public", () => {
    for (const p of ["/es/learn/01-foundations", "/es/playground", "/es/workspace"]) {
      expect(isPublicPath(p)).toBe(false);
    }
  });
});
