// Checks that run before parsing, so a wrong kind of file gives a plain message
// instead of an empty or wrong result.
export function assertReadableText(text = "") {
  const head = String(text).slice(0, 4096);
  if (head.charCodeAt(0) === 0x1f && (head.charCodeAt(1) === 0x8b || head.charCodeAt(1) === 0xfffd)) {
    throw new Error("This file is gzip-compressed. Unzip it first (for example: gunzip file.fastq.gz), then load the unzipped file.");
  }
  if (head.includes("\u0000")) {
    throw new Error("This does not look like a plain text file (it contains binary data or is UTF-16). Save it as plain UTF-8 FASTA or FASTQ and load it again.");
  }
}

export const looksLikeFASTQ = (text = "") => /^\s*@[^\n\r]*(\r\n|\n|\r)[^\n\r]*(\r\n|\n|\r)\+/.test(String(text).slice(0, 100000));

export function assertNotFASTQ(text, toolName) {
  if (looksLikeFASTQ(text)) throw new Error(`This looks like a FASTQ file. ${toolName} reads FASTA only.`);
}
