import { parseFASTA } from "./fastaParser.js";
import { canonicalizeForReverseComplement, detectSequenceType, normalizeSequence, simpleHash } from "./sequenceUtils.js";
import { exportFASTA, exportTSV } from "./exporters.js";
import { jaccard, pairwise } from "./statsUtils.js";
import { generateMethods, generateReport, reproducibilityJSON } from "./reportGenerator.js";
import { assertNotFASTQ } from "./inputCheck.js";
import { fileStem, uniqueLabels } from "./labels.js";
import { lazyExports } from "./lazy.js";

export function compareFastaTexts(inputs, settings = {}) {
  const requested = inputs.map((input) => String(input.label ?? "").trim() || fileStem(input.name));
  const labels = uniqueLabels(requested);
  const parsedFiles = inputs.map((input, i) => {
    assertNotFASTQ(input.text, "SeqCompare");
    const parsed = parseFASTA(input.text);
    return { fileId: `file_${i + 1}`, fileName: input.name, displayLabel: labels[i], records: parsed.records, warnings: parsed.warnings };
  });
  const sequenceType = settings.sequenceType === "Auto" || !settings.sequenceType ? detectSequenceType(parsedFiles.flatMap((f) => f.records)) : settings.sequenceType;
  const fileKeyMaps = buildFileKeyMaps(parsedFiles, { ...settings, sequenceType });
  const globalKeys = buildGlobalPresenceMatrix(fileKeyMaps);
  const classified = classifyCoreAccessorySpecific(globalKeys, parsedFiles);
  const overlap = calculatePairwiseOverlap(parsedFiles, globalKeys);
  const ranked = [...overlap].sort((a, b) => b.jaccard - a.jaccard);
  const tied = ranked.length > 1 && ranked[0].jaccard === ranked[ranked.length - 1].jaccard;
  const pairName = (pair) => (!pair ? "" : tied ? `All pairs equal (Jaccard ${pair.jaccard})` : `${pair.fileA} / ${pair.fileB}`);
  const summary = {
    files: parsedFiles.length,
    totalRecords: parsedFiles.reduce((sum, f) => sum + f.records.length, 0),
    totalUniqueKeys: globalKeys.length,
    coreKeys: classified.core.length,
    accessoryKeys: classified.accessory.length,
    fileSpecificKeys: classified.fileSpecific.length,
    largestFile: parsedFiles.reduce((best, f) => f.records.length > (best.records?.length || -1) ? f : best, {}).displayLabel,
    mostSimilarPair: pairName(ranked[0]),
    leastSimilarPair: pairName(ranked[ranked.length - 1]),
    warnings: 0,
  };
  const warnings = [
    ...labels.flatMap((label, i) => (label === requested[i] ? [] : [`Two files or columns would have been named "${requested[i]}"; file ${i + 1} (${inputs[i].name}) is shown as "${label}".`])),
    ...parsedFiles.flatMap((f) => f.warnings.map((w) => `${f.displayLabel}: ${w}`)),
  ];
  summary.warnings = warnings.length;
  const caveats = [
    "Exact multi-file overlap is not proof of homology.",
    "Similar but non-identical sequences require alignment or clustering tools.",
    ...(settings.reverseComplement ? ["Reverse-complement-aware comparison is for nucleotide sequences only."] : []),
    ...(settings.compareBy === "id" ? ["Header formats may affect ID-based comparison across pipelines."] : []),
  ];
  const input = { files: parsedFiles.map((f) => ({ fileId: f.fileId, label: f.displayLabel, fileName: f.fileName, records: f.records.length })) };
  const methods = generateMethods("SeqCompare", settings, { ...summary, sequenceType });
  const matrixColumns = ["key_id", "representative_id", "representative_length", "presence_count", "file_membership_pattern", ...labels, ...labels.map((l) => `count_in_${l}`), "key_hash"];
  const matrixRows = () => globalKeys.map((g) => ({
    key_id: g.globalKeyId,
    representative_id: g.representativeId,
    representative_length: g.representativeLength,
    presence_count: g.presentInFiles.length,
    file_membership_pattern: g.membershipPattern,
    ...Object.fromEntries(parsedFiles.map((f) => [f.displayLabel, g.countsByFile[f.fileId] ? 1 : 0])),
    ...Object.fromEntries(parsedFiles.map((f) => [`count_in_${f.displayLabel}`, g.countsByFile[f.fileId] || 0])),
    key_hash: g.keyHash,
  }));
  const labelOf = Object.fromEntries(parsedFiles.map((f) => [f.fileId, f.displayLabel]));
  const fasta = (keys) => () => exportFASTA(keys.map((g) => exportRecord(g, labelOf)));
  return {
    parsedFiles,
    sequenceType,
    globalKeys,
    ...classified,
    pairwise: overlap,
    summary,
    warnings,
    caveats,
    exports: lazyExports({
      ...(classified.core.length ? { coreFasta: fasta(classified.core) } : {}),
      ...(classified.accessory.length ? { accessoryFasta: fasta(classified.accessory) } : {}),
      ...(classified.fileSpecific.length ? { fileSpecificFasta: fasta(classified.fileSpecific) } : {}),
      presenceTsv: () => exportTSV(matrixRows(), matrixColumns),
      pairwiseTsv: () => exportTSV(overlap, ["fileA", "fileB", "keysA", "keysB", "sharedKeys", "onlyA", "onlyB", "jaccard", "percentAInB", "percentBInA"]),
      summaryReport: () => generateReport({ toolName: "SeqCompare", input, settings, summary, warnings, caveats, methods }),
      json: () => JSON.stringify(reproducibilityJSON({ toolName: "SeqCompare", input, settings, summary, warnings, caveats, globalKeys }), null, 2),
    }),
    methods,
  };
}

export function buildFileKeyMaps(parsedFiles, options) {
  return parsedFiles.map((file) => {
    const keyToRecordsMap = new Map();
    file.records.forEach((record) => {
      let key = options.compareBy === "id" ? record.id : options.compareBy === "record" ? `${record.id}|${normalizeSequence(record.sequence, options)}` : normalizeSequence(record.sequence, options);
      if (options.compareBy !== "id" && options.compareBy !== "record" && options.reverseComplement && ["DNA", "RNA"].includes(options.sequenceType)) key = canonicalizeForReverseComplement(key, options.sequenceType).key;
      if (!keyToRecordsMap.has(key)) keyToRecordsMap.set(key, []);
      keyToRecordsMap.get(key).push(record);
    });
    return { ...file, keyToRecordsMap };
  });
}

export function buildGlobalPresenceMatrix(fileKeyMaps) {
  const global = new Map();
  fileKeyMaps.forEach((file) => {
    file.keyToRecordsMap.forEach((records, key) => {
      if (!global.has(key)) {
        const rep = records[0];
        global.set(key, {
          // Sequential, so it is unique; the 32-bit key_hash can collide.
          globalKeyId: `key_${String(global.size + 1).padStart(6, "0")}`,
          key,
          keyHash: simpleHash(key),
          representativeRecord: rep,
          representativeFileId: file.fileId,
          representativeId: rep.id,
          representativeHeader: rep.header,
          representativeSequence: rep.sequence,
          representativeLength: rep.sequence.length,
          presentInFiles: [],
          countsByFile: {},
          idsByFile: {},
          headersByFile: {},
        });
      }
      const item = global.get(key);
      item.presentInFiles.push(file.fileId);
      item.countsByFile[file.fileId] = records.length;
      item.idsByFile[file.fileId] = records.map((r) => r.id);
      item.headersByFile[file.fileId] = records.map((r) => r.header);
    });
  });
  const fileIds = fileKeyMaps.map((f) => f.fileId);
  return [...global.values()].map((g) => ({ ...g, absentFromFiles: fileIds.filter((id) => !g.presentInFiles.includes(id)), membershipPattern: fileIds.map((id) => g.presentInFiles.includes(id) ? "1" : "0").join("") }));
}

export function classifyCoreAccessorySpecific(globalKeys, files) {
  return {
    core: globalKeys.filter((g) => g.presentInFiles.length === files.length),
    accessory: globalKeys.filter((g) => g.presentInFiles.length > 1 && g.presentInFiles.length < files.length),
    fileSpecific: globalKeys.filter((g) => g.presentInFiles.length === 1),
    subsetGroups: Object.values(globalKeys.reduce((acc, g) => {
      acc[g.membershipPattern] ||= { pattern: g.membershipPattern, keys: [] };
      acc[g.membershipPattern].keys.push(g);
      return acc;
    }, {})),
  };
}

// Counted from file membership of each full key, never from its hash.
export function calculatePairwiseOverlap(files, globalKeys) {
  const size = files.map(() => 0);
  const shared = files.map(() => files.map(() => 0));
  const column = Object.fromEntries(files.map((f, i) => [f.fileId, i]));
  for (const g of globalKeys) {
    const present = g.presentInFiles.map((id) => column[id]);
    for (const i of present) {
      size[i] += 1;
      for (const j of present) shared[i][j] += 1;
    }
  }
  return pairwise(files, (a, b, i, j) => {
    const both = shared[i][j];
    const union = size[i] + size[j] - both;
    return { fileA: a.displayLabel, fileB: b.displayLabel, keysA: size[i], keysB: size[j], sharedKeys: both, onlyA: size[i] - both, onlyB: size[j] - both, jaccard: Number((union ? both / union : 0).toFixed(4)), percentAInB: size[i] ? (both / size[i] * 100).toFixed(2) : "0.00", percentBInA: size[j] ? (both / size[j] * 100).toFixed(2) : "0.00" };
  });
}

export const getKeysPresentInAllFiles = (globalKeys, files) => globalKeys.filter((g) => g.presentInFiles.length === files.length);
export const getKeysPresentInAtLeastNFiles = (globalKeys, n) => globalKeys.filter((g) => g.presentInFiles.length >= n);
export const getKeysPresentOnlyInFile = (globalKeys, fileId) => globalKeys.filter((g) => g.presentInFiles.length === 1 && g.presentInFiles[0] === fileId);
export const getKeysPresentInSelectedFiles = (globalKeys, fileIds, exactPattern = false) => globalKeys.filter((g) => exactPattern ? g.presentInFiles.length === fileIds.length && fileIds.every((id) => g.presentInFiles.includes(id)) : fileIds.every((id) => g.presentInFiles.includes(id)));
export const calculateJaccard = (a, b) => jaccard(a, b);
export const exportMultiCompareResults = (result) => result.exports;

function exportRecord(g, labelOf) {
  const names = (ids) => ids.map((id) => labelOf[id].replace(/\s+/g, "_"));
  const counts = g.presentInFiles.map((id) => `${labelOf[id].replace(/\s+/g, "_")}:${g.countsByFile[id]}`);
  return { id: g.representativeId, header: `${g.representativeHeader} presence_count=${g.presentInFiles.length} files_present=${names(g.presentInFiles).join(",")} counts_by_file=${counts.join(",")}`, sequence: g.representativeSequence };
}
