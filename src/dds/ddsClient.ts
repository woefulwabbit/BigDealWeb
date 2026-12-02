import type { DealSet, DoubleDummyResult } from '../core/types';
import { formatDealPbn } from '../formats/pbn';
import type { DdsWorkerRequest, DdsWorkerResponse } from './ddsWorker';

/**
 * Solve all boards in a DealSet using DDS WebAssembly inside a Web Worker
 * (with direct fallback when Worker is unavailable, e.g. Node/Vitest).
 */
export async function solveDealSet(
  dealSet: DealSet,
  onProgress?: (completed: number, total: number) => void,
): Promise<DealSet> {
  const boards = dealSet.deals.map((deal) => ({
    boardNumber: deal.boardNumber,
    pbnDeal: formatDealPbn(deal),
  }));

  let results: DoubleDummyResult[];

  if (typeof Worker === 'function') {
    results = await new Promise<DoubleDummyResult[]>((resolve, reject) => {
      const worker = new Worker(new URL('./ddsWorker.ts', import.meta.url), {
        type: 'module',
      });

      worker.addEventListener(
        'message',
        (event: MessageEvent<DdsWorkerResponse>) => {
          const msg = event.data;
          if (msg.type === 'progress') {
            onProgress?.(msg.completed, msg.total);
          } else if (msg.type === 'done') {
            worker.terminate();
            resolve(msg.results);
          } else if (msg.type === 'error') {
            worker.terminate();
            reject(new Error(msg.message));
          }
        },
      );

      worker.addEventListener('error', (err) => {
        worker.terminate();
        reject(new Error(err.message || 'DDS Web Worker failed.'));
      });

      const payload: DdsWorkerRequest = { boards };
      worker.postMessage(payload);
    });
  } else {
    const { solveBoardFromPbn } = await import('./ddsSolver');
    results = [];
    for (let i = 0; i < boards.length; i++) {
      results.push(
        await solveBoardFromPbn(boards[i].pbnDeal, boards[i].boardNumber),
      );
      onProgress?.(i + 1, boards.length);
    }
  }

  return {
    ...dealSet,
    deals: dealSet.deals.map((deal, idx) => ({
      ...deal,
      dd: results[idx],
    })),
  };
}
