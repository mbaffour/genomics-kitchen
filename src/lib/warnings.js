// Folds repeated per-record warnings into one line each, so a long list cannot
// push the important ones out of sight.
export function groupWarnings(warnings = []) {
  const groups = new Map();
  for (const warning of warnings) {
    // "record: message" or "file: record: message". IDs have no spaces, so a
    // message with a colon of its own is not taken for part of the name.
    const match = /^((?:[^\n]{0,80}: )?\S{1,80}?|[^\n]{0,80}?): (.*)$/.exec(warning);
    const [id, message] = match ? [match[1], match[2]] : ["", warning];
    const key = message.replace(/\d+/g, "#");
    if (!groups.has(key)) groups.set(key, { message, ids: [], count: 0 });
    const group = groups.get(key);
    group.count += 1;
    if (id && group.ids.length < 3) group.ids.push(id);
  }
  return [...groups.values()].map(({ message, ids, count }) => {
    if (count === 1) return ids.length ? `${ids[0]}: ${message}` : message;
    return `${message} (${count} times${ids.length ? `; first: ${ids.join(", ")}` : ""})`;
  });
}
