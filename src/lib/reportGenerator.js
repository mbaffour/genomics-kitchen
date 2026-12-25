export const APP_VERSION = "0.3.1";

const yesNo = (value) => (value ? "on" : "off");
// Reverse-complement matching is applied to nucleotides only, and not in every mode.
const strands = (s, type, applies = true) => (!s.reverseComplement ? "off" : applies && ["DNA", "RNA"].includes(type) ? "on" : "not applied to this comparison");
// IDs are matched as written; the sequence options play no part.
const EXACT_IDS = "IDs compared exactly, case included";
const normalisation = (s, reverse) => `case-sensitive ${yesNo(s.caseSensitive)}, whitespace removal ${yesNo(s.removeWhitespace ?? true)}, gap removal ${yesNo(s.removeGaps)}, reverse-complement matching ${reverse}`;

// Methods text written from the settings the run actually used.
export function generateMethods(toolName, s = {}, summary = {}) {
  const start = `${toolName} in Genomics Kitchen v${APP_VERSION}`;
  if (toolName === "SeqSieve") {
    const by = { sequence: "exact sequence content", id: "parsed sequence ID", record: "exact ID plus sequence (the header description is ignored)" }[s.dedupeMode || "sequence"];
    const rule = { first: "first occurrence", longest_sequence: "longest sequence", longest_header: "longest header", highest_mean_quality: "highest mean quality", rename: "first occurrence, renamed" }[s.representativeRule || "first"];
    const how = s.dedupeMode === "id" ? EXACT_IDS : normalisation(s, strands(s, summary.sequenceType, (s.dedupeMode || "sequence") === "sequence"));
    return `${start} collapsed exact duplicates by ${by} (${how}; representative: ${rule}). ${summary.inputRecords} input records gave ${summary.uniqueRepresentatives} representatives. Similar but non-identical sequences were not clustered.`;
  }
  if (toolName === "ReadLens") {
    return `${start} summarised ${summary.records} ${summary.format} records (${summary.sequenceType}). GC and N percentages are pooled over all bases (GC over A, C, G, T/U; N over all non-gap characters); read quality is the arithmetic mean Phred+33 score of each read; low-quality reads are those with a mean below Q${s.lowQualityThreshold ?? 20}. Duplicates were exact matches (case-sensitive ${yesNo(s.caseSensitive)}, reverse-complement matching ${strands(s, summary.sequenceType)}).`;
  }
  if (toolName === "SeqCompare") {
    const by = { sequence: "exact normalized sequence", id: "parsed ID", record: "exact ID plus normalized sequence" }[s.compareBy || "sequence"];
    const how = s.compareBy === "id" ? EXACT_IDS : normalisation(s, strands(s, summary.sequenceType, (s.compareBy || "sequence") === "sequence"));
    return `${start} compared ${summary.files} FASTA files by ${by} (${how}). Core keys were present in every file, accessory keys in at least two but not all, and file-specific keys in one. Exact overlap is not evidence of homology.`;
  }
  if (toolName === "ORFScout") {
    if (s.mode === "translation") return `${start} produced six-frame translations (NCBI translation table ${s.geneticCode === "bacterial" ? 11 : 1}). No ORFs were called.`;
    const starts = s.mode === "stop-stop" ? "" : ` with start codons ${(s.startCodons || ["ATG"]).join(", ")}`;
    const initiator = s.mode === "stop-stop" ? "" : " The initiator codon was translated as M.";
    return `${start} reported ${s.mode === "stop-stop" ? "stop-to-stop" : "start-to-stop"} open reading frames${starts}, stop codons ${(s.stopCodons || ["TAA", "TAG", "TGA"]).join(", ")}, NCBI translation table ${s.geneticCode === "bacterial" ? 11 : 1}, a minimum length of ${s.minNt} nt (stop codon included), ${s.strand === "forward" ? "forward strand only" : s.strand === "reverse" ? "reverse strand only" : "both strands"}, partial ORFs ${s.includePartial ? "included" : "excluded"}.${initiator} Coordinates are 1-based and inclusive. These are candidate ORFs, not gene annotations.`;
  }
  if (toolName === "HMMForge") {
    const dedupe = s.dedupe === false ? "without deduplication" : "after collapsing exact duplicate sequences";
    return `${start} prepared ${summary.inputProteins} protein records ${dedupe}. Length outliers were those outside Q1 - 1.5 IQR to Q3 + 1.5 IQR (fences at least 5% of the median from the median; here ${summary.lengthFenceLow} to ${summary.lengthFenceHigh} aa). Records with more than ${s.maxX} percent X or ${s.maxGaps} percent gaps were flagged; records with internal stops were removed; length limits were ${s.minLength} to ${s.maxLength} aa. MAFFT and HMMER were not run in the browser.`;
  }
  return `${start} was used.`;
}

export function generateReport({ toolName, input = {}, settings = {}, summary = {}, warnings = [], caveats = [], methods = "" }) {
  const list = (items) => (items.length ? items.map((w) => `- ${w}`).join("\n") : "None reported.");
  return [
    "Genomics Kitchen",
    `Tool: ${toolName}`,
    `Version: ${APP_VERSION}`,
    `Date/time: ${new Date().toISOString()}`,
    "",
    "Input metadata",
    JSON.stringify(input, null, 2),
    "",
    "Settings",
    JSON.stringify(settings, null, 2),
    "",
    "Results summary",
    JSON.stringify(summary, null, 2),
    "",
    "Warnings",
    list(warnings),
    "",
    "Scientific caveats",
    list(caveats),
    "",
    "Methods-ready paragraph",
    methods || generateMethods(toolName, settings, summary),
    "",
  ].join("\n");
}

export function reproducibilityJSON(payload) {
  return { app: "Genomics Kitchen", version: APP_VERSION, generatedAt: new Date().toISOString(), ...payload };
}
