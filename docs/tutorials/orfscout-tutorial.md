# Using ORFScout to find ORFs and translate sequences

ORFScout scans nucleotide FASTA records for candidate open reading frames and six-frame translations. ORF prediction is not gene annotation.

Choose genetic code, start codons, stop codons, minimum ORF length, search mode, partial-ORF handling, and strand. Coordinates are reported as 1-based inclusive positions and reverse-strand ORFs are mapped back to original sequence coordinates.

In start-to-stop mode the initiator codon is translated as M. `length_nt` includes the stop codon; `length_aa` does not. A partial ORF runs off an end of the sequence: `partial_start` means no start codon before the 5' edge, `partial_stop` means no stop codon before the 3' edge. Six-frame translation mode calls no ORFs.

The ORF map has one track per record (the first 12 records, up to 200 ORFs each, longest first; it says how many are shown) and saves as SVG or PNG with a legend key.

Export ORF nucleotide FASTA, ORF protein FASTA, ORF table TSV, six-frame translation FASTA, report, and JSON.
