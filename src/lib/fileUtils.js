export const readFileAsText = (file) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = () => reject(new Error(`${file.name} could not be read. It may be too large for the browser.`));
  reader.readAsText(file);
});

export async function loadFile(file) {
  return { name: file.name, size: file.size, warnings: largeFileWarnings(file), text: await readFileAsText(file) };
}

export function formatFileSize(bytes = 0) {
  if (bytes > 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  if (bytes > 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

export function largeFileWarnings(file) {
  if (!file) return [];
  if (file.size > 250 * 1024 * 1024) return ["Strong warning: this file is above 250 MB and may strain browser memory."];
  if (file.size > 50 * 1024 * 1024) return ["Large file warning: this file is above 50 MB. Processing stays local, but it may take time."];
  return [];
}
