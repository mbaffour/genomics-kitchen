// Figures as self-contained SVG strings with a fixed light palette, so what is
// on screen is exactly what is saved, readable on a white page in any theme.
//
// Every figure takes a `series` list ({ name, color, shape }). The same list
// draws the marks, the legend key (standalone or placed on the figure) and the
// legend text, so the four cannot disagree.
import { OKABE_ITO, VIRIDIS_FILL } from "./palette.js";

export const FIGURE_FONT = "Arial, Helvetica, sans-serif";
const INK = "#111827";
const MUTED = "#4b5563";
const GRID = "#e5e7eb";

const COLOR_NAMES = { [VIRIDIS_FILL]: "teal", [OKABE_ITO.blue]: "blue", [OKABE_ITO.vermillion]: "vermillion", [OKABE_ITO.orange]: "orange", [OKABE_ITO.bluishGreen]: "bluish green", [INK]: "black" };
const SHAPE_WORDS = { bar: "bars", box: "filled boxes", dashed: "dashed outline" };

const esc = (value) => String(value).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const num = (v) => Number(v.toFixed(2));
const text = (x, y, value, { size = 12, anchor = "start", weight = 400, fill = INK, rotate } = {}) =>
  `<text x="${num(x)}" y="${num(y)}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}"${rotate ? ` transform="rotate(${rotate} ${num(x)} ${num(y)})"` : ""}>${esc(value)}</text>`;
const svg = (width, height, body) => ({
  width,
  height,
  svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="${FIGURE_FONT}"><rect width="${width}" height="${height}" fill="#ffffff"/>${body}</svg>`,
});

const colorName = (color) => COLOR_NAMES[color] || color;
const describe = (s) => (s.shape === "dashed"
  ? `${s.fills.map(colorName).join(" or ")}${s.fills.length > 1 ? " by strand" : ""}, ${colorName(s.color)} ${SHAPE_WORDS.dashed}`
  : `${colorName(s.color)}, ${SHAPE_WORDS[s.shape]}`);

export function legendText(series) {
  return `${series.map((s) => `${s.name} (${describe(s)})`).join("; ")}.`;
}

const KEY_ROW = 20;
const ORF_HEIGHT = 7;
const outline = (color) => `stroke="${color}" stroke-width="1" stroke-dasharray="3 2"`;
// Arial advance widths (per 1000 em) for printable ASCII, from space to "~".
const ARIAL = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
// Deliberately generous (narrow glyphs floored, 15% spare) for machines that
// draw a wider fallback font; anything outside ASCII counts as a full em.
const nameWidth = (name) => [...String(name)].reduce((sum, c) => sum + Math.max(400, ARIAL[c.codePointAt(0) - 32] ?? 1000), 0) * 12 * 1.15 / 1000;
const keyWidth = (series) => Math.ceil(44 + Math.max(...series.map((s) => nameWidth(s.name))));
const keyHeight = (series) => series.length * KEY_ROW + 8;

function swatch(s, x, y) {
  if (s.shape === "dashed") {
    // The fill(s) the outlined ORFs are drawn with, under the same outline.
    const fills = s.fills.map((fill, i) => `<rect x="${x + 1 + i * 20 / s.fills.length}" y="${y + 3}" width="${20 / s.fills.length}" height="${ORF_HEIGHT}" fill="${fill}"/>`).join("");
    return `${fills}<rect x="${x + 1}" y="${y + 3}" width="20" height="${ORF_HEIGHT}" fill="none" ${outline(s.color)}/>`;
  }
  if (s.shape === "bar") return `<rect x="${x + 6}" y="${y}" width="10" height="14" fill="${s.color}"/>`;
  return `<rect x="${x + 1}" y="${y + 2}" width="20" height="10" rx="2" fill="${s.color}"/>`;
}

// The one drawing of the key, used both standalone and placed on a figure.
function keyGroup(series, x, y) {
  const rows = series.map((s, i) => `${swatch(s, 8, 6 + i * KEY_ROW)}${text(36, 17 + i * KEY_ROW, s.name, { size: 12 })}`).join("");
  return `<g class="legend-key" transform="translate(${num(x)} ${num(y)})">${rows}</g>`;
}

export const keyFigure = (series) => svg(keyWidth(series), keyHeight(series), keyGroup(series, 0, 0));

const tickLabel = (v) => (Number.isInteger(v) ? v.toLocaleString("en-US") : String(Number(v.toFixed(Math.abs(v) < 10 ? 2 : 1))));

export function histogramFigure({ bins, title, xLabel, yLabel = "Count", series, integer = false, showKey = false }) {
  const [bar] = series;
  const width = Math.max(560, showKey ? keyWidth(series) + 80 : 0);
  const margin = { top: 44, right: 24, left: 70 };
  const plotW = width - margin.left - margin.right;
  const plotH = 220;
  const base = margin.top + plotH;
  const maxCount = Math.max(1, ...bins.map((b) => b.count));
  const yTicks = [...new Set([0, 1, 2, 3, 4].map((i) => Math.round((maxCount / 4) * i)))];
  const barW = plotW / bins.length;
  const binWidth = bins.length === 1 ? 0 : integer ? bins[0].end - bins[0].start + 1 : bins[0].end - bins[0].start;
  const total = bins.reduce((sum, b) => sum + b.count, 0);
  let body = text(margin.left, 24, title, { size: 15, weight: 700 });
  for (const t of yTicks) {
    const y = base - (t / maxCount) * plotH;
    body += `<line x1="${margin.left}" y1="${num(y)}" x2="${margin.left + plotW}" y2="${num(y)}" stroke="${GRID}"/>`;
    body += text(margin.left - 8, y + 4, t.toLocaleString("en-US"), { size: 11, anchor: "end", fill: MUTED });
  }
  bins.forEach((b, i) => {
    const h = (b.count / maxCount) * plotH;
    const range = b.start === b.end ? tickLabel(b.start) : `${tickLabel(b.start)} to ${tickLabel(b.end)}`;
    // A lone bin is drawn narrow, so it reads as a bar and not as a filled panel.
    const drawn = bins.length === 1 ? barW * 0.3 : Math.max(1, barW - 2);
    body += `<rect class="bar" x="${num(margin.left + i * barW + (barW - drawn) / 2)}" y="${num(base - h)}" width="${num(drawn)}" height="${num(h)}" fill="${bar.color}"><title>${esc(`${range}: ${b.count}`)}</title></rect>`;
  });
  body += `<path d="M${margin.left} ${margin.top}V${base}H${margin.left + plotW}" fill="none" stroke="${INK}" stroke-width="1.25"/>`;
  // Ticks sit on bin edges; a single bin, or bins one unit wide, are labelled by value at the centre.
  const centred = bins.length === 1 || (integer && binWidth === 1);
  const every = Math.ceil(bins.length / 6);
  const edges = bins.map((b, i) => ({ at: i + (centred ? 0.5 : 0), value: b.start }));
  if (!centred) edges.push({ at: bins.length, value: integer ? bins[bins.length - 1].end + 1 : bins[bins.length - 1].end });
  edges.forEach((e, i) => {
    if (i % every) return;
    const x = margin.left + e.at * barW;
    body += `<line x1="${num(x)}" y1="${base}" x2="${num(x)}" y2="${base + 5}" stroke="${INK}"/>`;
    body += text(x, base + 19, tickLabel(e.value), { size: 11, anchor: "middle", fill: MUTED });
  });
  body += text(margin.left + plotW / 2, base + 40, xLabel, { size: 12, weight: 700, anchor: "middle" });
  body += text(18, margin.top + plotH / 2, yLabel, { size: 12, weight: 700, anchor: "middle", rotate: -90 });
  const caption = `n = ${total.toLocaleString("en-US")}; ${bins.length === 1 ? (bins[0].start === bins[0].end ? "all values equal" : "one bin") : `bin width ${tickLabel(binWidth)}${integer ? "" : " (approx.)"}, each bin includes its left edge`}`;
  body += text(margin.left, base + 58, caption, { size: 11, fill: MUTED });
  let height = base + 70;
  if (showKey) {
    body += keyGroup(series, margin.left - 8, height - 6);
    height += keyHeight(series);
  }
  return svg(width, height, body);
}

export const ORF_TRACKS = 12;
export const ORFS_PER_TRACK = 200;

// The records and ORFs that will be drawn: file order, longest ORFs first.
export function orfTracks(records, orfs) {
  const byRecord = new Map();
  for (const orf of orfs) {
    if (!byRecord.has(orf.recordIndex)) byRecord.set(orf.recordIndex, []);
    byRecord.get(orf.recordIndex).push(orf);
  }
  const tracks = records.slice(0, ORF_TRACKS).map((record, i) => {
    const all = byRecord.get(i) || [];
    return { id: record.id, length: record.sequence.length, total: all.length, orfs: [...all].sort((a, b) => b.lengthNt - a.lengthNt).slice(0, ORFS_PER_TRACK) };
  });
  const shown = tracks.reduce((sum, t) => sum + t.orfs.length, 0);
  return { tracks, shown, total: orfs.length, records: records.length };
}

export function orfSeries(tracks) {
  const series = [
    { name: "Forward strand ORF (+), above the line", color: OKABE_ITO.blue, shape: "box" },
    { name: "Reverse strand ORF (-), below the line", color: OKABE_ITO.vermillion, shape: "box" },
  ];
  const partial = tracks.flatMap((t) => t.orfs.filter((o) => o.partialStart || o.partialStop));
  const fills = [["+", series[0].color], ["-", series[1].color]].filter(([strand]) => partial.some((o) => o.strand === strand)).map(([, color]) => color);
  if (partial.length) series.push({ name: "Partial ORF (runs off the sequence end)", color: INK, shape: "dashed", fills });
  return series;
}

const niceStep = (length) => {
  const raw = length / 6;
  const power = 10 ** Math.floor(Math.log10(Math.max(1, raw)));
  return Math.max(1, [1, 2, 5, 10].map((m) => m * power).find((s) => s >= raw) || 10 * power);
};

export function orfFigure({ tracks, shown, total, records, series, title = "Open reading frames", showKey = false }) {
  const width = 900;
  const left = 24;
  const plotW = width - 2 * left - 16;
  const lane = 9;
  const trackH = 92;
  const [forward, reverse, partial] = series;
  let body = text(left, 24, title, { size: 15, weight: 700 });
  body += text(left, 42, `Showing ${shown.toLocaleString("en-US")} of ${total.toLocaleString("en-US")} ORFs on ${tracks.length} of ${records} record(s)${shown < total ? "; longest first" : ""}. Position in bp (1-based); each lane is one reading frame.`, { size: 11, fill: MUTED });
  tracks.forEach((track, i) => {
    const top = 56 + i * trackH;
    const axis = top + 16 + lane * 3 + 2;
    const x = (position) => left + (position / Math.max(1, track.length)) * plotW;
    body += text(left, top + 10, `${track.id}: ${track.length.toLocaleString("en-US")} bp, ${track.orfs.length} of ${track.total} ORF(s)`, { size: 11, weight: 700 });
    body += `<line x1="${left}" y1="${axis}" x2="${left + plotW}" y2="${axis}" stroke="${INK}"/>`;
    for (const orf of track.orfs) {
      const frame = Math.abs(orf.frame) - 1;
      const plus = orf.strand === "+";
      const y = plus ? axis - (frame + 1) * lane : axis + 2 + frame * lane;
      const isPartial = orf.partialStart || orf.partialStop;
      body += `<rect class="orf" x="${num(x(orf.start - 1))}" y="${y}" width="${num(Math.max(1.5, x(orf.end) - x(orf.start - 1)))}" height="${ORF_HEIGHT}" fill="${plus ? forward.color : reverse.color}"${isPartial && partial ? ` ${outline(partial.color)}` : ""}><title>${esc(`${orf.orfId}: ${orf.start}-${orf.end} (${orf.lengthNt} nt)`)}</title></rect>`;
    }
    const step = niceStep(track.length);
    const ticks = [];
    for (let v = 0; v <= track.length; v += step) ticks.push(v);
    // Always label the true end; drop a tick that would collide with it.
    if (ticks[ticks.length - 1] !== track.length) {
      if (track.length - ticks[ticks.length - 1] < step * 0.4) ticks.pop();
      ticks.push(track.length);
    }
    for (const v of ticks) {
      const tickY = axis + lane * 3 + 4;
      body += `<line x1="${num(x(v))}" y1="${tickY}" x2="${num(x(v))}" y2="${tickY + 4}" stroke="${INK}"/>`;
      body += text(x(v), tickY + 15, v.toLocaleString("en-US"), { size: 10, anchor: v === 0 ? "start" : v === track.length ? "end" : "middle", fill: MUTED });
    }
  });
  let height = 56 + tracks.length * trackH + 6;
  if (showKey) {
    body += keyGroup(series, left - 8, height);
    height += keyHeight(series) + 4;
  }
  return svg(width, height, body);
}
