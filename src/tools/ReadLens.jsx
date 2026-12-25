import KitchenBench from "../components/KitchenBench.jsx";
import IngredientDropzone from "../components/IngredientDropzone.jsx";
import RecipeControls, { Field } from "../components/RecipeControls.jsx";
import ResultPlate from "../components/ResultPlate.jsx";
import WarningPanel, { Alerts } from "../components/WarningPanel.jsx";
import RunBar from "../components/RunBar.jsx";
import { useTool } from "../components/useTool.js";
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

const defaults = { format: "Auto", sequenceType: "Auto", lowQualityThreshold: 20, nThreshold: 5, minLength: 0, caseSensitive: false, reverseComplement: false };

export default function ReadLens({ setPage }) {
  const { input, setInput, settings, set, run, status, start, clear, stale } = useTool("ReadLens", {
    empty: { name: "", text: "" },
    defaults,
    engine: (file, s) => runQC(file.text, s, { fileName: file.name }),
  });
  const { send } = useWorkspace();
  const result = run?.out;
  function sendToSieve() {
    send("SeqSieve", { ...run.input, from: "ReadLens" });
    setPage("SeqSieve");
  }
  return (
    <KitchenBench title="ReadLens" kitchenTitle="Sequence Quality Control" subtitle="FASTA/FASTQ quality inspection for sequence length, composition, duplication, and parser warnings." icon={<QualityTastingIcon />}>
      <IngredientDropzone input={input} onLoad={setInput} onSample={() => setInput(sampleFiles.ReadLens)} onClear={clear} />
      <RecipeControls>
        <Field label="Format"><select value={settings.format} onChange={(e) => set({ format: e.target.value })}><option>Auto</option><option>FASTA</option><option>FASTQ</option></select></Field>
        <Field label="Sequence type"><select value={settings.sequenceType} onChange={(e) => set({ sequenceType: e.target.value })}><option>Auto</option><option>DNA</option><option>RNA</option><option>Protein</option></select></Field>
        <Field label="Low-quality Q threshold"><input type="number" value={settings.lowQualityThreshold} onChange={(e) => set({ lowQualityThreshold: e.target.value })} /></Field>
        <Field label="N-content warning %"><input type="number" value={settings.nThreshold} onChange={(e) => set({ nThreshold: e.target.value })} /></Field>
        <Field label="Minimum length warning"><input type="number" value={settings.minLength} onChange={(e) => set({ minLength: e.target.value })} /></Field>
        <Field label="Case-sensitive duplicate check"><input type="checkbox" checked={settings.caseSensitive} onChange={(e) => set({ caseSensitive: e.target.checked })} /></Field>
        <Field label="Reverse-complement duplicate estimate"><input type="checkbox" checked={settings.reverseComplement} onChange={(e) => set({ reverseComplement: e.target.checked })} /></Field>
      </RecipeControls>
      <RunBar label="Inspect quality" hint="Load a file or the sample data first." disabled={!input.text} status={status} stale={stale} onRun={start} />
      {result && <div className={stale ? "results stale" : "results"}>
        <Alerts alerts={result.alerts} />
        <p className="table-note">Detected: {result.format}, {result.sequenceType}. If the type is wrong, set it under Sequence type and run again.</p>
        <ResultPlate summary={result.summary} />
        <ChartPanel charts={result.charts} sequenceType={result.sequenceType} format={result.format} fileName={run.input.name || "input"} />
        <DataTable rows={result.recordMetrics} caption="Per-sequence QC metrics (length in bp/aa, GC %, N %, mean Phred quality)" csvName="readlens_record_metrics" />
        <DataTable rows={result.duplicates} caption="Exact duplicate sequence groups" csvName="readlens_duplicates" />
        <DataTable rows={result.invalidRows} caption="Records with characters that are invalid for the sequence type" csvName="readlens_invalid_characters" />
        <WarningPanel warnings={result.warnings} caveats={result.caveats} />
        <MethodRecipeCard methods={result.methods} settings={run.settings} />
        <ExportPantry tool="readlens" inputName={run.input.name} exports={result.exports} />
        <button className="button secondary" onClick={sendToSieve}>Send this input to SeqSieve</button>
      </div>}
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
