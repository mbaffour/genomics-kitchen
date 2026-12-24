import { assertReadableText } from "./inputCheck.js";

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
      excluded += 1;
      const block = lines.slice(i, next);
      let problem = "not a four-line FASTQ record";
      if (!headerLine.startsWith("@")) problem = "expected an @ header";
      else if (block[2]?.startsWith("+")) problem = `sequence length (${block[1].length}) does not match quality length (${(block[3] ?? "").length})`;
      else if (block.slice(3).some((line) => line.startsWith("+"))) problem = "wrapped (multi-line) FASTQ is not supported";
      else if (block.filter(Boolean).length < 4) problem = "incomplete record";
      const name = headerLine.startsWith("@") ? headerLine.slice(1).trim().split(/\s+/)[0] : "FASTQ";
      warnings.push(`${name || "FASTQ"}: Excluded, ${problem} (line ${i + 1}).`);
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
  if (excluded) warnings.unshift(`${excluded} broken FASTQ record(s) excluded from statistics and exports.`);
  if (!records.length) warnings.push("No FASTQ records were detected.");
  return { records, warnings, excluded };
}
