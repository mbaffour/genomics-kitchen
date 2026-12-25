import { useFailure } from "./useFailure.js";
import { readExport } from "../lib/lazy.js";
import { downloadTextFile, timestampedFilename } from "../lib/exporters.js";
import { fileStem } from "../lib/labels.js";
import IngredientJar from "./IngredientJar.jsx";

const LABELS = {
  fasta: "Deduplicated FASTA", fastq: "Deduplicated FASTQ", mappingTsv: "Mapping table (TSV)", groupsTsv: "Duplicate groups (TSV)", countsTsv: "Counts (TSV)",
  metricsTsv: "Per-record metrics (TSV)", duplicateTsv: "Duplicates (TSV)", invalidTsv: "Invalid characters (TSV)", warningsTsv: "Warnings (TSV)",
  coreFasta: "Core FASTA", accessoryFasta: "Accessory FASTA", fileSpecificFasta: "File-specific FASTA", presenceTsv: "Presence/absence matrix (TSV)", pairwiseTsv: "Pairwise overlap (TSV)", summaryReport: "Summary report (TXT)",
  nucleotideFasta: "ORF nucleotide FASTA", proteinFasta: "ORF protein FASTA", tableTsv: "ORF table (TSV)", translationFasta: "Six-frame translations (FASTA)",
  cleanedFasta: "Cleaned FASTA", removedFasta: "Removed records (FASTA)", flaggedFasta: "Flagged records (FASTA)", qcTsv: "Per-protein QC (TSV)", commands: "Command recipe (shell)",
  report: "Report (TXT)", json: "Reproducibility JSON",
};
const extensionOf = (key) => (key === "json" ? "json" : /Tsv$/.test(key) ? "tsv" : key === "commands" ? "sh" : /fastq$/i.test(key) ? "fastq" : /fasta$/i.test(key) ? "fasta" : "txt");

export default function ExportPantry({ tool, inputName = "", exports = {} }) {
  // Keys only: each export is built when its button is pressed.
  const entries = Object.keys(exports);
  const [failed, setFailed] = useFailure(exports);
  function save(key) {
    const { text, error } = readExport(exports, key);
    setFailed(error ? `${LABELS[key] || key}: ${error}` : "");
    if (!error) downloadTextFile(timestampedFilename(`genomics-kitchen_${tool}_${input}${key}`, extensionOf(key)), text);
  }
  if (!entries.length) return null;
  const input = inputName ? `${fileStem(inputName)}_` : "";
  return (
    <section className="panel export-pantry">
      <p className="panel-kicker">Export Results</p>
      <div className="jar-grid">
        {entries.map((key) => <IngredientJar key={key} label={LABELS[key] || key} onClick={() => save(key)} />)}
      </div>
      {failed && <p className="alert" role="alert">{failed}</p>}
    </section>
  );
}
