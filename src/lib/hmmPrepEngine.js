import { parseFASTA } from "./fastaParser.js";
import { detectLowComplexityRegions, detectSequenceType, estimateChargeIndex, estimateMolecularWeight, normalizeSequence, simpleHash, unknownMassResidues, validateAlphabet } from "./sequenceUtils.js";
import { exportFASTA, exportTSV } from "./exporters.js";
import { max, median, min, percentile } from "./statsUtils.js";
import { generateMethods, generateReport, reproducibilityJSON } from "./reportGenerator.js";
import { assertNotFASTQ, assertReadableText } from "./inputCheck.js";
import { lazyExports } from "./lazy.js";

const numberOr = (value, fallback) => (String(value ?? "").trim() === "" || Number.isNaN(Number(value)) ? fallback : Number(value));

// Tukey fences, but never closer to the median than 5% of it: when most lengths
// are equal the IQR is 0 and a one-residue difference would otherwise be "out".
export function lengthFences(lengths) {
  const med = median(lengths);
  const q1 = percentile(lengths, 0.25);
  const q3 = percentile(lengths, 0.75);
  const reach = 1.5 * (q3 - q1);
  return { low: Math.min(q1 - reach, med * 0.95), high: Math.max(q3 + reach, med * 1.05), median: med };
}

export function runHMMForge(text, settings = {}, meta = {}) {
  assertReadableText(text);
  assertNotFASTQ(text, "HMMForge");
  const parsed = parseFASTA(text);
  const used = {
    ...settings,
    dedupe: settings.dedupe !== false,
    minLength: numberOr(settings.minLength, 0),
    maxLength: numberOr(settings.maxLength, 1000000),
    maxX: numberOr(settings.maxX, 20),
    maxGaps: numberOr(settings.maxGaps, 50),
  };
  const exactMap = new Map();
  parsed.records.forEach((record) => {
    if (settings.trimTerminalStop && record.sequence.endsWith("*")) record.sequence = record.sequence.slice(0, -1);
    if (settings.removeGaps) record.sequence = record.sequence.replace(/[-.]/g, "");
    const key = normalizeSequence(record.sequence, { caseSensitive: false, removeWhitespace: true });
    if (!exactMap.has(key)) exactMap.set(key, []);
    exactMap.get(key).push(record);
  });
  const representatives = settings.dedupe === false ? parsed.records : [...exactMap.values()].map((records) => records[0]);
  const lengths = representatives.map((r) => r.sequence.length);
  const fences = lengthFences(lengths);
  const med = fences.median;
  const classifications = representatives.map((record, i) => classify(record, i, { ...used, fences }));
  const kept = classifications.filter((c) => c.decision === "keep");
  const flagged = classifications.filter((c) => c.decision === "flag");
  const removed = classifications.filter((c) => c.decision === "remove");
  const duplicateRows = [...exactMap.values()].filter((records) => records.length > 1).flatMap((records, i) => records.map((r) => ({ group_id: `dup_${i + 1}`, original_id: r.id, representative_id: records[0].id, count: records.length })));
  const mappingRows = classifications.map((c) => ({ original_index: c.originalIndex, original_id: c.originalId, safe_id: c.safeId, original_header: c.originalHeader, decision: c.decision, reasons: c.reasons.join("; ") }));
  const commands = [
    "# Rename the downloaded cleaned FASTA to cleaned_proteins.faa, then:",
    "mafft --auto cleaned_proteins.faa > aligned_proteins.faa",
    "hmmbuild protein_family.hmm aligned_proteins.faa",
    "# Optional, instead of the line above: trim the alignment first.",
    "# trimal -in aligned_proteins.faa -out aligned_proteins.trimmed.faa -automated1",
    "# hmmbuild protein_family.hmm aligned_proteins.trimmed.faa",
    "hmmpress protein_family.hmm",
    "hmmsearch --tblout hits.tbl protein_family.hmm target_database.faa",
    "# Optional consensus/profile inspection:",
    "hmmemit -c protein_family.hmm > protein_family_consensus.faa",
  ].join("\n");
  const lengthRange = lengths.length ? `${min(lengths)}-${max(lengths)}` : "0-0";
  const summary = {
    inputProteins: parsed.records.length,
    keptProteins: kept.length,
    flaggedProteins: flagged.length,
    removedProteins: removed.length,
    collapsedDuplicates: parsed.records.length - representatives.length,
    duplicateGroups: duplicateRows.length ? new Set(duplicateRows.map((r) => r.group_id)).size : 0,
    medianLength: med,
    lengthRange,
    lengthFenceLow: Number(Math.max(0, fences.low).toFixed(1)),
    lengthFenceHigh: Number(fences.high.toFixed(1)),
  };
  const detected = detectSequenceType(parsed.records);
  const alerts = [];
  if (!parsed.records.length) alerts.push("No FASTA records were found. HMMForge needs protein sequences under '>' header lines.");
  if (detected === "DNA" || detected === "RNA") alerts.push(`These sequences look like ${detected}, not protein. Translate them first (ORFScout can do this) before building a protein family.`);
  if (!used.removeGaps && parsed.records.some((r) => /[-.]/.test(r.sequence))) alerts.push("Some sequences contain alignment gaps. Lengths include them and they stay in the cleaned FASTA; turn on \"Remove alignment gaps\" to strip them.");
  const warnings = parsed.warnings;
  const caveats = [
    "HMMForge prepares files; it does not replace biological judgment.",
    "Exact deduplication is not clustering.",
    "Alignment quality should be inspected before hmmbuild.",
    "HMM quality depends on input sequence quality and diversity.",
  ];
  const input = { ...meta, characters: text.length, records: parsed.records.length };
  const methods = generateMethods("HMMForge", used, summary);
  const shared = { toolName: "HMMForge", input, settings: used, summary, warnings: [...alerts, ...warnings], caveats };
  const fastaOf = (rows, withReasons) => () => exportFASTA(rows.map((c) => ({ header: `${c.safeId} original=${c.originalId}${withReasons ? ` reasons=${c.reasons.join(",")}` : ""}`, sequence: c.sequence })));
  return {
    parsed,
    classifications,
    kept,
    flagged,
    removed,
    duplicateRows,
    mappingRows,
    summary,
    warnings,
    caveats,
    alerts,
    commands,
    exports: lazyExports({
      ...(kept.length ? { cleanedFasta: fastaOf(kept, false) } : {}),
      ...(removed.length ? { removedFasta: fastaOf(removed, true) } : {}),
      ...(flagged.length ? { flaggedFasta: fastaOf(flagged, true) } : {}),
      mappingTsv: () => exportTSV(mappingRows, ["original_index", "original_id", "safe_id", "original_header", "decision", "reasons"]),
      duplicateTsv: () => exportTSV(duplicateRows, ["group_id", "original_id", "representative_id", "count"]),
      qcTsv: () => exportTSV(classifications, ["originalIndex", "originalId", "safeId", "length", "percentX", "percentGaps", "hasInternalStop", "hasTerminalStop", "lengthOutlierStatus", "decision"]),
      commands: () => `${commands}\n`,
      report: () => generateReport({ ...shared, methods }),
      json: () => JSON.stringify(reproducibilityJSON({ ...shared, classifications }), null, 2),
    }),
    methods,
  };
}

function classify(record, i, context) {
  const seq = record.sequence.toUpperCase();
  const percentX = seq.length ? ((seq.match(/X/g) || []).length / seq.length) * 100 : 0;
  const percentGaps = seq.length ? ((seq.match(/[-.]/g) || []).length / seq.length) * 100 : 0;
  const stops = [...seq.matchAll(/\*/g)].map((m) => m.index + 1);
  const hasTerminalStop = seq.endsWith("*");
  const hasInternalStop = stops.some((pos) => pos < seq.length);
  const safeId = `seq_${String(i + 1).padStart(4, "0")}_${simpleHash(record.id).slice(-4)}`;
  const reasons = [];
  const alphabet = validateAlphabet(seq, "Protein");
  if (!alphabet.valid) reasons.push(`invalid characters: ${alphabet.invalidCharacters.join("")}`);
  if (seq.length < context.minLength) reasons.push("below minimum length");
  if (seq.length > context.maxLength) reasons.push("above maximum length");
  if (percentX > context.maxX) reasons.push("high X content");
  if (percentGaps > context.maxGaps) reasons.push("high gap content");
  if (hasInternalStop) reasons.push("internal stop codon");
  const lengthOutlierStatus = seq.length < context.fences.low || seq.length > context.fences.high ? "iqr_outlier" : "typical";
  if (lengthOutlierStatus !== "typical") reasons.push("length outlier");
  let decision = reasons.length ? "flag" : "keep";
  if ((seq.length < context.minLength && context.removeBelowMin) || (seq.length > context.maxLength && context.removeAboveMax) || hasInternalStop) decision = "remove";
  const unknown = unknownMassResidues(seq);
  return { originalIndex: record.index, originalId: record.id, safeId, originalHeader: record.header, length: seq.length, percentX: Number(percentX.toFixed(2)), percentGaps: Number(percentGaps.toFixed(2)), hasInternalStop, hasTerminalStop, duplicateOf: "", lengthOutlierStatus, decision, reasons, sequence: seq, molecularWeight: estimateMolecularWeight(seq), molecularWeightNote: unknown.length ? `not computed: no defined mass for ${unknown.join("")}` : "", chargeIndex: estimateChargeIndex(seq), lowComplexityWindows: detectLowComplexityRegions(seq).length };
}
