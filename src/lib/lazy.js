// An exports object whose entries are built on first use (a click or a preview),
// not during the run: for 100,000 reads they are hundreds of megabytes. A build
// that fails is remembered, so a preview does not repeat it on every redraw.
export function lazyExports(makers) {
  const out = {};
  for (const [key, make] of Object.entries(makers)) {
    let made;
    Object.defineProperty(out, key, {
      enumerable: true,
      get: () => {
        if (!made) {
          try { made = { value: make() }; } catch (error) { made = { error }; }
        }
        if (made.error) throw made.error;
        return made.value;
      },
    });
  }
  return out;
}

// { text } for an export, or { error } with a message to show. Every place that
// previews, sends or saves an export reads it through this.
export function readExport(exports, key) {
  try {
    return { text: exports[key] };
  } catch (error) {
    console.error(error);
    const tooBig = error instanceof RangeError || /allocation|memory|string length/i.test(error.message);
    return { error: tooBig ? "This output is too large to build in this browser. Split the input file and run it in parts." : `This output could not be built: ${error.message}` };
  }
}
