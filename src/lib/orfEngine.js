import { parseFASTA } from "./fastaParser.js";
import { detectSequenceType, findORFs, sixFrameTranslation, validateAlphabet } from "./sequenceUtils.js";
import { exportFASTA, exportTSV } from "./exporters.js";
import { max, mean } from "./statsUtils.js";
import { generateMethods, generateReport, reproducibilityJSON } from "./reportGenerator.js";
import { assertNotFASTQ, assertReadableText } from "./inputCheck.js";
import { lazyExports } from "./lazy.js";

export const ORF_COLUMNS = ["orf_id", "record_id", "strand", "frame", "start", "end", "length_nt", "length_aa", "start_codon", "stop_codon", "partial_start", "partial_stop"];

export function runORFScout(text, settings = {}, meta = {}) {
  assertReadableText(text);
  assertNotFASTQ(text, "ORFScout");
  const mode = settings.mode || "start-stop";
  const minNt = Number(settings.minNt ?? 90);
  if (mode !== "translation" && !(String(settings.minNt ?? 90).trim() !== "" && Number.isInteger(minNt) && minNt >= 3)) {
    throw new Error("Minimum ORF length must be a whole number of at least 3 nt.");
  }
  const used = { ...settings, mode, minNt };
  const parsed = parseFASTA(text);
  const allOrfs = [];
  const invalid = [];
  const gapped = [];
  parsed.records.forEach((record, recordIndex) => {
    const check = validateAlphabet(record.sequence, /u/i.test(record.sequence) ? "RNA" : "DNA");
    if (!check.valid) invalid.push(`${record.id}: Invalid nucleotide characters: ${check.invalidCharacters.join("")}`);
    if (/[-.]/.test(record.sequence)) gapped.push(record.id);
    if (mode === "translation") return;
    const orfs = findORFs(record.sequence, {
      minNt,
      startCodons: settings.startCodons || ["ATG"],
      stopCodons: settings.stopCodons || ["TAA", "TAG", "TGA"],
      mode,
      strand: settings.strand || "both",
      includePartial: settings.includePartial,
      geneticCode: settings.geneticCode || "standard",
    });
    // A push loop: spreading a large array into push() overflows the stack.
    for (let i = 0; i < orfs.length; i += 1) allOrfs.push({ ...orfs[i], recordId: record.id, recordIndex, orfId: `${record.id}_orf_${i + 1}` });
  });
  const strands = settings.strand === "forward" ? ["+"] : settings.strand === "reverse" ? ["-"] : ["+", "-"];
  let translated;
  const translations = () => (translated ??= parsed.records.flatMap((record) => sixFrameTranslation(record.sequence, settings.geneticCode)
    .filter((frame) => strands.includes(frame.strand))
    .map((frame) => ({ id: `${record.id}_frame_${frame.frame}`, header: `${record.id} strand=${frame.strand} frame=${frame.frame}`, sequence: frame.protein }))));
  const detected = detectSequenceType(parsed.records);
  const alerts = [];
  if (!parsed.records.length) alerts.push("No FASTA records were found. ORFScout needs nucleotide sequences under '>' header lines.");
  if (detected === "Protein") alerts.push("These sequences look like protein. ORFScout needs nucleotide (DNA or RNA) sequences, so the results are not meaningful.");
  const lengths = allOrfs.map((o) => o.lengthNt);
  const summary = {
    inputSequences: parsed.records.length,
    totalLength: parsed.records.reduce((sum, r) => sum + r.sequence.length, 0),
    ...(mode === "translation" ? { framesTranslated: parsed.records.length * strands.length * 3 } : {
      orfsFound: allOrfs.length,
      minimumOrfNtUsed: minNt,
      longestOrf: max(lengths),
      meanOrfLength: mean(lengths),
      forwardOrfs: allOrfs.filter((o) => o.strand === "+").length,
      reverseOrfs: allOrfs.filter((o) => o.strand === "-").length,
    }),
  };
  const warnings = [...parsed.warnings, ...invalid];
  if (gapped.length) warnings.push(`${gapped.length} record(s) contain gap characters. Positions count them and codons containing them are translated as X.`);
  const caveats = mode === "translation" ? ["A six-frame translation is not gene annotation."] : [
    "ORF prediction is not gene annotation.",
    "Short ORFs can occur by chance.",
    "Functional annotation requires homology, domains, synteny, expression, or experimental evidence.",
  ];
  const tableRows = allOrfs.map((o) => ({ orf_id: o.orfId, record_id: o.recordId, strand: o.strand, frame: o.frame, start: o.start, end: o.end, length_nt: o.lengthNt, length_aa: o.lengthAa, start_codon: o.startCodon, stop_codon: o.stopCodon, partial_start: o.partialStart, partial_stop: o.partialStop }));
  const input = { ...meta, characters: text.length, records: parsed.records.length };
  const methods = generateMethods("ORFScout", used, summary);
  const header = (o) => `${o.orfId} record=${o.recordId} strand=${o.strand} start=${o.start} end=${o.end}`;
  const shared = { toolName: "ORFScout", input, settings: used, summary, warnings, caveats };
  return {
    parsed,
    mode,
    orfs: allOrfs,
    tableRows,
    get translations() { return translations(); },
    summary,
    warnings,
    caveats,
    alerts,
    exports: lazyExports({
      ...(mode === "translation" ? {} : {
        nucleotideFasta: () => exportFASTA(allOrfs.map((o) => ({ header: header(o), sequence: o.nucleotideSequence }))),
        proteinFasta: () => exportFASTA(allOrfs.map((o) => ({ header: header(o), sequence: o.proteinSequence }))),
        tableTsv: () => exportTSV(tableRows, ORF_COLUMNS),
      }),
      translationFasta: () => exportFASTA(translations()),
      report: () => generateReport({ ...shared, methods }),
      json: () => JSON.stringify(reproducibilityJSON({ ...shared, orfs: tableRows }), null, 2),
    }),
    methods,
  };
}
