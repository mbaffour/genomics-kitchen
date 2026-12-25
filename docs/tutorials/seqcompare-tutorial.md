# Using SeqCompare to compare multiple FASTA files

SeqCompare compares two or more FASTA files by exact sequence, parsed ID, or full record.

Core sequences are present in all files. Accessory sequences are present in at least two but not all files. File-specific sequences are present in exactly one file. Shared-by-subset membership is the `file_membership_pattern` column: one 0 or 1 per file, in load order. The presence/absence matrix has one row per unique comparison key. Pairwise overlap reports shared keys and Jaccard similarity.

## Steps

1. Load two or more FASTA files (choose, drop or paste). Files with the same name are told apart as `name` and `name (2)`.
2. Choose sequence type and comparison key.
3. Set normalization options.
4. Click Compare sequence sets.
5. Review the core, accessory and file-specific counts, the pairwise table and the presence pattern of each key.
6. Export FASTA and TSV files.

Exact overlap is not proof of homology. Similar non-identical sequences require alignment, clustering, or homology tools.
