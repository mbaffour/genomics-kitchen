import { readExport } from "../lib/lazy.js";
import { useFailure } from "../components/useFailure.js";
import ExportPreview from "../components/ExportPreview.jsx";
import KitchenBench from "../components/KitchenBench.jsx";
import MultiIngredientDropzone from "../components/MultiIngredientDropzone.jsx";
import RecipeControls, { Field } from "../components/RecipeControls.jsx";
import RunBar from "../components/RunBar.jsx";
import ResultPlate from "../components/ResultPlate.jsx";
import WarningPanel from "../components/WarningPanel.jsx";
import ExportPantry from "../components/ExportPantry.jsx";
import MethodRecipeCard from "../components/MethodRecipeCard.jsx";
import DataTable from "../components/DataTable.jsx";
import { CuttingBoardIcon } from "../art/kitchenMotifs.jsx";
import { compareFastaTexts } from "../lib/compareEngine.js";
import { sampleFiles } from "../lib/demoData.js";
import { useTool } from "../components/useTool.js";
import { useWorkspace } from "../context/WorkspaceContext.jsx";

const defaults = { sequenceType: "Auto", compareBy: "sequence", caseSensitive: false, removeWhitespace: true, removeGaps: false, reverseComplement: false };
const none = [];

export default function SeqCompare({ setPage }) {
  const { input: files, setInput: setFiles, settings, set, run, status, start, clear, stale } = useTool("SeqCompare", {
    empty: none,
    defaults,
    engine: compareFastaTexts,
    receive: (old, file) => [...old, file],
  });
  const { send } = useWorkspace();
  const result = run?.out;
  const [failed, setFailed] = useFailure(result?.exports);
  function sendTo(tool, name, key) {
    const { text, error } = readExport(result.exports, key);
    setFailed(error || "");
    if (error) return;
    send(tool, { name, text, from: "SeqCompare", warnings: [] });
    setPage(tool);
  }
  return (
    <KitchenBench title="SeqCompare" kitchenTitle="Multi-FASTA Comparison" subtitle="Compare multiple FASTA sequence batches by exact sequence, ID, or full record." icon={<CuttingBoardIcon />}>
      <MultiIngredientDropzone files={files} onLoad={(added) => setFiles((old) => [...old, ...added])} onRemove={(i) => setFiles((old) => old.filter((_, idx) => idx !== i))} onRename={(i, label) => setFiles((old) => old.map((f, idx) => idx === i ? { ...f, label } : f))} onSample={() => setFiles(sampleFiles.SeqCompare)} onClear={clear} />
      <RecipeControls>
        <Field label="Sequence type"><select value={settings.sequenceType} onChange={(e) => set({ sequenceType: e.target.value })}><option>Auto</option><option>DNA</option><option>RNA</option><option>Protein</option></select></Field>
        <Field label="Compare by"><select value={settings.compareBy} onChange={(e) => set({ compareBy: e.target.value })}><option value="sequence">Exact sequence content</option><option value="id">Parsed ID</option><option value="record">ID + sequence</option></select></Field>
        <Field label="Case-sensitive"><input type="checkbox" checked={settings.caseSensitive} onChange={(e) => set({ caseSensitive: e.target.checked })} /></Field>
        <Field label="Remove whitespace"><input type="checkbox" checked={settings.removeWhitespace} onChange={(e) => set({ removeWhitespace: e.target.checked })} /></Field>
        <Field label="Remove gaps"><input type="checkbox" checked={settings.removeGaps} onChange={(e) => set({ removeGaps: e.target.checked })} /></Field>
        <Field label="Reverse-complement aware"><input type="checkbox" checked={settings.reverseComplement} onChange={(e) => set({ reverseComplement: e.target.checked })} /></Field>
      </RecipeControls>
      <RunBar label="Compare sequence sets" hint="Load at least two files or the sample data first." disabled={files.length < 2} status={status} stale={stale} onRun={start} />
      {result && <div className={stale ? "results stale" : "results"}>
        <ResultPlate summary={result.summary} />
        <DataTable rows={result.pairwise} caption="Pairwise file comparison (shared / unique sequence counts, Jaccard similarity)" csvName="seqcompare_pairwise" />
        <DataTable rows={result.globalKeys.map((g) => ({ key_id: g.globalKeyId, representative_id: g.representativeId, length: g.representativeLength, presence_count: g.presentInFiles.length, pattern: g.membershipPattern }))} caption={`Sequence keys and presence pattern, files in this order: ${result.parsedFiles.map((f) => f.displayLabel).join(", ")}`} csvName="seqcompare_global_keys" />
        <p className="panel-kicker">Core FASTA preview</p>
        <ExportPreview exports={result.exports} name="coreFasta" empty="No sequence is present in every file." />
        <WarningPanel warnings={result.warnings} caveats={result.caveats} />
        <MethodRecipeCard methods={result.methods} settings={run.settings} />
        <ExportPantry tool="seqcompare" exports={result.exports} />
        {failed && <p className="alert" role="alert">{failed}</p>}
        <div className="send-row">
          <button className="button secondary" disabled={!result.core.length} onClick={() => sendTo("ReadLens", "core.fasta", "coreFasta")}>Send core FASTA to ReadLens</button>
          <button className="button secondary" disabled={!result.accessory.length} onClick={() => sendTo("SeqSieve", "accessory.fasta", "accessoryFasta")}>Send accessory FASTA to SeqSieve</button>
          <button className="button secondary" disabled={!result.core.length || result.sequenceType !== "Protein"} onClick={() => sendTo("HMMForge", "core.faa", "coreFasta")}>Send core protein FASTA to HMMForge</button>
        </div>
      </div>}
    </KitchenBench>
  );
}
