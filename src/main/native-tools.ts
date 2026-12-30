import path from 'node:path';
import { execFile, type ChildProcess } from 'node:child_process';

const children = new Set<ChildProcess>();
let closed = false;
export function stopMediaTools() {
  closed = true;
  for (const child of children) child.kill();
}

// Bundles live in dist-electron, with the native programs always on the physical filesystem.
export function resolveToolBinary(tool: 'ffprobe' | 'ffmpeg'): string {
  const base = __dirname.replace(/app\.asar(?=[\\/])/, 'app.asar.unpacked');
  return path.resolve(
    base,
    '../node_modules',
    tool === 'ffprobe' ? 'ffprobe-static/bin/win32/x64/ffprobe.exe' : 'ffmpeg-static/ffmpeg.exe'
  );
}

export function runTool(tool: 'ffprobe' | 'ffmpeg', args: string[], signal?: AbortSignal): Promise<Buffer> {
  if (closed) return Promise.reject(new Error('Shutting down'));
  const binary = resolveToolBinary(tool);
  return new Promise((resolve, reject) => {
    const child = execFile(
      binary,
      ['-v', 'error', '-protocol_whitelist', 'file,pipe', ...args],
      { encoding: 'buffer', windowsHide: true, signal, timeout: signal ? 60000 : 30000, maxBuffer: 8 * 1024 * 1024 },
      (err, data) => {
        children.delete(child);
        if (err) reject(new Error(`${tool} failed (${err.code})`));
        else resolve(data);
      }
    );
    children.add(child);
  });
}
