import { describe, expect, it } from 'vitest';
import { choosePdfLayout, PAPER_DIMENSIONS } from '../formats/pdfLayout';

describe('choosePdfLayout', () => {
  it('picks readable auto grids for standard board counts', () => {
    expect(
      choosePdfLayout({
        numBoards: 8,
        paperSize: 'a4',
        targetPages: 'auto',
      }),
    ).toMatchObject({ valid: true, cols: 2, rows: 4, pageCount: 1 });

    expect(
      choosePdfLayout({
        numBoards: 12,
        paperSize: 'a4',
        targetPages: 'auto',
      }),
    ).toMatchObject({ valid: true, cols: 3, rows: 4, pageCount: 1 });

    expect(
      choosePdfLayout({
        numBoards: 24,
        paperSize: 'a4',
        targetPages: 'auto',
      }),
    ).toMatchObject({ valid: true, cols: 3, rows: 4, pageCount: 2 });

    expect(
      choosePdfLayout({
        numBoards: 32,
        paperSize: 'letter',
        targetPages: 'auto',
      }),
    ).toMatchObject({
      valid: true,
      cols: 4,
      rows: 4,
      pageCount: 2,
      width: PAPER_DIMENSIONS.letter.width,
      height: PAPER_DIMENSIONS.letter.height,
    });
  });

  it('squeezes boards into explicit target pages within 2-4 cols and 1-7 rows', () => {
    expect(
      choosePdfLayout({
        numBoards: 24,
        paperSize: 'a4',
        targetPages: 1,
      }),
    ).toMatchObject({ valid: true, cols: 4, rows: 6, pageCount: 1 });

    expect(
      choosePdfLayout({
        numBoards: 28,
        paperSize: 'a4',
        targetPages: 1,
      }),
    ).toMatchObject({ valid: true, cols: 4, rows: 7, pageCount: 1 });

    expect(
      choosePdfLayout({
        numBoards: 24,
        paperSize: 'a4',
        targetPages: 2,
      }),
    ).toMatchObject({ valid: true, cols: 3, rows: 4, pageCount: 2 });
  });

  it('rejects board counts that exceed targetPages * 28', () => {
    const res = choosePdfLayout({
      numBoards: 29,
      paperSize: 'a4',
      targetPages: 1,
    });
    expect(res.valid).toBe(false);
    expect(res.error).toContain('28');
  });

  it('validates manual grid overrides', () => {
    expect(
      choosePdfLayout({
        numBoards: 20,
        paperSize: 'a4',
        targetPages: 'auto',
        manualCols: 4,
        manualRows: 5,
      }),
    ).toMatchObject({ valid: true, cols: 4, rows: 5, pageCount: 1 });

    expect(
      choosePdfLayout({
        numBoards: 20,
        paperSize: 'a4',
        targetPages: 'auto',
        manualCols: 4,
        manualRows: 8,
      }).valid,
    ).toBe(false);
  });
});
