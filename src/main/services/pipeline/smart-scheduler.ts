import { BrowserWindow } from 'electron';
import { ScanPipelineEngine } from './scan-pipeline-engine';

export class SmartTaskScheduler {
  private static instance: SmartTaskScheduler | null = null;
  private isPlaybackActive = false;
  private isWindowMinimized = false;
  private isBackgroundPaused = false;
  private mainWindow: BrowserWindow | null = null;

  public static getInstance(): SmartTaskScheduler {
    if (!SmartTaskScheduler.instance) {
      SmartTaskScheduler.instance = new SmartTaskScheduler();
    }
    return SmartTaskScheduler.instance;
  }

  public setMainWindow(win: BrowserWindow | null) {
    this.mainWindow = win;
    if (win) {
      win.on('minimize', () => {
        this.isWindowMinimized = true;
        this.evaluateState();
      });

      win.on('restore', () => {
        this.isWindowMinimized = false;
        this.evaluateState();
      });
    }
  }

  public setPlaybackState(isPlaying: boolean) {
    if (this.isPlaybackActive === isPlaying) return;
    this.isPlaybackActive = isPlaying;
    this.evaluateState();
  }

  private evaluateState() {
    const scanEngine = ScanPipelineEngine.getInstance();
    const currentStatus = scanEngine.getStatus();

    const isBackgroundJobRunning =
      currentStatus.status === 'SCANNING' ||
      currentStatus.status === 'DISCOVERING' ||
      currentStatus.status === 'EXTRACTING_METADATA' ||
      currentStatus.status === 'GENERATING_THUMBNAILS';

    if ((this.isPlaybackActive || this.isWindowMinimized) && isBackgroundJobRunning && !this.isBackgroundPaused) {
      this.isBackgroundPaused = true;
      scanEngine.pause();
    } else if (!this.isPlaybackActive && !this.isWindowMinimized && currentStatus.status === 'PAUSED' && this.isBackgroundPaused) {
      this.isBackgroundPaused = false;
      scanEngine.resume();
    }
  }

  public isPlaybackActiveState(): boolean {
    return this.isPlaybackActive;
  }
}
