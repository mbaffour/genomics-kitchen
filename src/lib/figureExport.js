// Saving a figure built by figures.js: the SVG as it is, or rasterised to PNG.
import { downloadTextFile, timestampedFilename } from "./exporters.js";

export function downloadSVG(figure, baseName) {
  downloadTextFile(timestampedFilename(baseName, "svg"), `<?xml version="1.0" encoding="UTF-8"?>\n${figure.svg}\n`, "image/svg+xml");
}

// PNG at least 2x, on the white background drawn into the SVG itself.
export function downloadPNG(figure, baseName, scale = Math.max(2, window.devicePixelRatio || 1)) {
  const url = URL.createObjectURL(new Blob([figure.svg], { type: "image/svg+xml;charset=utf-8" }));
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(figure.width * scale);
      canvas.height = Math.round(figure.height * scale);
      canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      canvas.toBlob((blob) => {
        if (!blob) { reject(new Error("PNG encoding failed")); return; }
        const pngUrl = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = pngUrl;
        a.download = timestampedFilename(baseName, "png");
        a.click();
        setTimeout(() => URL.revokeObjectURL(pngUrl), 1000);
        resolve();
      }, "image/png");
    };
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error("SVG rasterization failed")); };
    image.src = url;
  });
}
