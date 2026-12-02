import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { dealBoards } from '../core/prng';
import { solveDealSet } from '../dds/ddsClient';
import { encodePdf } from '../formats/pdf';

describe('PDF hand record generation', () => {
  it('renders a valid multi-page and single-page PDF with DDS results', async () => {
    let dealSet = await dealBoards({
      firstBoard: 1,
      numBoards: 24,
      ownerId: 'Spring Club Championship | Session 1',
      hashAlgorithm: 'sha256',
      randomSeed: new Uint8Array(32).fill(11),
    });
    dealSet.event = 'Spring Club Championship';
    dealSet.session = 'Session 1 · Section A';
    dealSet = await solveDealSet(dealSet);

    // 2 pages (3x4 grid)
    const pdf2Pages = await encodePdf(dealSet, {
      paperSize: 'a4',
      targetPages: 2,
    });
    expect(new TextDecoder().decode(pdf2Pages.slice(0, 5))).toBe('%PDF-');
    const doc2 = await PDFDocument.load(pdf2Pages);
    expect(doc2.getPageCount()).toBe(2);

    // 1 page (4x6 grid)
    const pdf1Page = await encodePdf(dealSet, {
      paperSize: 'letter',
      targetPages: 1,
    });
    const doc1 = await PDFDocument.load(pdf1Page);
    expect(doc1.getPageCount()).toBe(1);
  });
});
