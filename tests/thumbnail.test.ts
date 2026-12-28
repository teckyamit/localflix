import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';

vi.mock('electron', () => ({ app: { getPath: () => os.tmpdir(), isPackaged: false, getAppPath: () => process.cwd() } }));
vi.mock('../src/main/workspace', () => ({ ownedVideo: vi.fn() }));
vi.mock('../src/main/db', () => ({ prisma: {} }));
vi.mock('../src/main/ipc', () => ({ handle: vi.fn() }));
vi.mock('../src/main/native-tools', () => ({ runTool: vi.fn() }));

import {
  analyzeFrameQuality,
  ThumbnailService,
  ARTWORK_BOUNDS,
  cacheFileNameForRole,
  candidateSeekOffsets,
  checkValidCacheFile,
  frameVarianceScore,
  isPathInCacheDir,
  normalizeArtworkRole,
  shouldUseEmbeddedCoverArt,
} from '../src/main/services/thumbnail.service';

describe('thumbnail pipeline helpers', () => {
  it('shares a single pending job until it settles', async () => {
    const service = new ThumbnailService();
    const request = () => service.getOrGenerateThumbnail('duplicate', 'synthetic.mp4');
    const first = request();
    expect(request()).toBe(first);
    await first;
    const next = request();
    expect(next).not.toBe(first);
    await next;
  });

  it('chooses representative non-zero seek offsets avoiding opening intros', () => {
    expect(candidateSeekOffsets(0)).toEqual([0]);
    expect(candidateSeekOffsets(1)).toEqual([0.25, 0]);
    expect(candidateSeekOffsets(100)).toEqual([15, 25, 40, 60]);
    expect(candidateSeekOffsets(200)).toEqual([45, 50, 80, 120]);
    expect(candidateSeekOffsets(4)).toEqual([1, 2, 2.8]);
  });

  it('distinguishes blank, logo-card, and textured frames', async () => {
    const black = await sharp({
      create: { width: 64, height: 36, channels: 3, background: { r: 2, g: 2, b: 2 } },
    })
      .png()
      .toBuffer();
    const white = await sharp({
      create: { width: 64, height: 36, channels: 3, background: { r: 254, g: 254, b: 254 } },
    })
      .png()
      .toBuffer();
    const logoOnBlack = await sharp(
      Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="36"><rect width="64" height="36" fill="#000000"/><rect x="20" y="14" width="24" height="8" fill="#ffffff"/></svg>'
      )
    )
      .png()
      .toBuffer();
    const richScene = await sharp(
      Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="36"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#224466"/><stop offset="40%" stop-color="#cc6644"/><stop offset="80%" stop-color="#55aa77"/><stop offset="100%" stop-color="#332244"/></linearGradient></defs><rect width="64" height="36" fill="url(#g)"/><circle cx="18" cy="18" r="10" fill="#ddaa66"/><rect x="38" y="8" width="18" height="22" fill="#4488bb"/></svg>'
      )
    )
      .png()
      .toBuffer();

    expect(frameVarianceScore(await sharp(black).stats()).usable).toBe(false);
    expect(frameVarianceScore(await sharp(white).stats()).usable).toBe(false);
    expect((await analyzeFrameQuality(black)).usable).toBe(false);
    expect((await analyzeFrameQuality(white)).usable).toBe(false);
    expect((await analyzeFrameQuality(logoOnBlack)).usable).toBe(false);
    expect((await analyzeFrameQuality(richScene)).usable).toBe(true);
  });

  it('normalizes 16-bit PNG stats emitted by 10-bit MKV decoders', () => {
    const channelBase = { min: 0, max: 65535, sum: 0, squaresSum: 0, minX: 0, minY: 0, maxX: 0, maxY: 0 };
    const tenBitStats = {
      channels: [
        { ...channelBase, mean: 20714, stdev: 13501 },
        { ...channelBase, mean: 20714, stdev: 13501 },
        { ...channelBase, mean: 20714, stdev: 13501 },
      ],
      entropy: 7.23,
    } as unknown as sharp.Stats;
    const res = frameVarianceScore(tenBitStats);
    expect(res.usable).toBe(true);
    expect(res.score).toBeGreaterThan(100);
    // Still rejects near-black 16-bit frames
    const black16 = {
      channels: [
        { ...channelBase, max: 2000, mean: 500, stdev: 400 },
        { ...channelBase, max: 2000, mean: 500, stdev: 400 },
        { ...channelBase, max: 2000, mean: 500, stdev: 400 },
      ],
      entropy: 1.5,
    } as unknown as sharp.Stats;
    expect(frameVarianceScore(black16).usable).toBe(false);
  });

  it('rejects stale cross-directory cache paths case-insensitively on Windows', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'LocalFlix-thumb-'));
    const active = path.join(root, 'thumbnails');
    const legacy = path.join(root, 'legacy-thumbnails');
    fs.mkdirSync(active);
    fs.mkdirSync(legacy);

    const good = path.join(active, 'a.jpg');
    const stale = path.join(legacy, 'a.jpg');
    const empty = path.join(active, 'empty.jpg');
    await sharp({create:{width:10,height:10,channels:3,background:'red'}}).jpeg().toFile(good);
    fs.writeFileSync(stale, 'legacy-bytes');
    fs.writeFileSync(empty, '');

    expect(isPathInCacheDir(good.toUpperCase(), active.toLowerCase())).toBe(true);
    expect(await checkValidCacheFile(good, active)).toBe(true);
    fs.writeFileSync(good, 'corrupt nonempty image');
    expect(await checkValidCacheFile(good,active)).toBe(false);
    expect(await checkValidCacheFile(stale, active)).toBe(false);
    expect(await checkValidCacheFile(empty, active)).toBe(false);
    expect(await checkValidCacheFile(path.join(active, 'missing.jpg'), active)).toBe(false);
  });

  it('enforces role-specific artwork bounds and cache file names', () => {
    expect(normalizeArtworkRole('hero')).toBe('hero');
    expect(normalizeArtworkRole('poster')).toBe('poster');
    expect(normalizeArtworkRole('unknown')).toBe('default');
    expect(cacheFileNameForRole('abc', 'hero')).toBe('abc-hero.jpg');
    expect(cacheFileNameForRole('abc', 'poster')).toBe('abc.jpg');
    expect(ARTWORK_BOUNDS.hero).toEqual({ width: 1920, height: 1080 });
    expect(ARTWORK_BOUNDS.landscape).toEqual({ width: 640, height: 360 });
    expect(ARTWORK_BOUNDS.poster).toEqual({ width: 400, height: 600 });
    expect(ARTWORK_BOUNDS.episode).toEqual({ width: 480, height: 270 });
    expect(ARTWORK_BOUNDS.playlist).toEqual({ width: 320, height: 180 });
  });

  it('uses embedded attached_pic cover art only for audio files, never video logo attachments', () => {
    expect(shouldUseEmbeddedCoverArt('episode.mkv', 4)).toBe(false);
    expect(shouldUseEmbeddedCoverArt('movie.mp4', 1)).toBe(false);
    expect(shouldUseEmbeddedCoverArt('song.mp3', 1)).toBe(true);
    expect(shouldUseEmbeddedCoverArt('track.flac', 0)).toBe(true);
    expect(shouldUseEmbeddedCoverArt('song.mp3', -1)).toBe(false);
  });
});
