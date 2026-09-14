# Changelog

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
