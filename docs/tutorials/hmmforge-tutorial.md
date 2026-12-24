# Using HMMForge to prepare protein families for HMM workflows

HMMForge prepares protein FASTA files for external alignment and profile HMM workflows. It does not run MAFFT or HMMER in the browser.

Use exact deduplication, length filters, ambiguity filters, terminal-stop trimming, safe alignment IDs, and outlier flagging. Review kept, flagged, removed, duplicate, and mapping tables before building an HMM.

Length outliers lie outside Q1 - 1.5 IQR to Q3 + 1.5 IQR, with each limit at least 5% of the median away from the median; the limits used are shown with the results. Alignment gaps are kept unless "Remove alignment gaps" is on.

Export cleaned FASTA, removed FASTA, flagged FASTA, safe ID mapping TSV, duplicate mapping TSV, sequence QC TSV, workflow commands, report, and JSON.
