const LABELS = {
  totalLetters: "Total letters", n50: "N50", gcPercent: "GC % (all bases pooled)", nPercent: "N % (all bases pooled)", meanPerRecordGcPercent: "Mean per-record GC %",
  duplicateIds: "Duplicated IDs", duplicateSequenceGroups: "Duplicate sequence groups", recordsInDuplicateGroups: "Records in those groups", excludedRecords: "Broken records excluded",
  meanReadQuality: "Mean of per-read mean Q", lowQualityReads: "Low-quality reads", invalidCharacterRecords: "Records with invalid characters", warnings: "Data warnings",
  duplicateGroups: "Duplicate groups (2 or more)", duplicateRecordsCollapsed: "Duplicate records collapsed", percentRedundancy: "Redundancy %", largestDuplicateGroup: "Largest group",
  orfsFound: "ORFs found", forwardOrfs: "Forward-strand ORFs", reverseOrfs: "Reverse-strand ORFs", framesTranslated: "Frames translated", minimumOrfNtUsed: "Minimum ORF length used (nt)", longestOrf: "Longest ORF (nt)", meanOrfLength: "Mean ORF length (nt)", totalLength: "Total length (nt)",
  medianLength: "Median length (aa)", lengthRange: "Length range (aa)", collapsedDuplicates: "Duplicates collapsed", lengthFenceLow: "Length outlier below (aa)", lengthFenceHigh: "Length outlier above (aa)",
};
const sentence = (key) => { const words = key.replace(/([A-Z])/g, " $1").toLowerCase(); return words[0].toUpperCase() + words.slice(1); };

export default function ResultPlate({ title = "Results Summary", summary = {} }) {
  return (
    <section className="panel result-plate">
      <p className="panel-kicker">{title}</p>
      <div className="stat-grid">
        {Object.entries(summary).map(([key, value]) => <div className="stat" key={key}><span>{LABELS[key] || sentence(key)}</span><strong>{formatValue(value)}</strong></div>)}
      </div>
    </section>
  );
}
function formatValue(value) {
  if (value === null) return "n/a";
  if (typeof value === "number") return Number.isInteger(value) ? value.toLocaleString() : value.toFixed(2);
  return String(value ?? "");
}
