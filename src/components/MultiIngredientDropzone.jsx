import { InputArea } from "./IngredientDropzone.jsx";
import { formatFileSize } from "../lib/fileUtils.js";
import { fileStem, uniqueLabels } from "../lib/labels.js";

export default function MultiIngredientDropzone({ files, onLoad, onRemove, onSample, onRename, onClear }) {
  const wanted = files.map((f) => String(f.label ?? "").trim() || fileStem(f.name));
  const shown = uniqueLabels(wanted);
  return (
    <InputArea title="Load two or more FASTA files" accept=".fasta,.fa,.faa,.fna,.fas,.txt" multiple pasteName="pasted.fasta" onFiles={onLoad}>
      <div className="drop-actions">
        <button type="button" className="button secondary" onClick={onSample}>Load sample data</button>
        <button type="button" className="button ghost" onClick={onClear}>Clear files</button>
      </div>
      <div className="jar-grid">
        {files.map((file, i) => (
          <div className="ingredient-jar" key={file.name + i}>
            <strong>{file.name}</strong>
            <span>{formatFileSize(file.size ?? file.text.length)}{file.from ? `, from ${file.from}` : ""}</span>
            <input value={file.label ?? fileStem(file.name)} aria-label={`Label for ${file.name}`} onChange={(e) => onRename(i, e.target.value)} />
            {shown[i] !== wanted[i] && <small className="stale-note">Name already used; shown as "{shown[i]}"</small>}
            {file.warnings?.map((w) => <small key={w} className="alert">{w}</small>)}
            <button type="button" className="button ghost" onClick={() => onRemove(i)}>Remove</button>
          </div>
        ))}
      </div>
    </InputArea>
  );
}
