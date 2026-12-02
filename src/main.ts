import './style.css';
import {
  dealBoards,
  isCryptoRandomAvailable,
  isSha256Available,
} from './core/prng';
import type { DealSet, HashAlgorithm, OutputFormat } from './core/types';
import { solveDealSet } from './dds/ddsClient';
import { encodeDlm } from './formats/dlm';
import { encodeDup } from './formats/dup';
import { encodePbn } from './formats/pbn';
import { encodePdf } from './formats/pdf';
import {
  choosePdfLayout,
  PAPER_DIMENSIONS,
  type PaperSize,
  type TargetPages,
} from './formats/pdfLayout';
import { downloadGeneratedFiles, type GeneratedFile } from './utils/download';

const EVENT_STORAGE_KEY = 'bigdeal_event_name';
const SESSION_STORAGE_KEY = 'bigdeal_session_name';
const LEGACY_OWNER_STORAGE_KEY = 'bigdeal_owner_id';

function timestampPrefix(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const y = now.getFullYear();
  const m = pad(now.getMonth() + 1);
  const d = pad(now.getDate());
  const hh = pad(now.getHours());
  const mm = pad(now.getMinutes());
  return `bigdeal-${y}${m}${d}-${hh}${mm}`;
}

function formatPbnDate(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}.${pad(now.getMonth() + 1)}.${pad(now.getDate())}`;
}

function slugifyPrefix(event: string, session: string): string {
  const combined = [event.trim(), session.trim()].filter(Boolean).join('-');
  if (!combined) return timestampPrefix();
  const slug = combined
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || timestampPrefix();
}

function sanitizePrefix(raw: string, event: string, session: string): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9._-]+/g, '_');
  return cleaned.replace(/^[._-]+/, '') || slugifyPrefix(event, session);
}

function combineOwnerId(event: string, session: string): string {
  const e = event.trim();
  const s = session.trim();
  if (e && s) return `${e} | ${s}`;
  return e || s || 'Big Deal Web';
}

function getSelectedFormats(form: HTMLFormElement): OutputFormat[] {
  const checked = form.querySelectorAll<HTMLInputElement>(
    'input[name="format"]:checked',
  );
  return Array.from(checked).map((el) => el.value as OutputFormat);
}

function getSelectedHash(form: HTMLFormElement): HashAlgorithm {
  const checked = form.querySelector<HTMLInputElement>(
    'input[name="hashAlgo"]:checked',
  );
  return (checked?.value as HashAlgorithm) || 'sha256';
}

function hasDdsSolved(dealSet: DealSet): boolean {
  return dealSet.deals.every((d) => d.dd !== undefined);
}

function init(): void {
  const form = document.getElementById('deal-form') as HTMLFormElement;
  const eventInput = document.getElementById('event-name') as HTMLInputElement;
  const sessionInput = document.getElementById(
    'session-name',
  ) as HTMLInputElement;
  const prefixInput = document.getElementById(
    'filename-prefix',
  ) as HTMLInputElement;
  const resetPrefixBtn = document.getElementById(
    'reset-prefix',
  ) as HTMLButtonElement;

  const numBoardsInput = document.getElementById(
    'num-boards',
  ) as HTMLInputElement;
  const firstBoardInput = document.getElementById(
    'first-board',
  ) as HTMLInputElement;
  const blindCheckbox = document.getElementById(
    'blind-duplimate',
  ) as HTMLInputElement;
  const blindWrap = document.getElementById(
    'blind-toggle-wrap',
  ) as HTMLLabelElement;
  const pbnDdCheckbox = document.getElementById(
    'pbn-include-dd',
  ) as HTMLInputElement;
  const pbnDdWrap = document.getElementById(
    'pbn-dd-toggle-wrap',
  ) as HTMLLabelElement;

  const pdfLayoutSection = document.getElementById(
    'pdf-layout-section',
  ) as HTMLElement;
  const pdfPaperSelect = document.getElementById(
    'pdf-paper',
  ) as HTMLSelectElement;
  const pdfPagesSelect = document.getElementById(
    'pdf-pages',
  ) as HTMLSelectElement;
  const pdfManualToggle = document.getElementById(
    'pdf-manual-toggle',
  ) as HTMLInputElement;
  const pdfManualGrid = document.getElementById(
    'pdf-manual-grid',
  ) as HTMLDivElement;
  const pdfColsInput = document.getElementById('pdf-cols') as HTMLInputElement;
  const pdfRowsInput = document.getElementById('pdf-rows') as HTMLInputElement;
  const pdfLayoutPill = document.getElementById(
    'pdf-layout-pill',
  ) as HTMLSpanElement;
  const pdfLayoutWarning = document.getElementById(
    'pdf-layout-warning',
  ) as HTMLDivElement;

  const rangePill = document.getElementById(
    'board-range-pill',
  ) as HTMLSpanElement;
  const rangeWarning = document.getElementById(
    'range-warning',
  ) as HTMLDivElement;
  const formatWarning = document.getElementById(
    'format-warning',
  ) as HTMLDivElement;
  const cryptoWarning = document.getElementById(
    'crypto-warning',
  ) as HTMLDivElement;

  const activeDealStatus = document.getElementById(
    'active-deal-status',
  ) as HTMLDivElement;
  const activeDealText = document.getElementById(
    'active-deal-text',
  ) as HTMLSpanElement;
  const activeDealStale = document.getElementById(
    'active-deal-stale',
  ) as HTMLSpanElement;

  const progressBox = document.getElementById('progress-box') as HTMLDivElement;
  const progressLabel = document.getElementById(
    'progress-label',
  ) as HTMLSpanElement;
  const progressCount = document.getElementById(
    'progress-count',
  ) as HTMLSpanElement;
  const progressBar = document.getElementById(
    'progress-bar',
  ) as HTMLProgressElement;
  const resultBanner = document.getElementById(
    'result-banner',
  ) as HTMLDivElement;
  const dealButton = document.getElementById('deal-btn') as HTMLButtonElement;
  const downloadButton = document.getElementById(
    'download-btn',
  ) as HTMLButtonElement;

  let currentDealSet: DealSet | null = null;
  let dealOwnerId = '';
  let isBusy = false;

  const savedEvent =
    localStorage.getItem(EVENT_STORAGE_KEY) ??
    localStorage.getItem(LEGACY_OWNER_STORAGE_KEY) ??
    '';
  const savedSession = localStorage.getItem(SESSION_STORAGE_KEY) ?? '';
  eventInput.value = savedEvent;
  sessionInput.value = savedSession;

  let prefixManuallyEdited = false;
  const syncAutoPrefix = (): void => {
    if (!prefixManuallyEdited) {
      prefixInput.value = slugifyPrefix(eventInput.value, sessionInput.value);
    }
    resetPrefixBtn.classList.toggle('hidden', !prefixManuallyEdited);
  };
  syncAutoPrefix();

  prefixInput.addEventListener('input', () => {
    prefixManuallyEdited = true;
    resetPrefixBtn.classList.remove('hidden');
  });

  resetPrefixBtn.addEventListener('click', () => {
    prefixManuallyEdited = false;
    syncAutoPrefix();
  });

  const readPdfLayoutInputs = (boardCount: number) => {
    const paperSize = pdfPaperSelect.value as PaperSize;
    const pagesRaw = pdfPagesSelect.value;
    const targetPages: TargetPages =
      pagesRaw === 'auto'
        ? 'auto'
        : (Number.parseInt(pagesRaw, 10) as 1 | 2 | 3 | 4);
    const manualCols = pdfManualToggle.checked
      ? Number.parseInt(pdfColsInput.value, 10)
      : undefined;
    const manualRows = pdfManualToggle.checked
      ? Number.parseInt(pdfRowsInput.value, 10)
      : undefined;

    return {
      paperSize,
      targetPages,
      manualCols,
      manualRows,
      layout: choosePdfLayout({
        numBoards: boardCount,
        paperSize,
        targetPages,
        manualCols,
        manualRows,
      }),
    };
  };

  const validateAndSyncUI = (): { canDeal: boolean; canDownload: boolean } => {
    const numBoards = Number.parseInt(numBoardsInput.value, 10);
    const firstBoard = Number.parseInt(firstBoardInput.value, 10);
    const formats = getSelectedFormats(form);
    const hashAlgo = getSelectedHash(form);
    const currentOwnerId = combineOwnerId(eventInput.value, sessionInput.value);

    const hasDupOrDlm = formats.includes('dup') || formats.includes('dlm');
    blindCheckbox.disabled = !hasDupOrDlm;
    blindWrap.classList.toggle('disabled', !hasDupOrDlm);

    const hasPbn = formats.includes('pbn');
    pbnDdCheckbox.disabled = !hasPbn;
    pbnDdWrap.classList.toggle('disabled', !hasPbn);

    const hasPdf = formats.includes('pdf');
    pdfLayoutSection.classList.toggle('hidden', !hasPdf);
    pdfManualGrid.classList.toggle('hidden', !pdfManualToggle.checked);

    let canDeal = true;
    let canDownload = currentDealSet !== null;

    const rangeValid =
      Number.isInteger(numBoards) &&
      numBoards >= 1 &&
      numBoards <= 100 &&
      Number.isInteger(firstBoard) &&
      firstBoard >= 1;

    if (!rangeValid) {
      rangePill.textContent = 'Invalid range';
      rangeWarning.textContent =
        'Enter 1–100 boards and a first board number of at least 1.';
      rangeWarning.classList.remove('hidden');
      canDeal = false;
    } else {
      const highBoard = firstBoard + numBoards - 1;
      rangePill.textContent =
        numBoards === 1
          ? `Board ${firstBoard}`
          : `Boards ${firstBoard}–${highBoard}`;

      const exportHighBoard = currentDealSet
        ? currentDealSet.highBoard
        : highBoard;
      if (exportHighBoard > 99 && hasDupOrDlm) {
        rangeWarning.textContent = `Board ${exportHighBoard} exceeds the Duplimate limit of 99. Uncheck DUP/DLM to export PBN/PDF only, or deal boards ≤ 99.`;
        rangeWarning.classList.remove('hidden');
        if (currentDealSet && currentDealSet.highBoard > 99) {
          canDownload = false;
        }
      } else {
        rangeWarning.classList.add('hidden');
      }
    }

    const layoutBoardCount = currentDealSet
      ? currentDealSet.nBoards
      : rangeValid
        ? numBoards
        : 24;

    if (hasPdf) {
      const { paperSize, layout } = readPdfLayoutInputs(layoutBoardCount);
      if (!layout.valid) {
        pdfLayoutPill.textContent = 'Layout invalid';
        pdfLayoutWarning.textContent =
          layout.error ?? 'Boards do not fit in the selected layout.';
        pdfLayoutWarning.classList.remove('hidden');
        canDownload = false;
      } else {
        const paperLabel = PAPER_DIMENSIONS[paperSize].label;
        const pageWord = layout.pageCount === 1 ? 'page' : 'pages';
        pdfLayoutPill.textContent = `${layout.pageCount} ${pageWord} · ${layout.cols}×${layout.rows} grid (${layout.boardsPerPage}/page) · ${paperLabel}`;
        pdfLayoutWarning.classList.add('hidden');
      }
    }

    if (formats.length === 0) {
      formatWarning.textContent = 'Select at least one output format.';
      formatWarning.classList.remove('hidden');
      canDownload = false;
    } else {
      formatWarning.classList.add('hidden');
    }

    if (!isCryptoRandomAvailable()) {
      cryptoWarning.textContent =
        'Browser crypto.getRandomValues() is unavailable. Please use a modern browser.';
      cryptoWarning.classList.remove('hidden');
      canDeal = false;
    } else if (hashAlgo === 'sha256' && !isSha256Available()) {
      cryptoWarning.textContent =
        'Web Crypto SHA-256 requires a secure context (HTTPS or localhost). Open via HTTPS/localhost or select RIPEMD-160.';
      cryptoWarning.classList.remove('hidden');
      canDeal = false;
    } else {
      cryptoWarning.classList.add('hidden');
    }

    if (currentDealSet) {
      const algoLabel =
        currentDealSet.hashAlgorithm === 'sha256' ? 'SHA-256' : 'RIPEMD-160';
      const ddsLabel = hasDdsSolved(currentDealSet) ? ' · DDS cached' : '';
      activeDealText.textContent = `Active deal set: ${currentDealSet.nBoards} board(s) (${currentDealSet.lowBoard}–${currentDealSet.highBoard}) · ${algoLabel}${ddsLabel}`;
      activeDealStatus.classList.remove('hidden');

      const dealInputsChanged =
        currentDealSet.nBoards !== numBoards ||
        currentDealSet.lowBoard !== firstBoard ||
        currentDealSet.hashAlgorithm !== hashAlgo ||
        dealOwnerId !== currentOwnerId;
      if (dealInputsChanged) {
        activeDealStale.textContent =
          'Deal settings changed — click Deal New Boards to deal a new set.';
        activeDealStale.classList.remove('hidden');
      } else {
        activeDealStale.classList.add('hidden');
      }
    } else {
      activeDealStatus.classList.add('hidden');
    }

    if (!isBusy) {
      dealButton.textContent = currentDealSet ? 'Deal New Boards' : 'Deal Boards';
    }
    dealButton.disabled = isBusy || !canDeal;
    downloadButton.disabled = isBusy || !canDownload;

    return { canDeal, canDownload };
  };

  eventInput.addEventListener('input', () => {
    localStorage.setItem(EVENT_STORAGE_KEY, eventInput.value);
    syncAutoPrefix();
  });

  sessionInput.addEventListener('input', () => {
    localStorage.setItem(SESSION_STORAGE_KEY, sessionInput.value);
    syncAutoPrefix();
  });

  form.addEventListener('input', () => {
    resultBanner.classList.add('hidden');
    validateAndSyncUI();
  });
  form.addEventListener('change', () => {
    resultBanner.classList.add('hidden');
    validateAndSyncUI();
  });

  // Step 1: Deal Boards
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const { canDeal } = validateAndSyncUI();
    if (!canDeal || isBusy) return;

    const numBoards = Number.parseInt(numBoardsInput.value, 10);
    const firstBoard = Number.parseInt(firstBoardInput.value, 10);
    const hashAlgorithm = getSelectedHash(form);
    const ownerId = combineOwnerId(eventInput.value, sessionInput.value);

    localStorage.setItem(EVENT_STORAGE_KEY, eventInput.value);
    localStorage.setItem(SESSION_STORAGE_KEY, sessionInput.value);

    isBusy = true;
    dealButton.textContent = 'Dealing…';
    resultBanner.classList.add('hidden');
    validateAndSyncUI();

    try {
      currentDealSet = await dealBoards({
        firstBoard,
        numBoards,
        ownerId,
        hashAlgorithm,
      });
      dealOwnerId = ownerId;
    } catch (err) {
      cryptoWarning.textContent =
        err instanceof Error ? err.message : 'Failed to deal boards.';
      cryptoWarning.classList.remove('hidden');
    } finally {
      isBusy = false;
      validateAndSyncUI();
    }
  });

  // Step 2: Download current deals using current format & PDF layout settings
  downloadButton.addEventListener('click', async () => {
    const { canDownload } = validateAndSyncUI();
    if (!canDownload || !currentDealSet || isBusy) return;

    const formats = getSelectedFormats(form);
    const blind = blindCheckbox.checked;
    const includeDdInPbn = pbnDdCheckbox.checked;
    const eventName = eventInput.value.trim();
    const sessionName = sessionInput.value.trim();
    const prefix = sanitizePrefix(prefixInput.value, eventName, sessionName);
    prefixInput.value = prefix;

    const needsDds =
      formats.includes('pdf') || (formats.includes('pbn') && includeDdInPbn);

    isBusy = true;
    downloadButton.textContent = 'Preparing…';
    validateAndSyncUI();

    try {
      currentDealSet = {
        ...currentDealSet,
        event: eventName || undefined,
        session: sessionName || undefined,
        date: formatPbnDate(),
      };

      if (needsDds && !hasDdsSolved(currentDealSet)) {
        downloadButton.textContent = 'Solving DDS…';
        progressBox.classList.remove('hidden');
        progressLabel.textContent = 'Solving double-dummy tables…';
        progressCount.textContent = `0 / ${currentDealSet.nBoards}`;
        progressBar.max = currentDealSet.nBoards;
        progressBar.value = 0;

        currentDealSet = await solveDealSet(
          currentDealSet,
          (completed, total) => {
            progressCount.textContent = `${completed} / ${total}`;
            progressBar.max = total;
            progressBar.value = completed;
          },
        );
      }

      const files: GeneratedFile[] = [];
      for (const fmt of formats) {
        if (fmt === 'dup') {
          files.push({
            ext: 'dup',
            data: encodeDup(currentDealSet, { blind }),
            mime: 'application/octet-stream',
          });
        } else if (fmt === 'dlm') {
          files.push({
            ext: 'dlm',
            data: encodeDlm(currentDealSet, { blind }),
            mime: 'text/plain;charset=utf-8',
          });
        } else if (fmt === 'pbn') {
          files.push({
            ext: 'pbn',
            data: encodePbn(currentDealSet, { includeDd: includeDdInPbn }),
            mime: 'text/plain;charset=utf-8',
          });
        } else if (fmt === 'pdf') {
          const { paperSize, targetPages, manualCols, manualRows } =
            readPdfLayoutInputs(currentDealSet.nBoards);

          downloadButton.textContent = 'Rendering PDF…';
          const pdfBytes = await encodePdf(currentDealSet, {
            paperSize,
            targetPages,
            manualCols,
            manualRows,
            header: eventName || undefined,
            subHeader: sessionName || undefined,
          });
          files.push({
            ext: 'pdf',
            data: pdfBytes,
            mime: 'application/pdf',
          });
        }
      }

      const downloadedName = downloadGeneratedFiles(prefix, files);
      const fmtList = formats
        .map((f) => {
          if (f === 'dup') return blind ? 'DUPBLIND' : 'DUP';
          if (f === 'dlm') return blind ? 'DLMBLIND' : 'DLM';
          if (f === 'pbn') return includeDdInPbn ? 'PBN+DDS' : 'PBN';
          return 'PDF';
        })
        .join(', ');

      resultBanner.textContent = `Downloaded ${downloadedName} [${fmtList}] for boards ${currentDealSet.lowBoard}–${currentDealSet.highBoard}.`;
      resultBanner.classList.remove('hidden');
    } catch (err) {
      cryptoWarning.textContent =
        err instanceof Error ? err.message : 'Failed to export deals.';
      cryptoWarning.classList.remove('hidden');
    } finally {
      progressBox.classList.add('hidden');
      downloadButton.textContent = 'Download';
      isBusy = false;
      validateAndSyncUI();
    }
  });

  validateAndSyncUI();
}

init();
