// An in-memory table that evaluates the expressions tutor-store.mjs really sends.
//
// The money here is in the conditions: a stub that accepts any write would pass a
// store that lets two requests take the same credits. So conditions and updates
// are parsed and applied, one write at a time, as DynamoDB does. Anything it does
// not understand throws, and so does a name or value the expression never uses,
// which DynamoDB rejects.

const TOKEN = /\s*(\(|\)|,|<=|>=|<>|=|<|>|[#:]?[A-Za-z_][\w]*(?:\.[A-Za-z_]\w*)*)/y;

function tokenize(expression) {
  const out = [];
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < expression.trimEnd().length) {
    const m = TOKEN.exec(expression);
    if (!m) throw new Error(`ddb fixture: cannot read "${expression}"`);
    out.push(m[1]);
  }
  return out;
}

function evaluator(input, item) {
  const names = input.ExpressionAttributeNames ?? {};
  const values = input.ExpressionAttributeValues ?? {};
  const used = new Set();
  const path = (token) => {
    const [head, ...rest] = token.split(".");
    if (head.startsWith("#")) {
      if (!(head in names)) throw new Error(`ddb fixture: name ${head} is not defined`);
      used.add(head);
      return [names[head], ...rest];
    }
    return [head, ...rest];
  };
  const value = (token) => {
    if (!(token in values)) throw new Error(`ddb fixture: value ${token} is not defined`);
    used.add(token);
    return values[token];
  };
  const read = (token) => {
    if (token.startsWith(":")) return value(token);
    const [head, ...rest] = path(token);
    return rest.reduce((at, key) => at?.M?.[key], item?.[head]);
  };
  return { path, value, read, used, defined: [...Object.keys(names), ...Object.keys(values)] };
}

/** condition := all ("OR" all)* ; all := one ("AND" one)* */
function holds(expression, ev) {
  if (!expression) return true;
  const t = tokenize(expression);
  let i = 0;
  const one = () => {
    if (t[i] === "(") {
      i++;
      const inside = any();
      if (t[i++] !== ")") throw new Error(`ddb fixture: unbalanced "${expression}"`);
      return inside;
    }
    const exists = /^attribute_(not_)?exists$/.exec(t[i]);
    if (exists) {
      const found = ev.read(t[i + 2]) !== undefined;
      i += 4;
      return exists[1] ? !found : found;
    }
    const [left, op, right] = [ev.read(t[i]), t[i + 1], ev.read(t[i + 2])];
    i += 3;
    // As DynamoDB does it: a comparison with something absent is false.
    if (left?.N === undefined || right?.N === undefined) return false;
    const [a, b] = [Number(left.N), Number(right.N)];
    if (op === ">=") return a >= b;
    if (op === "<") return a < b;
    if (op === ">") return a > b;
    if (op === "=") return a === b;
    throw new Error(`ddb fixture: operator ${op} is not supported`);
  };
  // Every part is evaluated even when the answer is known, so an undefined name
  // cannot hide behind the part before it.
  const all = () => {
    let ok = one();
    while (t[i] === "AND") {
      i++;
      ok = one() && ok;
    }
    return ok;
  };
  const any = () => {
    let ok = all();
    while (t[i] === "OR") {
      i++;
      ok = all() || ok;
    }
    return ok;
  };
  const result = any();
  if (i !== t.length) throw new Error(`ddb fixture: trailing text in "${expression}"`);
  return result;
}

function applyUpdate(expression, ev, item) {
  const touched = {};
  for (const [, verb, body] of expression.matchAll(/\b(SET|ADD|REMOVE)\s+(.*?)(?=\s+(?:SET|ADD|REMOVE)\s|$)/g)) {
    for (const part of body.split(",").map((s) => s.trim())) {
      if (verb === "REMOVE") {
        delete item[ev.path(part)[0]];
        continue;
      }
      const [target, source] = part.split(verb === "SET" ? /\s*=\s*/ : /\s+/);
      const [name] = ev.path(target);
      item[name] =
        verb === "SET"
          ? structuredClone(ev.value(source))
          : { N: String(Number(item[name]?.N ?? 0) + Number(ev.value(source).N)) };
      touched[name] = item[name];
    }
  }
  return touched;
}

/**
 * @param rows   { [pk]: { attribute: { N | S | M } } }
 * @param fault  called with (input, attempt) before every write. Return
 *               "lost-answer" to apply the write and then repeat it, which is what
 *               the AWS client does when the first answer never arrives; throw to
 *               fail the call.
 */
export function table(rows = {}, { fault } = {}) {
  const store = new Map(Object.entries(rows).map(([pk, item]) => [pk, { pk: { S: pk }, ...item }]));
  const calls = [];

  function write(input) {
    const pk = input.Key.pk.S;
    const current = store.get(pk);
    const ev = evaluator(input, current);
    const ok = holds(input.ConditionExpression, ev);
    const next = structuredClone(current ?? { pk: { S: pk } });
    const touched = applyUpdate(input.UpdateExpression, ev, next);
    const unused = ev.defined.filter((name) => !ev.used.has(name));
    if (unused.length) throw new Error(`ddb fixture: never used in an expression: ${unused}`);
    if (!ok) {
      throw Object.assign(new Error("The conditional request failed"), {
        name: "ConditionalCheckFailedException",
        ...(input.ReturnValuesOnConditionCheckFailure === "ALL_OLD" && current
          ? { Item: structuredClone(current) }
          : {}),
      });
    }
    store.set(pk, next);
    return { Attributes: structuredClone(touched) };
  }

  let attempts = 0;
  return {
    store,
    calls,
    row: (pk) => store.get(pk),
    credits: (sub) => Number(store.get(`WALLET#${sub}`)?.credits?.N ?? NaN),
    trialUsed: (sub) => Number(store.get(`TRIAL#${sub}`)?.questions?.N ?? 0),
    writes: () => calls.filter((c) => c.name === "UpdateItemCommand"),
    async send(command) {
      const name = command.constructor.name;
      calls.push({ name, input: command.input });
      // Give every other pending call a turn first, so concurrent requests really
      // interleave between their reads and their writes.
      await new Promise((r) => setImmediate(r));
      if (name === "GetItemCommand") {
        if (command.input.ConsistentRead !== true) throw new Error("ddb fixture: balances need a consistent read");
        const item = store.get(command.input.Key.pk.S);
        return item ? { Item: structuredClone(item) } : {};
      }
      if (name !== "UpdateItemCommand") throw new Error(`ddb fixture: ${name} is not supported`);
      attempts += 1;
      if (fault?.(command.input, attempts) === "lost-answer") write(command.input);
      return write(command.input);
    },
  };
}

/** A wallet row. */
export const wallet = ({ tier, credits, debt, ...rest } = {}) => ({
  ...(tier ? { tier: { S: tier } } : {}),
  ...(credits !== undefined ? { credits: { N: String(credits) } } : {}),
  ...(debt !== undefined ? { clawbackOwedCredits: { N: String(debt) } } : {}),
  ...rest,
});

/** A hold as the store writes it. */
export const heldRow = (id, amount, at, tag = "someone-else") => ({
  [`tutorHold#${id}`]: { M: { c: { N: String(amount) }, t: { N: String(at) }, n: { S: tag } } },
});
