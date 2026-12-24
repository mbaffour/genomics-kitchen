import { useState } from "react";
import { formatFileSize, loadFile } from "../lib/fileUtils.js";

// File picker, drag and drop, and a paste box. `multiple` hands every file over.
export function InputArea({ title, accept, multiple = false, pasteName, onFiles, children }) {
  const [over, setOver] = useState(false);
  const [pasted, setPasted] = useState("");
  const [error, setError] = useState("");
  async function take(list) {
    const files = [...(list || [])];
    if (!files.length) return;
    try {
      setError("");
      onFiles(await Promise.all((multiple ? files : files.slice(0, 1)).map(loadFile)));
    } catch (problem) {
      setError(problem.message);
    }
  }
  return (
    <section
      className={over ? "panel dropzone over" : "panel dropzone"}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(false); }}
      onDrop={(e) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files); }}
    >
      <div>
        <p className="panel-kicker">Input</p>
        <h2>{title}</h2>
        <p>Choose {multiple ? "files" : "a file"}, drop {multiple ? "them" : "it"} here, or paste. Files are read locally in your browser; no sequence data are uploaded.</p>
      </div>
      <label className="file-button">
        {multiple ? "Choose files" : "Choose file"}
        {/* The value is reset so that picking the same file again still loads it. */}
        <input type="file" multiple={multiple} accept={accept} onChange={(e) => { const input = e.target; take(input.files).finally(() => { input.value = ""; }); }} />
      </label>
      <details className="paste-box">
        <summary>Paste sequences instead</summary>
        <textarea rows={6} value={pasted} aria-label="Pasted sequences" placeholder={">name\nSEQUENCE"} onChange={(e) => setPasted(e.target.value)} />
        <button type="button" className="button secondary" disabled={!pasted.trim()} onClick={() => { onFiles([{ name: pasteName, text: pasted, warnings: [] }]); setPasted(""); }}>Use pasted text</button>
      </details>
      {error && <p className="alert" role="alert">{error}</p>}
      {children}
    </section>
  );
}

export default function IngredientDropzone({ title = "Load FASTA or FASTQ", accept = ".fasta,.fa,.faa,.fna,.fastq,.fq,.txt", input, onLoad, onSample, onClear }) {
  return (
    <InputArea title={title} accept={accept} pasteName="pasted-sequences.txt" onFiles={([file]) => onLoad(file)}>
      <div className="drop-actions">
        <button type="button" className="button secondary" onClick={onSample}>Load sample data</button>
        <button type="button" className="button ghost" onClick={onClear}>Clear input</button>
      </div>
      {input.name && <p className="ingredient-note">{input.from ? `Received from ${input.from}: ` : "Loaded: "}<strong>{input.name}</strong> ({input.text.length.toLocaleString()} characters{typeof input.size === "number" ? `, ${formatFileSize(input.size)}` : ""})</p>}
      {input.warnings?.map((w) => <p key={w} className="alert">{w}</p>)}
    </InputArea>
  );
}
