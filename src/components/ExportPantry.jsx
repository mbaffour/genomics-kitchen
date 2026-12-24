import { downloadTextFile, timestampedFilename } from "../lib/exporters.js";
import IngredientJar from "./IngredientJar.jsx";

export default function ExportPantry({ tool, exports = {} }) {
  // Keys only: each export is built when its button is pressed.
  const entries = Object.keys(exports);
  if (!entries.length) return null;
  return (
    <section className="panel export-pantry">
      <p className="panel-kicker">Export Results</p>
      <div className="jar-grid">
        {entries.map((key) => {
          const ext = key.toLowerCase().includes("json") ? "json" : key.toLowerCase().includes("tsv") ? "tsv" : key.toLowerCase().includes("commands") ? "sh" : key.toLowerCase().includes("fastq") ? "fastq" : key.toLowerCase().includes("fasta") ? "fasta" : "txt";
          return <IngredientJar key={key} label={key} onClick={() => downloadTextFile(timestampedFilename(`genomics-kitchen_${tool}_${key}`, ext), exports[key])} />;
        })}
      </div>
    </section>
  );
}
