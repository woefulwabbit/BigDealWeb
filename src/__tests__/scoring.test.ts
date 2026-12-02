import { describe, expect, it } from 'vitest';
import {
  computeBestSideScores,
  computeHcp,
  computePar,
  contractScore,
} from '../dds/scoring';

// Helper to build byHand [N, E, S, W] from PBN deal "N:..."
function byHandFromPbn(deal: string): [number[], number[], number[], number[]] {
  const ranks = 'AKQJT98765432';
  const handsStr = deal.replace(/^N:/, '').split(' ');
  const byHand: [number[], number[], number[], number[]] = [[], [], [], []];
  for (let c = 0; c < 4; c++) {
    const suits = handsStr[c].split('.');
    for (let s = 0; s < 4; s++) {
      for (const ch of suits[s]) {
        const pip = ranks.indexOf(ch);
        byHand[c].push(13 * s + pip + 1);
      }
    }
  }
  return byHand;
}

describe('bridge scoring, HCP, and par solver', () => {
  it('matches Board #14 from the Jannersten reference template', () => {
    const pbn =
      'N:52.97.AKT865.T93 QT874.Q.97.KJ652 A93.K832.QJ32.A7 KJ6.AJT654.4.Q84';
    const byHand = byHandFromPbn(pbn);
    expect(computeHcp(byHand)).toEqual([7, 8, 14, 11]);

    // tricks[compass 0..3 (N,E,S,W)][strain 0..4 (NT,S,H,D,C)]
    const tricks = [
      [8, 3, 4, 9, 3], // N
      [5, 9, 8, 4, 9], // E
      [8, 3, 4, 9, 3], // S
      [5, 9, 8, 4, 9], // W
    ];

    const best = computeBestSideScores(tricks, 'None');
    expect(best.bestNsScore).toBe(120); // 2NT making 8 tricks
    expect(best.bestEwScore).toBe(140); // 3S making 9 tricks

    const par = computePar(tricks, 'E', 'None');
    expect(par.parScore).toBe(-100);
    expect(par.parContracts).toContain('4Dx NS -1');
  });

  it('computes contract scores accurately across partscores, games, slams, and penalties', () => {
    // 2NT = (8 tricks), NV
    expect(contractScore(2, 0, 8, false, 0)).toBe(120);
    // 3S = (9 tricks), NV
    expect(contractScore(3, 1, 9, false, 0)).toBe(140);
    // 3NT = (9 tricks), NV vs Vul
    expect(contractScore(3, 0, 9, false, 0)).toBe(400);
    expect(contractScore(3, 0, 9, true, 0)).toBe(600);
    // 4S +1, Vul
    expect(contractScore(4, 1, 11, true, 0)).toBe(650);
    // 6H =, NV vs Vul
    expect(contractScore(6, 2, 12, false, 0)).toBe(980);
    expect(contractScore(6, 2, 12, true, 0)).toBe(1430);
    // 7NT =, Vul
    expect(contractScore(7, 0, 13, true, 0)).toBe(2220);
    // 4Dx -1, NV
    expect(contractScore(4, 3, 9, false, 1)).toBe(-100);
    // 4Dx -2, NV vs Vul
    expect(contractScore(4, 3, 8, false, 1)).toBe(-300);
    expect(contractScore(4, 3, 8, true, 1)).toBe(-500);
    // 2Sx +1, Vul
    expect(contractScore(2, 1, 9, true, 1)).toBe(870);
  });

  it('handles pass-out and competitive sacrifice par cases', () => {
    const passOutTricks = [
      [6, 6, 6, 6, 6],
      [6, 6, 6, 6, 6],
      [6, 6, 6, 6, 6],
      [6, 6, 6, 6, 6],
    ];
    expect(computePar(passOutTricks, 'N', 'None')).toEqual({
      parScore: 0,
      parContracts: ['Pass Out'],
    });

    // NS makes 4S (+620 Vul), EW has 5H-2 sacrifice (-300 NV) -> Par +300 NS
    const sacTricks = [
      [7, 10, 4, 6, 6],
      [5, 3, 9, 7, 7],
      [7, 10, 4, 6, 6],
      [5, 3, 9, 7, 7],
    ];
    const sacPar = computePar(sacTricks, 'N', 'NS');
    expect(sacPar.parScore).toBe(300);
    expect(sacPar.parContracts).toContain('5Hx EW -2');
  });
});
