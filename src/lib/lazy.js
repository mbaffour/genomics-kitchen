// An exports object whose entries are built on first use (a click or a preview),
// not during the run: for 100,000 reads they are hundreds of megabytes.
export function lazyExports(makers) {
  const out = {};
  for (const [key, make] of Object.entries(makers)) {
    let value;
    Object.defineProperty(out, key, { enumerable: true, get: () => (value ??= make()) });
  }
  return out;
}
