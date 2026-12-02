import { describe, expect, it } from 'vitest';
import { dealBoards } from '../core/prng';

function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = Number.parseInt(hex.slice(2 * i, 2 * i + 2), 16);
  }
  return out;
}

describe('dealBoards PRNG', () => {
  it('matches native C bigdealx Gödel numbers byte-for-byte with RIPEMD-160', async () => {
    const seed = hexToBytes('0123456789ABCDEF0123456789ABCDEF01234567');
    const dealSet = await dealBoards({
      firstBoard: 1,
      numBoards: 8,
      ownerId: 'Test Owner',
      hashAlgorithm: 'rmd160',
      randomSeed: seed,
    });

    expect(dealSet.deals.map((d) => d.goedel)).toEqual([
      53301503727407314439313454177n,
      14733584908486735158383141351n,
      12580614700977778627944499832n,
      43391898326473110941799352415n,
      8795620511426071410950360016n,
      42110412116861308523641886171n,
      8919621567766319732868622130n,
      34615146121729653462981153970n,
    ]);
  });

  it('produces deterministic, unique deals with SHA-256 68-byte seed layout', async () => {
    const seed = new Uint8Array(32);
    for (let i = 0; i < 32; i++) seed[i] = i;

    const a = await dealBoards({
      firstBoard: 17,
      numBoards: 8,
      ownerId: 'Test Owner',
      hashAlgorithm: 'sha256',
      randomSeed: seed,
    });
    const b = await dealBoards({
      firstBoard: 17,
      numBoards: 8,
      ownerId: 'Test Owner',
      hashAlgorithm: 'sha256',
      randomSeed: seed,
    });
    const diffOwner = await dealBoards({
      firstBoard: 17,
      numBoards: 8,
      ownerId: 'Different Owner',
      hashAlgorithm: 'sha256',
      randomSeed: seed,
    });

    expect(a.deals.map((d) => d.goedel)).toEqual(b.deals.map((d) => d.goedel));
    expect(a.deals[0].goedel).not.toBe(diffOwner.deals[0].goedel);
    expect(new Set(a.deals.map((d) => d.goedel)).size).toBe(8);
    expect(a.deals.map((d) => d.boardNumber)).toEqual([
      17, 18, 19, 20, 21, 22, 23, 24,
    ]);
  });

  it('generates distinct random deals when no randomSeed is injected', async () => {
    const set1 = await dealBoards({
      firstBoard: 1,
      numBoards: 4,
      ownerId: 'Club Game',
      hashAlgorithm: 'sha256',
    });
    const set2 = await dealBoards({
      firstBoard: 1,
      numBoards: 4,
      ownerId: 'Club Game',
      hashAlgorithm: 'sha256',
    });

    expect(set1.deals[0].goedel).not.toBe(set2.deals[0].goedel);
  });
});
