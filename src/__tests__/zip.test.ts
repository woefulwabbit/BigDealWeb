import { describe, expect, it } from 'vitest';
import { crc32, createZip } from '../utils/zip';

describe('zip archive builder', () => {
  it('computes standard IEEE 802.3 CRC-32', () => {
    const bytes = new TextEncoder().encode('123456789');
    expect(crc32(bytes)).toBe(0xcbf43926);
  });

  it('creates a valid multi-file ZIP archive with local, central, and EOCD headers', () => {
    const file1 = new TextEncoder().encode('Hello Big Deal');
    const file2 = new Uint8Array([0, 1, 2, 3, 255]);

    const zip = createZip([
      { name: 'test.pbn', data: file1 },
      { name: 'test.dup', data: file2 },
    ]);

    const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
    // First local file header signature PK\x03\x04
    expect(view.getUint32(0, true)).toBe(0x04034b50);
    // EOCD signature PK\x05\x06 at end - 22
    const eocdOffset = zip.length - 22;
    expect(view.getUint32(eocdOffset, true)).toBe(0x06054b50);
    expect(view.getUint16(eocdOffset + 8, true)).toBe(2);
    expect(view.getUint16(eocdOffset + 10, true)).toBe(2);

    const centralOffset = view.getUint32(eocdOffset + 16, true);
    expect(view.getUint32(centralOffset, true)).toBe(0x02014b50);

    // Check extracted payload bytes of first file
    const nameLen1 = view.getUint16(26, true);
    const payload1 = zip.slice(30 + nameLen1, 30 + nameLen1 + file1.length);
    expect(payload1).toEqual(file1);
  });
});
