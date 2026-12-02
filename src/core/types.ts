export type HashAlgorithm = 'sha256' | 'rmd160';

export type OutputFormat = 'dup' | 'dlm' | 'pbn' | 'pdf';

/** Compass positions matching bigdeal.h (0=N, 1=E, 2=S, 3=W) */
export type Compass = 0 | 1 | 2 | 3;

/** Suits matching bigdeal.h (0=S, 1=H, 2=D, 3=C) */
export type Suit = 0 | 1 | 2 | 3;

/** Double-dummy strains in hand-record display order (0=NT, 1=S, 2=H, 3=D, 4=C) */
export type Strain = 0 | 1 | 2 | 3 | 4;

/**
 * Phase 2 double-dummy result for a single board.
 * tricks[compass 0..3 (N,E,S,W)][strain 0..4 (NT,S,H,D,C)]
 */
export interface DoubleDummyResult {
  tricks: number[][];
  bestNsScore: number;
  bestEwScore: number;
  /** Optimal / par score from North-South perspective (e.g. -100) */
  parScore: number;
  parContracts: string[];
}

export interface Deal {
  boardNumber: number;
  goedel: bigint;
  /**
   * Cards 1..52 (1=AS, 2=KS, ..., 52=2C), strictly increasing per hand.
   * Indexed by [compass][0..12], matching Big Deal's dl_byh.
   */
  byHand: [number[], number[], number[], number[]];
  /**
   * 52-byte array indexed 0..51 (AS..2C) with value 0..3 (N..W),
   * matching Big Deal's dl_byc.
   */
  byCard: Uint8Array;
  /** Double-dummy solution populated when PDF or PBN+DDS is requested. */
  dd?: DoubleDummyResult;
}

export interface DealSet {
  lowBoard: number;
  highBoard: number;
  nBoards: number;
  hashAlgorithm: HashAlgorithm;
  deals: Deal[];
  event?: string;
  session?: string;
  date?: string;
}
