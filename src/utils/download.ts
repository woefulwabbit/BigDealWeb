import { createZip } from './zip';

export interface GeneratedFile {
  ext: string;
  data: Uint8Array;
  mime: string;
}

export function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * Download a single file directly, or bundle multiple formats into a `.zip`.
 * Returns the downloaded filename.
 */
export function downloadGeneratedFiles(
  prefix: string,
  files: GeneratedFile[],
): string {
  if (files.length === 0) {
    throw new Error('No output files to download.');
  }

  if (files.length === 1) {
    const file = files[0];
    const filename = `${prefix}.${file.ext}`;
    const copy = new Uint8Array(file.data);
    triggerDownload(new Blob([copy], { type: file.mime }), filename);
    return filename;
  }

  const zipBytes = createZip(
    files.map((f) => ({
      name: `${prefix}.${f.ext}`,
      data: f.data,
    })),
  );
  const filename = `${prefix}.zip`;
  const copy = new Uint8Array(zipBytes);
  triggerDownload(new Blob([copy], { type: 'application/zip' }), filename);
  return filename;
}
