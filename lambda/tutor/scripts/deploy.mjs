#!/usr/bin/env node
/**
 * Deploy the tutor function. The only supported way: it proves which AWS account
 * the profile reaches, rebuilds the lesson text the tutor answers from, checks it,
 * and only then builds and deploys. A bare `sam deploy` does none of that.
 *
 *   QL_AWS_PROFILE=<profile> npm run deploy -- --aws-account "<AWS account name>" \
 *     --stack-name quantum-tutor --region us-east-2 --parameter-overrides ...
 *
 * --aws-account is the account's name as its organization lists it. Where the
 * organization cannot be read, export QL_EXPECT_ACCOUNT=<12-digit id> instead.
 * There is no default account and no default profile, and the shell's AWS_PROFILE
 * is never used. Every other argument goes to `sam deploy`.
 */
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { pinAwsAccount } from "../../../scripts/lib/aws-target.mjs";

const args = process.argv.slice(2);
const refuse = (message) => {
  console.error(`\nREFUSING: ${message}\n          Nothing was changed.\n`);
  process.exit(1);
};

let accountName;
const at = args.indexOf("--aws-account");
if (at >= 0) {
  accountName = args[at + 1];
  if (!accountName || accountName.startsWith("--")) refuse("--aws-account needs the account's name.");
  args.splice(at, 2);
}
if (args.some((a) => a === "--profile" || a.startsWith("--profile="))) {
  refuse("name the profile with QL_AWS_PROFILE, not --profile: this script checks the one and not the other.");
}
const { profile } = pinAwsAccount({ accountName });

const cwd = fileURLToPath(new URL("..", import.meta.url));
for (const [command, ...rest] of [
  ["node", "../../scripts/build_tutor_corpus.mjs"],
  ["node", "deploy-check.mjs"],
  ["sam", "build"],
  ["sam", "deploy", "--profile", profile, ...args],
]) {
  const { status, error } = spawnSync(command, rest, { cwd, stdio: "inherit" });
  if (error) console.error(`${command}: ${error.message}`);
  if (status !== 0) process.exit(status ?? 1);
}
