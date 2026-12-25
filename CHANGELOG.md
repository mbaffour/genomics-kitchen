# Changelog

## 0.3.1

Third round of the December loop and its close-out (see `LOOP-2026-12.md`).

### Numbers change

- Numbers change: ReadLens `gcPercent` and `meanPerRecordGcPercent` are n/a
  (`null` in JSON) when no record has an A, C, G, T or U, and `nPercent` is n/a
  when there are no bases at all. A file of `NNNNNN` showed GC 0%.
- Numbers change: the broken FASTQ record count. A header on its own after a
  read with a short quality, or a header with a space after a read with no
  quality, is now its own broken record (2 excluded, was 1). A quality line
  starting with `@` under a missing `+` line is no longer counted as a second
  record (1 excluded, was 2). Kept reads and their statistics do not change.
  Still counted as one: a header without spaces on its own after a read with no
  quality, and a record without its `@` straight after a record that is cut
  short. The warning now says that such records can be counted as one.
- Numbers change: SeqCompare "ID + sequence" no longer applies the
  reverse-complement option, which reversed the joined ID and sequence. With the
  option on it now gives the same keys, counts and `key_hash` as with it off.
  `>AAAC` / `TTT` against `>AAA` / `GTTT` gave 1 core key, now 0; the IDs
  `iso_t` and `iso_u` with one sequence gave 1 core key, now 2 file-specific
  (T and U have the same complement, so sequences differing only in T and U
  could merge the same way). Where no records had merged, counts do not change,
  but `key_hash` and the keys in the JSON export can.

### Fixed

- Grouped SeqCompare warnings name the file and record, and records whose IDs
  differ by letters are grouped.
- The ReadLens methods text states the Q threshold used (20) when the field is
  left blank.
- Putting a setting back to what the run used no longer leaves the results
  marked as out of date.
- Methods text no longer says reverse-complement matching was on where it was
  not applied (SeqSieve and SeqCompare "ID + sequence", protein input), and no
  longer lists
  sequence options for matching by ID, which is case-sensitive.
- The in-app Blog page no longer promises a SeqCompare "subset" report.
- The browser check no longer fails at random on a busy machine.

## 0.3.0

Improvement loop, December 2026 (see `LOOP-2026-12.md`).

### Numbers change

- Numbers change: ORFScout `length_aa` no longer counts the stop codon.
  `ATGAAACCCTAA` is 3 aa (was 4); every complete ORF drops by 1.
- Numbers change: a GTG or TTG start is translated as M in start-to-stop mode
  (`GTGAAACCCTAA` gives `MKP`, was `VKP`).
- Numbers change: partial ORFs. `partial_start` now means the ORF runs off the
  5' edge without a start, and such ORFs are now reported when partial ORFs are
  on. 3' partials end on a whole codon and report no out-of-frame stop.
  Stop-to-stop edge intervals are left out when partial ORFs are off.
- Numbers change: ORF coordinates count every character of the sequence, so
  `AC--GT--CCATGAAACCCTAACC` reports 11-22 (was 7-18).
- Numbers change: six-frame translation mode calls no ORFs. A minimum ORF length
  of 0 or blank is refused (it silently meant 90).
- Numbers change: a blank line in a FASTQ no longer creates or corrupts reads
  (3 Q40 reads plus a blank line: 3 reads, mean Q 40; was 4 reads, mean Q 30).
  Broken records are left out of statistics and exports, and counted and
  listed one by one (50 broken reads in a row: 50 excluded, not 1). Where the
  file no longer shows where one broken record ends and the next begins, two
  are counted as one (see 0.3.1).
  A record cut off after its `+` line is still read as whole, as before, if the
  next header is exactly as long as its sequence.
- Numbers change: ReadLens GC and N are pooled over bases (a 100 kb record at
  80% GC plus three 200 nt AT records: 79.52%, was 20.00%). The per-record mean
  is shown separately.
- Numbers change: length histograms use whole-number bins (100 reads of 150 nt:
  one bin, was 12 bins up to 162); all-equal GC or quality values give one bin.
- Numbers change: ReadLens now applies the N-content and minimum-length warning
  limits, and reverse-complement duplicate matching.
- Numbers change: SeqCompare pairwise counts use the full keys, not a 32-bit
  hash (two colliding 30-mers: 0 shared, Jaccard 0; was 1 and 1). `key_id` is
  now sequential; the hash is in `key_hash`. Two files with one name get two
  columns. FASTA headers name files by label, not `file_1`.
- Numbers change: HMMForge length outliers use Q1 - 1.5 IQR and Q3 + 1.5 IQR,
  at least 5% of the median from it (was median +/- 1.5 IQR). Lengths 299 to 302
  among 300s are no longer dropped. Maximum percent X or gaps of 0 means 0.
- Numbers change: peptide mass is blank when X, B or Z is present (`GXG` was
  132.12, the mass of `GG`); U and O are counted, and J is counted with the
  Leu/Ile mass (`GJG` 245.27, was 132.12).
- Numbers change: sequence type is decided by proportion (5,000 nt plus one X is
  DNA, was Protein; `MKRSTVDGHNAY` is Protein, was DNA).
- Numbers change: digits and spaces inside FASTA sequence lines are not counted.
- Numbers change: a zero-length FASTQ read has a blank mean quality and is left
  out of the mean read quality and the low-quality count (it counted as Q0; one
  Q40 read plus one empty read is now mean Q 40 with 0 low-quality reads, was
  mean Q 20 with 1).
- Numbers change: a record with no A, C, G, T or U has a blank `gc_percent` and
  is left out of the GC histogram and the per-record GC mean (it counted as 0%;
  `GC` plus `NN` records now give a per-record mean of 100%, was 50%).

### Renamed or changed fields in exports

- ReadLens summary: `exactDuplicateSequences` is `duplicateSequenceGroups` (the
  count of groups, as before) with `recordsInDuplicateGroups` beside it;
  `overallMeanQuality` is `meanReadQuality`; `warnings` no longer counts the
  fixed scientific notes.
- HMMForge JSON: `lowComplexityRegions` is `lowComplexityWindows` (same count);
  `molecularWeightNote` is new.

### Added

- Legend keys for every figure: standalone key (SVG, PNG), key placed on the
  figure, and legend text.
- ORF map as an exportable figure with one track per record and position ticks.
- Drag and drop, paste box, busy and failed states, stale-result notice.
- "Send to" buttons now deliver the output; tools keep their input and results
  while you move between pages; browser Back and links work.
- HMMForge option to remove alignment gaps. ReadLens invalid-character table.
- `npm run test:browser`: drives the built app in headless Chrome (also in CI).

### Fixed

- SeqSieve and ORFScout no longer crash on very large inputs.
- Figures export readably on white in either theme.
- Exports end with a newline and are built only when downloaded.
- An output too large to build in the browser now gives a message, in its tab
  and by the export and send buttons, instead of doing nothing or blanking the
  app. A tool that fails to draw no longer takes the other tools with it.
- The standalone legend key is wide enough for long upper-case file names, and
  the partial-ORF entry shows the fill and outline the map draws.
- Plain messages for gzip files, FASTQ given to a FASTA tool, and protein or
  nucleotide input to the wrong tool. ORFScout accepts RNA.
- Phone and 1280x800 layout; the Workflow panel no longer covers buttons.
- Reports and methods text describe the actual input and settings.
- Removed SeqCompare settings that did nothing (minimum file presence,
  representative source).

## 0.2.0

Fixes from the 2026-09 audit (see `AUDIT-2026-09.md`).

- Fixed `estimateMolecularWeight` double-counting a water molecule and
  over-reporting every peptide's mass by 18.02 Da (e.g. Gly-Gly was 150.14 Da,
  now correctly 132.12 Da). Affects HMMForge's exported per-record data.
- Fixed `Math.min(...)`/`Math.max(...)` crashing with `RangeError: Maximum
  call stack size exceeded` on large arrays (~125k+ elements) in
  `statsUtils.js`, `calculateLengthStats`, and HMMForge's length-range
  summary — replaced with manual loops. Affects ReadLens QC on large FASTQ
  files.
- Fixed ORFScout's "Bacterial/archaeal/plastid code" option being inert:
  selecting it now adds GTG/TTG as recognized start codons (NCBI table 11's
  actual difference from the standard code), instead of silently
  reproducing the standard code's output.
- Fixed `reverseComplement` uppercasing its input (destroying soft-masking)
  and substituting unmappable characters with `N` (a lossy, non-involutive
  substitution). Case and unmappable characters are now preserved.
- Renamed the HMMForge field `approximatePI` to `chargeIndex` (and
  `estimateIsoelectricPointSimple` to `estimateChargeIndex`) — it is a
  clamped linear function of net charge fraction, not a computed isoelectric
  point, and the old name invited it to be read as one.
- Added `npm test` (runs `src/lib/validationTests.js`) and wired it into the
  GitHub Actions deploy workflow before `npm run build`, so the validation
  suite now actually gates deployment.
- Moved `vite` and `@vitejs/plugin-react` from `dependencies` to
  `devDependencies` — they are build tooling, not runtime dependencies of the
  deployed static app.
- `PROTEIN_ALPHABET` now accepts J (Leu/Ile ambiguity), U (selenocysteine),
  and O (pyrrolysine), matching SeqSieve's protein alphabet.

## 0.1.0

- Initial release of Genomics Kitchen.
- Added SeqSieve exact deduplication.
- Added ReadLens FASTA/FASTQ QC.
- Added SeqCompare multi-file FASTA comparison.
- Added ORFScout ORF discovery and six-frame translation.
- Added HMMForge protein-family preparation and HMMER command recipes.
- Added Validation page.
- Added browser-only local processing and GitHub Pages deployment.
