/**
 * Everything the tutor keeps in the credit-wallet table.
 *
 *   WALLET#<sub>           the member's wallet, owned by lambda/stripe. The tutor
 *                          reads the plan, balance and debt, and holds and returns
 *                          credits.
 *   TRIAL#<sub>            how many free questions this account has used, ever,
 *                          and how many it has sent today.
 *   TRIALDAY#<yyyy-mm-dd>  how many free questions the whole site has started today.
 *
 * None of these rows may ever carry the attribute the table's TTL is set on:
 * DynamoDB would delete the row, balance and all.
 *
 * A HOLD is how a question is paid for. We cannot know what an answer costs until
 * it is finished, so the most it could cost is taken first and the difference is
 * given back after. The hold is written on the SAME ROW, in the SAME WRITE, as the
 * change to the balance (or to the trial count), as an attribute named after the
 * request. The same write counts it among the member's open questions, and settling
 * takes it off again. That gives five things at once:
 *
 *   - Taking the credits and recording why cannot come apart.
 *   - Settling is conditional on the hold being open, so it can be retried freely
 *     and can only happen once.
 *   - The same request id cannot take a second hold, so a repeated request is
 *     refused, not charged again.
 *   - The limit on open questions holds however many requests arrive together.
 *   - A hold whose process died is visible on the row, and the member's next
 *     request gives it back (`sweep`).
 *
 * After settling, the hold stays for a while as an empty marker, so a late repeat
 * of the same request is still recognised. The same sweep removes old markers.
 */
import { randomUUID } from "node:crypto";
import { GetItemCommand, UpdateItemCommand } from "@aws-sdk/client-dynamodb";

const HOLD_PREFIX = "tutorHold#";

/** How many holds on this row are open. Only `open` and `close` write it, in the
 *  write that opens or closes the hold, so the two cannot disagree. */
const OPEN_COUNT = "tutorOpen";

/** Free questions sent on one UTC day, the day being part of the name. A new day
 *  is a new attribute, so nothing has to reset it; the sweep removes old ones. */
const TRIES_PREFIX = "tutorTries#";

/** A hold older than this belongs to a process that is gone. It must stay above
 *  the function's Timeout (template.test.mjs compares the two), or a sweep could
 *  give back a question that is still being answered. */
export const HOLD_STALE_MS = 180_000;

/** How long a settled request id is remembered. */
export const MARKER_KEEP_MS = 15 * 60_000;

/** Attribute names per UpdateItem when clearing markers, so one row that was
 *  busy cannot produce an oversized expression. The rest go next time. */
const MARKERS_PER_SWEEP = 25;

/** A refusal with one of the codes in tutor-core.mjs TUTOR_CODES. `details` are
 *  sent to the caller beside the code. */
export class Refusal extends Error {
  constructor(code, details) {
    super(code);
    this.name = "Refusal";
    this.code = code;
    this.details = details;
  }
}

const num = (attr) => {
  const n = Number(attr?.N ?? 0);
  return Number.isFinite(n) ? n : 0;
};
const isConditionFailure = (e) => e?.name === "ConditionalCheckFailedException";

/** The holds on a row: { id, amount, at }, where amount 0 is a settled marker. */
function holdsOn(item) {
  return Object.entries(item ?? {})
    .filter(([name, value]) => name.startsWith(HOLD_PREFIX) && value?.M)
    .map(([name, value]) => ({
      id: name.slice(HOLD_PREFIX.length),
      amount: num(value.M.c),
      at: num(value.M.t),
    }));
}

/**
 * @param {{ table?: string, ddb: { send(command: unknown): Promise<any> }, now?: () => number }} deps
 */
export function createTutorStore({ table, ddb, now = Date.now }) {
  const walletKey = (sub) => ({ pk: { S: `WALLET#${sub}` } });
  const trialKey = (sub) => ({ pk: { S: `TRIAL#${sub}` } });

  const get = async (key) =>
    (await ddb.send(new GetItemCommand({ TableName: table, Key: key, ConsistentRead: true }))).Item;

  const update = (input) =>
    ddb.send(
      new UpdateItemCommand({
        TableName: table,
        ReturnValues: "UPDATED_NEW",
        ReturnValuesOnConditionCheckFailure: "ALL_OLD",
        ...input,
      })
    );

  const today = () => new Date(now()).toISOString().slice(0, 10);

  const holdValue = (amount, tag) => ({
    M: { c: { N: String(amount) }, t: { N: String(now()) }, n: { S: tag } },
  });

  /**
   * Take a hold. `tag` is unique to this call: the AWS client repeats a write
   * whose answer was lost, and that repeat fails its own condition because the
   * first one worked. Finding our own tag on the row means the hold is ours.
   *
   * `add` is the rest of the ADD clause, and `refuse` says why the row did not
   * meet `condition`: a Refusal.
   */
  async function open({ key, id, amount, maxOpen, add, condition, names, values, refuse }) {
    // A row with no count yet would pass "fewer than 0".
    if (maxOpen <= 0) throw new Refusal("rate_limited");
    const tag = randomUUID();
    const hold = HOLD_PREFIX + id;
    try {
      await update({
        Key: key,
        UpdateExpression: `SET #h = :hold ADD #open :one, ${add}`,
        ConditionExpression:
          `${condition} AND attribute_not_exists(#h) AND ` +
          "(attribute_not_exists(#open) OR #open < :maxOpen)",
        ExpressionAttributeNames: { "#h": hold, "#open": OPEN_COUNT, ...names },
        ExpressionAttributeValues: {
          ":hold": holdValue(amount, tag),
          ":one": { N: "1" },
          ":maxOpen": { N: String(maxOpen) },
          ...values,
        },
      });
    } catch (e) {
      if (!isConditionFailure(e)) throw e;
      const existing = e.Item?.[hold]?.M;
      if (existing?.n?.S === tag) return;
      if (existing) throw new Refusal("duplicate");
      if (num(e.Item?.clawbackOwedCredits) > 0) throw new Refusal("spending_paused");
      if (num(e.Item?.[OPEN_COUNT]) >= maxOpen) throw new Refusal("rate_limited");
      throw refuse(e.Item);
    }
  }

  /**
   * Close a hold and add `add`, once. Returns the updated attributes, or
   * null when there was nothing open to close: already settled, already swept, or
   * the row is gone because the account was closed. None of those may write
   * anything, so none can create a row or add credits nobody paid for.
   */
  async function close({ key, id, add, names, values }) {
    try {
      const res = await update({
        Key: key,
        UpdateExpression: `SET #h = :done ADD #open :less, ${add}`,
        ConditionExpression: "attribute_exists(#h) AND #h.c > :zero",
        ExpressionAttributeNames: { "#h": HOLD_PREFIX + id, "#open": OPEN_COUNT, ...names },
        ExpressionAttributeValues: {
          ":done": holdValue(0, "settled"),
          ":zero": { N: "0" },
          ":less": { N: "-1" },
          ...values,
        },
      });
      return res.Attributes ?? {};
    } catch (e) {
      if (!isConditionFailure(e)) throw e;
      return null;
    }
  }

  /** Give `refund` of a held amount back. Returns the new balance, or null. */
  async function settleCredits(sub, id, refund) {
    const row = await close({
      key: walletKey(sub),
      id,
      add: "credits :back",
      values: { ":back": { N: String(refund) } },
    });
    return row ? num(row.credits) : null;
  }

  /** Finish a trial question. `giveBack` returns it to the member's count. */
  async function settleTrial(sub, id, giveBack) {
    const row = await close({
      key: trialKey(sub),
      id,
      add: "#n :back",
      names: { "#n": "questions" },
      values: { ":back": { N: giveBack ? "-1" : "0" } },
    });
    return row ? num(row.questions) : null;
  }

  /**
   * Give back every hold whose process is gone, and forget old markers and the
   * counts of earlier days. Returns
   * the holds that are still open. Best effort: a sweep that fails must not stop
   * a member from asking, and whatever it missed is swept next time.
   */
  async function sweep(key, item, giveBack) {
    const holds = holdsOn(item);
    const stale = holds.filter((h) => h.amount > 0 && now() - h.at > HOLD_STALE_MS);
    for (const h of stale) await giveBack(h);
    const old = holds
      .filter((h) => h.amount === 0 && now() - h.at > MARKER_KEEP_MS)
      .map((h) => HOLD_PREFIX + h.id)
      .concat(Object.keys(item ?? {}).filter((n) => n.startsWith(TRIES_PREFIX) && n !== TRIES_PREFIX + today()))
      .slice(0, MARKERS_PER_SWEEP);
    if (old.length) {
      try {
        await update({
          Key: key,
          UpdateExpression: `REMOVE ${old.map((_, i) => `#m${i}`).join(", ")}`,
          ConditionExpression: "attribute_exists(pk)",
          ExpressionAttributeNames: Object.fromEntries(old.map((name, i) => [`#m${i}`, name])),
        });
      } catch (e) {
        console.warn(JSON.stringify({ tutorMarkerSweepFailed: true, name: e?.name }));
      }
    }
    return holds.filter((h) => h.amount > 0 && !stale.includes(h));
  }

  return {
    /** The member's plan, balance and debt, after giving back anything stranded. */
    async readWallet(sub) {
      const item = await get(walletKey(sub));
      let credits = num(item?.credits);
      const open = await sweep(walletKey(sub), item, async (h) => {
        try {
          if ((await settleCredits(sub, h.id, h.amount)) === null) return;
          credits += h.amount;
          console.warn(
            JSON.stringify({ tutorHoldReleased: true, sub, requestId: h.id, releasedCredits: h.amount })
          );
        } catch (e) {
          console.error(JSON.stringify({ tutorRefundFailed: true, sub, requestId: h.id, name: e?.name }));
        }
      });
      return {
        tier: item?.tier?.S ?? "free",
        credits,
        debt: num(item?.clawbackOwedCredits),
        openHolds: open.length,
      };
    },

    /** How many free questions this account has used. */
    async readTrial(sub) {
      const item = await get(trialKey(sub));
      let used = num(item?.questions);
      const open = await sweep(trialKey(sub), item, async (h) => {
        try {
          if ((await settleTrial(sub, h.id, true)) !== null) used -= 1;
        } catch (e) {
          console.warn(JSON.stringify({ tutorTrialSweepFailed: true, name: e?.name }));
        }
      });
      return { used, openHolds: open.length };
    },

    /** Take `amount` credits for one question, or refuse. A member may have
     *  `maxOpen` questions in progress on this row. */
    holdCredits(sub, id, amount, { maxOpen }) {
      return open({
        key: walletKey(sub),
        id,
        amount,
        maxOpen,
        add: "credits :neg",
        // A debt must be cleared before spending resumes: the same rule as the
        // QPU debit, so a reclaimed refund cannot be spent through the other one.
        condition:
          "attribute_exists(pk) AND credits >= :need AND " +
          "(attribute_not_exists(clawbackOwedCredits) OR clawbackOwedCredits = :zero)",
        values: { ":neg": { N: String(-amount) }, ":need": { N: String(amount) }, ":zero": { N: "0" } },
        refuse: () => new Refusal("not_enough_credits", { needed: amount }),
      });
    },
    settleCredits,

    /** Use one free question, or refuse. The count cannot pass `max`, nor the
     *  day's `maxTries`, however many requests arrive together: DynamoDB applies
     *  them one at a time. Settling gives back the count, never the try. */
    holdTrial(sub, id, { max, maxTries, maxOpen }) {
      return open({
        key: trialKey(sub),
        id,
        amount: 1,
        maxOpen,
        add: "#n :one, #tries :one",
        condition:
          "(attribute_not_exists(#n) OR #n < :max) AND (attribute_not_exists(#tries) OR #tries < :maxTries)",
        names: { "#n": "questions", "#tries": TRIES_PREFIX + today() },
        values: { ":max": { N: String(max) }, ":maxTries": { N: String(maxTries) } },
        refuse: (row) => new Refusal(num(row?.questions) >= max ? "trial_used" : "trial_day_limit"),
      });
    },
    settleTrial,

    /**
     * Count one free question against the whole site's limit for the UTC day.
     * False when the limit is reached. Never given back, even when the question
     * fails: this bounds what we spend, and a failed question may have cost us.
     */
    async takeTrialDay(limit) {
      try {
        await update({
          Key: { pk: { S: `TRIALDAY#${today()}` } },
          UpdateExpression: "ADD #n :one",
          ConditionExpression: "attribute_not_exists(#n) OR #n < :limit",
          ExpressionAttributeNames: { "#n": "questions" },
          ExpressionAttributeValues: { ":one": { N: "1" }, ":limit": { N: String(limit) } },
        });
        return true;
      } catch (e) {
        if (isConditionFailure(e)) return false;
        throw e;
      }
    },
  };
}
