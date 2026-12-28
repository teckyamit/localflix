import type { BrowserWindow } from 'electron';
import { ScanPipelineEngine } from './pipeline/scan-pipeline-engine';

export interface ScanResult {
  count: number;
  totalSize: number;
}

export type ScanProgressCallback = (current: number, total: number, file?: string) => void;

export async function reclassifyExistingMedia(): Promise<number> {
  return 0;
}

export async function scanFolderRecursive(
  profileId: string,
  folderPath: string,
  onProgress?: ScanProgressCallback
): Promise<ScanResult> {
  const engine = ScanPipelineEngine.getInstance();
  const res = await engine.startScan(profileId, folderPath);
  if (res.success === false) throw new Error(res.error);
  if (onProgress && res.count > 0) {
    onProgress(res.count, res.count, folderPath);
  }

  return {
    count: res.count,
    totalSize: res.totalSize
  };
}

export class ScannerService {
  static broadcastProgress(mainWindow: BrowserWindow | null, current: number, total: number, file?: string): void {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('media:scan-progress', { current, total, file });
    }
  }

  async scanFolder(
    profileId: string,
    folderPath: string,
    onProgress?: ScanProgressCallback
  ): Promise<ScanResult> {
    return await scanFolderRecursive(profileId, folderPath, onProgress);
  }
}
