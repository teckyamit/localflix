import { describe, expect, it, vi, beforeEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const mockRunTool = vi.fn();
const mockSetCompatActive = vi.fn();
let tmpUserData = '';

vi.mock('electron', () => ({
  app: {
    isPackaged: false,
    getPath: () => tmpUserData,
  },
}));
vi.mock('../src/main/native-tools', () => ({
  resolveToolBinary: () => 'ffmpeg.exe',
  runTool: (...args: unknown[]) => mockRunTool(...args),
}));
vi.mock('../src/main/services/thumbnail.service', () => ({
  ThumbnailService: {
    setCompatActive: (...args: unknown[]) => mockSetCompatActive(...args),
  },
}));

import {
  buildFfmpegCompatArgs,
  buildProbeCacheKey,
  compatStreamService,
} from '../src/main/services/compat-stream.service';
import { decidePlaybackPlan } from '../src/shared/media-compatibility';

const validCompactJson = Buffer.from(
  JSON.stringify({
    format: { duration: '120.5', format_name: 'matroska,webm' },
    streams: [
      { index: 0, codec_type: 'video', codec_name: 'h264', profile: 'High', pix_fmt: 'yuv420p', start_time: '0.000' },
      {
        index: 1,
        codec_type: 'audio',
        codec_name: 'eac3',
        channels: 6,
        channel_layout: '5.1(side)',
        sample_rate: '48000',
        disposition: { default: 1 },
        tags: { language: 'hin' },
      },
      {
        index: 2,
        codec_type: 'audio',
        codec_name: 'eac3',
        channels: 6,
        channel_layout: '5.1(side)',
        sample_rate: '48000',
        disposition: { default: 0 },
        tags: { language: 'eng' },
      },
    ],
  })
);

describe('audio performance & resource management', () => {
  let mediaFile = '';

  beforeEach(() => {
    tmpUserData = fs.mkdtempSync(path.join(os.tmpdir(), 'LocalFlix-PerfTest-'));
    mediaFile = path.join(tmpUserData, 'sample.mkv');
    fs.writeFileSync(mediaFile, 'fixture');
    compatStreamService.clearProbeCache();
    mockRunTool.mockReset();
    mockSetCompatActive.mockReset();
  });

  it('reuses cached FFprobe metadata and deduplicates concurrent probe requests', async () => {
    mockRunTool.mockImplementation(
      () => new Promise((resolve) => setTimeout(() => resolve(validCompactJson), 20))
    );
    const stat = fs.statSync(mediaFile);
    const [a, b, c] = await Promise.all([
      compatStreamService.probeFile(mediaFile, { mtimeMs: stat.mtimeMs, size: stat.size }),
      compatStreamService.probeFile(mediaFile, { mtimeMs: stat.mtimeMs, size: stat.size }),
      compatStreamService.probeFile(mediaFile, { mtimeMs: stat.mtimeMs, size: stat.size }),
    ]);
    expect(mockRunTool).toHaveBeenCalledTimes(1);
    expect(mockRunTool.mock.calls[0][1]).toContain('-show_entries');
    expect(a.audioStreams?.length).toBe(2);
    expect(b.audioCodec).toBe('eac3');
    expect(c.duration).toBe(120.5);

    // Subsequent call hits cache without spawning ffprobe again
    const d = await compatStreamService.probeFile(mediaFile, { mtimeMs: stat.mtimeMs, size: stat.size });
    expect(mockRunTool).toHaveBeenCalledTimes(1);
    expect(d.audioStreams?.[1].language).toBe('eng');
    expect(compatStreamService.getProbeCacheStats()).toEqual({ size: 1, inFlight: 0 });
  });

  it('invalidates cached metadata when file mtime or size changes', async () => {
    mockRunTool.mockResolvedValue(validCompactJson);
    const k1 = buildProbeCacheKey(mediaFile, { mtimeMs: 100, size: 1000 });
    const k2 = buildProbeCacheKey(mediaFile, { mtimeMs: 200, size: 1000 });
    const k3 = buildProbeCacheKey(mediaFile, { mtimeMs: 100, size: 2000 });
    expect(k1).not.toBe(k2);
    expect(k1).not.toBe(k3);

    await compatStreamService.probeFile(mediaFile, { mtimeMs: 100, size: 1000 });
    await compatStreamService.probeFile(mediaFile, { mtimeMs: 200, size: 1000 });
    expect(mockRunTool).toHaveBeenCalledTimes(2);
  });

  it('falls back to full probe when compact probe returns no streams and never caches empty results', async () => {
    const emptyJson = Buffer.from(JSON.stringify({ format: {}, streams: [] }));
    mockRunTool.mockResolvedValueOnce(emptyJson).mockResolvedValueOnce(validCompactJson);

    const probe = await compatStreamService.probeFile(mediaFile, { mtimeMs: 1, size: 7 });
    expect(mockRunTool).toHaveBeenCalledTimes(2);
    expect(mockRunTool.mock.calls[1][1]).toContain('-show_streams');
    expect(probe.hasAudio).toBe(true);

    // Both compact & full empty -> returns empty probe and does NOT cache it
    compatStreamService.clearProbeCache();
    mockRunTool.mockReset();
    mockRunTool.mockResolvedValue(emptyJson);
    const bad = await compatStreamService.probeFile(mediaFile, { mtimeMs: 1, size: 7 });
    expect(bad.hasVideo).toBe(false);
    expect(bad.hasAudio).toBe(false);
    expect(compatStreamService.getProbeCacheStats().size).toBe(0);
  });

  it('emits low-latency 500ms fragmented MP4 flags with immediate packet flushing', () => {
    const probe = {
      container: '.mkv',
      videoCodec: 'h264',
      audioCodec: 'eac3',
      duration: 120,
      hasVideo: true,
      hasAudio: true,
    };
    const plan = decidePlaybackPlan(probe);
    const args = buildFfmpegCompatArgs(mediaFile, plan, probe, 445);
    expect(args).toContain('-frag_duration');
    expect(args[args.indexOf('-frag_duration') + 1]).toBe('500000');
    expect(args).toContain('-flush_packets');
    expect(args[args.indexOf('-flush_packets') + 1]).toBe('1');
    expect(args).toContain('aresample=async=1');
  });

  it('immediately resets thumbnail compat flag on stopAll so deferred thumbnails always recover', () => {
    compatStreamService.stopAll();
    expect(mockSetCompatActive).toHaveBeenCalledWith(false);
    expect(compatStreamService.getActiveProcessCount()).toBe(0);
  });
});
