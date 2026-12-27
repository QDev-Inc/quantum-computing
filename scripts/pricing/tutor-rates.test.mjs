import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { ENOUGH_ANSWERS, answersIn, typicalCredits } from "./tutor-rates.mjs";

const SCRIPT = fileURLToPath(new URL("./tutor-rates.mjs", import.meta.url));
// Absurd on purpose. The real factor is in no file here.
const MADE_UP_FACTOR = 1000;

const tokens = (output) => ({ input: 0, output, cacheRead: 0, cacheWrite: 0 });
const settle = (model, output, chargedCredits = 1) =>
  JSON.stringify({ tutorSettle: true, sub: "s", requestId: "r", model, reservedCredits: 9, chargedCredits, refundedCredits: 0, tokens: tokens(output) });
const trial = (model, output, counted = true) =>
  JSON.stringify({ tutorTrial: true, sub: "s", requestId: "r", model, counted, tokens: counted ? tokens(output) : null });

test("reads finished answers out of a log export and nothing else", () => {
  const log = [
    `2026-01-01T00:00:00Z\tid\tINFO\t${settle("sonnet-5", 100)}`,
    `2026-01-01T00:00:00Z\tid\tINFO\t${settle("sonnet-5", 100, 0)}`, // failed: not charged
    trial("haiku-4-5", 50),
    trial("haiku-4-5", 50, false),
    settle("some-other-model", 1),
    '{"tutorReserve":true,"sub":"s","requestId":"r","model":"sonnet-5","reservedCredits":9}',
  ].join("\t"); // `--output text` puts every event on one line
  const found = answersIn(log);
  assert.deepEqual(found["sonnet-5"], [tokens(100)]);
  assert.deepEqual(found["haiku-4-5"], [tokens(50)]);
  assert.deepEqual(found["opus-5"], []);
});

test("takes the middle answer, the higher of two, and refuses to guess from a few", () => {
  // Haiku's published output price is $5 per million tokens, so with this factor
  // 2 tokens of output is one credit.
  const answers = Array.from({ length: ENOUGH_ANSWERS }, (_, i) => tokens(2 * (i + 1)));
  assert.equal(typicalCredits("haiku-4-5", answers, MADE_UP_FACTOR), ENOUGH_ANSWERS / 2 + 1);
  assert.equal(typicalCredits("haiku-4-5", answers.slice(1), MADE_UP_FACTOR), null);
  assert.throws(() => typicalCredits("haiku-4-5", answers, undefined), /rate factor missing/);
});

test("prints a figure per model, never the factor, and writes nothing", () => {
  const dir = mkdtempSync(join(tmpdir(), "tutor-rates-"));
  const file = join(dir, "log.txt");
  const models = ["haiku-4-5", "sonnet-5", "opus-5", "fable-5"];
  writeFileSync(file, models.flatMap((m) => Array.from({ length: ENOUGH_ANSWERS }, () => settle(m, 30))).join("\t"));
  const run = (env) =>
    spawnSync(process.execPath, [SCRIPT, file], { encoding: "utf8", cwd: dir, env: { PATH: process.env.PATH, ...env } });

  const ok = run({ TUTOR_RATE_FACTOR: String(MADE_UP_FACTOR) });
  assert.equal(ok.status, 0);
  assert.equal(ok.stdout.trim().split("\n").length, models.length);
  assert.match(ok.stdout, /^Claude Haiku 4\.5: 15$/m);
  assert.doesNotMatch(ok.stdout + ok.stderr, /1000|factor/);
  assert.deepEqual(readdirSync(dir), ["log.txt"]);

  for (const bad of [{}, { TUTOR_RATE_FACTOR: "" }, { TUTOR_RATE_FACTOR: "x" }]) assert.equal(run(bad).status, 2);
});
