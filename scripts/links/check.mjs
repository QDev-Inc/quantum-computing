#!/usr/bin/env node
// Checks every outside link in the lesson guides.
//
//   node scripts/links/check.mjs            check and report
//   node scripts/links/check.mjs --list     print the links, check nothing
//
// Exit 1 when a link is certainly dead (404, 410, or no such host). A host
// that refuses or throttles a script is reported as unverified and does not
// fail the run: see scripts/links/lib.mjs for the rule.

import { readFileSync, readdirSync, existsSync, appendFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { classify, classifyError, extractLinks, summarize } from "./lib.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const CONCURRENCY = 6;
const TIMEOUT_MS = 20_000;
// Some hosts answer a bare script with 403 and a browser with 200.
const HEADERS = {
  "user-agent": "Mozilla/5.0 (compatible; link-check; +https://learn.quantumdev.io)",
  accept: "text/html,application/xhtml+xml,*/*;q=0.8",
};

/** url -> the guides that link to it. */
function collect() {
  const sources = new Map();
  for (const dir of readdirSync(ROOT).filter((d) => /^\d\d-/.test(d)).sort()) {
    for (const name of ["GUIDE.md", "GUIDE.es.md"]) {
      const file = join(ROOT, dir, name);
      if (!existsSync(file)) continue;
      for (const url of extractLinks(readFileSync(file, "utf8"))) {
        if (!sources.has(url)) sources.set(url, []);
        sources.get(url).push(`${dir}/${name}`);
      }
    }
  }
  return sources;
}

async function request(url, method) {
  const res = await fetch(url, {
    method,
    headers: HEADERS,
    redirect: "follow",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  return res.status;
}

async function check(url) {
  try {
    let status = await request(url, "HEAD");
    // Many servers refuse HEAD or answer it differently: ask again with GET
    // before believing anything but a success.
    if (classify(status) !== "ok") status = await request(url, "GET");
    return { url, status, verdict: classify(status) };
  } catch (err) {
    const code = err?.cause?.code ?? err?.code ?? err?.name;
    return { url, status: code ?? "error", verdict: classifyError(code) };
  }
}

const sources = collect();
const urls = [...sources.keys()].sort();

if (process.argv.includes("--list")) {
  for (const url of urls) console.log(url);
  console.log(`\n${urls.length} outside links in the lesson guides.`);
  process.exit(0);
}

const results = [];
let next = 0;
await Promise.all(
  Array.from({ length: CONCURRENCY }, async () => {
    while (next < urls.length) results.push(await check(urls[next++]));
  }),
);

const { ok, dead, unverified } = summarize(results);
const line = (r) => `  ${String(r.status).padEnd(8)} ${r.url}\n           in ${sources.get(r.url).join(", ")}`;
const report = [
  `Outside links in the lesson guides: ${urls.length} checked, ${ok.length} fine, ${dead.length} dead, ${unverified.length} unverified.`,
  dead.length ? `\nDead (replace or remove):\n${dead.map(line).join("\n")}` : "",
  unverified.length
    ? `\nUnverified (the host would not answer a script; open these by hand now and then):\n${unverified.map(line).join("\n")}`
    : "",
].join("\n");
console.log(report);
if (process.env.GITHUB_STEP_SUMMARY) {
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, "```\n" + report + "\n```\n");
}
process.exit(dead.length ? 1 : 0);
