import * as fs from 'fs';
import * as path from 'path';
import { VIDEO_EXTENSIONS } from '../../../shared/services/mediaClassifier';

export interface DiscoveredFile {
  filePath: string;
  stat: fs.Stats;
}

export class AsyncStreamScanner {
  private isCancelled = false;
  private isPaused = false;

  public cancel() {
    this.isCancelled = true;
  }

  public pause() {
    this.isPaused = true;
  }

  public resume() {
    this.isPaused = false;
  }

  public async *streamScan(
    rootDir: string,
    onFolderScanned?: (dirPath: string) => void
  ): AsyncGenerator<DiscoveredFile, void, unknown> {
    const queue: string[] = [rootDir];

    while (queue.length > 0 && !this.isCancelled) {
      while (this.isPaused && !this.isCancelled) {
        await new Promise((r) => setTimeout(r, 100));
      }

      const currentDir = queue.shift();
      if (!currentDir) continue;

      if (onFolderScanned) {
        onFolderScanned(currentDir);
      }

      let entries: fs.Dirent[] = [];
      try {
        entries = await fs.promises.readdir(currentDir, { withFileTypes: true });
      } catch (err) {
        if(currentDir===rootDir) throw err;
        console.warn(`[AsyncStreamScanner] Skipping unreadable directory "${currentDir}":`, err);
        continue;
      }

      for (const entry of entries) {
        if (this.isCancelled) break;

        // Skip hidden files/directories
        if (entry.name.startsWith('.') || entry.name.startsWith('~$') || entry.name.startsWith('$')) {
          continue;
        }

        const fullPath = path.join(currentDir, entry.name);

        if(entry.isSymbolicLink()) continue;
        if (entry.isDirectory()) {
          queue.push(fullPath);
        } else if (entry.isFile()) {
          const ext = path.extname(entry.name).toLowerCase();
          if (VIDEO_EXTENSIONS.has(ext)) {
            try {
              const stat = await fs.promises.stat(fullPath);
              yield { filePath: fullPath, stat };
            } catch {
              // Ignore file stat error
            }
          }
        }
      }

      // Yield event loop tick after each directory level to maintain total responsiveness
      await new Promise((resolve) => setImmediate(resolve));
    }
  }
}
