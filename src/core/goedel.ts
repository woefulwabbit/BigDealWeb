/**
 * Exact BigInt port of Big Deal's Gödel numbering and hand conversion
 * (binomial.c, mp.c, and cnv_int_byh / cnv_byh_byc in output.c).
 */

const NCARDSPERHAND = 13;
const NCARDSPERDECK = 52;
const NCOMPASS = 4;

/** Precomputed Pascal's triangle C(n, k) for 0 <= n <= 52, 0 <= k <= 13 */
const PASCAL: bigint[][] = (() => {
  const table: bigint[][] = Array.from({ length: NCARDSPERDECK + 1 }, () =>
    new Array<bigint>(NCARDSPERHAND + 1).fill(0n),
  );
  for (let i = 0; i <= NCARDSPERDECK; i++) {
    const min = i < NCARDSPERHAND ? i : NCARDSPERHAND;
    for (let j = 0; j <= min; j++) {
      if (i === j || j === 0) {
        table[i][j] = 1n;
      } else {
        table[i][j] = table[i - 1][j] + table[i - 1][j - 1];
      }
    }
  }
  return table;
})();

export function nOverK(n: number, k: number): bigint {
  if (n >= 0 && k >= 0 && n <= NCARDSPERDECK && k <= NCARDSPERHAND && k <= n) {
    return PASCAL[n][k];
  }
  return 0n;
}

/** Total number of bridge deals: C(52,13) * C(39,13) * C(26,13) */
export const NR_BRIDGE_DEALS: bigint =
  PASCAL[52][13] * PASCAL[39][13] * PASCAL[26][13];

/**
 * Convert the first 12 bytes (96 bits) of a hash digest into an unsigned
 * big-endian BigInt, matching Big Deal's mp96_cmp() byte order.
 */
export function bytesToBigInt96(bytes: Uint8Array): bigint {
  let result = 0n;
  for (let i = 0; i < 12; i++) {
    result = (result << 8n) | BigInt(bytes[i]);
  }
  return result;
}

/**
 * Convert a 96-bit Gödel number (0 <= g < NR_BRIDGE_DEALS) into Big Deal's
 * internal `byHand` (cards 1..52 per compass) and `byCard` (52-byte 0..3)
 * representations.
 */
export function codeToHand(goedel: bigint): {
  byHand: [number[], number[], number[], number[]];
  byCard: Uint8Array;
} {
  let g = goedel;
  const diHand: [number[], number[], number[], number[]] = [
    new Array<number>(NCARDSPERHAND),
    new Array<number>(NCARDSPERHAND),
    new Array<number>(NCARDSPERHAND),
    new Array<number>(NCARDSPERHAND),
  ];

  for (let compass = 0; compass < NCOMPASS; compass++) {
    let c = 1n;
    for (let i = 2; i <= 3 - compass; i++) {
      c *= nOverK(i * 13, 13);
    }

    let a = 0;
    for (let j = 0; j < NCARDSPERHAND; j++) {
      const remCards = 13 * (NCOMPASS - compass) - a - j;
      const remPicks = 13 - j;
      const t1 = nOverK(remCards, remPicks);

      let b = a;
      for (; ; b++) {
        const t2 = nOverK(13 * (NCOMPASS - compass) - b - 1 - j, remPicks);
        const threshold = (t1 - t2) * c;
        if (threshold > g) {
          break;
        }
      }

      const x = (t1 - nOverK(13 * (NCOMPASS - compass) - b - j, remPicks)) * c;
      g -= x;
      diHand[compass][j] = b;
      a = b;
    }
  }

  /* cnv_int_byh: convert skip counts to card numbers 1..52 */
  const nextCard = new Int32Array(NCARDSPERDECK + 1);
  for (let i = 0; i < NCARDSPERDECK; i++) {
    nextCard[i] = i + 1;
  }
  nextCard[NCARDSPERDECK] = 0;

  const byHand: [number[], number[], number[], number[]] = [
    new Array<number>(NCARDSPERHAND),
    new Array<number>(NCARDSPERHAND),
    new Array<number>(NCARDSPERHAND),
    new Array<number>(NCARDSPERHAND),
  ];

  for (let compass = 0; compass < NCOMPASS; compass++) {
    let prevCard = 0;
    let card = nextCard[prevCard];
    for (let i = 0; i < NCARDSPERHAND; i++) {
      const skip =
        i === 0
          ? diHand[compass][0]
          : diHand[compass][i] - diHand[compass][i - 1];
      for (let s = 0; s < skip; s++) {
        prevCard = card;
        card = nextCard[card];
      }
      byHand[compass][i] = card;
      card = nextCard[card];
      nextCard[prevCard] = card;
    }
  }

  /* cnv_byh_byc: map cards 0..51 (AS..2C) to compass 0..3 */
  const byCard = new Uint8Array(NCARDSPERDECK);
  for (let compass = 0; compass < NCOMPASS; compass++) {
    for (let i = 0; i < NCARDSPERHAND; i++) {
      byCard[byHand[compass][i] - 1] = compass;
    }
  }

  return { byHand, byCard };
}

const DEALER_STR = ['W', 'N', 'E', 'S'] as const;
const VULN_STR = ['None', 'NS', 'EW', 'All'] as const;
const VULN_INDEX = [2, 0, 1, 2, 3, 1, 2, 3, 0, 2, 3, 0, 1, 3, 0, 1] as const;

export function getDealer(boardNo: number): 'W' | 'N' | 'E' | 'S' {
  return DEALER_STR[boardNo % 4];
}

export function getVulnerability(
  boardNo: number,
): 'None' | 'NS' | 'EW' | 'All' {
  return VULN_STR[VULN_INDEX[boardNo % 16]];
}
