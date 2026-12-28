import { BrowserWindow } from 'electron';
import { documentType } from '../workspace';
import chokidar from 'chokidar';
import path from 'node:path';
import fs from 'node:fs/promises';
import { prisma } from '../db';
import { VIDEO_EXTENSIONS } from '../../shared/services/mediaClassifier';
import { ScanPipelineEngine } from './pipeline/scan-pipeline-engine';

export class WatcherService {
  private watchers = new Map<string, { watcher: chokidar.FSWatcher; timer?: NodeJS.Timeout }>();
  private generation = 0;

  async restore() {
    const generation = this.generation;
    const folders = await prisma.folder.findMany({ where: { watcherEnabled: true } });
    for (const folder of folders) {
      if (this.generation !== generation) break;
      await this.startWatching(folder.profileId, folder.path);
    }
  }

  async startWatching(profileId: string, folderPath: string) {
    const key = profileId + ':' + path.resolve(folderPath).toLowerCase();
    const generation = this.generation;
    if (
      this.watchers.has(key) ||
      !(await fs.access(folderPath).then(
        () => true,
        () => false
      ))
    )
      return;
    if (this.watchers.has(key) || this.generation !== generation) return;
    const watcher = chokidar.watch(folderPath, {
      followSymlinks: false,
      disableGlobbing: true,
      ignoreInitial: true,
      ignored: /(^|[\\/])\../,
      awaitWriteFinish: { stabilityThreshold: 1500, pollInterval: 150 },
    });
    const entry: { watcher: chokidar.FSWatcher; timer?: NodeJS.Timeout } = { watcher };
    this.watchers.set(key, entry);
    let timer: NodeJS.Timeout | undefined;
    const changed = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (this.watchers.get(key) !== entry) return;
        for (const win of BrowserWindow.getAllWindows())
          if (!win.isDestroyed()) win.webContents.send('workspace:changed', profileId);
      }, 550);
    };
    const schedule = (file: string) => {
      if (documentType.test(file) || VIDEO_EXTENSIONS.has(path.extname(file).toLowerCase()))
        changed();
      if (!VIDEO_EXTENSIONS.has(path.extname(file).toLowerCase())) return;
      clearTimeout(entry.timer);
      entry.timer = setTimeout(() => {
        if (this.watchers.get(key) !== entry) return;
        void ScanPipelineEngine.getInstance().startScan(profileId, folderPath);
      }, 500);
    };
    // Unlink events are ambiguous on removable volumes. Keep the catalog for relinking.
    watcher
      .on('add', schedule)
      .on('change', schedule)
      .on('unlink', changed)
      .on('unlinkDir', changed)
      .on('error', () => console.warn('Watcher unavailable. Rescan after reconnecting.'));
  }

  async stopWatching(folderPath: string, profileId?: string) {
    const target = path.resolve(folderPath).toLowerCase();
    for (const [key, item] of this.watchers) {
      if (profileId ? key !== profileId + ':' + target : !key.endsWith(':' + target))
        continue;
      this.watchers.delete(key);
      clearTimeout(item.timer);
      await item.watcher.close();
    }
  }

  async stopAll() {
    this.generation++;
    const items = [...this.watchers.values()];
    this.watchers.clear();
    await Promise.all(
      items.map((item) => {
        clearTimeout(item.timer);
        return item.watcher.close();
      })
    );
  }
}
