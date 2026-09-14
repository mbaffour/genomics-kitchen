import { parseFASTA } from "./fastaParser.js";
import { parseFASTQ } from "./fastqParser.js";
import { calculateLengthStats, estimateMolecularWeight, PROTEIN_ALPHABET, reverseComplement, translateDNA, findORFs, validateAlphabet } from "./sequenceUtils.js";
import { min as statsMin, max as statsMax } from "./statsUtils.js";
import { runDedupe } from "./dedupeEngine.js";
import { runQC } from "./qcEngine.js";
import { compareFastaTexts } from "./compareEngine.js";
import { runHMMForge } from "./hmmPrepEngine.js";
import { runORFScout } from "./orfEngine.js";
import { exportTSV } from "./exporters.js";
import { demoData } from "./demoData.js";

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
  add(tests, "Export TSV", "Header plus row", exportTSV([{ a: 1 }], ["a"]).split("\n").length, 2);
  return tests;
}

function add(tests, name, expected, observed, expectedValue) {
  tests.push({ name, expected, observed: String(observed), pass: observed === expectedValue, notes: observed === expectedValue ? "OK" : `Expected ${expectedValue}` });
}

function round2(value) {
  return Math.round(value * 100) / 100;
}
