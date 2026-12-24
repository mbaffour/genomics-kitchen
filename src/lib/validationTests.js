import { parseFASTA } from "./fastaParser.js";
import { parseFASTQ } from "./fastqParser.js";
import { aminoAcidComposition, calculateLengthStats, detectLowComplexityRegions, detectSequenceType, estimateMolecularWeight, PROTEIN_ALPHABET, reverseComplement, translateDNA, findORFs, validateAlphabet } from "./sequenceUtils.js";
import { histogram, min as statsMin, max as statsMax } from "./statsUtils.js";
import { runDedupe } from "./dedupeEngine.js";
import { runQC } from "./qcEngine.js";
import { compareFastaTexts } from "./compareEngine.js";
import { lengthFences, runHMMForge } from "./hmmPrepEngine.js";
import { runORFScout } from "./orfEngine.js";
import { exportFASTA, exportTSV } from "./exporters.js";
import { demoData } from "./demoData.js";
import { groupWarnings } from "./warnings.js";
import { sameSettings } from "./settings.js";
import { lazyExports, readExport } from "./lazy.js";
import { histogramFigure, keyFigure, legendText, orfFigure, orfSeries, orfTracks } from "./figures.js";

export function runValidationTests() {
  const tests = [];
  add(tests, "FASTA parser multiline", "2 records", parseFASTA(">a\nAC\nGT\n>b\nTT").records.length, 2);
  add(tests, "FASTQ parser mean Q", "Q40", Math.round(parseFASTQ("@r\nAC\n+\nII").records[0].meanQuality), 40);
  add(tests, "Reverse complement", "Nucleotide ambiguity preserved", reverseComplement("ATGCRY", "DNA"), "RYGCAT");
  add(tests, "Reverse complement preserves case", "acgt stays lowercase", reverseComplement("acgt", "DNA"), "acgt");
  add(tests, "Reverse complement preserves unmapped chars", "X is kept, not turned into N", reverseComplement("ATGCX", "DNA"), "XGCAT");
  add(tests, "Translation", "ATG TAA -> M*", translateDNA("ATGTAA"), "M*");
  add(tests, "ORF coordinate", "Find one ORF", findORFs("CCCATGAAATAA", { minNt: 9 }).length, 1);

  // Peptide molecular weight must be Sum(free residue masses) - (n-1)
  // waters, i.e. exactly one water lighter than the free amino acids summed
  // (not two waters lighter, the previous bug, or zero waters lighter).
  add(tests, "Peptide MW (Gly-Gly known answer)", "132.12 Da", round2(estimateMolecularWeight("GG")), 132.12);
  add(tests, "Peptide MW (Gly-Gly-Gly)", "189.17 Da", round2(estimateMolecularWeight("GGG")), 189.17);
  add(tests, "Peptide MW (Ala-Gly)", "146.14 Da", round2(estimateMolecularWeight("AG")), 146.14);
  add(tests, "Peptide MW (single residue = free amino acid)", "75.07 Da", round2(estimateMolecularWeight("G")), 75.07);

  // Math.min(...values)/Math.max(...values) crashes with RangeError once
  // `values` is large enough to blow the engine's argument-count limit
  // (roughly 100k+) — well past the ~125k reads ReadLens FASTQ QC can hit on
  // a normal-sized read file. Exercise statsUtils directly and via
  // calculateLengthStats with 200,000 elements.
  const bigArray = new Array(200000).fill(0).map((_, i) => i % 1000);
  let bigArrayOk = true;
  try {
    const s = calculateLengthStats(bigArray);
    bigArrayOk = s.min === 0 && s.max === 999 && statsMin(bigArray) === 0 && statsMax(bigArray) === 999;
  } catch (err) {
    bigArrayOk = false;
  }
  add(tests, "Large-array min/max does not crash", "200,000-element array handled without RangeError", bigArrayOk, true);

  // Selecting the bacterial/archaeal/plastid code should actually change
  // which ORFs are found (it adds GTG/TTG as start codons), not silently
  // reproduce the standard-code result.
  const geneticCodeSeq = "CCCGTGAAACCCTAACCC"; // GTG...TAA ORF, no ATG present
  const standardOrfs = runORFScout(`>x\n${geneticCodeSeq}`, { geneticCode: "standard", startCodons: ["ATG"], minNt: 9, strand: "forward" }).orfs.length;
  const bacterialOrfs = runORFScout(`>x\n${geneticCodeSeq}`, { geneticCode: "bacterial", startCodons: ["ATG", "GTG", "TTG"], minNt: 9, strand: "forward" }).orfs.length;
  add(tests, "Bacterial genetic code changes ORF calls", "0 ATG-only ORFs, 1 with GTG start allowed", `${standardOrfs},${bacterialOrfs}`, "0,1");

  // Protein alphabet should accept J/U/O (matching SeqSieve's alphabet).
  add(tests, "Protein alphabet accepts J/U/O", "JUO valid", validateAlphabet("MJUOK", "Protein").valid, true);
  add(tests, "PROTEIN_ALPHABET regex accepts J/U/O", "true", PROTEIN_ALPHABET.test("JUO"), true);

  const sift = runDedupe(demoData.proteinDuplicates, { format: "FASTA", sequenceType: "Protein", dedupeMode: "sequence" });
  add(tests, "SeqSieve dedupe", "3 input -> 2 unique", sift.summary.uniqueRepresentatives, 2);
  const qc = runQC(demoData.readsFastq, { format: "FASTQ" });
  add(tests, "ReadLens QC", "3 reads", qc.summary.records, 3);
  const comp = compareFastaTexts([{ name: "A", text: demoData.compareA }, { name: "B", text: demoData.compareB }, { name: "C", text: demoData.compareC }], { compareBy: "sequence" });
  add(tests, "SeqCompare core", "2 core keys", comp.core.length, 2);
  const hmm = runHMMForge(demoData.messyProteinFamily, { dedupe: true, minLength: 10, removeBelowMin: true });
  add(tests, "HMMForge filtering", "short sequence removed", hmm.removed.length >= 1, true);
  add(tests, "Export TSV", "Header plus row, final newline", exportTSV([{ a: 1 }], ["a"]), "a\n1\n");
  addParserTests(tests);
  addScaleAndCompareTests(tests);
  addOrfTests(tests);
  addMetricTests(tests);
  addFigureTests(tests);
  addEmptyExportTest(tests);
  addRoundTwoTests(tests);
  const repeated = groupWarnings(Array.from({ length: 39 }, (_, i) => `x: Duplicate ID also seen at record ${i + 1}`).concat("y: Empty sequence."));
  add(tests, "Repeated warnings are grouped", "2 lines, count shown", `${repeated.length},${repeated[0].includes("39 times")},${repeated[1]}`, "2,true,y: Empty sequence.");
  // Nothing to take a percentage of is n/a, not 0%.
  const gcOf = (text) => { const s = runQC(text, { sequenceType: "DNA" }).summary; return `${s.gcPercent},${s.meanPerRecordGcPercent},${s.nPercent}`; };
  add(tests, "GC of an all-N input is n/a", "GC null, null; N 100", gcOf(">a\nNNNNNN\n>b\nNN\n"), "null,null,100");
  add(tests, "GC and N of an input without bases are n/a", "all null", gcOf(">a\n\n"), "null,null,null");
  add(tests, "A real GC of 0% is still 0", "0, 0, 0", gcOf(">a\nAATT\n"), "0,0,0");
  const blankQ = runQC("@r\nAC\n+\n55\n", { lowQualityThreshold: "" });
  add(tests, "Blank Q threshold: methods name the value used", "Q20", `${blankQ.methods.match(/a mean below (Q\d*)/)[1]},${blankQ.summary.lowQualityReads}`, "Q20,0");
  const base2 = { minNt: 90, startCodons: ["ATG"], caseSensitive: false, renamePrefix: "rep_" };
  const same = (patch, from = base2) => sameSettings(from, { ...from, ...patch }, base2);
  const codons = { ...base2, startCodons: ["ATG", "GTG", "TTG"] };
  add(tests, "A setting typed or ticked back is not a change", "same, same", `${same({ minNt: "90" })},${same({ startCodons: ["GTG", "TTG", "ATG"] }, codons)}`, "true,true");
  add(tests, "A changed or blanked setting is a change", "all differ", [same({ minNt: "99" }), same({ minNt: "" }), same({ minNt: 0 }, { ...base2, minNt: "" }), same({ caseSensitive: true }), same({ startCodons: ["GTG"] }), same({ renamePrefix: "rep" })].join(), "false,false,false,false,false,false");
  const tally = (text) => { const p = parseFASTQ(`${text}@ok\nAC\n+\nII\n`); return `${p.excluded},${p.records.length}`; };
  add(tests, "A header alone after a short quality is its own broken record", "2 excluded", tally("@a\nACGTACGTAC\n+\nIIIII\n@b\n"), "2,1");
  add(tests, "A header with a space is not taken for a missing quality", "2 excluded", tally("@a\nACGTACGTAC\n+\n@b 1:N:0:ACGT\n"), "2,1");
  add(tests, "A short quality starting with @ is not a record of its own", "2 excluded", tally("@a\nACGTACGTAC\n+\n@IIII\n@b\nACGT\n+\nII\n"), "2,1");
  add(tests, "A blank line before a quality starting with @ adds no record", "1 excluded", tally("@a\nACGT\n+\n\n@III\n"), "1,1");
  add(tests, "A quality starting with @ after a missing + line is not a record", "1 excluded", tally("@a\nACGT\n@III\n"), "1,1");
  // Methods text says whether reverse-complement matching was really applied.
  const rc = (methods) => /reverse-complement matching ([^,);]*)/.exec(methods)?.[1] ?? "not mentioned";
  const strands = ">a\nAAAC\n>a\nGTTT\n";
  const sieve = (more) => { const r = runDedupe(strands, { sequenceType: "DNA", reverseComplement: true, ...more }); return `${r.summary.uniqueRepresentatives} ${rc(r.methods)}`; };
  add(tests, "SeqSieve methods: reverse-complement only where it is applied", "by mode and type", [sieve({ dedupeMode: "sequence" }), sieve({ dedupeMode: "record" }), sieve({ sequenceType: "Protein" })].join("; "), "1 on; 2 not applied to this comparison; 2 not applied to this comparison");
  const compare = (more) => { const r = compareFastaTexts([{ name: "a.fa", text: ">a\nAAAC\n" }, { name: "b.fa", text: ">a\nGTTT\n" }], { sequenceType: "Auto", reverseComplement: true, ...more }); return `${r.summary.coreKeys} ${rc(r.methods)}`; };
  add(tests, "SeqCompare methods: reverse-complement only where it is applied", "by mode and type", [compare({ compareBy: "sequence" }), compare({ compareBy: "record" }), compare({ compareBy: "sequence", sequenceType: "Protein" })].join("; "), "1 on; 0 not applied to this comparison; 0 not applied to this comparison");
  // Reversing the joined "ID|sequence" string made one key of AAAC|TTT and AAA|GTTT, and of IDs differing only in T and U.
  const [plain, both] = [false, true].map((reverseComplement) => compareFastaTexts([{ name: "a.fa", text: ">AAAC\nTTT\n>iso_t\nAAACCG\n" }, { name: "b.fa", text: ">AAA\nGTTT\n>iso_u\nAAACCG\n" }], { sequenceType: "DNA", compareBy: "record", reverseComplement }));
  add(tests, "SeqCompare ID + sequence: reverse-complement leaves keys as written", "0 core off and on, same table", `${plain.summary.coreKeys},${both.summary.coreKeys},${plain.exports.presenceTsv === both.exports.presenceTsv}`, "0,0,true");
  add(tests, "ReadLens methods: no reverse-complement matching for protein", "not applied", rc(runQC(strands, { sequenceType: "Protein", reverseComplement: true }).methods), "not applied to this comparison");
  const byId = runDedupe(">a\nAC\n>A\nAC\n", { dedupeMode: "id" });
  add(tests, "SeqSieve methods: IDs are compared case included", "2 kept, stated", `${byId.summary.uniqueRepresentatives},${byId.methods.includes("by parsed sequence ID (IDs compared exactly, case included; representative: first occurrence)")}`, "2,true");
  const idCompare = compareFastaTexts([{ name: "a.fa", text: ">a\nAC\n" }, { name: "b.fa", text: ">A\nAC\n" }], { compareBy: "id" });
  add(tests, "SeqCompare methods: IDs are compared case included", "0 core, stated", `${idCompare.summary.coreKeys},${idCompare.methods.includes("by parsed ID (IDs compared exactly, case included)")}`, "0,true");
  const colons = groupWarnings(["x: Invalid nucleotide characters: -", "y: Invalid nucleotide characters: -"]);
  add(tests, "A colon inside a warning message is not read as a name", "one line", colons.join(" | "), "Invalid nucleotide characters: - (2 times; first: x, y)");
  // SeqCompare warnings are "file: record: message"; the file is part of the record's name, not of the message.
  const blanks = (prefix) => Array.from({ length: 40 }, (_, i) => `>${prefix}${i}\n`).join("");
  const two = groupWarnings(compareFastaTexts([{ name: "a.fa", text: blanks("s") }, { name: "b.fa", text: blanks("t") }], {}).warnings);
  add(tests, "Grouped SeqCompare warnings name file and record", "one line, 80 times", two.join(" | "), "Empty sequence. (80 times; first: a: s0, a: s1, a: s2)");
  const lettered = groupWarnings(compareFastaTexts([{ name: "a.fa", text: ">s_a\n>s_b\n" }, { name: "b.fa", text: ">x\nAC\n" }], {}).warnings);
  add(tests, "Records whose IDs differ by letters are grouped", "one line", lettered.join(" | "), "Empty sequence. (2 times; first: a: s_a, a: s_b)");
  const single = groupWarnings(compareFastaTexts([{ name: "a.fa", text: ">M00:1:000-A:1101\n" }, { name: "b.fa", text: "junk\n>x\nAC\n" }], {}).warnings);
  add(tests, "Single SeqCompare warnings keep their file and record", "2 lines, unchanged", single.join(" | "), "a: M00:1:000-A:1101: Empty sequence. | b: Ignored text before first FASTA header at line 1.");
  return tests;
}

function addParserTests(tests) {
  const fq = (text) => parseFASTQ(text);
  const q40 = "@r1\nACGT\n+\nIIII\n@r2\nACGT\n+\nIIII\n@r3\nACGT\n+\nIIII\n";
  const shape = (p) => `${p.records.length} reads, mean Q ${p.records.reduce((s, r) => s + r.meanQuality, 0) / p.records.length}, ${p.excluded} excluded`;
  add(tests, "FASTQ trailing blank lines", "3 reads, mean Q 40", shape(fq(`${q40}\n\n`)), "3 reads, mean Q 40, 0 excluded");
  add(tests, "FASTQ blank line between records", "3 reads, mean Q 40", shape(fq(q40.replace("@r2", "\n@r2"))), "3 reads, mean Q 40, 0 excluded");
  add(tests, "FASTQ CR-only line ends", "3 reads", shape(fq(q40.replace(/\n/g, "\r"))), "3 reads, mean Q 40, 0 excluded");
  const zero = fq("@a\n\n+\n\n@b\nAC\n+\nII\n");
  add(tests, "FASTQ zero-length read", "2 records, empty read has no quality", `${zero.records.length},${zero.records[0].meanQuality},${zero.excluded}`, "2,null,0");
  const atQual = fq("@a\nACGTA\n+\n@IIII\n@b\nAC\n+\n@I\n");
  add(tests, "FASTQ quality lines starting with @", "2 records", `${atQual.records.length},${atQual.excluded}`, "2,0");
  const broken = fq("@a\nACGT\n+\nII\n@b\nAC\n+\nII\n@c\nACGT\n+\n");
  add(tests, "FASTQ broken and truncated records are excluded", "only b kept", `${broken.records.map((r) => r.id).join()};${broken.excluded}`, "b;2");
  const wrapped = fq("@a\nAC\nGT\n+\nII\nII\n");
  add(tests, "FASTQ wrapped records are refused with a reason", "0 records, message", `${wrapped.records.length},${/wrapped/.test(wrapped.warnings.join(" "))}`, "0,true");
  add(tests, "FASTA digits and spaces", "acgtacgtggcc", parseFASTA(">a\n1 acgt acgt\n11 ggcc\n").records[0].sequence, "acgtacgtggcc");
  add(tests, "FASTA CR-only line ends", "a:ACGT,b:GG", parseFASTA(">a\rACGT\r>b\rGG\r").records.map((r) => `${r.id}:${r.sequence}`).join(), "a:ACGT,b:GG");
  add(tests, "Gzip input is named", "gzip message", thrownMessage(() => parseFASTA("\u001f\ufffd\u0008")).includes("gzip"), true);
  const two = exportFASTA([{ id: "a", sequence: "ACGT" }, { id: "b", sequence: "GG" }]);
  add(tests, "Concatenated FASTA exports keep every record", "4 records", parseFASTA(two + two).records.length, 4);
}

function addScaleAndCompareTests(tests) {
  // Short unique sequences: 200,000 groups is past the old argument-count limit.
  const base = "ACGT";
  let many = "";
  for (let i = 0; i < 200000; i += 1) {
    let n = i;
    let seq = "";
    for (let k = 0; k < 10; k += 1) { seq += base[n & 3]; n >>= 2; }
    many += `>r${i}\n${seq}\n`;
  }
  let observed = "";
  try {
    const s = runDedupe(many, { sequenceType: "DNA" }).summary;
    observed = `${s.uniqueRepresentatives},${s.largestDuplicateGroup}`;
  } catch (error) { observed = error.message; }
  add(tests, "SeqSieve 200,000 unique records", "200000 groups, largest 1", observed, "200000,1");

  // These two different 30-mers have the same 32-bit FNV-1a hash.
  const collide = compareFastaTexts([
    { name: "one.fasta", text: ">a\nCAGAAAAAGCCGGAGAGTTGAATACATTAT\n" },
    { name: "two.fasta", text: ">b\nTAAACTTTCACTATCCTCGACCTTGACTAC\n" },
  ], {});
  const pair = collide.pairwise[0];
  add(tests, "SeqCompare hash collision is not overlap", "0 shared, Jaccard 0, 2 key ids", `${pair.sharedKeys},${pair.jaccard},${new Set(collide.globalKeys.map((g) => g.globalKeyId)).size}`, "0,0,2");

  const same = compareFastaTexts([{ name: "proteins.faa", text: ">a\nMKT\n" }, { name: "proteins.faa", text: ">b\nMKV\n" }], {});
  const table = same.exports.presenceTsv.trim().split("\n").map((line) => line.split("\t"));
  add(tests, "SeqCompare same-named files keep two columns", "proteins and proteins (2), a in the first", `${table[0].slice(5, 7).join("|")};${table[1].slice(5, 7).join("")};${same.warnings.some((w) => w.includes("proteins (2)"))}`, "proteins|proteins (2);10;true");
}

function addOrfTests(tests) {
  const forward = (seq, extra = {}) => findORFs(seq, { minNt: 9, strand: "forward", ...extra });
  const show = (orfs) => orfs.map((o) => `${o.start}-${o.end} ${o.proteinSequence} ${o.startCodon}/${o.stopCodon} ${o.partialStart ? "5p" : ""}${o.partialStop ? "3p" : ""}`.trim()).join("; ");
  const frame1 = (seq, extra) => forward(seq, extra).filter((o) => o.frame === 1);
  const one = forward("ATGAAACCCTAA")[0];
  add(tests, "ORF length_aa excludes the stop codon", "3 aa for MKP", `${one.lengthAa},${one.proteinSequence}`, "3,MKP");
  add(tests, "GTG start is translated as M", "MKP", forward("GTGAAACCCTAA", { startCodons: ["GTG"] })[0].proteinSequence, "MKP");
  add(tests, "Stop-to-stop translation stays literal", "VKP", forward("TAAGTGAAACCCTAA", { mode: "stop-stop" }).map((o) => o.proteinSequence).join(), "VKP");
  add(tests, "3' partial keeps its start and whole codons", "1-12, no stop", show(frame1("ATGAAACCCGGGTA", { includePartial: true })), "1-12 MKPG ATG/ 3p");
  add(tests, "3' partial stop codon is read in frame", "no out-of-frame TAA", show(frame1("ATGAAACCCGGGCTAA", { includePartial: true })), "1-15 MKPGL ATG/ 3p");
  add(tests, "5'-open ORF is reported when partials are on", "1-21, partial start", show(frame1("GCTGCTAAACCCGGGTTTTAACC", { includePartial: true })), "1-21 AAKPGF /TAA 5p");
  add(tests, "5'-open ORF is left out when partials are off", "none", show(forward("GCTGCTAAACCCGGGTTTTAACC")), "");
  add(tests, "Stop-to-stop edge intervals follow the partial switch", "off: none; on: marked", `${show(forward("GCTGCTAAACCCTAA", { mode: "stop-stop" }))}|${show(frame1("GCTGCTAAACCCTAA", { mode: "stop-stop", includePartial: true }))}`, "|1-15 AAKP /TAA 5p");
  add(tests, "Gaps do not shift ORF coordinates", "11-22", forward("AC--GT--CCATGAAACCCTAACC").map((o) => `${o.start}-${o.end}`).join(), "11-22");
  const rev = findORFs("GGTTAGGGTTTCATGG", { minNt: 9, strand: "reverse" })[0];
  add(tests, "Reverse-strand coordinates", "3-14 MKP", `${rev.start}-${rev.end} ${rev.proteinSequence}`, "3-14 MKP");
  add(tests, "Six-frame translation only finds no ORFs", "0 ORF rows, 6 frames", (() => { const r = runORFScout(">x\nCCCATGAAACCCTAACCC", { mode: "translation", minNt: 9 }); return `${r.orfs.length},${r.translations.length}`; })(), "0,6");
  add(tests, "Minimum ORF length 0 or blank is refused", "both say why", ["0", ""].map((minNt) => thrownMessage(() => runORFScout(">x\nATGAAATAA", { minNt })).includes("at least 3")).join(), "true,true");
  const rna = runORFScout(">x\nAUGAAACCCUAA", { minNt: 9, strand: "forward" });
  add(tests, "RNA is accepted by ORFScout", "one ORF, no warning", `${rna.orfs.length},${rna.warnings.length}`, "1,0");
  let large = "";
  try { large = String(runORFScout(`>g\n${"ATGAAATAA".repeat(200000)}`, { minNt: 9, strand: "forward" }).orfs.length); } catch (error) { large = error.message; }
  add(tests, "ORFScout 200,000 ORFs in one record", "200000", large, "200000");
  add(tests, "Empty record is warned once", "1", runORFScout(">x\n", {}).warnings.length, 1);
}

function addMetricTests(tests) {
  // 100,000 nt at 80% GC and three 200-nt AT records: pooled 79.52%, not 20%.
  const mixed = `>big\n${"GCGCA".repeat(20000)}\n>a\n${"AT".repeat(100)}\n>b\n${"TA".repeat(100)}\n>c\n${"AT".repeat(100)}\n`;
  const qc = runQC(mixed, { format: "FASTA" }).summary;
  add(tests, "ReadLens GC is pooled over bases", "79.52 pooled, 20 per-record mean", `${qc.gcPercent.toFixed(2)},${qc.meanPerRecordGcPercent}`, "79.52,20");
  const flagged = runQC(">a\nACGTNNNNNN\n>b\nACGTJJ1!ACGTACGT\n", { format: "FASTA", sequenceType: "DNA", minLength: 12, nThreshold: 50 });
  add(tests, "ReadLens length and N limits are applied", "1 short, 1 high-N", `${flagged.warnings.filter((w) => /shorter than|more than 50% N/.test(w)).length},${flagged.recordMetrics[0].warnings}`, "2,shorter than 12; N above 50%");
  add(tests, "ReadLens reports invalid characters", "1 record, table export", `${flagged.summary.invalidCharacterRecords},${flagged.exports.invalidTsv.includes("J!")},${flagged.warnings.some((w) => w.includes("invalid character"))}`, "1,true,true");
  const pair = ">a\nAAAC\n>b\nGTTT\n";
  add(tests, "ReadLens reverse-complement duplicates", "0 without, 1 with", [false, true].map((reverseComplement) => runQC(pair, { format: "FASTA", sequenceType: "DNA", reverseComplement }).summary.duplicateSequenceGroups).join(), "0,1");
  const old = runQC("@r\nACGT\n+\nhhhh\n", {});
  add(tests, "Phred+64 is warned, not converted", "warning, mean Q 71", `${old.warnings.some((w) => w.includes("Phred+64"))},${old.summary.meanReadQuality}`, "true,71");

  const lengths150 = runQC(Array.from({ length: 100 }, (_, i) => `>r${i}\n${"A".repeat(150)}`).join("\n"), {}).charts.lengthHistogram;
  add(tests, "Equal lengths give one bin", "150-150: 100", lengths150.map((b) => `${b.start}-${b.end}: ${b.count}`).join(), "150-150: 100");
  const spread = histogram(Array.from({ length: 21 }, (_, i) => 100 + i), 12, { integer: true });
  add(tests, "Length bins are whole numbers", "11 bins of width 2", `${spread.length},${spread.every((b) => Number.isInteger(b.start) && b.end === b.start + 1)},${spread[0].count}`, "11,true,2");

  add(tests, "One stray X stays DNA", "DNA", detectSequenceType([{ sequence: `${"ACGT".repeat(1250)}X` }]), "DNA");
  add(tests, "Short peptide with DNA-like letters", "Protein", detectSequenceType([{ sequence: "MKRSTVDGHNAY" }]), "Protein");
  add(tests, "RNA detected", "RNA", detectSequenceType([{ sequence: "AUGGCUAAAUAG" }]), "RNA");

  add(tests, "Unknown residues give no mass", "GXG null, GUG known", `${estimateMolecularWeight("GXG")},${round2(estimateMolecularWeight("GUG"))}`, "null,282.15");

  // Tukey fences: Q1 = 120, Q3 = 180 here, so 30..270.
  const fences = lengthFences([100, 110, 120, 130, 150, 170, 180, 190, 200]);
  add(tests, "Length fences are Q1/Q3 -/+ 1.5 IQR", "30 to 270", `${fences.low},${fences.high}`, "30,270");
  const family = [300, 300, 300, 300, 300, 299, 301, 302, 200].map((n, i) => `>p${i}\n${"MKVLAWYHQE".repeat(31).slice(0, n)}`).join("\n");
  add(tests, "Near-equal lengths are not outliers", "only the 200-aa record", runHMMForge(family, { dedupe: false }).classifications.filter((c) => c.lengthOutlierStatus !== "typical").map((c) => c.originalId).join(), "p8");
  add(tests, "Maximum percent X of 0 means 0", "flag", runHMMForge(">a\nMKXAAAAAAAAAAAAAAAAA\n", { maxX: 0 }).classifications[0].decision, "flag");
  add(tests, "DNA given to HMMForge is called out", "alert", runHMMForge(`>a\n${"ACGT".repeat(75)}\n`, {}).alerts.some((a) => a.includes("look like DNA")), true);

  let x = 7;
  const next = () => (x = (x * 48271) % 2147483647);
  let same = true;
  for (let t = 0; t < 300; t += 1) {
    const protein = Array.from({ length: next() % 80 }, () => (next() % 4 === 0 ? "AKQ"[next() % 3] : "Q")).join("");
    const naive = [];
    for (let i = 0; i + 12 <= protein.length; i += 1) {
      const top = Math.max(...Object.values(aminoAcidComposition(protein.slice(i, i + 12))));
      if (top >= 9) naive.push({ start: i + 1, end: i + 12, residueFraction: top / 12 });
    }
    if (JSON.stringify(naive) !== JSON.stringify(detectLowComplexityRegions(protein))) same = false;
  }
  add(tests, "Low-complexity windows match the direct count", "identical on 300 proteins", same, true);
}

function addFigureTests(tests) {
  const bins = histogram([100, 101, 150, 150], 12, { integer: true });
  const draw = (series, showKey) => histogramFigure({ bins, title: "Lengths", xLabel: "bp", series, integer: true, showKey }).svg;
  const keyOf = (markup) => markup.match(/<g class="legend-key"[^>]*>(.*?)<\/g>/)?.[1] ?? "";
  for (const [name, color, word] of [["reads.fastq", "#21908C", "teal"], ["WT <rep 2> & co", "#D55E00", "vermillion"]]) {
    const series = [{ name, color, shape: "bar" }];
    const embedded = keyOf(draw(series, true));
    const standalone = keyOf(keyFigure(series).svg);
    const barsFollow = draw(series, false).includes(`class="bar"`) && draw(series, false).includes(`fill="${color}"`);
    add(tests, `Legend key follows ${word}`, "bars, standalone key, placed key and text agree", `${barsFollow},${embedded !== "" && embedded === standalone},${standalone.includes(color)},${legendText(series)}`, `true,true,true,${name} (${word}, bars).`);
  }
  const hostile = draw([{ name: '<img src=x onerror="a()">', color: "#21908C", shape: "bar" }], true);
  add(tests, "File names are escaped in figures", "no live markup", !hostile.includes("<img") && hostile.includes("&lt;img"), true);
  add(tests, "Key is off the figure until asked", "no key group", keyOf(draw([{ name: "x", color: "#21908C", shape: "bar" }], false)), "");
  const markup = draw([{ name: "x", color: "#21908C", shape: "bar" }], false);
  add(tests, "Exported figure is readable on white", "white ground, dark title, anchored labels", `${markup.includes('fill="#ffffff"')},${/fill="#111827"[^>]*>Lengths</.test(markup)},${[...markup.matchAll(/<text[^>]*>/g)].every((m) => m[0].includes("text-anchor="))}`, "true,true,true");

  const run = runORFScout(`>c1\nATGAAACCCGGGTAA\n>c2\nCCCATGAAACCCGGG`, { minNt: 9, includePartial: true });
  const data = orfTracks(run.parsed.records, run.orfs);
  const series = orfSeries(data.tracks);
  const orfSvg = orfFigure({ ...data, series, showKey: true }).svg;
  add(tests, "ORF map draws one track per record with its key", "2 records, every ORF, partial in the key", `${data.tracks.length},${(orfSvg.match(/class="orf"/g) || []).length === run.orfs.length},${series.length},${keyOf(orfSvg) === keyOf(keyFigure(series).svg)}`, "2,true,3,true");
}

function addEmptyExportTest(tests) {
  const none = compareFastaTexts([{ name: "a.fasta", text: ">a\nACGT\n" }, { name: "b.fasta", text: ">b\nACGT\n" }], {});
  add(tests, "No empty exports are offered", "core only", ["coreFasta", "accessoryFasta", "fileSpecificFasta"].map((k) => k in none.exports).join(), "true,false,false");
}

function addRoundTwoTests(tests) {
  const count = (text) => { const p = parseFASTQ(text); return `${p.records.length} kept, ${p.excluded} excluded`; };
  const short = (id) => `@${id}\nACGT\n+\nII\n`;
  const good = "@ok\nAC\n+\nII\n";
  add(tests, "Adjacent broken FASTQ records are each counted", "1 kept, 50 excluded", count(Array.from({ length: 50 }, (_, i) => short(`r${i}`)).join("") + good), "1 kept, 50 excluded");
  add(tests, "Adjacent truncated and wrapped records are each counted", "1 kept, 4 excluded", count(`@a\nACGT\n+\n@b\nACGT\n@c\nAC\nGT\n+\n@I\nII\n@d\nACGT\n+\n${good}`), "1 kept, 4 excluded");

  let calls = 0;
  const failing = lazyExports({ json: () => { calls += 1; throw new RangeError("Invalid string length"); } });
  const quiet = console.error;
  console.error = () => {};
  const read = [readExport(failing, "json"), readExport(failing, "json")];
  console.error = quiet;
  add(tests, "An oversized export gives a message and is built once", "too large, 1 build", `${read.every((r) => /too large/.test(r.error) && !("text" in r))},${calls}`, "true,1");

  // Arial widths of this name sum to 222 px at 12 px, starting at x = 36.
  const bar = (name) => keyFigure([{ name, color: "#21908C", shape: "bar" }]).width;
  add(tests, "Standalone key holds a long upper-case name", "at least 258 px", bar("PHAGE_GENOMES_COMBINED.FASTA") >= 258, true);
  add(tests, "Standalone key holds the widest letters", "20 W at 11.33 px each", bar("W".repeat(20)) >= 36 + 20 * 11.33, true);

  const partial = runORFScout(">c\nATGAAACCCGGGCCCGGG", { minNt: 9, includePartial: true, strand: "forward" });
  const data = orfTracks(partial.parsed.records, partial.orfs);
  const series = orfSeries(data.tracks);
  const map = orfFigure({ ...data, series, showKey: false }).svg;
  const key = keyFigure(series).svg;
  const drawn = map.match(/<rect class="orf"[^>]*height="([\d.]+)" fill="(#\w+)" (stroke="[^"]*" stroke-width="[^"]*" stroke-dasharray="[^"]*")/);
  add(tests, "Partial ORF key matches the drawn fill and outline", "same fill, outline and height", Boolean(drawn) && key.includes(`height="${drawn[1]}" fill="${drawn[2]}"`) && key.includes(`height="${drawn[1]}" fill="none" ${drawn[3]}`), true);
  add(tests, "Partial ORF legend text names the fill", "blue fill, black dashed outline", /Partial ORF[^;]*\(blue, black dashed outline\)/.test(legendText(series)), true);

  const nRich = runQC(`>a\n${"N".repeat(10)}\n>b\n${"A".repeat(90)}\n`, { format: "FASTA", sequenceType: "DNA" }).summary;
  add(tests, "ReadLens N is pooled over bases", "10 of 100 = 10%", nRich.nPercent, 10);
  const noBases = runQC(">a\nGGCC\n>b\nNNNN\n", { format: "FASTA", sequenceType: "DNA" }).summary;
  add(tests, "Records with no A, C, G or T are left out of the mean GC", "100, not 50", noBases.meanPerRecordGcPercent, 100);
  add(tests, "Maximum percent gaps of 0 means 0", "flag", runHMMForge(">a\nMKT-AAAAAAAAAAAAAAAA\n", { maxGaps: 0 }).classifications[0].decision, "flag");
  const two = compareFastaTexts([{ name: "alpha.fasta", text: ">a\nACGT\n" }, { name: "beta.fasta", text: ">b\nACGT\n" }], {});
  add(tests, "SeqCompare FASTA headers name files by label", "alpha and beta", two.exports.coreFasta.split("\n")[0], ">a presence_count=2 files_present=alpha,beta counts_by_file=alpha:1,beta:1");
  // Lengths 100 to 120: 21 values in whole-number bins of 2 give 11 bins.
  const reads = runQC(Array.from({ length: 21 }, (_, i) => `>r${i}\n${"A".repeat(100 + i)}`).join("\n"), {}).charts.lengthHistogram;
  add(tests, "ReadLens length bins are whole numbers", "11 bins", `${reads.length},${reads.every((b) => Number.isInteger(b.start))}`, "11,true");
  const report = runQC(">a\nACGT\n", {}, { fileName: "isolate_7.fasta" }).exports.report;
  add(tests, "Report names the input file", "isolate_7.fasta", report.includes('"fileName": "isolate_7.fasta"'), true);
  // 2 x 75.07 (G) + 131.17 (J) - 2 x 18.02 (water).
  add(tests, "Peptide MW counts J as Leu/Ile", "245.27 Da", round2(estimateMolecularWeight("GJG")), 245.27);
}

function thrownMessage(run) {
  try { run(); return ""; } catch (error) { return error.message; }
}

function add(tests, name, expected, observed, expectedValue) {
  tests.push({ name, expected, observed: String(observed), pass: observed === expectedValue, notes: observed === expectedValue ? "OK" : `Expected ${expectedValue}` });
}

function round2(value) {
  return Math.round(value * 100) / 100;
}
