import { useState } from "react";
import { downloadPNG, downloadSVG } from "../lib/figureExport.js";
import { keyFigure, legendText } from "../lib/figures.js";

// One figure with its exports and its legend key. `build(showKey)` returns the
// figure; `series` is the list it was drawn from.
// `wide` figures keep a legible size on a narrow screen and scroll sideways.
export default function Figure({ build, series, baseName, label, onCsv, wide = false }) {
  const [showKey, setShowKey] = useState(false);
  const figure = build(showKey);
  const button = (name, onClick) => <button type="button" className="button ghost" onClick={onClick}>{name}</button>;
  return (
    <figure className="pub-figure">
      <div className={wide ? "figure-svg wide" : "figure-svg"} role="img" aria-label={label} dangerouslySetInnerHTML={{ __html: figure.svg }} />
      {wide && <p className="scroll-hint">Scroll sideways to see the whole figure.</p>}
      <div className="pf-actions">
        <span>Figure</span>
        {button("SVG", () => downloadSVG(figure, baseName))}
        {button("PNG", () => downloadPNG(figure, baseName))}
        {onCsv && button("CSV", onCsv)}
      </div>
      <div className="pf-actions">
        <span>Legend key</span>
        {button("Key SVG", () => downloadSVG(keyFigure(series), `${baseName}_key`))}
        {button("Key PNG", () => downloadPNG(keyFigure(series), `${baseName}_key`))}
        <label className="pf-switch"><input type="checkbox" checked={showKey} onChange={(e) => setShowKey(e.target.checked)} /> Place key on figure</label>
      </div>
      <label className="pf-legend-text">Legend text
        <textarea readOnly rows={series.length + 1} value={legendText(series)} onFocus={(e) => e.target.select()} />
      </label>
    </figure>
  );
}
