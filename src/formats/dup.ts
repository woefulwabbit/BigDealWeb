import type { DealSet } from '../core/types';

const CARD_RANKS = 'AKQJT98765432';
/** DOS character codes for Spades, Hearts, Diamonds, Clubs (output.c lines 227-230) */
const DOS_SUIT_BYTES = [0x06, 0x03, 0x04, 0x05] as const;
const DUP_RECORD_SIZE = 156;

function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

/**
 * Encode a DealSet into Jannersten Duplimate `.dup` binary format,
 * matching Big Deal's print_dup / print_dupblind in output.c byte-for-byte.
 */
export function encodeDup(
  dealSet: DealSet,
  options?: { blind?: boolean },
): Uint8Array {
  const blind = options?.blind ?? false;
  const nBoards = dealSet.nBoards;
  const out = new Uint8Array(nBoards * DUP_RECORD_SIZE);
  let pos = 0;

  const tensChar = 48 + (Math.floor(nBoards / 10) % 10);
  const unitsChar = 48 + (nBoards % 10);

  for (const deal of dealSet.deals) {
    /* 1. BRI record (78 bytes): N, E, S hands as 2-digit card numbers 01..52 */
    for (let compass = 0; compass < 3; compass++) {
      const hand = deal.byHand[compass];
      for (let i = 0; i < 13; i++) {
        const s = pad2(hand[i]);
        out[pos++] = s.charCodeAt(0);
        out[pos++] = s.charCodeAt(1);
      }
    }

    /* 2. DGE record (68 bytes), or 68 spaces on board 1 in blind mode */
    if (blind && deal.boardNumber === 1) {
      out.fill(0x20, pos, pos + 68);
      pos += 68;
    } else {
      for (let compass = 0; compass < 4; compass++) {
        const hand = deal.byHand[compass];
        for (let suit = 0; suit < 4; suit++) {
          out[pos++] = DOS_SUIT_BYTES[suit];
          for (let i = 0; i < 13; i++) {
            const cardInSuit = hand[i] - 13 * suit;
            if (cardInSuit > 0 && cardInSuit <= 13) {
              out[pos++] = CARD_RANKS.charCodeAt(cardInSuit - 1);
            }
          }
        }
      }
    }

    /* 3. 10-byte Duplimate trailer (output.c lines 414-423) */
    out[pos++] = 89; // 'Y'
    out[pos++] = 78; // 'N'
    out[pos++] = 49; // '1'
    out[pos++] = 32; // ' '
    out[pos++] = 32; // ' '
    out[pos++] = 48; // '0'
    out[pos++] = 32; // ' '
    out[pos++] = tensChar;
    out[pos++] = unitsChar;
    out[pos++] = 32; // ' '
  }

  return out;
}
