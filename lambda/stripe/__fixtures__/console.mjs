// node:test has no spy sugar; the money modules report their refusals through
// console.error and the metric filters watch for the pinned phrases in them.

/**
 * Capture console.error for the duration of `fn`; each entry is one call's argument list.
 * Node 20 prints its own process warnings through console.error too, such as the AWS SDK's
 * notice that it will drop Node 20. Those are the runtime talking, not the code under test.
 */
export async function captureConsoleError(fn) {
  const original = console.error;
  const lines = [];
  console.error = (...args) => {
    if (!/^\(node:\d+\) /.test(String(args[0]))) lines.push(args);
  };
  try {
    await fn();
  } finally {
    console.error = original;
  }
  return lines;
}
