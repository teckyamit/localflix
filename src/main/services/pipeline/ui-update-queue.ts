import type { DetailedScanProgress, ScanIdentity, PipelineState } from '../../../shared/media-contracts';
import { BrowserWindow } from 'electron';

export type { PipelineState, WorkerPoolStatus, StallInfo, ScanFinalSummary } from '../../../shared/media-contracts';

export interface UIProgressStats extends DetailedScanProgress {
  status: PipelineState;
  totalFiles: number;
  currentFile?: string;
}

export class UIUpdateQueue {
  private mainWindow: BrowserWindow | null = null;
  private lastEmitTime = 0;
  private throttleMs: number;

  constructor(throttleMs = 250) {
    this.throttleMs = throttleMs;
  }

  public setMainWindow(win: BrowserWindow | null) {
    this.mainWindow = win;
  }

  public emitProgress(stats: UIProgressStats, force = false) {
    const now = Date.now();
    if (force || now - this.lastEmitTime >= this.throttleMs) {
      this.lastEmitTime = now;
      if (this.mainWindow && !this.mainWindow.isDestroyed()) {
        this.mainWindow.webContents.send('media:scan-progress', stats);
      }
    }
  }

  public emitBatchCommitted(count: number, identity: ScanIdentity) {
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      this.mainWindow.webContents.send('scan:batch-committed', { ...identity,count });
    }
  }

  public emitScanCompleted(identity:ScanIdentity,folderPath?: string, count = 0) {
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      this.mainWindow.webContents.send('scan:completed', { ...identity,folderPath, count });
    }
  }
}
