import { readExport } from "../lib/lazy.js";
import { useFailure } from "../components/useFailure.js";
import KitchenBench from "../components/KitchenBench.jsx";
import IngredientDropzone from "../components/IngredientDropzone.jsx";
import RecipeControls, { Field } from "../components/RecipeControls.jsx";
import ResultPlate from "../components/ResultPlate.jsx";
import WarningPanel, { Alerts } from "../components/WarningPanel.jsx";
import RunBar from "../components/RunBar.jsx";
import { useTool } from "../components/useTool.js";
import { useWorkspace } from "../context/WorkspaceContext.jsx";
import { fileStem } from "../lib/labels.js";
import ExportPantry from "../components/ExportPantry.jsx";
import MethodRecipeCard from "../components/MethodRecipeCard.jsx";
import DataTable from "../components/DataTable.jsx";
import SequencePreview from "../components/SequencePreview.jsx";
import { ProteinPrepBenchIcon } from "../art/kitchenMotifs.jsx";
import { runHMMForge } from "../lib/hmmPrepEngine.js";
import { sampleFiles } from "../lib/demoData.js";

const defaults = { dedupe: true, minLength: 10, maxLength: 2000, removeBelowMin: false, removeAboveMax: false, maxX: 20, maxGaps: 50, trimTerminalStop: true, removeGaps: false };

export default function HMMForge({ setPage }) {
  const { input, setInput, settings, set, run, status, start, clear, stale } = useTool("HMMForge", {
    empty: { name: "", text: "" },
    defaults,
    engine: (file, s) => runHMMForge(file.text, s, { fileName: file.name }),
  });
  const { send } = useWorkspace();
  const result = run?.out;
  const [failed, setFailed] = useFailure(result?.exports);
  function sendTo(tool) {
    const { text, error } = readExport(result.exports, "cleanedFasta");
    setFailed(error || "");
    if (error) return;
    send(tool, { name: `${fileStem(run.input.name)}_cleaned.faa`, text, from: "HMMForge", warnings: [] });
    setPage(tool);
  }
  return (
    <KitchenBench title="HMMForge" kitchenTitle="Protein Family Preparation" subtitle="Prepare protein families for alignment and profile HMM workflows." icon={<ProteinPrepBenchIcon />}>
      <IngredientDropzone title="Load protein FASTA" accept=".fasta,.fa,.faa,.fas,.txt" input={input} onLoad={setInput} onSample={() => setInput(sampleFiles.HMMForge)} onClear={clear} />
      <RecipeControls>
        <Field label="Exact protein deduplication"><input type="checkbox" checked={settings.dedupe} onChange={(e) => set({ dedupe: e.target.checked })} /></Field>
        <Field label="Minimum amino acid length"><input type="number" value={settings.minLength} onChange={(e) => set({ minLength: e.target.value })} /></Field>
        <Field label="Maximum amino acid length"><input type="number" value={settings.maxLength} onChange={(e) => set({ maxLength: e.target.value })} /></Field>
        <Field label="Remove below minimum"><input type="checkbox" checked={settings.removeBelowMin} onChange={(e) => set({ removeBelowMin: e.target.checked })} /></Field>
        <Field label="Remove above maximum"><input type="checkbox" checked={settings.removeAboveMax} onChange={(e) => set({ removeAboveMax: e.target.checked })} /></Field>
        <Field label="Maximum percent X"><input type="number" value={settings.maxX} onChange={(e) => set({ maxX: e.target.value })} /></Field>
        <Field label="Maximum percent gaps"><input type="number" value={settings.maxGaps} onChange={(e) => set({ maxGaps: e.target.value })} /></Field>
        <Field label="Remove alignment gaps"><input type="checkbox" checked={settings.removeGaps} onChange={(e) => set({ removeGaps: e.target.checked })} /></Field>
        <Field label="Trim terminal stop"><input type="checkbox" checked={settings.trimTerminalStop} onChange={(e) => set({ trimTerminalStop: e.target.checked })} /></Field>
      </RecipeControls>
      <RunBar label="Prepare protein family" hint="Load a file or the sample data first." disabled={!input.text} status={status} stale={stale} onRun={start} />
      {result && <div className={stale ? "results stale" : "results"}>
        <Alerts alerts={result.alerts} />
        <ResultPlate summary={result.summary} />
        <DataTable rows={result.classifications} columns={["originalIndex", "originalId", "safeId", "length", "percentX", "percentGaps", "hasInternalStop", "lengthOutlierStatus", "decision", "reasons"]} caption="Per-protein classification (length in aa, X %, gap %, keep/remove decision)" csvName="hmmforge_classifications" />
        <p className="panel-kicker">Command recipe</p>
        <SequencePreview text={result.commands} />
        <WarningPanel warnings={result.warnings} caveats={result.caveats} />
        <MethodRecipeCard methods={result.methods} settings={run.settings} />
        <ExportPantry tool="hmmforge" inputName={run.input.name} exports={result.exports} />
        {failed && <p className="alert" role="alert">{failed}</p>}
        <div className="send-row">
          <button className="button secondary" disabled={!result.kept.length} onClick={() => sendTo("ReadLens")}>Send cleaned protein FASTA to ReadLens</button>
          <button className="button secondary" disabled={!result.kept.length} onClick={() => sendTo("SeqSieve")}>Send cleaned protein FASTA to SeqSieve</button>
        </div>
      </div>}
    </KitchenBench>
  );
}
