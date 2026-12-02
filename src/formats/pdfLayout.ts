export type PaperSize = 'a4' | 'letter';
export type TargetPages = 'auto' | 1 | 2 | 3 | 4;

export const MIN_COLS = 2;
export const MAX_COLS = 4;
export const MIN_ROWS = 1;
export const MAX_ROWS = 7;
export const MAX_BOARDS_PER_PAGE = MAX_COLS * MAX_ROWS; // 28

export const PAPER_DIMENSIONS: Record<
  PaperSize,
  { width: number; height: number; label: string }
> = {
  a4: { width: 595.28, height: 841.89, label: 'A4' },
  letter: { width: 612, height: 792, label: 'US Letter' },
};

export interface PdfLayoutOptions {
  numBoards: number;
  paperSize: PaperSize;
  targetPages: TargetPages;
  manualCols?: number;
  manualRows?: number;
}

export interface PdfLayoutPlan {
  valid: boolean;
  error?: string;
  cols: number;
  rows: number;
  boardsPerPage: number;
  pageCount: number;
  paperSize: PaperSize;
  width: number;
  height: number;
}

const IDEAL_CELL_ASPECT = 1.15;

function pickBestGridForPerPage(
  neededPerPage: number,
  usableW: number,
  usableH: number,
): { cols: number; rows: number } {
  let bestCols = 4;
  let bestRows = 7;
  let bestScore = Number.POSITIVE_INFINITY;

  for (let cols = MIN_COLS; cols <= MAX_COLS; cols++) {
    for (let rows = MIN_ROWS; rows <= MAX_ROWS; rows++) {
      const cap = cols * rows;
      if (cap < neededPerPage) continue;

      const waste = cap - neededPerPage;
      const cellW = usableW / cols;
      const cellH = usableH / rows;
      const aspect = cellW / cellH;
      const aspectPenalty = Math.abs(Math.log(aspect / IDEAL_CELL_ASPECT));

      // Strongly prioritize minimal empty slots, then balanced cell proportions
      const score = waste * 2.5 + aspectPenalty * 10;
      if (score < bestScore) {
        bestScore = score;
        bestCols = cols;
        bestRows = rows;
      }
    }
  }

  return { cols: bestCols, rows: bestRows };
}

export function choosePdfLayout(options: PdfLayoutOptions): PdfLayoutPlan {
  const { numBoards, paperSize, targetPages, manualCols, manualRows } = options;
  const dims = PAPER_DIMENSIONS[paperSize];
  const usableW = dims.width - 40;
  const usableH = dims.height - 76;

  if (manualCols !== undefined && manualRows !== undefined) {
    if (
      !Number.isInteger(manualCols) ||
      manualCols < MIN_COLS ||
      manualCols > MAX_COLS ||
      !Number.isInteger(manualRows) ||
      manualRows < MIN_ROWS ||
      manualRows > MAX_ROWS
    ) {
      return {
        valid: false,
        error: `Manual grid must use ${MIN_COLS}–${MAX_COLS} columns and ${MIN_ROWS}–${MAX_ROWS} rows.`,
        cols: MAX_COLS,
        rows: MAX_ROWS,
        boardsPerPage: MAX_BOARDS_PER_PAGE,
        pageCount: Math.ceil(Math.max(1, numBoards) / MAX_BOARDS_PER_PAGE),
        paperSize,
        width: dims.width,
        height: dims.height,
      };
    }

    const boardsPerPage = manualCols * manualRows;
    return {
      valid: true,
      cols: manualCols,
      rows: manualRows,
      boardsPerPage,
      pageCount: Math.ceil(Math.max(1, numBoards) / boardsPerPage),
      paperSize,
      width: dims.width,
      height: dims.height,
    };
  }

  if (targetPages === 'auto') {
    let cols: number;
    let rows: number;
    if (numBoards <= 8) {
      cols = 2;
      rows = Math.max(1, Math.ceil(numBoards / 2));
    } else if (numBoards <= 12) {
      cols = 3;
      rows = Math.ceil(numBoards / 3);
    } else if (numBoards <= 16) {
      cols = 4;
      rows = 4;
    } else if (numBoards <= 24) {
      cols = 3;
      rows = 4; // 2 pages of 12
    } else if (numBoards <= 32) {
      cols = 4;
      rows = 4; // 2 pages of 16
    } else if (numBoards <= 48) {
      cols = 4;
      rows = 6; // 2 pages of 24
    } else if (numBoards <= 56) {
      cols = 4;
      rows = 7; // 2 pages of 28
    } else {
      cols = 4;
      rows = 6; // 24 per page for 57..100 boards
    }

    const boardsPerPage = cols * rows;
    return {
      valid: true,
      cols,
      rows,
      boardsPerPage,
      pageCount: Math.ceil(numBoards / boardsPerPage),
      paperSize,
      width: dims.width,
      height: dims.height,
    };
  }

  const maxTotal = targetPages * MAX_BOARDS_PER_PAGE;
  if (numBoards > maxTotal) {
    return {
      valid: false,
      error: `${numBoards} boards cannot fit in ${targetPages} page(s) (maximum ${MAX_BOARDS_PER_PAGE} boards/page = ${maxTotal}). Increase target pages or reduce boards.`,
      cols: MAX_COLS,
      rows: MAX_ROWS,
      boardsPerPage: MAX_BOARDS_PER_PAGE,
      pageCount: Math.ceil(numBoards / MAX_BOARDS_PER_PAGE),
      paperSize,
      width: dims.width,
      height: dims.height,
    };
  }

  const neededPerPage = Math.ceil(numBoards / targetPages);
  const { cols, rows } = pickBestGridForPerPage(
    neededPerPage,
    usableW,
    usableH,
  );
  const boardsPerPage = cols * rows;

  return {
    valid: true,
    cols,
    rows,
    boardsPerPage,
    pageCount: Math.ceil(numBoards / boardsPerPage),
    paperSize,
    width: dims.width,
    height: dims.height,
  };
}
