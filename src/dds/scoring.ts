import type { Strain } from '../core/types';

export type Side = 'NS' | 'EW';
export type Vulnerability = 'None' | 'NS' | 'EW' | 'All';
export type Dealer = 'W' | 'N' | 'E' | 'S';

/** Strains in ascending bridge bidding order: C(4), D(3), H(2), S(1), NT(0) */
const BID_STRAIN_ORDER: readonly Strain[] = [4, 3, 2, 1, 0];
const STRAIN_LABELS: Record<Strain, string> = {
  0: 'NT',
  1: 'S',
  2: 'H',
  3: 'D',
  4: 'C',
};

/**
 * Compute High Card Points for N, E, S, W from `byHand` (cards 1..52).
 * Card pip index `(card - 1) % 13`: 0=A(4), 1=K(3), 2=Q(2), 3=J(1).
 */
export function computeHcp(
  byHand: [number[], number[], number[], number[]],
): [number, number, number, number] {
  const hcp: [number, number, number, number] = [0, 0, 0, 0];
  for (let c = 0; c < 4; c++) {
    let total = 0;
    for (const card of byHand[c]) {
      const pip = (card - 1) % 13;
      if (pip < 4) {
        total += 4 - pip;
      }
    }
    hcp[c] = total;
  }
  return hcp;
}

/**
 * Compute duplicate bridge contract score from the declaring side's perspective.
 */
export function contractScore(
  level: number,
  strain: Strain,
  tricks: number,
  vulnerable: boolean,
  doubled: 0 | 1 | 2 = 0,
): number {
  const target = 6 + level;
  if (tricks >= target) {
    const baseTrick =
      strain === 0
        ? 40 + 30 * (level - 1)
        : strain === 1 || strain === 2
          ? 30 * level
          : 20 * level;

    const mult = doubled === 0 ? 1 : doubled === 1 ? 2 : 4;
    const trickPoints = baseTrick * mult;

    const gameBonus =
      trickPoints >= 100 ? (vulnerable ? 500 : 300) : 50;
    const slamBonus =
      level === 6
        ? vulnerable
          ? 750
          : 500
        : level === 7
          ? vulnerable
            ? 1500
            : 1000
          : 0;
    const insultBonus = doubled === 1 ? 50 : doubled === 2 ? 100 : 0;

    const overtricks = tricks - target;
    let overtrickPoints = 0;
    if (overtricks > 0) {
      if (doubled === 0) {
        overtrickPoints =
          overtricks * (strain === 0 || strain === 1 || strain === 2 ? 30 : 20);
      } else {
        const perOvertrick = vulnerable ? 200 : 100;
        overtrickPoints = overtricks * perOvertrick * doubled;
      }
    }

    return trickPoints + gameBonus + slamBonus + insultBonus + overtrickPoints;
  }

  const under = target - tricks;
  if (doubled === 0) {
    return -(under * (vulnerable ? 100 : 50));
  }
  let penalty: number;
  if (vulnerable) {
    penalty = 200 + 300 * (under - 1);
  } else {
    penalty =
      under === 1
        ? 100
        : under <= 3
          ? 100 + 200 * (under - 1)
          : 500 + 300 * (under - 3);
  }
  return -(penalty * doubled);
}

function isSideVulnerable(side: Side, vuln: Vulnerability): boolean {
  if (vuln === 'All') return true;
  if (vuln === 'None') return false;
  return vuln === side;
}

/**
 * Compute each partnership's highest makeable undoubled contract score.
 */
export function computeBestSideScores(
  tricks: number[][],
  vuln: Vulnerability,
): { bestNsScore: number; bestEwScore: number } {
  const nsVul = isSideVulnerable('NS', vuln);
  const ewVul = isSideVulnerable('EW', vuln);

  let bestNsScore = 0;
  let bestEwScore = 0;

  for (let strain = 0 as Strain; strain <= 4; strain = (strain + 1) as Strain) {
    const nsTricks = Math.max(tricks[0][strain], tricks[2][strain]);
    if (nsTricks >= 7) {
      const s = contractScore(nsTricks - 6, strain, nsTricks, nsVul, 0);
      if (s > bestNsScore) bestNsScore = s;
    }

    const ewTricks = Math.max(tricks[1][strain], tricks[3][strain]);
    if (ewTricks >= 7) {
      const s = contractScore(ewTricks - 6, strain, ewTricks, ewVul, 0);
      if (s > bestEwScore) bestEwScore = s;
    }
  }

  return { bestNsScore, bestEwScore };
}

/**
 * Compute duplicate bridge Par (optimal result) from North-South perspective.
 * Evaluates all 35 ascending bids (1C..7NT) using exact backward induction.
 */
export function computePar(
  tricks: number[][],
  dealer: Dealer,
  vuln: Vulnerability,
): { parScore: number; parContracts: string[] } {
  const nsVul = isSideVulnerable('NS', vuln);
  const ewVul = isSideVulnerable('EW', vuln);

  // Precompute final NS-perspective score for each bid index b (0..34) played by NS or EW.
  // Making contracts are played undoubled; down contracts are doubled by defenders.
  const finalNs = new Array<number>(35);
  const finalEw = new Array<number>(35);
  const labelFor = (b: number, side: Side, t: number): string => {
    const level = Math.floor(b / 5) + 1;
    const strain = BID_STRAIN_ORDER[b % 5];
    const diff = t - (6 + level);
    const dbl = diff < 0 ? 'x' : '';
    const res = diff === 0 ? '=' : diff > 0 ? `+${diff}` : `${diff}`;
    return `${level}${STRAIN_LABELS[strain]}${dbl} ${side} ${res}`;
  };
  const labelNs = new Array<string>(35);
  const labelEw = new Array<string>(35);

  for (let b = 0; b < 35; b++) {
    const level = Math.floor(b / 5) + 1;
    const strain = BID_STRAIN_ORDER[b % 5];
    const tNs = Math.max(tricks[0][strain], tricks[2][strain]);
    const tEw = Math.max(tricks[1][strain], tricks[3][strain]);

    const dblNs: 0 | 1 = tNs < 6 + level ? 1 : 0;
    const dblEw: 0 | 1 = tEw < 6 + level ? 1 : 0;

    finalNs[b] = contractScore(level, strain, tNs, nsVul, dblNs);
    finalEw[b] = -contractScore(level, strain, tEw, ewVul, dblEw);
    labelNs[b] = labelFor(b, 'NS', tNs);
    labelEw[b] = labelFor(b, 'EW', tEw);
  }

  // valNs[b] = minimax NS score if NS currently holds bid b (so EW acts next: pass or bid b' > b)
  // valEw[b] = minimax NS score if EW currently holds bid b (so NS acts next: pass or bid b' > b)
  const valNs = new Array<number>(35);
  const valEw = new Array<number>(35);

  for (let b = 34; b >= 0; b--) {
    let minFromEw = finalNs[b];
    for (let next = b + 1; next < 35; next++) {
      if (valEw[next] < minFromEw) {
        minFromEw = valEw[next];
      }
    }
    valNs[b] = minFromEw;

    let maxFromNs = finalEw[b];
    for (let next = b + 1; next < 35; next++) {
      if (valNs[next] > maxFromNs) {
        maxFromNs = valNs[next];
      }
    }
    valEw[b] = maxFromNs;
  }

  // From initial state (no bid yet):
  // NS achieves at least bestNsOpen = max(0, max_b valNs[b])
  // EW achieves at most bestEwOpen = min(0, min_b valEw[b])
  // Wait: the dealer's side moves first, and only a side that benefits from bidding
  // over 0 will open; in duplicate bridge, par is uniquely determined unless both sides
  // have a 0-value action (never happens because 0 requires passout).
  let bestNsOpen = 0;
  for (let b = 0; b < 35; b++) {
    if (valNs[b] > bestNsOpen) bestNsOpen = valNs[b];
  }
  let bestEwOpen = 0;
  for (let b = 0; b < 35; b++) {
    if (valEw[b] < bestEwOpen) bestEwOpen = valEw[b];
  }

  let parScore: number;
  if (bestNsOpen > 0 && bestEwOpen < 0) {
    // Both sides want to open: check dealer's best side first; actually if both have
    // profitable openings, whichever opens forces the other into competitive sequence.
    const dealerSide: Side = dealer === 'N' || dealer === 'S' ? 'NS' : 'EW';
    parScore = dealerSide === 'NS' ? bestNsOpen : bestEwOpen;
  } else if (bestNsOpen > 0) {
    parScore = bestNsOpen;
  } else if (bestEwOpen < 0) {
    parScore = bestEwOpen;
  } else {
    return { parScore: 0, parContracts: ['Pass Out'] };
  }

  // Collect all contracts whose terminal score equals parScore and whose minimax value equals parScore
  const parContracts: string[] = [];
  for (let b = 0; b < 35; b++) {
    if (finalNs[b] === parScore && valNs[b] === parScore) {
      parContracts.push(labelNs[b]);
    }
    if (finalEw[b] === parScore && valEw[b] === parScore) {
      parContracts.push(labelEw[b]);
    }
  }

  return { parScore, parContracts };
}
