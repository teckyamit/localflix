import { realPreview } from './real-preview';
import { runTool } from './native-tools';
import express from 'express';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { pipeline } from 'node:stream';
import { prisma } from './db';
import { AUDIO_EXTENSIONS, VIDEO_EXTENSIONS } from '../shared/services/mediaClassifier';
import { decidePlaybackPlan, type PlaybackPlanOptions } from '../shared/media-compatibility';
import { compatStreamService } from './services/compat-stream.service';

const types: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
  '.mkv': 'video/x-matroska',
  '.ts': 'video/mp2t',
  '.m2ts': 'video/mp2t',
  '.avi': 'video/x-msvideo',
  '.flv': 'video/x-flv',
  '.wmv': 'video/x-ms-wmv',
  '.mpeg': 'video/mpeg',
  '.mpg': 'video/mpeg',
  '.3gp': 'video/3gpp',
  '.vob': 'video/mpeg',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.wav': 'audio/wav',
  '.flac': 'audio/flac',
  '.ogg': 'audio/ogg',
  '.aac': 'audio/aac',
  '.opus': 'audio/ogg',
  '.wma': 'audio/x-ms-wma',
  '.aiff': 'audio/aiff',
  '.alac': 'audio/mp4',
};
export function isMedia(file: string) {
  const ext = path.extname(file).toLowerCase();
  return (
    path.isAbsolute(file) &&
    (VIDEO_EXTENSIONS.has(ext) || AUDIO_EXTENSIONS.has(ext) || Object.hasOwn(types, ext))
  );
}

export function byteRange(value: string, size: number) {
  const match = /^bytes=(\d*)-(\d*)$/i.exec(value);
  if (!match || (!match[1] && !match[2])) return null;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
  return Number.isSafeInteger(start) && start <= end ? { start, end } : null;
}

let server: http.Server | undefined;
export function startExpressServer(port = 0, origin = 'null'): Promise<string> {
  const api = express();
  api.disable('x-powered-by');
  const prefix = '/' + randomUUID() + '/api';
  api.use((req, res, next) => {
    if (req.headers.origin && req.headers.origin !== origin) {
      res.sendStatus(403);
      return;
    }
    res.set({
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Headers': 'Range',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
    next();
  });
  // Compatibility streaming omits subtitles. Read the original text track on
  // demand using the same active-profile ownership check as media streaming.
  let pendingCaptions: AbortController | undefined;
  if (realPreview) api.get(prefix + '/subtitles/:id', async (req, res) => {
    const controller = new AbortController();
    res.once('close', () => controller.abort());
    try {
      const settings = await prisma.settings.findUnique({ where: { id: 'global_settings' } });
      if (!settings?.activeProfileId) return void res.sendStatus(404);
      const video = await prisma.video.findFirst({
        where: { id: req.params.id, profileId: settings.activeProfileId },
        select: { filePath: true },
      });
      if (!video || !isMedia(video.filePath) || !(await fs.promises.lstat(video.filePath)).isFile())
        return void res.sendStatus(404);
      const offset = Number(req.query.start ?? 0);
      if (!Number.isFinite(offset) || offset < 0) return void res.sendStatus(400);
      const stem = video.filePath.slice(0, -path.extname(video.filePath).length);
      const sidecars = ['.vtt', '.srt', '.ass', '.ssa'].map(ext => stem + ext);
      const external = sidecars.find(f => fs.existsSync(f) && fs.lstatSync(f).isFile());
      if (controller.signal.aborted) return;
      pendingCaptions?.abort();
      pendingCaptions = controller;
      const text = await runTool('ffmpeg', [
        '-nostdin', ...(offset ? ['-ss', offset.toFixed(3)] : []),
        '-i', external ?? video.filePath, '-map', '0:s:0', '-c:s', 'webvtt', '-f', 'webvtt', 'pipe:1',
      ], controller.signal);
      if (!controller.signal.aborted) res.type('text/vtt').send(text);
    } catch {
      if (!res.destroyed) res.sendStatus(404);
    } finally {
      if (pendingCaptions === controller) pendingCaptions = undefined;
    }
  });
  api.get(prefix + '/probe/:id', async (req, res) => {
    try {
      const settings = await prisma.settings.findUnique({ where: { id: 'global_settings' } });
      if (!settings?.activeProfileId) {
        res.sendStatus(404);
        return;
      }
      const video = await prisma.video.findFirst({
        where: { id: req.params.id, profileId: settings.activeProfileId },
        select: { filePath: true },
      });
      if (!video || !isMedia(video.filePath)) {
        res.sendStatus(404);
        return;
      }
      const stat = await fs.promises.lstat(video.filePath);
      if (!stat.isFile()) {
        res.sendStatus(404);
        return;
      }
      const probe = await compatStreamService.probeFile(video.filePath, {
        mtimeMs: stat.mtimeMs,
        size: stat.size,
      });
      const audioIndexRaw = typeof req.query.audioIndex === 'string' ? Number(req.query.audioIndex) : undefined;
      const planOpts: PlaybackPlanOptions = {
        forceTranscode: req.query.forceTranscode === '1',
        allowHevcNative: req.query.allowHevc === '1',
        ...(typeof audioIndexRaw === 'number' && Number.isInteger(audioIndexRaw) && audioIndexRaw >= 0
          ? { audioIndex: audioIndexRaw }
          : {}),
      };
      const plan = decidePlaybackPlan(probe, planOpts);
      res.json({ ...probe, ...plan });
    } catch {
      if (!res.headersSent) res.status(415).json({ error: 'Unable to probe media file' });
    }
  });
  api.get(prefix + '/stream/:id', async (req, res) => {
    try {
      const settings=await prisma.settings.findUnique({where:{id:'global_settings'}});
      if(!settings?.activeProfileId){res.sendStatus(404);return;}
      const video = await prisma.video.findFirst({
        where: { id: req.params.id,profileId:settings.activeProfileId },
        select: { filePath: true },
      });
      if (!video || !isMedia(video.filePath)) {
        res.sendStatus(404);
        return;
      }
      const file = video.filePath;
      const stat = await fs.promises.lstat(file);
      if (!stat.isFile()) {
        res.sendStatus(404);
        return;
      }
      if (req.query.compat === '1' && req.method !== 'HEAD') {
        const startRaw = typeof req.query.start === 'string' ? Number(req.query.start) : 0;
        const startSeconds = Number.isFinite(startRaw) && startRaw > 0 ? startRaw : 0;
        const audioIndexRaw = typeof req.query.audioIndex === 'string' ? Number(req.query.audioIndex) : undefined;
        const planOpts: PlaybackPlanOptions = {
          forceTranscode: req.query.forceTranscode === '1',
          allowHevcNative: req.query.allowHevc === '1',
          ...(typeof audioIndexRaw === 'number' && Number.isInteger(audioIndexRaw) && audioIndexRaw >= 0
            ? { audioIndex: audioIndexRaw }
            : {}),
        };
        const compat = await compatStreamService.openStream(file, startSeconds, planOpts, {
          mtimeMs: stat.mtimeMs,
          size: stat.size,
        });
        let stderrText = '';
        compat.child.stderr.on('data', (chunk: Buffer) => {
          if (stderrText.length < 1024) stderrText += chunk.toString();
        });
        res.set({
          'Content-Type': 'video/mp4',
          'Accept-Ranges': 'none',
          'X-LocalFlix-Compat-Mode': compat.plan.mode,
          'X-LocalFlix-Audio-Index': String(compat.plan.selectedAudioIndex),
        });
        let cleaned = false;
        const cleanup = () => {
          if (cleaned) return;
          cleaned = true;
          compat.stop();
        };
        res.once('close', () => {
          if (!res.writableEnded) cleanup();
        });
        res.once('error', cleanup);
        compat.child.once('close', (code) => {
          if (code && code !== 0 && !res.headersSent) {
            console.warn('[CompatStream] ffmpeg exited with', code, stderrText.trim());
            res.status(415).end();
          } else if (!res.writableEnded && !res.destroyed) {
            res.end();
          }
          cleanup();
        });
        compat.child.stdout.pipe(res);
        return;
      }
      const range = req.headers.range ? byteRange(req.headers.range, stat.size) : undefined;
      res.set('Accept-Ranges', 'bytes');
      if (range === null) {
        res
          .status(416)
          .set('Content-Range', 'bytes */' + stat.size)
          .end();
        return;
      }
      if (range)
        res.status(206).set('Content-Range', `bytes ${range.start}-${range.end}/${stat.size}`);
      res
        .set('Content-Type', types[path.extname(file).toLowerCase()] || 'application/octet-stream')
        .set('Content-Length', String(range ? range.end - range.start + 1 : stat.size));
      if (req.method === 'HEAD' || res.destroyed) {
        res.end();
        return;
      }
      pipeline(fs.createReadStream(file, range), res, (err) => {
        if (err && !res.destroyed) res.destroy(err);
      });
    } catch {
      if (!res.headersSent) res.sendStatus(404);
      else res.destroy();
    }
  });
  return new Promise((resolve, reject) => {
    const listener = api.listen(port, '127.0.0.1', () => {
      const addr = listener.address();
      if (addr && typeof addr === 'object') resolve(`http://127.0.0.1:${addr.port}${prefix}`);
      else reject(new Error('Missing media server address'));
    });
    server = listener;
    listener.once('error', reject);
  });
}

export async function stopExpressServer() {
  compatStreamService.stopAll();
  const listener = server;
  server = undefined;
  if (!listener?.listening) return;
  await new Promise<void>((resolve) => {
    listener.close(() => resolve());
    listener.closeAllConnections();
  });
}
