export const mean = (values) => values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;

// A plain loop, not Math.min(...values) / Math.max(...values): spreading a
// large array into a function call blows the JS engine's argument-count
// limit (RangeError: Maximum call stack size exceeded) at roughly 100k+
// elements, which read-count arrays (FASTQ QC, length stats) can exceed.
export const min = (values) => {
  if (!values.length) return 0;
  let result = values[0];
  for (let i = 1; i < values.length; i += 1) if (values[i] < result) result = values[i];
  return result;
};
export const max = (values) => {
  if (!values.length) return 0;
  let result = values[0];
  for (let i = 1; i < values.length; i += 1) if (values[i] > result) result = values[i];
  return result;
};

export function median(values) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function percentile(values, p) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

// `integer` is for counts such as read lengths: bins are whole numbers wide and
// `end` is the last value the bin holds. All-equal values give a single bin.
export function histogram(values, binCount = 12, { integer = false } = {}) {
  if (!values.length) return [];
  const low = min(values);
  const high = max(values);
  if (high === low) return [{ start: low, end: low, count: values.length }];
  const width = integer ? Math.max(1, Math.ceil((high - low + 1) / binCount)) : (high - low) / binCount;
  const size = integer ? Math.ceil((high - low + 1) / width) : binCount;
  const bins = Array.from({ length: size }, (_, i) => ({
    start: low + i * width,
    end: integer ? low + (i + 1) * width - 1 : i === size - 1 ? high : low + (i + 1) * width,
    count: 0,
  }));
  values.forEach((value) => {
    const idx = Math.min(size - 1, Math.floor((value - low) / width));
    bins[idx].count += 1;
  });
  return bins;
}

export function jaccard(a, b) {
  const setA = new Set(a);
  const setB = new Set(b);
  const union = new Set([...setA, ...setB]);
  let shared = 0;
  setA.forEach((value) => {
    if (setB.has(value)) shared += 1;
  });
  return union.size ? shared / union.size : 0;
}

export function pairwise(items, callback) {
  const rows = [];
  for (let i = 0; i < items.length; i += 1) {
    for (let j = i + 1; j < items.length; j += 1) rows.push(callback(items[i], items[j], i, j));
  }
  return rows;
}
