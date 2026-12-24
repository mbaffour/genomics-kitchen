import { assertReadableText } from "./inputCheck.js";

// Where the broken record starting at `from` ends, and what is wrong with it.
// Sequence lines never start with "@", quality lines can; so after the "+" line,
// quality is consumed by length unless an "@" line plainly opens a new record.
// Quality strings have no spaces, and a one-line sequence has one quality line.
function readBroken(lines, from, to) {
  const opensRecord = (i) => lines[i].startsWith("@")
    && (/\s\S/.test(lines[i]) || lines[i + 2]?.startsWith("+") || /^[ACGTUNacgtun]+$/.test(lines[i + 1] ?? ""));
  let plus = from + 1;
  let length = 0;
  while (plus < to && !lines[plus].startsWith("+") && !lines[plus].startsWith("@")) length += lines[plus++].length;
  let end = plus;
  // With the "+" line missing, an "@" line as long as the one sequence line is its quality.
  if (plus === from + 2 && plus < to && lines[plus].startsWith("@") && lines[plus].length === length && !opensRecord(plus)) end = plus + 1;
  let quality = 0;
  if (plus < to && lines[plus].startsWith("+")) {
    end = plus + 1;
    let got = 0;
    while (end < to && (quality === 0 || got < length) && !opensRecord(end)
      && !(got > 0 && plus - from === 2 && lines[end].startsWith("@"))) {
      got += lines[end++].length;
      quality += 1;
    }
  }
  const separated = end > plus;
  let problem = "not a four-line FASTQ record";
  if (!lines[from].startsWith("@")) problem = "expected an @ header";
  else if (separated && plus - from === 2 && quality) problem = `sequence length (${length}) does not match quality length (${lines[plus + 1].length})`;
  else if (separated && plus - from > 2) problem = "wrapped (multi-line) FASTQ is not supported";
  else if (lines.slice(from, end).filter(Boolean).length < 4) problem = "incomplete record";
  return { end, problem };
}

// Four-line FASTQ. Blank lines are skipped between records and at the end; a
// record that is not a valid four-line block is left out of every statistic and
// export, and counted in `excluded`.
export function parseFASTQ(text = "") {
  assertReadableText(text);
  const warnings = [];
  const records = [];
  let excluded = 0;
  let lowestCode = Infinity;
  let highestCode = 0;
  const lines = String(text).split(/\r\n|\r|\n/);
  const isRecordAt = (i) => lines[i]?.startsWith("@") && lines[i + 2]?.startsWith("+")
    && lines[i + 1] !== undefined && (lines[i + 3] ?? "").length === lines[i + 1].length;

  let i = 0;
  while (i < lines.length) {
    if (!lines[i].trim()) { i += 1; continue; }
    const headerLine = lines[i];
    if (!isRecordAt(i)) {
      let next = i + 1;
      while (next < lines.length && !isRecordAt(next)) next += 1;
      // The unreadable stretch may hold many records; each one is counted.
      for (let j = i; j < next;) {
        if (!lines[j].trim()) { j += 1; continue; }
        const { end, problem } = readBroken(lines, j, next);
        const name = lines[j].startsWith("@") ? lines[j].slice(1).trim().split(/\s+/)[0] : "FASTQ";
        warnings.push(`${name || "FASTQ"}: Excluded, ${problem} (line ${j + 1}).`);
        excluded += 1;
        j = end;
      }
      i = next;
      continue;
    }
    const sequence = lines[i + 1];
    const plusLine = lines[i + 2];
    const quality = lines[i + 3] ?? "";
    const header = headerLine.slice(1).trim();
    const [id = `read_${records.length + 1}`] = header.split(/\s+/).filter(Boolean);
    let total = 0;
    for (let k = 0; k < quality.length; k += 1) {
      const code = quality.charCodeAt(k);
      total += code - 33;
      if (code < lowestCode) lowestCode = code;
      if (code > highestCode) highestCode = code;
    }
    // An empty read has no quality; null keeps it out of the quality statistics.
    const meanQuality = quality.length ? total / quality.length : null;
    records.push({ index: records.length + 1, id, header, sequence, plusLine, quality, meanQuality, startLine: i + 1, endLine: i + 4, warnings: [] });
    i += 4;
  }
  // Phred+33 from current instruments uses characters well below "@" (Q31).
  if (lowestCode >= 64 && highestCode > 74) {
    warnings.push("Quality characters suggest an old Phred+64 encoding. Values here are read as Phred+33 and would be 31 too high; nothing was converted.");
  }
  if (excluded) warnings.unshift(`${excluded} broken FASTQ record(s) excluded from statistics and exports. Broken records that run into each other can be counted as one.`);
  if (!records.length) warnings.push("No FASTQ records were detected.");
  return { records, warnings, excluded };
}
