// Whether two sets of settings would give the same run. A number field holds
// text once it has been typed in, and a list of codons has no order.
export function sameSettings(a, b, defaults) {
  const plain = (settings) => JSON.stringify(Object.keys(defaults).map((key) => {
    const value = settings[key];
    if (typeof defaults[key] === "number" && String(value).trim() !== "") return Number(value);
    return Array.isArray(value) ? [...value].sort() : value;
  }));
  return plain(a) === plain(b);
}
