import SequencePreview from "./SequencePreview.jsx";
import { readExport } from "../lib/lazy.js";

export default function ExportPreview({ exports, name, empty = "" }) {
  const { text, error } = readExport(exports, name);
  return error ? <p className="alert" role="alert">{error}</p> : <SequencePreview text={text || empty} />;
}
