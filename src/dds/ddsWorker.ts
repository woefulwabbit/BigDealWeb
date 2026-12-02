import type { DoubleDummyResult } from '../core/types';
import { getDdsInstance, solveBoardFromPbn } from './ddsSolver';

export interface DdsWorkerRequest {
  boards: Array<{ boardNumber: number; pbnDeal: string }>;
}

export type DdsWorkerResponse =
  | { type: 'progress'; completed: number; total: number }
  | { type: 'done'; results: DoubleDummyResult[] }
  | { type: 'error'; message: string };

self.addEventListener('message', async (event: MessageEvent<DdsWorkerRequest>) => {
  try {
    const { boards } = event.data;
    const total = boards.length;
    await getDdsInstance();

    const results: DoubleDummyResult[] = [];
    for (let i = 0; i < total; i++) {
      const { boardNumber, pbnDeal } = boards[i];
      const dd = await solveBoardFromPbn(pbnDeal, boardNumber);
      results.push(dd);
      self.postMessage({
        type: 'progress',
        completed: i + 1,
        total,
      } satisfies DdsWorkerResponse);
    }

    self.postMessage({
      type: 'done',
      results,
    } satisfies DdsWorkerResponse);
  } catch (err) {
    self.postMessage({
      type: 'error',
      message: err instanceof Error ? err.message : String(err),
    } satisfies DdsWorkerResponse);
  }
});
