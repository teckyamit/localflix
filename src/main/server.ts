import express from 'express';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { prisma } from './db';

const app = express();
app.use(express.json());

// Enable CORS and custom headers for range requests
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Range');
  res.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  if (req.method === 'OPTIONS') {
    res.sendStatus(200);
    return;
  }
  next();
});

const getMimeType = (filePath: string): string => {
  const ext = path.extname(filePath).toLowerCase();
  const mimeTypes: Record<string, string> = {
    '.mp4': 'video/mp4',
    '.m4v': 'video/mp4',
    '.webm': 'video/webm',
    '.mkv': 'video/x-matroska',
    '.avi': 'video/x-msvideo',
    '.mov': 'video/quicktime',
    '.wmv': 'video/x-ms-wmv',
    '.flv': 'video/x-flv',
    '.ts': 'video/mp2t',
    '.ogv': 'video/ogg'
  };
  return mimeTypes[ext] || 'video/mp4';
};

// REST Route for seekable range-request media streaming
app.get(['/api/stream', '/api/stream/:id'], async (req, res) => {
  const queryPath = req.query.path as string | undefined;
  const idParam = req.params.id;
  const rawTarget = queryPath || idParam || '';

  try {
    let filePath: string | null = null;

    // 1. Direct file path check (query param or path param)
    if (rawTarget) {
      const decoded = decodeURIComponent(rawTarget);
      if (fs.existsSync(decoded)) {
        filePath = decoded;
      } else if (fs.existsSync(rawTarget)) {
        filePath = rawTarget;
      }
    }

    // 2. Database lookup fallback if target is a DB ID
    if (!filePath && idParam && !idParam.includes('\\') && !idParam.includes('/')) {
      try {
        const video = await prisma.video.findUnique({
          where: { id: idParam }
        }).catch(() => null);

        if (video && video.filePath && fs.existsSync(video.filePath)) {
          filePath = video.filePath;
        }
      } catch {
        // Ignore DB lookup failure
      }
    }

    if (!filePath) {
      res.status(404).json({ error: 'Video file not found in database catalog.' });
      return;
    }

    try {
      await fs.promises.access(filePath);
    } catch {
      res.status(404).json({ error: 'Video file not found on local disk filesystem.' });
      return;
    }

    const stat = await fs.promises.stat(filePath);
    const fileSize = stat.size;
    const range = req.headers.range;
    const contentType = getMimeType(filePath);

    res.header('Accept-Ranges', 'bytes');
    res.header('Cache-Control', 'no-cache, no-store, must-revalidate');

    if (range) {
      const parts = range.replace(/bytes=/, "").split("-");
      const start = parseInt(parts[0], 10);
      
      // 8MB chunk size cap for instant seeking, zero buffer latency, and smooth 4K stream delivery
      const CHUNK_SIZE = 8 * 1024 * 1024;
      const end = parts[1] ? parseInt(parts[1], 10) : Math.min(start + CHUNK_SIZE - 1, fileSize - 1);

      if (start >= fileSize || end >= fileSize) {
        res.status(416).header('Content-Range', `bytes */${fileSize}`).send('Requested range not satisfiable');
        return;
      }

      const chunksize = (end - start) + 1;
      const fileStream = fs.createReadStream(filePath, { start, end });
      
      const head = {
        'Content-Range': `bytes ${start}-${end}/${fileSize}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': chunksize,
        'Content-Type': contentType,
      };

      res.writeHead(206, head);
      fileStream.pipe(res);

      req.on('close', () => {
        fileStream.destroy();
      });

      fileStream.on('error', (streamErr) => {
        console.error('[Stream] File stream read error:', streamErr);
        if (!res.headersSent) {
          res.status(500).end();
        }
      });
    } else {
      const head = {
        'Content-Length': fileSize,
        'Content-Type': contentType,
        'Accept-Ranges': 'bytes',
      };
      res.writeHead(200, head);
      const fileStream = fs.createReadStream(filePath);
      fileStream.pipe(res);

      req.on('close', () => {
        fileStream.destroy();
      });
    }
  } catch (err) {
    console.error('[Stream] Server error:', err);
    res.status(500).json({ error: 'Failed to establish stream session.' });
  }
});

app.get('/api/media', async (_req, res) => {
  try {
    const media = await prisma.video.findMany({
      orderBy: { createdAt: 'desc' },
    });
    res.json(media);
  } catch {
    res.status(200).json([]);
  }
});

let serverInstance: http.Server | null = null;

export function startExpressServer(port: number): Promise<void> {
  return new Promise((resolve, reject) => {
    serverInstance = app.listen(port, () => {
      console.info(`[Express] Media Server running at http://localhost:${port}`);
      resolve();
    });
    serverInstance.on('error', (err: any) => {
      if (err.code === 'EADDRINUSE') {
        console.warn(`[Express] Port ${port} in use, keeping existing media server session.`);
        resolve();
      } else {
        reject(err);
      }
    });
  });
}

export function stopExpressServer(): void {
  if (serverInstance) {
    serverInstance.close();
    console.info('[Express] Media Server stopped');
  }
}

export { app, prisma };
