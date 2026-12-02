import { describe, expect, it } from 'vitest';
import {
  bytesToBigInt96,
  codeToHand,
  getDealer,
  getVulnerability,
  NR_BRIDGE_DEALS,
} from '../core/goedel';

describe('goedel numbering & hand conversions', () => {
  it('computes exact NR_BRIDGE_DEALS', () => {
    expect(NR_BRIDGE_DEALS).toBe(53644737765488792839237440000n);
  });

  it('decodes boundary deal g = 0n', () => {
    const { byHand, byCard } = codeToHand(0n);
    // N gets 1..13, E gets 14..26, S gets 27..39, W gets 40..52
    expect(byHand[0]).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
    expect(byHand[1]).toEqual([
      14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26,
    ]);
    expect(byHand[2]).toEqual([
      27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39,
    ]);
    expect(byHand[3]).toEqual([
      40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52,
    ]);
    for (let i = 0; i < 52; i++) {
      expect(byCard[i]).toBe(Math.floor(i / 13));
    }
  });

  it('decodes boundary deal g = NR_BRIDGE_DEALS - 1n', () => {
    const { byHand } = codeToHand(NR_BRIDGE_DEALS - 1n);
    // N gets 40..52, E gets 27..39, S gets 14..26, W gets 1..13
    expect(byHand[0]).toEqual([
      40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52,
    ]);
    expect(byHand[1]).toEqual([
      27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39,
    ]);
    expect(byHand[2]).toEqual([
      14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26,
    ]);
    expect(byHand[3]).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
  });

  it('produces valid 52-card partitions for arbitrary deals', () => {
    const { byHand, byCard } = codeToHand(53301503727407314439313454177n);
    const seen = new Set<number>();
    for (let c = 0; c < 4; c++) {
      expect(byHand[c]).toHaveLength(13);
      for (let i = 0; i < 13; i++) {
        const card = byHand[c][i];
        expect(card).toBeGreaterThanOrEqual(1);
        expect(card).toBeLessThanOrEqual(52);
        if (i > 0) expect(card).toBeGreaterThan(byHand[c][i - 1]);
        seen.add(card);
        expect(byCard[card - 1]).toBe(c);
      }
    }
    expect(seen.size).toBe(52);
  });

  it('parses 12 big-endian bytes via bytesToBigInt96', () => {
    const bytes = new Uint8Array([
      0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x01, 0x02,
    ]);
    expect(bytesToBigInt96(bytes)).toBe(258n);
  });

  it('matches standard bridge dealer and vulnerability cycles', () => {
    expect(getDealer(1)).toBe('N');
    expect(getDealer(2)).toBe('E');
    expect(getDealer(3)).toBe('S');
    expect(getDealer(4)).toBe('W');
    expect(getDealer(17)).toBe('N');

    const expectedVuln = [
      'None',
      'NS',
      'EW',
      'All',
      'NS',
      'EW',
      'All',
      'None',
      'EW',
      'All',
      'None',
      'NS',
      'All',
      'None',
      'NS',
      'EW',
    ];
    for (let b = 1; b <= 32; b++) {
      expect(getVulnerability(b)).toBe(expectedVuln[(b - 1) % 16]);
    }
  });
});
