import { bytesToBigInt96, codeToHand, NR_BRIDGE_DEALS } from './goedel';
import { rmd160 } from './rmd160';
import type { Deal, DealSet, HashAlgorithm } from './types';

export interface DealBoardsOptions {
  firstBoard: number;
  numBoards: number;
  ownerId: string;
  hashAlgorithm: HashAlgorithm;
  /**
   * Optional injected random seed for deterministic unit tests ONLY.
   * The UI must never supply or expose this parameter.
   */
  randomSeed?: Uint8Array;
}

export function isSha256Available(): boolean {
  return typeof globalThis.crypto?.subtle?.digest === 'function';
}

export function isCryptoRandomAvailable(): boolean {
  return typeof globalThis.crypto?.getRandomValues === 'function';
}

async function computeHash(
  algorithm: HashAlgorithm,
  data: Uint8Array,
): Promise<Uint8Array> {
  if (algorithm === 'rmd160') {
    return rmd160(data);
  }
  if (!isSha256Available()) {
    throw new Error(
      'Web Crypto SHA-256 (crypto.subtle) is unavailable. Open this app over HTTPS or localhost, or switch to RIPEMD-160.',
    );
  }
  const copy = new Uint8Array(data);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', copy);
  return new Uint8Array(digest);
}

/**
 * Generate a DealSet using Big Deal's cryptographic hash PRNG:
 *   seed = [seqno (4B LE) || random_seed (hashBytes) || hash(ownerId) (hashBytes)]
 * Rejection sampling discards any 96-bit prefix >= NR_BRIDGE_DEALS.
 */
export async function dealBoards(
  options: DealBoardsOptions,
): Promise<DealSet> {
  const { firstBoard, numBoards, ownerId, hashAlgorithm } = options;

  if (!Number.isInteger(firstBoard) || firstBoard < 1) {
    throw new RangeError('firstBoard must be an integer >= 1');
  }
  if (!Number.isInteger(numBoards) || numBoards < 1 || numBoards > 100) {
    throw new RangeError('numBoards must be an integer between 1 and 100');
  }

  const hashBytes = hashAlgorithm === 'sha256' ? 32 : 20;

  let randomSeed: Uint8Array;
  if (options.randomSeed !== undefined) {
    if (options.randomSeed.length !== hashBytes) {
      throw new RangeError(
        `randomSeed must be ${hashBytes} bytes for ${hashAlgorithm}`,
      );
    }
    randomSeed = options.randomSeed;
  } else {
    if (!isCryptoRandomAvailable()) {
      throw new Error(
        'Browser crypto.getRandomValues() is unavailable in this environment.',
      );
    }
    randomSeed = new Uint8Array(hashBytes);
    globalThis.crypto.getRandomValues(randomSeed);
  }

  const ownerBytes = new TextEncoder().encode(ownerId);
  const ownerHash = await computeHash(hashAlgorithm, ownerBytes);

  const seed = new Uint8Array(4 + 2 * hashBytes);
  seed.set(randomSeed, 4);
  seed.set(ownerHash, 4 + hashBytes);

  const lowBoard = firstBoard;
  const highBoard = firstBoard + numBoards - 1;
  const deals: Deal[] = [];

  let seqno = 0;
  for (let boardNumber = lowBoard; boardNumber <= highBoard; boardNumber++) {
    let goedel: bigint;
    do {
      seqno += 1;
      seed[0] = seqno & 0xff;
      seed[1] = (seqno >>> 8) & 0xff;
      seed[2] = (seqno >>> 16) & 0xff;
      seed[3] = (seqno >>> 24) & 0xff;

      const digest = await computeHash(hashAlgorithm, seed);
      goedel = bytesToBigInt96(digest);
    } while (goedel >= NR_BRIDGE_DEALS);

    const { byHand, byCard } = codeToHand(goedel);
    deals.push({
      boardNumber,
      goedel,
      byHand,
      byCard,
    });
  }

  return {
    lowBoard,
    highBoard,
    nBoards: numBoards,
    hashAlgorithm,
    deals,
  };
}
