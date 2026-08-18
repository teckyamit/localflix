import chokidar from 'chokidar';
import * as path from 'path';
import * as fs from 'fs/promises';
import { VideoRepository } from '../repositories/video.repository';
import { FolderRepository } from '../repositories/folder.repository';

export class WatcherService {
  private watchers = new Map<string, chokidar.FSWatcher>();
  private videoRepository = new VideoRepository();
  private folderRepository = new FolderRepository();
  private supportedExtensions = new Set([
    '.mp4', '.mkv', '.avi', '.mov', '.webm', '.wmv', '.m4v', '.flv', '.mpeg', '.mpg'
  ]);

  async startWatching(profileId: string, folderPath: string) {
    const watcherKey = `${profileId}:${folderPath}`;
    if (this.watchers.has(watcherKey)) {
      console.info(`[Watcher] Already watching for profile ${profileId}: ${folderPath}`);
      return;
    }

    console.info(`[Watcher] Initializing Chokidar watcher for profile ${profileId}: ${folderPath}`);

    const watcher = chokidar.watch(folderPath, {
      ignored: /(^|[\/\\])\../,
      persistent: true,
      ignoreInitial: true,
      awaitWriteFinish: {
        stabilityThreshold: 2000,
        pollInterval: 100
      }
    });

    watcher
      .on('add', async (filePath) => {
        const ext = path.extname(filePath).toLowerCase();
        if (!this.supportedExtensions.has(ext)) return;

        console.info(`[Watcher] File added: ${filePath}`);
        try {
          const folderRecord = await this.folderRepository.getByPath(profileId, folderPath);
          const existing = await this.videoRepository.getByFilePath(filePath, profileId);

          if (!existing) {
            const stats = await fs.stat(filePath);
            const fileName = path.basename(filePath);
            await this.videoRepository.create({
              profileId,
              title: path.parse(fileName).name,
              filePath,
              folder: folderPath,
              duration: 0,
              size: stats.size,
              resolution: 'Unknown',
              codec: 'Unknown',
              folderId: folderRecord ? folderRecord.id : null,
              dateAdded: stats.birthtime,
              dateModified: stats.mtime
            });

            if (folderRecord) {
              const updatedSize = folderRecord.totalSize + stats.size;
              const updatedFilesCount = folderRecord.totalFiles + 1;

              await this.folderRepository.update(folderRecord.id, {
                totalFiles: updatedFilesCount,
                totalSize: updatedSize,
                lastScan: new Date()
              });
            }

            console.info(`[Watcher] File added to database: ${fileName}`);
          }
        } catch (err) {
          console.error(`[Watcher] Failed to handle add event for ${filePath}:`, err);
        }
      })
      .on('change', async (filePath) => {
        const ext = path.extname(filePath).toLowerCase();
        if (!this.supportedExtensions.has(ext)) return;

        console.info(`[Watcher] File modified: ${filePath}`);
        try {
          const existing = await this.videoRepository.getByFilePath(filePath, profileId);
          if (existing) {
            const stats = await fs.stat(filePath);
            const folderRecord = await this.folderRepository.getByPath(profileId, folderPath);
            const oldSize = existing.size;

            await this.videoRepository.update(existing.id, {
              size: stats.size,
              dateModified: new Date(),
            });

            if (folderRecord) {
              const sizeDiff = stats.size - oldSize;
              await this.folderRepository.update(folderRecord.id, {
                totalSize: folderRecord.totalSize + sizeDiff,
                lastScan: new Date()
              });
            }

            console.info(`[Watcher] Updated file in database: ${path.basename(filePath)}`);
          }
        } catch (err) {
          console.error(`[Watcher] Failed to handle change event for ${filePath}:`, err);
        }
      })
      .on('unlink', async (filePath) => {
        console.info(`[Watcher] File deleted: ${filePath}`);
        try {
          const existing = await this.videoRepository.getByFilePath(filePath, profileId);
          if (existing) {
            const folderRecord = await this.folderRepository.getByPath(profileId, folderPath);
            const size = existing.size;

            await this.videoRepository.deleteByFilePath(profileId, filePath);

            if (folderRecord) {
              const updatedSize = Math.max(0, folderRecord.totalSize - size);
              const updatedFilesCount = Math.max(0, folderRecord.totalFiles - 1);

              await this.folderRepository.update(folderRecord.id, {
                totalFiles: updatedFilesCount,
                totalSize: updatedSize,
                lastScan: new Date()
              });
            }

            console.info(`[Watcher] Removed file from database: ${path.basename(filePath)}`);
          }
        } catch (err) {
          console.error(`[Watcher] Failed to handle unlink event for ${filePath}:`, err);
        }
      });

    this.watchers.set(watcherKey, watcher);
  }

  async stopWatching(folderPath: string) {
    for (const [key, watcher] of this.watchers.entries()) {
      if (key.endsWith(`:${folderPath}`)) {
        await watcher.close();
        this.watchers.delete(key);
        console.info(`[Watcher] Stopped watching: ${key}`);
      }
    }
  }

  async stopAll() {
    for (const [key, watcher] of this.watchers.entries()) {
      await watcher.close();
      console.info(`[Watcher] Stopped watching on shutdown: ${key}`);
    }
    this.watchers.clear();
  }
}
