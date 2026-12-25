# Genomics Kitchen

[![Deploy Genomics Kitchen to GitHub Pages](https://github.com/mbaffour/genomics-kitchen/actions/workflows/deploy.yml/badge.svg)](https://github.com/mbaffour/genomics-kitchen/actions/workflows/deploy.yml)

**Prepare clean sequence data.**

Genomics Kitchen is a browser-based sequence preparation suite for FASTA and FASTQ files, with local-only tools for deduplication, quality inspection, multi-file sequence comparison, ORF discovery, and HMM-ready protein family cleanup.

Live demo: <https://mbaffour.github.io/genomics-kitchen/>

## Screenshots

Screenshots live in `docs/screenshots/`.

![Genomics Kitchen home](docs/screenshots/home.png)
![SeqSieve](docs/screenshots/seqsieve.png)
![ReadLens](docs/screenshots/readlens.png)
![SeqCompare](docs/screenshots/seqcompare.png)
![ORFScout](docs/screenshots/orfscout.png)
![HMMForge](docs/screenshots/hmmforge.png)

## Privacy

Genomics Kitchen processes files locally in your browser. Sequence data are not uploaded to a server. The app has no backend, no tracking, no analytics, and no hidden network calls.

## Tools

- **SeqSieve:** exact FASTA/FASTQ deduplication with counts, mapping tables, duplicate groups, and reports.
- **ReadLens:** sequence length, composition, FASTQ quality, duplicate estimates, and parser warnings.
- **SeqCompare:** multi-file FASTA comparison for core, accessory, file-specific, presence/absence (with each key's file membership pattern), and pairwise overlap outputs.
- **ORFScout:** six-frame translation and ORF discovery with 1-based inclusive coordinates.
- **HMMForge:** protein family cleanup, safe IDs, filtering reports, and MAFFT/HMMER command recipes.

## Supported Formats

FASTA, multi-FASTA, FASTQ four-line records, protein FASTA, nucleotide FASTA, TSV, JSON, text reports, and shell command recipes.

## Scientific Notes

SeqSieve performs exact deduplication. It is not a replacement for CD-HIT, MMseqs2, VSEARCH, or other approximate similarity-clustering tools when the goal is to group non-identical sequences by percent identity or coverage.

SeqCompare compares exact keys across files. Shared exact sequence identity is not the same as evolutionary homology. Core sequences are present in every uploaded file. Accessory sequences are present in at least two but not all files. File-specific sequences are present in exactly one file. Shared-by-subset membership is given by the exact file membership pattern of each key. The presence/absence matrix has one row per unique comparison key. Pairwise overlap reports shared counts and Jaccard similarity.

ReadLens GC and N percentages are pooled over all bases (GC over A, C, G, T/U; N over non-gap characters). HMMForge length outliers are those outside Q1 - 1.5 IQR to Q3 + 1.5 IQR, with each limit at least 5% of the median from the median. A sequence set is taken as nucleotide when at least 90% of its letters are A, C, G, T, U or N (or it uses only IUPAC codes with at least 70% of those); set the type by hand if that is wrong.

ORFScout coordinates are 1-based positions in the sequence as given (gap characters count; digits and spaces in FASTA lines do not). Start-to-stop ORFs translate the initiator codon as M.

ORFScout predicts candidate ORFs, not gene annotations. Functional annotation requires homology, domains, synteny, expression, or experimental evidence.

HMMForge prepares protein FASTA files and command recipes for external alignment and HMMER workflows. It does not run MAFFT or HMMER in the browser. Its per-record `chargeIndex` value is a clamped linear function of net charge fraction (K/R/H vs D/E composition), not a computed isoelectric point — it has no pKa model and no charge-vs-pH solve, and should not be read as a pI value.

ORFScout's bacterial/archaeal/plastid code (NCBI table 11) uses the same amino-acid assignments as the standard code — table 11 differs from table 1 only in which codons may initiate translation, so selecting it changes ORFScout's start-codon set (adding GTG/TTG to ATG), not the translated amino acids.

FASTQ deduplication can alter apparent abundance. Keep mapping and count tables.

## Outputs

Each tool produces methods-ready text, summary TXT, reproducibility JSON, TSV tables, and relevant FASTA/FASTQ outputs. Filenames follow `genomics-kitchen_TOOL_INPUT_KIND_YYYYMMDD_HHMM.ext` (SeqCompare has several inputs, so no INPUT part).

Every figure (the ReadLens histograms and the ORFScout map) saves as SVG and PNG on a white background, with a legend key in the same formats, ready-to-paste legend text, and a switch that places the key on the figure.

## Example Workflows

- Protein family to HMM: ReadLens -> SeqSieve -> HMMForge -> MAFFT/HMMER.
- Phage genome exploration: ORFScout -> HMMForge.
- Multi-file sequence comparison: SeqSieve -> SeqCompare.
- QC before downstream analysis: ReadLens -> SeqSieve.

## Tutorials

See `docs/tutorials/` for tool-specific tutorials and workflow guides.

## Methods Language

Example: “Multiple FASTA sequence sets were compared using SeqCompare within Genomics Kitchen v0.3.1. Sequences were compared by exact normalized sequence identity. Core sequences were defined as comparison keys present in all uploaded files, accessory sequences as keys present in at least two but not all files, and file-specific sequences as keys present in only one file. Original identifiers, file membership patterns, and per-file counts were preserved in exported tables.”

## Browser Limitations

Large files are limited by browser memory. Genomics Kitchen warns above 50 MB and strongly warns above 250 MB. Large tables are previewed in the UI and exported in full.

## Validation

`npm test` runs the checks below; after `npm run build`, `npm run test:browser`
drives the app in an installed Chrome or Chromium (set `CHROME` to its path if it
is not found).

Open the Validation page to run parser, reverse-complement, translation, ORF coordinate, deduplication, QC, comparison, HMMForge, and export checks.

## Development

```bash
npm install
npm run dev
npm run build
npm run preview
```

## GitHub Pages Deployment

Push to `main`. In repository Settings -> Pages, select GitHub Actions as the source if needed. The workflow in `.github/workflows/deploy.yml` builds the Vite app with `base: "/genomics-kitchen/"` and deploys `dist`.

Deployment URL: <https://mbaffour.github.io/genomics-kitchen/>

## Report Bugs and Request Features

Open an issue at <https://github.com/mbaffour/genomics-kitchen/issues>. Include the tool, browser/OS, input format, expected behavior, observed behavior, screenshots if possible, and a small non-sensitive example file if safe.

## Contributing

See `CONTRIBUTING.md`.

## License

MIT License.

## Citation

See `CITATION.cff`.
