import { PDFDocument, type PDFFont, type PDFPage, rgb, StandardFonts } from 'pdf-lib';
import { getDealer, getVulnerability } from '../core/goedel';
import type { Deal, DealSet, Suit } from '../core/types';
import { computeHcp } from '../dds/scoring';
import { choosePdfLayout, type PaperSize, type TargetPages } from './pdfLayout';

export interface PdfOptions {
  paperSize: PaperSize;
  targetPages: TargetPages;
  manualCols?: number;
  manualRows?: number;
  header?: string;
  subHeader?: string;
}

const RANKS = 'AKQJT98765432';

/**
 * Vector SVG suit paths in a 100x100 viewBox (y=0 top, y=100 bottom).
 * Colors match the 4-color Jannersten hand record template.
 */
const SUIT_SVGS: Record<
  Suit,
  { path: string; color: ReturnType<typeof rgb> }
> = {
  // Spade (navy)
  0: {
    path: 'M 50 5 C 32 28 10 46 10 64 C 10 77 20 84 32 84 C 40 84 45 79 47 75 C 46 84 42 91 34 95 L 66 95 C 58 91 54 84 53 75 C 55 79 60 84 68 84 C 80 84 90 77 90 64 C 90 46 68 28 50 5 Z',
    color: rgb(0.09, 0.21, 0.39),
  },
  // Heart (red)
  1: {
    path: 'M 50 92 C 50 92 8 64 8 34 C 8 18 20 8 33 8 C 42 8 48 14 50 20 C 52 14 58 8 67 8 C 80 8 92 18 92 34 C 92 64 50 92 50 92 Z',
    color: rgb(0.78, 0.11, 0.11),
  },
  // Diamond (orange)
  2: {
    path: 'M 50 5 L 86 50 L 50 95 L 14 50 Z',
    color: rgb(0.85, 0.38, 0.02),
  },
  // Club (green)
  3: {
    path: 'M 50 7 C 37 7 28 17 28 29 C 28 36 31 41 35 45 C 21 44 10 54 10 67 C 10 78 19 86 30 86 C 39 86 45 80 47 74 C 46 84 42 91 34 95 L 66 95 C 58 91 54 84 53 74 C 55 80 61 86 70 86 C 81 86 90 78 90 67 C 90 54 79 44 65 45 C 69 41 72 36 72 29 C 72 17 63 7 50 7 Z',
    color: rgb(0.08, 0.45, 0.26),
  },
};

const BLACK = rgb(0.08, 0.08, 0.08);
const MUTED = rgb(0.32, 0.35, 0.4);
const BORDER_COLOR = rgb(0.2, 0.2, 0.2);

function extractSuitCards(hand: number[], suit: Suit): string {
  let cards = '';
  for (let i = 0; i < 13; i++) {
    const cardInSuit = hand[i] - 13 * suit;
    if (cardInSuit > 0 && cardInSuit <= 13) {
      cards += RANKS[cardInSuit - 1];
    }
  }
  return cards || '-';
}

function drawFittedText(
  page: PDFPage,
  text: string,
  x: number,
  y: number,
  font: PDFFont,
  baseSize: number,
  maxWidth: number,
  color = BLACK,
): void {
  let size = baseSize;
  const width = font.widthOfTextAtSize(text, size);
  if (width > maxWidth && width > 0) {
    size = Math.max(4.0, (baseSize * maxWidth) / width);
  }
  page.drawText(text, { x, y, size, font, color });
}

function drawCenteredText(
  page: PDFPage,
  text: string,
  centerX: number,
  y: number,
  font: PDFFont,
  size: number,
  color = BLACK,
): void {
  const w = font.widthOfTextAtSize(text, size);
  page.drawText(text, { x: centerX - w / 2, y, size, font, color });
}

function drawFittedCenteredText(
  page: PDFPage,
  text: string,
  centerX: number,
  y: number,
  font: PDFFont,
  baseSize: number,
  maxWidth: number,
  color = BLACK,
): void {
  let size = baseSize;
  const width = font.widthOfTextAtSize(text, size);
  if (width > maxWidth && width > 0) {
    size = Math.max(4.0, (baseSize * maxWidth) / width);
  }
  const fittedW = font.widthOfTextAtSize(text, size);
  page.drawText(text, { x: centerX - fittedW / 2, y, size, font, color });
}

function drawSuitHand(
  page: PDFPage,
  hand: number[],
  x: number,
  topBaselineY: number,
  lineHeight: number,
  fontSize: number,
  maxTextWidth: number,
  font: PDFFont,
): void {
  const pipSize = fontSize * 0.88;
  const pipGap = Math.max(1.5, fontSize * 0.22);

  for (let suit = 0 as Suit; suit <= 3; suit = (suit + 1) as Suit) {
    const baselineY = topBaselineY - suit * lineHeight;
    const pipTopY = baselineY + pipSize * 0.86;
    const svg = SUIT_SVGS[suit];

    page.drawSvgPath(svg.path, {
      x,
      y: pipTopY,
      scale: pipSize / 100,
      color: svg.color,
    });

    const cards = extractSuitCards(hand, suit);
    drawFittedText(
      page,
      cards,
      x + pipSize + pipGap,
      baselineY,
      font,
      fontSize,
      Math.max(8, maxTextWidth - pipSize - pipGap),
      BLACK,
    );
  }
}

function drawTrickBlock(
  page: PDFPage,
  colLabels: [string, string],
  tricksA: number[],
  tricksB: number[],
  bestSideScore: number,
  rightEdgeX: number,
  topBaselineY: number,
  lineHeight: number,
  fontSize: number,
  font: PDFFont,
  boldFont: PDFFont,
): void {
  const strainLabels = ['N', 'S', 'H', 'D', 'C'];
  const col2X = rightEdgeX - fontSize * 0.6;
  const col1X = col2X - fontSize * 1.45;
  const labelX = col1X - fontSize * 1.15;

  // Header row (N S or E W)
  drawCenteredText(
    page,
    colLabels[0],
    col1X + fontSize * 0.25,
    topBaselineY,
    font,
    fontSize,
    MUTED,
  );
  drawCenteredText(
    page,
    colLabels[1],
    col2X + fontSize * 0.25,
    topBaselineY,
    font,
    fontSize,
    MUTED,
  );

  // 5 strain rows (N, S, H, D, C)
  for (let s = 0; s < 5; s++) {
    const y = topBaselineY - (s + 1) * lineHeight;
    page.drawText(strainLabels[s], {
      x: labelX,
      y,
      size: fontSize,
      font,
      color: MUTED,
    });

    const valA = String(tricksA[s]);
    const valB = String(tricksB[s]);
    drawCenteredText(
      page,
      valA,
      col1X + fontSize * 0.25,
      y,
      font,
      fontSize,
      BLACK,
    );
    drawCenteredText(
      page,
      valB,
      col2X + fontSize * 0.25,
      y,
      font,
      fontSize,
      BLACK,
    );
  }

  // Side's best makeable score centered below the two columns
  const scoreCenterX = (col1X + col2X) / 2 + fontSize * 0.25;
  drawCenteredText(
    page,
    String(bestSideScore),
    scoreCenterX,
    topBaselineY - 6 * lineHeight,
    boldFont,
    fontSize,
    BLACK,
  );
}

function drawBoardCell(
  page: PDFPage,
  deal: Deal,
  cellX: number,
  cellTopY: number,
  cellW: number,
  cellH: number,
  font: PDFFont,
  boldFont: PDFFont,
): void {
  // Cell border
  page.drawRectangle({
    x: cellX,
    y: cellTopY - cellH,
    width: cellW,
    height: cellH,
    borderColor: BORDER_COLOR,
    borderWidth: 0.65,
  });

  const padX = Math.max(3.0, cellW * 0.022);
  const padY = Math.max(2.5, cellH * 0.02);
  const innerW = cellW - 2 * padX;
  const innerH = cellH - 2 * padY;

  // Vertical sizing: 12 suit lines (4 N + 4 W/E + 4 S) + 2 small inter-band gaps
  const lineH = innerH / 12.6;
  const handFs = Math.max(6.2, Math.min(13.5, lineH * 0.88, innerW / 14.2));
  const metaFs = Math.max(5.5, Math.min(11.0, handFs * 0.9));
  const tableFs = Math.max(4.4, Math.min(7.8, handFs * 0.66, innerH / 19.5));
  const tableLineH = Math.min(innerH / 16.5, tableFs * 1.16);

  const leftX = cellX + padX;
  const rightEdgeX = cellX + cellW - padX;
  const centerHandX = cellX + padX + innerW * 0.25;
  const eastHandX = cellX + padX + innerW * 0.43;
  const tableReserveW = tableFs * 3.55;

  const northTopBaseline = cellTopY - padY - handFs * 0.95;
  const middleTopBaseline = northTopBaseline - 4 * lineH - lineH * 0.28;
  const southTopBaseline = middleTopBaseline - 4 * lineH - lineH * 0.28;

  // 1. Top-left: # board, Dealer/Vuln, Opt. res. + Par score
  const dealer = getDealer(deal.boardNumber);
  const vuln = getVulnerability(deal.boardNumber);
  const topLeftMaxW = centerHandX - leftX - 3;

  drawFittedText(
    page,
    `# ${deal.boardNumber}`,
    leftX,
    northTopBaseline,
    boldFont,
    metaFs * 1.05,
    topLeftMaxW,
  );
  drawFittedText(
    page,
    `${dealer}/${vuln}`,
    leftX,
    northTopBaseline - lineH * 1.1,
    boldFont,
    metaFs,
    topLeftMaxW,
  );

  if (deal.dd) {
    const optLabelFs = Math.max(4.6, metaFs * 0.78);
    const optCenterX = leftX + Math.min(topLeftMaxW, metaFs * 2.5) / 2;
    drawCenteredText(
      page,
      'Opt. res.',
      optCenterX,
      northTopBaseline - lineH * 2.25,
      font,
      optLabelFs,
      MUTED,
    );
    drawCenteredText(
      page,
      String(deal.dd.parScore),
      optCenterX,
      northTopBaseline - lineH * 3.2,
      boldFont,
      metaFs * 0.92,
      BLACK,
    );
  }

  // 2. Hands (N, W, E, S)
  const northSouthMaxW = rightEdgeX - tableReserveW - centerHandX - 3;
  const westMaxW = eastHandX - leftX - 3;
  const eastMaxW = rightEdgeX - tableReserveW - eastHandX - 3;

  drawSuitHand(
    page,
    deal.byHand[0],
    centerHandX,
    northTopBaseline,
    lineH,
    handFs,
    northSouthMaxW,
    boldFont,
  );
  drawSuitHand(
    page,
    deal.byHand[3],
    leftX,
    middleTopBaseline,
    lineH,
    handFs,
    westMaxW,
    boldFont,
  );
  drawSuitHand(
    page,
    deal.byHand[1],
    eastHandX,
    middleTopBaseline,
    lineH,
    handFs,
    eastMaxW,
    boldFont,
  );
  drawSuitHand(
    page,
    deal.byHand[2],
    centerHandX,
    southTopBaseline,
    lineH,
    handFs,
    northSouthMaxW,
    boldFont,
  );

  // 3. Bottom-left: HCP compass diamond (N / W  E / S)
  const hcp = computeHcp(deal.byHand);
  const hcpFs = Math.max(5.2, Math.min(10.5, handFs * 0.85));
  const hcpCenterX = leftX + Math.max(14, topLeftMaxW * 0.48);
  const hcpSpread = Math.min(topLeftMaxW * 0.36, hcpFs * 1.45);
  const hcpTopY = southTopBaseline - lineH * 0.45;

  drawCenteredText(page, String(hcp[0]), hcpCenterX, hcpTopY, font, hcpFs);
  drawCenteredText(
    page,
    String(hcp[3]),
    hcpCenterX - hcpSpread,
    hcpTopY - lineH * 1.0,
    font,
    hcpFs,
  );
  drawCenteredText(
    page,
    String(hcp[1]),
    hcpCenterX + hcpSpread,
    hcpTopY - lineH * 1.0,
    font,
    hcpFs,
  );
  drawCenteredText(
    page,
    String(hcp[2]),
    hcpCenterX,
    hcpTopY - lineH * 2.0,
    font,
    hcpFs,
  );

  // 4. Top-right & Bottom-right: N S and E W double-dummy tables
  if (deal.dd) {
    const nsTopY = cellTopY - padY - tableFs * 0.9;
    drawTrickBlock(
      page,
      ['N', 'S'],
      deal.dd.tricks[0],
      deal.dd.tricks[2],
      deal.dd.bestNsScore,
      rightEdgeX,
      nsTopY,
      tableLineH,
      tableFs,
      font,
      boldFont,
    );

    const ewTopY = cellTopY - cellH + padY + 6 * tableLineH + tableFs * 0.25;
    drawTrickBlock(
      page,
      ['E', 'W'],
      deal.dd.tricks[1],
      deal.dd.tricks[3],
      deal.dd.bestEwScore,
      rightEdgeX,
      ewTopY,
      tableLineH,
      tableFs,
      font,
      boldFont,
    );
  }
}

/**
 * Render a DealSet into a vector PDF matching the Jannersten/Duplimate
 * hand record template, supporting 2–4 columns and 1–7 rows in Portrait mode.
 */
export async function encodePdf(
  dealSet: DealSet,
  options: PdfOptions,
): Promise<Uint8Array> {
  const layout = choosePdfLayout({
    numBoards: dealSet.nBoards,
    paperSize: options.paperSize,
    targetPages: options.targetPages,
    manualCols: options.manualCols,
    manualRows: options.manualRows,
  });

  if (!layout.valid) {
    throw new Error(layout.error ?? 'Invalid PDF layout configuration.');
  }

  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const headerText =
    (options.header ?? dealSet.event ?? '').trim() || 'Bridge Hand Records';
  const subHeaderText = (options.subHeader ?? dealSet.session ?? '').trim();

  const marginX = 20;
  const marginBottom = 20;
  const topBand = subHeaderText ? 54 : 42;
  const gridWidth = layout.width - 2 * marginX;
  const gridHeight = layout.height - topBand - marginBottom;
  const cellW = gridWidth / layout.cols;
  const cellH = gridHeight / layout.rows;

  for (let pageIdx = 0; pageIdx < layout.pageCount; pageIdx++) {
    const page = pdfDoc.addPage([layout.width, layout.height]);

    // Header & Sub-header
    const centerX = layout.width / 2;
    drawFittedCenteredText(
      page,
      headerText,
      centerX,
      layout.height - 25,
      boldFont,
      13,
      gridWidth - 110,
      BLACK,
    );

    if (subHeaderText) {
      drawFittedCenteredText(
        page,
        subHeaderText,
        centerX,
        layout.height - 39,
        font,
        9.5,
        gridWidth - 110,
        MUTED,
      );
    }

    const pageLabel = `Page ${pageIdx + 1} of ${layout.pageCount}`;
    const labelW = font.widthOfTextAtSize(pageLabel, 8.5);
    page.drawText(pageLabel, {
      x: layout.width - marginX - labelW,
      y: layout.height - 25,
      size: 8.5,
      font,
      color: MUTED,
    });

    const start = pageIdx * layout.boardsPerPage;
    const end = Math.min(dealSet.deals.length, start + layout.boardsPerPage);

    for (let idx = start; idx < end; idx++) {
      const slot = idx - start;
      const col = slot % layout.cols;
      const row = Math.floor(slot / layout.cols);

      const cellX = marginX + col * cellW;
      const cellTopY = layout.height - topBand - row * cellH;
      drawBoardCell(
        page,
        dealSet.deals[idx],
        cellX,
        cellTopY,
        cellW,
        cellH,
        font,
        boldFont,
      );
    }
  }

  return pdfDoc.save();
}
