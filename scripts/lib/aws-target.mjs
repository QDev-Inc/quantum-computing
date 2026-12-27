/**
 * WHICH AWS ACCOUNT does this script act on? Named by the operator, and proven,
 * before the script touches anything.
 *
 * The ambient credential chain on the founder's machine never points at an
 * account this project uses: interactive shells export AWS_PROFILE for an
 * unrelated account, and without it the chain falls back to a different
 * organization's [default]. Every `aws` child a script starts inherits that
 * chain, so a script that does not choose acts on whatever the shell carries.
 * The shell twin is scripts/lib/aws-target.sh.
 *
 * Profile: QL_AWS_PROFILE, else REFUSE. AWS_PROFILE is never read; the result is
 * WRITTEN to process.env.AWS_PROFILE so everything started afterwards inherits
 * it.
 *
 * Account: no account is built in. STS, through the same chain the script's own
 * calls will use, must agree with every proof given, and at least one is
 * required:
 *   accountName        the account's name. The organization, read through
 *                      QL_ORG_PROFILE (default org-admin), says which id it is.
 *   QL_EXPECT_ACCOUNT  the 12-digit id, exported at run time and never
 *                      committed. For a runner that cannot read the
 *                      organization.
 *
 * Value-blind: no id is printed (public repo). Any failure, an expired SSO
 * session included, exits 1 before the caller has done anything.
 */
import { execFileSync } from "node:child_process";

const scrub = (s) => String(s ?? "").replace(/\d{12}/g, "<account id>");
const firstLine = (s) => scrub(s).split("\n").find((l) => l.trim()) ?? "";

export function pinAwsAccount({ accountName } = {}) {
  const profile = process.env.QL_AWS_PROFILE;
  const orgProfile = process.env.QL_ORG_PROFILE || "org-admin";
  const expectId = process.env.QL_EXPECT_ACCOUNT;
  const refuse = (msg) => {
    console.error(`\nREFUSING: ${msg}\n          Nothing was changed.\n`);
    process.exit(1);
  };
  if (!profile) {
    refuse("no AWS profile named, and the shell's AWS_PROFILE is never used. Set QL_AWS_PROFILE=<profile>.");
  }
  if (!accountName && !expectId) {
    refuse(
      'nothing says which AWS account this run is about. Pass --aws-account "<account name>", ' +
        "or export QL_EXPECT_ACCOUNT=<12-digit id> where the organization cannot be read.",
    );
  }
  if (accountName && !/^[\w .,&()-]+$/.test(accountName)) refuse("that is not an AWS account name.");
  if (expectId && !/^\d{12}$/.test(expectId)) refuse("QL_EXPECT_ACCOUNT is set but is not a 12-digit account id.");

  process.env.AWS_PROFILE = profile;
  const aws = (args) =>
    execFileSync("aws", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();

  let namedId = "";
  if (accountName) {
    try {
      namedId = aws([
        "--profile", orgProfile,
        "organizations", "list-accounts",
        "--query", `Accounts[?Name=='${accountName}'].Id`,
        "--output", "text",
      ]);
    } catch (err) {
      refuse(
        `could not read the organization through profile '${orgProfile}', so this run cannot prove ` +
          `which account it is about.\n          ${firstLine(err.stderr)}\n` +
          `          Usually the SSO session has expired: aws sso login --profile ${orgProfile}\n` +
          `          If the account is in another organization, set QL_ORG_PROFILE to a profile that can list it.`,
      );
    }
    if (!/^\d{12}$/.test(namedId)) {
      refuse(`the organization does not list exactly one account named "${accountName}".`);
    }
  }

  let actual = "";
  try {
    actual = aws(["sts", "get-caller-identity", "--query", "Account", "--output", "text"]);
  } catch (err) {
    refuse(`profile '${profile}' produced no usable credentials.\n          ${firstLine(err.stderr)}`);
  }
  if ((namedId && actual !== namedId) || (expectId && actual !== expectId)) {
    const which = namedId && actual !== namedId ? `"${accountName}"` : "QL_EXPECT_ACCOUNT";
    refuse(
      `profile '${profile}' answers for a different account than ${which}. ` +
        "Set QL_AWS_PROFILE to a profile that reaches it.",
    );
  }
  const proof = accountName ? `${accountName} verified by name` : "the QL_EXPECT_ACCOUNT account verified by id";
  console.error(`  account: ${proof} (profile '${profile}')`);
  return { profile, accountName };
}
