import { Worker } from 'worker_threads';
import * as path from 'path';
import * as fs from 'fs';
import { processMetadataTask, MetadataWorkerResult } from './metadata.worker';

export interface MetadataTaskRequest {
  id: string;
  filePath: string;
}

export class MetadataWorkerPool {
  private poolSize: number;
  private workers: Worker[] = [];
  private idleWorkerIndices: number[] = [];
  private taskQueue: {
    task: MetadataTaskRequest;
    resolve: (res: MetadataWorkerResult['meta']) => void;
  }[] = [];
  private activeTaskMap = new Map<string, (res: MetadataWorkerResult['meta']) => void>();
  private active = new Map<number, string>();
  private closing = false;
  private useFallback = false;

  constructor(poolSize = 4) {
    this.poolSize = poolSize;
    this.initializePool();
  }

  private initializePool() {
    const workerScriptPath = path.join(
      __dirname.replace(/app\.asar(?=[\\/])/, 'app.asar.unpacked'),
      'metadata.worker.js'
    );
    if (!fs.existsSync(workerScriptPath)) {
      console.warn(
        '[MetadataWorkerPool] Worker script file not found at path, falling back to async inline worker pool.'
      );
      this.useFallback = true;
      return;
    }

    try {
      for (let i = 0; i < this.poolSize; i++) {
        const worker = new Worker(workerScriptPath);
        const index = i;

        worker.on('message', (msg: MetadataWorkerResult) => {
          this.active.delete(index);
          const resolver = this.activeTaskMap.get(msg.id);
          if (resolver) {
            this.activeTaskMap.delete(msg.id);
            resolver(msg.meta);
          }
          this.idleWorkerIndices.push(index);
          this.dispatchNext();
        });

        worker.on('error', (err) => console.warn('Metadata worker stopped', err.message));
        worker.once('exit', () => {
          const id = this.active.get(index);
          if (id) {
            this.activeTaskMap.get(id)?.(null);
            this.activeTaskMap.delete(id);
          }
          this.idleWorkerIndices = this.idleWorkerIndices.filter((i) => i !== index);
          if (!this.closing) {
            this.useFallback = true;
            for (const item of this.taskQueue.splice(0)) item.resolve(null);
          }
        });
        this.workers.push(worker);
        this.idleWorkerIndices.push(index);
      }
    } catch (err) {
      console.warn(
        '[MetadataWorkerPool] Failed to spawn Worker threads, using async fallback:',
        err
      );
      this.useFallback = true;
    }
  }

  public async extractMetadata(filePath: string): Promise<MetadataWorkerResult['meta']> {
    const id = `${filePath}:${Date.now()}:${Math.random()}`;

    if (this.closing) return null;
    if (this.useFallback) {
      return await processMetadataTask(filePath);
    }

    return new Promise((resolve) => {
      this.taskQueue.push({ task: { id, filePath }, resolve });
      this.dispatchNext();
    });
  }

  private dispatchNext() {
    if (this.taskQueue.length === 0 || this.idleWorkerIndices.length === 0) {
      return;
    }

    const workerIndex = this.idleWorkerIndices.shift()!;
    const item = this.taskQueue.shift()!;
    const worker = this.workers[workerIndex];

    this.activeTaskMap.set(item.task.id, item.resolve);
    this.active.set(workerIndex, item.task.id);
    worker.postMessage(item.task);
  }

  public async terminate() {
    this.closing = true;
    for (const item of this.taskQueue.splice(0)) item.resolve(null);
    await Promise.all(
      this.workers.map(
        (worker) =>
          new Promise<void>((resolve) => {
            if (worker.threadId === -1) return resolve();
            const timer = setTimeout(() => void worker.terminate(), 3000);
            worker.once('exit', () => {
              clearTimeout(timer);
              resolve();
            });
            worker.postMessage('stop');
          })
      )
    );
    this.workers = [];
    this.idleWorkerIndices = [];
  }
}
