/**
 * Rule R5: every page the app exports has an agent path in pages.json, or an
 * exemption with a reason. A new page.tsx fails here until it has one.
 */
import fs from "fs";
import path from "path";
import pages from "@/lib/agent/pages.json";

const APP = path.join(__dirname, "..", "..", "src", "app");

/** Every page.tsx under src/app, as its route pattern: "[term]" becomes "*". */
function routes(dir = APP, prefix = ""): string[] {
  return fs.readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) {
      const seg = /^\[.+\]$/.test(name) ? "*" : name;
      return routes(full, `${prefix}/${seg}`);
    }
    return name === "page.tsx" ? [prefix || "/"] : [];
  });
}

const listed = new Map(pages.pages.map((p) => [p.path, p]));
const exempt = pages.exempt as Record<string, string>;
/** "/x/*" covers every page under /x, whatever its own route pattern. */
const covers = (pattern: string, route: string) =>
  pattern === route || (pattern.endsWith("/*") && route.startsWith(pattern.slice(0, -1)));
const find = <T,>(m: Map<string, T> | Record<string, T>, route: string): T | undefined => {
  const entries = m instanceof Map ? [...m.entries()] : Object.entries(m);
  return entries.find(([k]) => covers(k, route))?.[1];
};

describe("pages.json covers every page", () => {
  const all = routes();

  it("finds the app's pages", () => {
    expect(all.length).toBeGreaterThan(15);
  });

  it.each(all.filter((r) => r !== "/es" && !r.startsWith("/es/")))("%s is listed or exempt with a reason", (route) => {
    const entry = find(listed, route);
    if (entry) {
      expect(["page", "lesson", "term", "tool"]).toContain(entry.kind);
      expect(["html", "source", "none"]).toContain(entry.markdown);
      return;
    }
    const reason = find(exempt, route);
    expect([route, typeof reason === "string" && reason.trim().length > 0]).toEqual([route, true]);
  });

  it.each(all.filter((r) => r === "/es" || r.startsWith("/es/")))("%s has an English entry marked es: true", (route) => {
    const english = route === "/es" ? "/" : route.slice(3);
    expect([english, find(listed, english)?.es]).toEqual([english, true]);
  });

  it("lists nothing that is not a page", () => {
    for (const p of [...listed.keys(), ...Object.keys(exempt)]) expect([p, all.some((r) => covers(p, r))]).toEqual([p, true]);
  });

  it("marks a page es: true only when it has a Spanish page", () => {
    for (const p of pages.pages.filter((x) => x.es && x.kind !== "lesson")) {
      const es = p.path === "/" ? "/es" : `/es${p.path}`;
      expect([p.path, all.some((r) => covers(es, r))]).toEqual([p.path, true]);
    }
  });
});
