import loadDdsWasm, { type DdsWasmModule } from 'bridge-dds/dist/lib/dds.js';
import { getDealer, getVulnerability } from '../core/goedel';
import type { DoubleDummyResult } from '../core/types';
import { computeBestSideScores, computePar } from './scoring';

/**
 * DDS native Trump indices: Spades=0, Hearts=1, Diamonds=2, Clubs=3, NoTrump=4.
 * Map our strain order (0=NT, 1=S, 2=H, 3=D, 4=C) to DDS Trump indices.
 */
const DDS_STRAIN_MAP = [4, 0, 1, 2, 3] as const;

const DD_TABLE_DEAL_PBN_SIZE = 80;
const DD_TABLE_RESULTS_SIZE = 5 * 4 * 4;

let ddsModulePromise: Promise<DdsWasmModule> | null = null;

export async function getDdsInstance(): Promise<DdsWasmModule> {
  if (!ddsModulePromise) {
    ddsModulePromise = loadDdsWasm().then((mod) => {
      mod.ccall('SetMaxThreads', null, ['number'], [0]);
      return mod;
    });
  }
  return ddsModulePromise;
}

/**
 * Solve a single board via DDS WebAssembly CalcDDtablePBN and compute
 * partnership best scores and duplicate Par.
 */
export async function solveBoardFromPbn(
  pbnDeal: string,
  boardNumber: number,
): Promise<DoubleDummyResult> {
  const mod = await getDdsInstance();
  const inPtr = mod._malloc(DD_TABLE_DEAL_PBN_SIZE);
  const outPtr = mod._malloc(DD_TABLE_RESULTS_SIZE);

  let resTable: number[][];
  try {
    mod.stringToUTF8(pbnDeal, inPtr, DD_TABLE_DEAL_PBN_SIZE);
    const status = mod.ccall(
      'CalcDDtablePBN',
      'number',
      ['number', 'number'],
      [inPtr, outPtr],
    );
    if (status !== 1) {
      throw new Error(`DDS CalcDDtablePBN failed with code ${status}`);
    }

    resTable = Array.from({ length: 5 }, (_, ddsStrain) =>
      Array.from({ length: 4 }, (_, compass) =>
        mod.getValue(outPtr + (ddsStrain * 4 + compass) * 4, 'i32'),
      ),
    );
  } finally {
    mod._free(inPtr);
    mod._free(outPtr);
  }

  // Convert resTable[ddsStrain][compass] -> tricks[compass 0..3][ourStrain 0..4]
  const tricks: number[][] = Array.from({ length: 4 }, (_, compass) =>
    DDS_STRAIN_MAP.map((ddsStrain) => resTable[ddsStrain][compass]),
  );

  const dealer = getDealer(boardNumber);
  const vuln = getVulnerability(boardNumber);
  const { bestNsScore, bestEwScore } = computeBestSideScores(tricks, vuln);
  const { parScore, parContracts } = computePar(tricks, dealer, vuln);

  return {
    tricks,
    bestNsScore,
    bestEwScore,
    parScore,
    parContracts,
  };
}
