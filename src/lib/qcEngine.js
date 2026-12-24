import { parseFASTA } from "./fastaParser.js";
import { parseFASTQ } from "./fastqParser.js";
import { calculateLengthStats, canonicalizeForReverseComplement, countBases, detectSequenceType, normalizeSequence, simpleHash, validateAlphabet } from "./sequenceUtils.js";
import { exportTSV } from "./exporters.js";
import { histogram, mean } from "./statsUtils.js";
import { generateMethods, generateReport, reproducibilityJSON } from "./reportGenerator.js";
import { assertNotFASTQ, assertReadableText } from "./inputCheck.js";
import { lazyExports } from "./lazy.js";

const numberOr = (value, fallback) => (String(value ?? "").trim() === "" || Number.isNaN(Number(value)) ? fallback : Number(value));
const METRIC_COLUMNS = ["index", "id", "length", "gc_percent", "n_percent", "mean_quality", "warnings"];

export function runQC(text, settings = {}, meta = {}) {
  assertReadableText(text);
  const format = settings.format === "FASTQ" || ((settings.format || "Auto") === "Auto" && /^\s*@/.test(text.trim())) ? "FASTQ" : "FASTA";
  if (format === "FASTA") assertNotFASTQ(text, "With Format set to FASTA, ReadLens");
  const parsed = format === "FASTQ" ? parseFASTQ(text) : parseFASTA(text);
  const sequenceType = settings.sequenceType === "Auto" || !settings.sequenceType ? detectSequenceType(parsed.records) : settings.sequenceType;
  const nucleotide = ["DNA", "RNA"].includes(sequenceType);
  const lowQ = numberOr(settings.lowQualityThreshold, 20);
  const minLength = numberOr(settings.minLength, 0);
  const nThreshold = numberOr(settings.nThreshold, 5);
  const lengths = parsed.records.map((r) => r.sequence.length);
  const lengthStats = calculateLengthStats(lengths);
  const duplicates = duplicateRows(parsed.records, settings, sequenceType);
  const duplicateIds = duplicateIdRows(parsed.records);
  const invalidRows = [];
  const gcValues = [];
  const totals = { gc: 0, acgt: 0, n: 0, symbols: 0 };
  let shortRecords = 0;
  let highN = 0;
  const recordMetrics = parsed.records.map((r) => {
    const v = validateAlphabet(r.sequence, sequenceType);
    if (v.invalidCount) invalidRows.push({ id: r.id, invalid_count: v.invalidCount, invalid_characters: v.invalidCharacters.join("") });
    const c = nucleotide ? countBases(r.sequence) : null;
    const gc = c && c.acgt ? (c.gc / c.acgt) * 100 : null;
    const n = c && c.symbols ? (c.n / c.symbols) * 100 : null;
    if (c) {
      totals.gc += c.gc;
      totals.acgt += c.acgt;
      totals.n += c.n;
      totals.symbols += c.symbols;
      if (gc !== null) gcValues.push(gc);
    }
    const flags = [...r.warnings];
    if (r.sequence.length < minLength) { shortRecords += 1; flags.push(`shorter than ${minLength}`); }
    if (n !== null && n > nThreshold) { highN += 1; flags.push(`N above ${nThreshold}%`); }
    return {
      index: r.index,
      id: r.id,
      length: r.sequence.length,
      gc_percent: gc === null ? "" : gc.toFixed(2),
      n_percent: n === null ? "" : n.toFixed(2),
      mean_quality: r.meanQuality?.toFixed(2) ?? "",
      warnings: flags.join("; "),
    };
  });
  const qualities = format === "FASTQ" ? parsed.records.map((r) => r.meanQuality).filter((q) => q !== null) : [];
  const warnings = [...parsed.warnings];
  if (invalidRows.length) {
    const count = invalidRows.reduce((sum, row) => sum + row.invalid_count, 0);
    warnings.unshift(`${count} invalid character(s) for ${sequenceType} in ${invalidRows.length} record(s). See the invalid characters table.`);
  }
  if (shortRecords) warnings.push(`${shortRecords} record(s) are shorter than the ${minLength} length warning limit.`);
  if (highN) warnings.push(`${highN} record(s) have more than ${nThreshold}% N.`);
  if (!parsed.records.length && format === "FASTA") warnings.push("No records were found. ReadLens needs FASTA ('>' header lines) or FASTQ.");
  const caveats = [
    "QC flags guide review; they are not automatic pass/fail judgments.",
    ...(format === "FASTQ" ? ["FASTQ quality is interpreted as Phred+33.", "Duplicate reads are not automatically bad."] : []),
    ...(sequenceType === "Protein" ? ["Protein files should not show GC/N as biological metrics."] : []),
  ];
  const summary = {
    records: parsed.records.length,
    ...(format === "FASTQ" ? { excludedRecords: parsed.excluded } : {}),
    totalLetters: lengths.reduce((a, b) => a + b, 0),
    ...lengthStats,
    sequenceType,
    format,
    ...(nucleotide ? {
      gcPercent: totals.acgt ? (totals.gc / totals.acgt) * 100 : null,
      nPercent: totals.symbols ? (totals.n / totals.symbols) * 100 : null,
      meanPerRecordGcPercent: gcValues.length ? mean(gcValues) : null,
    } : {}),
    duplicateIds: duplicateIds.length,
    duplicateSequenceGroups: duplicates.length,
    recordsInDuplicateGroups: duplicates.reduce((sum, d) => sum + d.count, 0),
    ...(format === "FASTQ" ? { meanReadQuality: qualities.length ? mean(qualities) : null, lowQualityReads: qualities.filter((q) => q < lowQ).length } : {}),
    invalidCharacterRecords: invalidRows.length,
    warnings: warnings.length,
  };
  const input = { ...meta, characters: text.length, records: parsed.records.length };
  const methods = generateMethods("ReadLens", { ...settings, lowQualityThreshold: lowQ }, summary);
  const shared = { toolName: "ReadLens", input, settings, summary, warnings, caveats };
  return {
    parsed,
    format,
    sequenceType,
    summary,
    warnings,
    caveats,
    alerts: parsed.records.length ? [] : ["No records were found in this input."],
    recordMetrics,
    duplicates,
    duplicateIds,
    invalidRows,
    charts: {
      lengthHistogram: histogram(lengths, 12, { integer: true }),
      gcHistogram: histogram(gcValues, 12),
      qualityHistogram: histogram(qualities, 12),
    },
    counts: { lengthHistogram: lengths.length, gcHistogram: gcValues.length, qualityHistogram: qualities.length },
    exports: lazyExports({
      metricsTsv: () => exportTSV(recordMetrics, METRIC_COLUMNS),
      duplicateTsv: () => exportTSV(duplicates, ["key_hash", "count", "ids"]),
      ...(invalidRows.length ? { invalidTsv: () => exportTSV(invalidRows, ["id", "invalid_count", "invalid_characters"]) } : {}),
      warningsTsv: () => exportTSV(warnings.map((warning, i) => ({ index: i + 1, warning })), ["index", "warning"]),
      report: () => generateReport({ ...shared, methods }),
      json: () => JSON.stringify(reproducibilityJSON({ ...shared, recordMetrics, invalidRows }), null, 2),
    }),
    methods,
  };
}

function duplicateRows(records, settings, sequenceType) {
  const map = new Map();
  const bothStrands = settings.reverseComplement && ["DNA", "RNA"].includes(sequenceType);
  records.forEach((r) => {
    let key = normalizeSequence(r.sequence, settings);
    if (bothStrands) key = canonicalizeForReverseComplement(key, sequenceType).key;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(r.id);
  });
  return [...map.entries()].filter(([, ids]) => ids.length > 1).map(([key, ids]) => ({ key_hash: simpleHash(key), count: ids.length, ids: ids.join(", ") }));
}

function duplicateIdRows(records) {
  const map = new Map();
  records.forEach((r) => map.set(r.id, (map.get(r.id) || 0) + 1));
  return [...map.entries()].filter(([, count]) => count > 1).map(([id, count]) => ({ id, count }));
}
