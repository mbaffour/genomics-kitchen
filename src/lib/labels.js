// SeqCompare uses file labels as column names, so two files must never share one.
const RESERVED = ["key_id", "key_hash", "representative_id", "representative_length", "presence_count", "file_membership_pattern"];

export const fileStem = (name = "") => String(name).replace(/\.[^.]+$/, "") || "file";

export function uniqueLabels(labels) {
  const used = new Set(RESERVED);
  return labels.map((raw, index) => {
    const base = String(raw ?? "").trim() || `file_${index + 1}`;
    let label = base;
    let n = 2;
    // A label that reads like a count column would collide with another file's counts.
    while (used.has(label) || used.has(`count_in_${label}`) || (label.startsWith("count_in_") && used.has(label.slice(9)))) {
      label = `${base} (${n})`;
      n += 1;
    }
    used.add(label);
    return label;
  });
}
