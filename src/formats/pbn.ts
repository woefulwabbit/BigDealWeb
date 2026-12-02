import { getDealer, getVulnerability } from '../core/goedel';
import type { Deal, DealSet } from '../core/types';

const CARD_RANKS = 'AKQJT98765432';
const COMPASS_CHARS = ['N', 'E', 'S', 'W'] as const;
/** Standard PBN OptimumResultTable strain order (C, D, H, S, NT) mapped to our strain indices (0=NT, 1=S, 2=H, 3=D, 4=C) */
const PBN_OPT_STRAINS: ReadonlyArray<{ label: string; strainIdx: number }> = [
  { label: ' C', strainIdx: 4 },
  { label: ' D', strainIdx: 3 },
  { label: ' H', strainIdx: 2 },
  { label: ' S', strainIdx: 1 },
  { label: 'NT', strainIdx: 0 },
];

function sanitizePbnTagValue(val: string | undefined): string {
  const cleaned = (val ?? '').replace(/["\r\n]+/g, ' ').trim();
  return cleaned || '?';
}

function formatHandPbn(hand: number[]): string {
  const suits: string[] = [];
  for (let suit = 0; suit < 4; suit++) {
    let cards = '';
    for (let i = 0; i < 13; i++) {
      const cardInSuit = hand[i] - 13 * suit;
      if (cardInSuit > 0 && cardInSuit <= 13) {
        cards += CARD_RANKS[cardInSuit - 1];
      }
    }
    suits.push(cards);
  }
  return suits.join('.');
}

export function formatDealPbn(deal: Deal): string {
  const hands = [0, 1, 2, 3].map((c) => formatHandPbn(deal.byHand[c]));
  return `N:${hands.join(' ')}`;
}

/**
 * Encode a DealSet into Portable Bridge Notation (PBN 2.1) export format,
 * matching Big Deal's init_pbn / print_pbn in output.c byte-for-byte when
 * metadata and double-dummy tags are omitted.
 */
export function encodePbn(
  dealSet: DealSet,
  options?: { includeDd?: boolean },
): Uint8Array {
  const includeDd = options?.includeDd ?? false;
  const generator =
    dealSet.hashAlgorithm === 'rmd160'
      ? 'Big Deal version 2.0'
      : 'Big Deal Web (SHA-256)';
  const eventTag = sanitizePbnTagValue(dealSet.event);
  const dateTag = sanitizePbnTagValue(dealSet.date);

  const lines: string[] = [
    '% PBN 2.1',
    '% EXPORT',
    '%',
    `[Generator "${generator}"]`,
  ];

  for (const deal of dealSet.deals) {
    lines.push(
      `[Event "${eventTag}"]`,
      '[Site "?"]',
      `[Date "${dateTag}"]`,
      `[Board "${deal.boardNumber}"]`,
      '[West "?"]',
      '[North "?"]',
      '[East "?"]',
      '[South "?"]',
      `[Dealer "${getDealer(deal.boardNumber)}"]`,
      `[Vulnerable "${getVulnerability(deal.boardNumber)}"]`,
      `[Deal "${formatDealPbn(deal)}"]`,
      '[Scoring "?"]',
      '[Declarer "?"]',
      '[Contract "?"]',
      '[Result "?"]',
    );

    if (includeDd && deal.dd) {
      lines.push(`[OptimumScore "NS ${deal.dd.parScore}"]`);
      lines.push(
        '[OptimumResultTable "Declarer;Denomination\\2R;Result\\2R"]',
      );
      for (let c = 0; c < 4; c++) {
        for (const { label, strainIdx } of PBN_OPT_STRAINS) {
          const tricks = String(deal.dd.tricks[c][strainIdx]).padStart(2, ' ');
          lines.push(`${COMPASS_CHARS[c]} ${label} ${tricks}`);
        }
      }
    }

    lines.push('');
  }

  return new TextEncoder().encode(`${lines.join('\n')}\n`);
}
