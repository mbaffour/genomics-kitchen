import { useState } from "react";
import { readExport } from "../lib/lazy.js";
import { useFailure } from "../components/useFailure.js";
import ExportPreview from "../components/ExportPreview.jsx";
import KitchenBench from "../components/KitchenBench.jsx";
import IngredientDropzone from "../components/IngredientDropzone.jsx";
import RecipeControls, { Field } from "../components/RecipeControls.jsx";
import RunBar from "../components/RunBar.jsx";
import ResultPlate from "../components/ResultPlate.jsx";
import WarningPanel from "../components/WarningPanel.jsx";
import ExportPantry from "../components/ExportPantry.jsx";
import MethodRecipeCard from "../components/MethodRecipeCard.jsx";
import DataTable from "../components/DataTable.jsx";
import HelpDrawer from "../components/HelpDrawer.jsx";
import { SequenceSifterIcon } from "../art/kitchenMotifs.jsx";
import { runDedupe } from "../lib/dedupeEngine.js";
import { sampleFiles } from "../lib/demoData.js";
import { fileStem } from "../lib/labels.js";
import { useTool } from "../components/useTool.js";
import { useWorkspace } from "../context/WorkspaceContext.jsx";

const defaults = { format: "Auto", sequenceType: "Auto", dedupeMode: "sequence", caseSensitive: false, removeWhitespace: true, removeGaps: false, reverseComplement: false, representativeRule: "first", renamePrefix: "rep_", wrap: 80 };

export default function SeqSieve({ setPage }) {
  const { input, setInput, settings, set, run, status, start, clear, stale } = useTool("SeqSieve", {
    empty: { name: "", text: "" },
    defaults,
    engine: (file, s) => runDedupe(file.text, s, { fileName: file.name }),
  });
  const { send } = useWorkspace();
  const result = run?.out;
  const [failed, setFailed] = useFailure(result?.exports);
  function sendTo(tool, extension, key) {
    const { text, error } = readExport(result.exports, key);
    setFailed(error || "");
    if (error) return;
    send(tool, { name: `${fileStem(run.input.name)}_deduplicated.${extension}`, text, from: "SeqSieve", warnings: [] });
    setPage(tool);
  }
  const isFastq = result?.format === "FASTQ";
  return (
    <KitchenBench title="SeqSieve" kitchenTitle="Exact Deduplication" subtitle="Exact FASTA/FASTQ deduplication with counts, mappings, duplicate groups, and reproducibility reports." icon={<SequenceSifterIcon />}>
      <IngredientDropzone input={input} onLoad={setInput} onSample={() => setInput(sampleFiles.SeqSieve)} onClear={clear} />
      <RecipeControls>
        <Field label="Format"><select value={settings.format} onChange={(e) => set({ format: e.target.value })}><option>Auto</option><option>FASTA</option><option>FASTQ</option></select></Field>
        <Field label="Sequence type"><select value={settings.sequenceType} onChange={(e) => set({ sequenceType: e.target.value })}><option>Auto</option><option>DNA</option><option>RNA</option><option>Protein</option></select></Field>
        <Field label="Deduplication mode"><select value={settings.dedupeMode} onChange={(e) => set({ dedupeMode: e.target.value })}><option value="sequence">Sequence content</option><option value="id">Sequence ID</option><option value="record">ID + sequence (ignores description)</option></select></Field>
        <Field label="Representative rule"><select value={settings.representativeRule} onChange={(e) => set({ representativeRule: e.target.value })}><option value="first">First occurrence</option><option value="longest_sequence">Longest sequence</option><option value="longest_header">Longest header</option><option value="highest_mean_quality">Highest mean quality</option><option value="rename">Rename representatives</option></select></Field>
        <Field label="Rename prefix"><input value={settings.renamePrefix} onChange={(e) => set({ renamePrefix: e.target.value })} /></Field>
        <Field label="FASTA wrap"><select value={settings.wrap} onChange={(e) => set({ wrap: e.target.value })}><option value="60">60</option><option value="80">80</option><option value="none">no wrap</option></select></Field>
        <Field label="Case-sensitive"><input type="checkbox" checked={settings.caseSensitive} onChange={(e) => set({ caseSensitive: e.target.checked })} /></Field>
        <Field label="Remove whitespace"><input type="checkbox" checked={settings.removeWhitespace} onChange={(e) => set({ removeWhitespace: e.target.checked })} /></Field>
        <Field label="Remove gaps"><input type="checkbox" checked={settings.removeGaps} onChange={(e) => set({ removeGaps: e.target.checked })} /></Field>
        <Field label="Reverse-complement aware"><input type="checkbox" checked={settings.reverseComplement} onChange={(e) => set({ reverseComplement: e.target.checked })} /></Field>
      </RecipeControls>
      <RunBar label="Deduplicate sequences" hint="Load a file or the sample data first." disabled={!input.text} status={status} stale={stale} onRun={start} />
      {result && <div className={stale ? "results stale" : "results"}>
        <ResultPlate summary={{ ...result.summary, runtime: "browser local" }} />
        <Tabs sections={{
          [isFastq ? "Deduplicated FASTQ" : "Deduplicated FASTA"]: () => <ExportPreview exports={result.exports} name={isFastq ? "fastq" : "fasta"} />,
          "Duplicate groups": () => <DataTable rows={result.duplicateGroups.map((g) => ({ group_id: g.groupId, representative_id: g.representativeId, count: g.count, key_hash: g.keyHash }))} caption="Duplicate sequence groups (member count per group)" csvName="seqsieve_duplicate_groups" />,
          "Mapping table": () => <DataTable rows={result.mappingRows} caption="Original-to-representative sequence mapping" csvName="seqsieve_mapping" />,
          "Counts": () => <DataTable rows={result.countRows} caption="Sequence counts before and after deduplication" csvName="seqsieve_counts" />,
          "JSON metadata": () => <ExportPreview exports={result.exports} name="json" />,
        }} />
        <WarningPanel warnings={result.warnings} caveats={result.caveats} />
        <MethodRecipeCard methods={result.methods} settings={run.settings} />
        <ExportPantry tool="seqsieve" inputName={run.input.name} exports={result.exports} />
        {failed && <p className="alert" role="alert">{failed}</p>}
        <div className="send-row">
          <button className="button secondary" onClick={() => sendTo("ReadLens", isFastq ? "fastq" : "fasta", isFastq ? "fastq" : "fasta")}>Send deduplicated {result.format} to ReadLens</button>
          <button className="button secondary" onClick={() => sendTo("SeqCompare", "fasta", "fasta")}>Send deduplicated FASTA to SeqCompare</button>
          {result.sequenceType === "Protein" && <button className="button secondary" onClick={() => sendTo("HMMForge", "faa", "fasta")}>Send deduplicated protein FASTA to HMMForge</button>}
        </div>
      </div>}
      <HelpDrawer><p>SeqSieve performs exact deduplication. It is not CD-HIT, MMseqs2, VSEARCH, BLAST, or HMMER clustering.</p></HelpDrawer>
    </KitchenBench>
  );
}

// Sections are functions, so only the open tab builds its content.
function Tabs({ sections }) {
  const names = Object.keys(sections);
  const [tab, setTab] = useState(names[0]);
  const open = sections[tab] ? tab : names[0];
  return <section className="panel"><div className="tabs">{names.map((name) => <button key={name} className={open === name ? "active" : ""} onClick={() => setTab(name)}>{name}</button>)}</div>{sections[open]()}</section>;
}
