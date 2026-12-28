import { describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({ app: { isPackaged: false, getPath: () => 'C:\\tmp' } }));
vi.mock('../src/main/native-tools', () => ({
  resolveToolBinary: () => 'ffmpeg.exe',
  runTool: vi.fn(),
}));
vi.mock('../src/main/services/thumbnail.service', () => ({
  ThumbnailService: { setCompatActive: vi.fn() },
}));

import {
  decidePlaybackPlan,
  needsProactiveCompatProbe,
  type MediaStreamProbe,
} from '../src/shared/media-compatibility';
import { buildFfmpegCompatArgs } from '../src/main/services/compat-stream.service';

const makeProbe = (overrides: Partial<MediaStreamProbe>): MediaStreamProbe => ({
  container: '.mp4',
  videoCodec: 'h264',
  audioCodec: 'aac',
  duration: 120,
  hasVideo: true,
  hasAudio: true,
  ...overrides,
});

describe('media-compatibility', () => {
  it('detects containers that require proactive probing', () => {
    for (const file of ['a.avi', 'b.FLV', 'c.wmv', 'd.mpg', 'e.mpeg', 'f.ts', 'g.m2ts', 'h.vob']) {
      expect(needsProactiveCompatProbe(file)).toBe(true);
    }
    for (const file of ['movie.mp4', 'show.mkv', 'clip.webm', 'song.mp3']) {
      expect(needsProactiveCompatProbe(file)).toBe(false);
    }
  });

  it('plays native containers and codecs directly', () => {
    expect(decidePlaybackPlan(makeProbe({ container: '.mp4', videoCodec: 'h264', audioCodec: 'aac' })).mode).toBe('direct');
    expect(decidePlaybackPlan(makeProbe({ container: '.webm', videoCodec: 'vp9', audioCodec: 'opus' })).mode).toBe('direct');
    expect(decidePlaybackPlan(makeProbe({ container: '.mkv', videoCodec: 'h264', audioCodec: 'aac' })).mode).toBe('direct');
    expect(decidePlaybackPlan(makeProbe({ container: '.mp3', videoCodec: null, audioCodec: 'mp3', hasVideo: false })).mode).toBe('direct');
  });

  it('remuxes H.264 in MPEG-TS with aac_adtstoasc and transcodes unsupported surround audio', () => {
    const tsProbe = makeProbe({ container: '.ts', videoCodec: 'h264', audioCodec: 'aac' });
    const tsPlan = decidePlaybackPlan(tsProbe);
    expect(tsPlan.mode).toBe('remux');
    expect(tsPlan.remuxVideo).toBe(true);
    expect(tsPlan.remuxAudio).toBe(true);
    const tsArgs = buildFfmpegCompatArgs('C:\\media\\clip.ts', tsPlan, tsProbe, 0);
    expect(tsArgs).toContain('-bsf:a');
    expect(tsArgs).toContain('aac_adtstoasc');

    const ac3Plan = decidePlaybackPlan(makeProbe({ container: '.mkv', videoCodec: 'h264', audioCodec: 'ac3' }));
    expect(ac3Plan.mode).toBe('remux');
    expect(ac3Plan.remuxVideo).toBe(true);
    expect(ac3Plan.remuxAudio).toBe(false);
  });

  it('transcodes legacy failing video codecs to H.264/AAC', () => {
    for (const [container, videoCodec] of [
      ['.avi', 'mpeg4'],
      ['.flv', 'flv1'],
      ['.wmv', 'wmv2'],
      ['.mpg', 'mpeg1video'],
      ['.mpeg', 'mpeg2video'],
    ] as const) {
      const plan = decidePlaybackPlan(makeProbe({ container, videoCodec, audioCodec: 'mp3' }));
      expect(plan.mode).toBe('transcode');
      expect(plan.remuxVideo).toBe(false);
      // MP3 is transcoded to AAC when muxing into fragmented MP4 for Chromium reliability
      expect(plan.remuxAudio).toBe(false);
    }
  });

  it('builds safe fragmented MP4 ffmpeg arguments with pre-input seek and even scaling', () => {
    const probe = makeProbe({ container: '.avi', videoCodec: 'mpeg4', audioCodec: 'ac3' });
    const plan = decidePlaybackPlan(probe);
    const args = buildFfmpegCompatArgs('C:\\media\\test.avi', plan, probe, 42.5);
    expect(args).toContain('-nostdin');
    expect(args).toContain('frag_keyframe+empty_moov+default_base_moof');
    expect(args).toContain('libx264');
    expect(args).toContain('aac');
    expect(args).toContain('scale=trunc(iw/2)*2:trunc(ih/2)*2');
    expect(args.indexOf('-ss')).toBeGreaterThan(-1);
    expect(args.indexOf('-ss')).toBeLessThan(args.indexOf('-i'));
    expect(args[args.indexOf('-ss') + 1]).toBe('42.500');
    expect(args[args.length - 1]).toBe('pipe:1');
  });

  it('honors forceTranscode even for native codecs', () => {
    const probe = makeProbe({ container: '.mp4', videoCodec: 'h264', audioCodec: 'aac' });
    const plan = decidePlaybackPlan(probe, true);
    expect(plan.mode).toBe('transcode');
    expect(plan.remuxVideo).toBe(false);
    expect(plan.remuxAudio).toBe(false);
  });
});
