import { describe, expect, it } from 'vitest';
import { solveBoardFromPbn } from '../dds/ddsSolver';

describe('DDS WebAssembly solver', () => {
  it('solves Board #14 matching all 20 tricks, side bests, and Par from template', async () => {
    const pbn =
      'N:52.97.AKT865.T93 QT874.Q.97.KJ652 A93.K832.QJ32.A7 KJ6.AJT654.4.Q84';
    const result = await solveBoardFromPbn(pbn, 14);

    // Strain order: 0=NT, 1=S, 2=H, 3=D, 4=C
    expect(result.tricks[0]).toEqual([8, 3, 4, 9, 3]); // North
    expect(result.tricks[1]).toEqual([5, 9, 8, 4, 9]); // East
    expect(result.tricks[2]).toEqual([8, 3, 4, 9, 3]); // South
    expect(result.tricks[3]).toEqual([5, 9, 8, 4, 9]); // West
    expect(result.bestNsScore).toBe(120);
    expect(result.bestEwScore).toBe(140);
    expect(result.parScore).toBe(-100);
  });
});
