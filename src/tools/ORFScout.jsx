import { readExport } from "../lib/lazy.js";
import { useFailure } from "../components/useFailure.js";
import ExportPreview from "../components/ExportPreview.jsx";
import KitchenBench from "../components/KitchenBench.jsx";
import IngredientDropzone from "../components/IngredientDropzone.jsx";
import RecipeControls, { Field } from "../components/RecipeControls.jsx";
import ResultPlate from "../components/ResultPlate.jsx";
import WarningPanel, { Alerts } from "../components/WarningPanel.jsx";
import RunBar from "../components/RunBar.jsx";
import { useTool } from "../components/useTool.js";
import { useWorkspace } from "../context/WorkspaceContext.jsx";
import ExportPantry from "../components/ExportPantry.jsx";
import MethodRecipeCard from "../components/MethodRecipeCard.jsx";
import DataTable from "../components/DataTable.jsx";
import Figure from "../components/Figure.jsx";
import { orfFigure, orfSeries, orfTracks } from "../lib/figures.js";
import { fileStem } from "../lib/labels.js";
import { RecipeFinderIcon } from "../art/kitchenMotifs.jsx";
import { runORFScout } from "../lib/orfEngine.js";
import { sampleFiles } from "../lib/demoData.js";
import { ALTERNATIVE_START_CODONS } from "../lib/sequenceUtils.js";

const defaults = { geneticCode: "standard", minNt: 90, startCodons: ["ATG"], stopCodons: ["TAA", "TAG", "TGA"], mode: "start-stop", includePartial: false, strand: "both" };

export default function ORFScout({ setPage }) {
  const { input, setInput, settings, set, run, status, start, clear, stale } = useTool("ORFScout", {
    empty: { name: "", text: "" },
    defaults,
    engine: (file, s) => runORFScout(file.text, s, { fileName: file.name }),
  });
  const { send } = useWorkspace();
  const result = run?.out;
  // Selecting the bacterial/archaeal/plastid code (NCBI table 11) does not
  // change the amino-acid table (table 11 shares table 1's assignments) —
  // its only real effect is a wider set of permitted start codons, so
  // switching it applies that alternative start-codon set here. Users can
  // still fine-tune with the individual start-codon checkboxes below.
  function setGeneticCode(geneticCode) { set({ geneticCode, startCodons: ALTERNATIVE_START_CODONS[geneticCode] || ["ATG"] }); }
  const [failed, setFailed] = useFailure(result?.exports);
  function sendTo(tool, extension, key) {
    const { text, error } = readExport(result.exports, key);
    setFailed(error || "");
    if (error) return;
    send(tool, { name: `${fileStem(run.input.name)}_orfs.${extension}`, text, from: "ORFScout", warnings: [] });
    setPage(tool);
  }
  return (
    <KitchenBench title="ORFScout" kitchenTitle="ORF Discovery" subtitle="ORF discovery and six-frame translation for nucleotide sequences." icon={<RecipeFinderIcon />}>
      <IngredientDropzone title="Load nucleotide FASTA" accept=".fasta,.fa,.fna,.fas,.txt" input={input} onLoad={setInput} onSample={() => setInput(sampleFiles.ORFScout)} onClear={clear} />
      <RecipeControls>
        <Field label="Genetic code"><select value={settings.geneticCode} onChange={(e) => setGeneticCode(e.target.value)}><option value="standard">Standard code</option><option value="bacterial">Bacterial/archaeal/plastid code (adds GTG/TTG starts)</option></select></Field>
        <Field label="Minimum ORF length (nt)"><input type="number" min="3" value={settings.minNt} onChange={(e) => set({ minNt: e.target.value })} /></Field>
        <Field label="Search mode"><select value={settings.mode} onChange={(e) => set({ mode: e.target.value })}><option value="start-stop">Start-to-stop ORFs</option><option value="stop-stop">Stop-to-stop ORFs</option><option value="translation">Six-frame translation only</option></select></Field>
        <Field label="Strand"><select value={settings.strand} onChange={(e) => set({ strand: e.target.value })}><option value="both">Both</option><option value="forward">Forward</option><option value="reverse">Reverse</option></select></Field>
        <Field label="ATG start"><input type="checkbox" checked={settings.startCodons.includes("ATG")} onChange={(e) => set({ startCodons: toggle(settings.startCodons, "ATG", e.target.checked) })} /></Field>
        <Field label="GTG start"><input type="checkbox" checked={settings.startCodons.includes("GTG")} onChange={(e) => set({ startCodons: toggle(settings.startCodons, "GTG", e.target.checked) })} /></Field>
        <Field label="TTG start"><input type="checkbox" checked={settings.startCodons.includes("TTG")} onChange={(e) => set({ startCodons: toggle(settings.startCodons, "TTG", e.target.checked) })} /></Field>
        <Field label="Include partial ORFs"><input type="checkbox" checked={settings.includePartial} onChange={(e) => set({ includePartial: e.target.checked })} /></Field>
      </RecipeControls>
      <RunBar label={settings.mode === "translation" ? "Translate six frames" : "Find ORFs"} hint="Load a file or the sample data first." disabled={!input.text} status={status} stale={stale} onRun={start} />
      {result && <div className={stale ? "results stale" : "results"}>
        <Alerts alerts={result.alerts} />
        <ResultPlate summary={result.summary} />
        {result.mode === "translation"
          ? <><p className="panel-kicker">Six-frame translations</p><ExportPreview exports={result.exports} name="translationFasta" /></>
          : <><GenomeTrack result={result} fileName={run.input.name || "input"} /><DataTable rows={result.tableRows} caption="Predicted ORFs (coordinates in bp, 1-based inclusive; length_nt includes the stop codon, length_aa does not)" csvName="orfscout_orfs" /></>}
        <WarningPanel warnings={result.warnings} caveats={result.caveats} />
        <MethodRecipeCard methods={result.methods} settings={run.settings} />
        <ExportPantry tool="orfscout" inputName={run.input.name} exports={result.exports} />
        {failed && <p className="alert" role="alert">{failed}</p>}
        {result.orfs.length > 0 && <div className="send-row">
          <button className="button secondary" onClick={() => sendTo("HMMForge", "faa", "proteinFasta")}>Send protein ORF FASTA to HMMForge</button>
          <button className="button secondary" onClick={() => sendTo("ReadLens", "fna", "nucleotideFasta")}>Send nucleotide ORF FASTA to ReadLens</button>
        </div>}
      </div>}
    </KitchenBench>
  );
}
function toggle(list, item, checked) { return checked ? [...new Set([...list, item])] : list.filter((x) => x !== item); }
function GenomeTrack({ result, fileName }) {
  if (result.mode === "translation" || !result.parsed.records.length) return null;
  const data = orfTracks(result.parsed.records, result.orfs);
  const series = orfSeries(data.tracks);
  const title = `Open reading frames: ${fileName}`;
  return (
    <section className="panel">
      <Figure wide series={series} baseName={`genomics-kitchen_orfscout_${fileStem(fileName)}_orf_map`} label={title}
        build={(showKey) => orfFigure({ ...data, series, title, showKey })} />
    </section>
  );
}
