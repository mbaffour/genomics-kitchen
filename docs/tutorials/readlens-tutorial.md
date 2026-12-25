# Using ReadLens to inspect FASTA/FASTQ quality

ReadLens reports length, composition, duplicate estimates, parser warnings, invalid characters, and FASTQ Phred+33 quality metrics.

For FASTA, review record count, total letters, min/mean/median/max length, N50 for nucleotide files, GC/N content, invalid characters, duplicate IDs, and exact duplicate sequences.

For FASTQ, review read length, mean quality, low-quality reads, GC/N content, duplicate reads, and quality mismatch warnings.

Duplicate reads are not automatically bad. Protein files should not use GC/N as biological metrics.

GC and N percentages are pooled over all bases; the mean of the per-record GC values is listed separately.

Export the report (TXT), reproducibility JSON, record metrics TSV, duplicate sequence TSV, warnings TSV and, when there are any, invalid characters TSV. Each histogram saves as SVG, PNG or CSV, with a legend key (SVG, PNG), legend text, and a switch that places the key on the figure.
