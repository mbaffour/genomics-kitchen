import { useState } from "react";
import KitchenBench from "../components/KitchenBench.jsx";
import IngredientDropzone from "../components/IngredientDropzone.jsx";
import RecipeControls, { Field } from "../components/RecipeControls.jsx";
import ResultPlate from "../components/ResultPlate.jsx";
import WarningPanel from "../components/WarningPanel.jsx";
import ExportPantry from "../components/ExportPantry.jsx";
import MethodRecipeCard from "../components/MethodRecipeCard.jsx";
import DataTable from "../components/DataTable.jsx";
import HelpDrawer from "../components/HelpDrawer.jsx";
import Figure from "../components/Figure.jsx";
import { histogramFigure } from "../lib/figures.js";
import { VIRIDIS_FILL } from "../lib/palette.js";
import { downloadTextFile, exportCSV, timestampedFilename } from "../lib/exporters.js";
import { fileStem } from "../lib/labels.js";
import { QualityTastingIcon } from "../art/kitchenMotifs.jsx";
import { runQC } from "../lib/qcEngine.js";
import { sampleFiles } from "../lib/demoData.js";
import { useWorkspace } from "../context/WorkspaceContext.jsx";

export default function ReadLens({ setPage }) {
  const [input, setInput] = useState({ name: "", text: "" });
  const [settings, setSettings] = useState({ format: "Auto", sequenceType: "Auto", lowQualityThreshold: 20, nThreshold: 5, minLength: 0, caseSensitive: false, reverseComplement: false });
  const [result, setResult] = useState(null);
  const { updateWorkspace } = useWorkspace();
  const set = (patch) => setSettings((old) => ({ ...old, ...patch }));
  function run() {
    const out = runQC(input.text, settings);
    setResult({ ...out, fileName: input.name || "input" });
    updateWorkspace({ currentFileName: input.name, currentSequenceType: out.sequenceType, lastReport: out.exports.report });
  }
  return (
    <KitchenBench title="ReadLens" kitchenTitle="Sequence Quality Control" subtitle="FASTA/FASTQ quality inspection for sequence length, composition, duplication, and parser warnings." icon={<QualityTastingIcon />}>
      <IngredientDropzone fileName={input.name} text={input.text} onLoad={setInput} onSample={() => setInput(sampleFiles.ReadLens)} onClear={() => { setInput({ name: "", text: "" }); setResult(null); }} />
      <RecipeControls>
        <Field label="Format"><select value={settings.format} onChange={(e) => set({ format: e.target.value })}><option>Auto</option><option>FASTA</option><option>FASTQ</option></select></Field>
        <Field label="Sequence type"><select value={settings.sequenceType} onChange={(e) => set({ sequenceType: e.target.value })}><option>Auto</option><option>DNA</option><option>RNA</option><option>Protein</option></select></Field>
        <Field label="Low-quality Q threshold"><input type="number" value={settings.lowQualityThreshold} onChange={(e) => set({ lowQualityThreshold: e.target.value })} /></Field>
        <Field label="N-content warning %"><input type="number" value={settings.nThreshold} onChange={(e) => set({ nThreshold: e.target.value })} /></Field>
        <Field label="Minimum length warning"><input type="number" value={settings.minLength} onChange={(e) => set({ minLength: e.target.value })} /></Field>
        <Field label="Case-sensitive duplicate check"><input type="checkbox" checked={settings.caseSensitive} onChange={(e) => set({ caseSensitive: e.target.checked })} /></Field>
        <Field label="Reverse-complement duplicate estimate"><input type="checkbox" checked={settings.reverseComplement} onChange={(e) => set({ reverseComplement: e.target.checked })} /></Field>
      </RecipeControls>
      <button className="button primary run-button" disabled={!input.text} onClick={run}>Inspect quality</button>
      {result && <><ResultPlate summary={result.summary} /><ChartPanel charts={result.charts} sequenceType={result.sequenceType} format={result.format} fileName={result.fileName} /><DataTable rows={result.recordMetrics} caption="Per-sequence QC metrics (length in bp/aa, GC %, N %, mean Phred quality)" csvName="readlens_record_metrics" /><DataTable rows={result.duplicates} caption="Exact duplicate sequence groups" csvName="readlens_duplicates" /><WarningPanel warnings={result.warnings} /><MethodRecipeCard methods={result.methods} settings={settings} /><ExportPantry tool="readlens" exports={result.exports} /><button className="button secondary" onClick={() => setPage("SeqSieve")}>Send to SeqSieve</button></>}
      <HelpDrawer><p>Duplicate reads are a signal to interpret, not an automatic failure. Protein inputs skip GC/N as biological metrics.</p></HelpDrawer>
    </KitchenBench>
  );
}

function ChartPanel({ charts, sequenceType, format, fileName }) {
  const isNucleotide = ["DNA", "RNA"].includes(sequenceType);
  const lengthUnit = sequenceType === "Protein" ? "aa" : "bp";
  // Only render figures that carry data and are biologically meaningful for the
  // detected sequence type / format. Each figure has axis titles WITH units.
  const figures = [
    { key: "lengthHistogram", title: "Sequence length distribution", xLabel: `Sequence length (${lengthUnit})`, yLabel: "Sequence count", base: "length_histogram", show: true, integer: true },
    { key: "gcHistogram", title: "GC content distribution", xLabel: "GC content (%)", yLabel: "Sequence count", base: "gc_histogram", show: isNucleotide },
    { key: "qualityHistogram", title: "Mean read quality distribution", xLabel: "Mean Phred quality score (Phred+33)", yLabel: "Read count", base: "quality_histogram", show: format === "FASTQ" },
  ];
  const visible = figures.filter((f) => f.show && charts[f.key] && charts[f.key].length);
  if (!visible.length) return null;
  const series = [{ name: fileName, color: VIRIDIS_FILL, shape: "bar" }];
  return (
    <section className="panel chart-grid">
      {visible.map((f) => {
        const base = `genomics-kitchen_readlens_${fileStem(fileName)}_${f.base}`;
        const rows = () => charts[f.key].map((b) => ({ bin_start: b.start, bin_end: b.end, count: b.count }));
        return (
          <Figure key={f.key} series={series} baseName={base} label={`${f.title}: ${f.xLabel} versus ${f.yLabel}`}
            build={(showKey) => histogramFigure({ bins: charts[f.key], title: f.title, xLabel: f.xLabel, yLabel: f.yLabel, integer: f.integer, series, showKey })}
            onCsv={() => downloadTextFile(timestampedFilename(base, "csv"), exportCSV(rows(), ["bin_start", "bin_end", "count"]), "text/csv")} />
        );
      })}
    </section>
  );
}
