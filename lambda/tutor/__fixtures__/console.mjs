/** Run `fn` with console output captured: { log, warn, error } arrays of lines. */
export async function captured(fn) {
  const lines = { log: [], warn: [], error: [] };
  const original = {};
  for (const level of Object.keys(lines)) {
    original[level] = console[level];
    console[level] = (...args) => lines[level].push(args.join(" "));
  }
  try {
    await fn();
  } finally {
    Object.assign(console, original);
  }
  return lines;
}

/** The JSON objects among captured lines that carry `key`. */
export const entries = (lines, key) =>
  lines.flatMap((line) => {
    try {
      const parsed = JSON.parse(line);
      return key in parsed ? [parsed] : [];
    } catch {
      return [];
    }
  });
