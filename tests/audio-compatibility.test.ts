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
  formatAudioCodecLabel,
  formatAudioLanguage,
  formatAudioTrackLabel,
  resolvePreferredAudioTrack,
  type AudioStreamInfo,
  type MediaStreamProbe,
} from '../src/shared/media-compatibility';
import { buildFfmpegCompatArgs } from '../src/main/services/compat-stream.service';

const makeTrack = (overrides: Partial<AudioStreamInfo> = {}): AudioStreamInfo => {
  const codec = overrides.codec ?? 'aac';
  const audioIndex = overrides.audioIndex ?? 0;
  const language = overrides.language ?? 'und';
  const channels = overrides.channels ?? 2;
  const nativeSupported = overrides.nativeSupported ?? ['aac', 'mp3', 'opus', 'vorbis', 'flac'].includes(codec);
  const partial = {
    language,
    title: overrides.title,
    codec,
    profile: overrides.profile,
    channels,
    channelLayout: overrides.channelLayout,
  };
  return {
    streamIndex: overrides.streamIndex ?? audioIndex + 1,
    audioIndex,
    codec,
    profile: overrides.profile,
    language,
    title: overrides.title,
    channels,
    channelLayout: overrides.channelLayout,
    sampleRate: overrides.sampleRate ?? 48000,
    isDefault: overrides.isDefault ?? false,
    isForced: overrides.isForced ?? false,
    startTime: overrides.startTime ?? 0,
    duration: overrides.duration ?? 120,
    nativeSupported,
    label: overrides.label ?? formatAudioTrackLabel(partial, audioIndex),
  };
};

const makeProbe = (overrides: Partial<MediaStreamProbe> = {}): MediaStreamProbe => ({
  container: '.mkv',
  videoCodec: 'h264',
  audioCodec: 'aac',
  audioStreams: [makeTrack()],
  duration: 2905,
  hasVideo: true,
  hasAudio: true,
  ...overrides,
});

describe('audio compatibility & multi-track selection', () => {
  it('uses native playback for compatible AAC, MP3, and Opus default tracks', () => {
    for (const [container, codec] of [
      ['.mp4', 'aac'],
      ['.mkv', 'mp3'],
      ['.webm', 'opus'],
      ['.mkv', 'opus'],
    ] as const) {
      const plan = decidePlaybackPlan(
        makeProbe({ container, audioCodec: codec, audioStreams: [makeTrack({ codec, isDefault: true })] })
      );
      expect(plan.mode).toBe('direct');
      expect(plan.audioTranscodeOnly).toBe(false);
      expect(plan.noAudio).toBe(false);
    }
  });

  it('activates lossless video copy + AAC stereo audio transcode for AC3, E-AC3, DTS, and TrueHD', () => {
    for (const codec of ['ac3', 'eac3', 'dts', 'truehd'] as const) {
      const probe = makeProbe({
        container: '.mkv',
        videoCodec: 'h264',
        audioCodec: codec,
        audioStreams: [
          makeTrack({ audioIndex: 0, streamIndex: 1, codec, language: 'hin', channels: 6, isDefault: true }),
          makeTrack({ audioIndex: 1, streamIndex: 2, codec, language: 'eng', channels: 6, isDefault: false }),
        ],
      });
      const plan = decidePlaybackPlan(probe);
      expect(plan.mode).toBe('remux');
      expect(plan.remuxVideo).toBe(true);
      expect(plan.remuxAudio).toBe(false);
      expect(plan.audioTranscodeOnly).toBe(true);
      expect(plan.selectedAudioIndex).toBe(0);

      const args = buildFfmpegCompatArgs('C:\\media\\episode.mkv', plan, probe, 1695);
      expect(args).toContain('-c:v');
      expect(args[args.indexOf('-c:v') + 1]).toBe('copy');
      expect(args[args.indexOf('-map', args.indexOf('-map') + 1) + 1]).toBe('0:a:0');
      expect(args).toContain('aac');
      expect(args).toContain('-ac');
      expect(args[args.indexOf('-ac') + 1]).toBe('2');
      expect(args[args.indexOf('-ar') + 1]).toBe('48000');
      expect(args[args.indexOf('-b:a') + 1]).toBe('192k');
      expect(args).toContain('aresample=async=1');
      expect(args[args.indexOf('-ss') + 1]).toBe('1695.000');
    }
  });

  it('copies 10-bit HEVC with hvc1 tag when runtime supports HEVC and transcodes only E-AC3 Hindi track', () => {
    const probe = makeProbe({
      container: '.mkv',
      videoCodec: 'hevc',
      videoPixFmt: 'yuv420p10le',
      audioCodec: 'aac',
      audioStreams: [
        makeTrack({ audioIndex: 0, streamIndex: 1, codec: 'aac', language: 'eng', channels: 6, isDefault: true }),
        makeTrack({ audioIndex: 1, streamIndex: 2, codec: 'eac3', language: 'hin', channels: 6, isDefault: false }),
      ],
    });
    // Track 0 (native AAC English) plays directly with zero FFmpeg when HEVC is supported
    const directPlan = decidePlaybackPlan(probe, { allowHevcNative: true });
    expect(directPlan.mode).toBe('direct');
    expect(directPlan.selectedAudioIndex).toBe(0);

    // Track 1 (Hindi E-AC3) never silently falls back to English — copies HEVC with hvc1 and transcodes audio 0:a:1
    const hindiPlan = decidePlaybackPlan(probe, { allowHevcNative: true, audioIndex: 1 });
    expect(hindiPlan.mode).toBe('remux');
    expect(hindiPlan.remuxVideo).toBe(true);
    expect(hindiPlan.remuxAudio).toBe(false);
    expect(hindiPlan.audioTranscodeOnly).toBe(true);
    expect(hindiPlan.selectedAudioIndex).toBe(1);

    const args = buildFfmpegCompatArgs('C:\\media\\अध्याय\\episode.mkv', hindiPlan, probe, 120);
    expect(args).toContain('-tag:v');
    expect(args[args.indexOf('-tag:v') + 1]).toBe('hvc1');
    const audioMapIdx = args.lastIndexOf('-map');
    expect(args[audioMapIdx + 1]).toBe('0:a:1');
  });

  it('distinguishes absolute FFprobe streamIndex from relative FFmpeg audioIndex on non-default tracks', () => {
    const probe = makeProbe({
      container: '.mkv',
      videoCodec: 'hevc',
      audioStreams: [
        makeTrack({ audioIndex: 0, streamIndex: 2, codec: 'aac', profile: 'HE-AAC', language: 'hin', channels: 6, isDefault: true }),
        makeTrack({ audioIndex: 1, streamIndex: 5, codec: 'aac', profile: 'HE-AAC', language: 'eng', channels: 2, startTime: 0.023 }),
      ],
    });
    const plan = decidePlaybackPlan(probe, { allowHevcNative: true, audioIndex: 1 });
    expect(plan.mode).toBe('remux');
    expect(plan.remuxVideo).toBe(true);
    expect(plan.remuxAudio).toBe(true);
    expect(plan.selectedAudioIndex).toBe(1);
    const args = buildFfmpegCompatArgs('C:\\media\\ep.mkv', plan, probe, 0);
    const audioMapIdx = args.lastIndexOf('-map');
    expect(args[audioMapIdx + 1]).toBe('0:a:1');
    expect(args[args.indexOf('-c:a') + 1]).toBe('copy');
  });

  it('formats accurate audio track labels without inventing missing languages', () => {
    expect(formatAudioLanguage('hin')).toBe('Hindi');
    expect(formatAudioLanguage('eng')).toBe('English');
    expect(formatAudioLanguage('und')).toBeNull();
    expect(formatAudioCodecLabel('aac', 'HE-AAC')).toBe('HE-AAC');
    expect(formatAudioCodecLabel('eac3')).toBe('E-AC3');
    expect(formatAudioCodecLabel('ac3')).toBe('AC3');
    expect(formatAudioTrackLabel({ language: 'hin', codec: 'eac3', channels: 6 }, 0)).toBe('Hindi — E-AC3 5.1');
    expect(formatAudioTrackLabel({ language: 'eng', codec: 'ac3', channels: 2 }, 1)).toBe('English — AC3 Stereo');
    expect(formatAudioTrackLabel({ language: 'und', codec: 'aac', channels: 2 }, 0)).toBe('Audio Track 1 — AAC Stereo');
  });

  it('never silently changes preferred Hindi language to English when Hindi needs conversion', () => {
    const tracks = [
      makeTrack({ audioIndex: 0, codec: 'aac', language: 'eng', isDefault: true }),
      makeTrack({ audioIndex: 1, codec: 'eac3', language: 'hin', isDefault: false }),
    ];
    expect(resolvePreferredAudioTrack(tracks, undefined, 'hin')?.audioIndex).toBe(1);
    expect(resolvePreferredAudioTrack(tracks, 1)?.audioIndex).toBe(1);
    expect(resolvePreferredAudioTrack(tracks, undefined)?.audioIndex).toBe(0);
  });

  it('handles videos with no audio stream cleanly without spawning audio transcoding', () => {
    const probe = makeProbe({
      container: '.mp4',
      videoCodec: 'av1',
      audioCodec: null,
      audioStreams: [],
      hasAudio: false,
    });
    const plan = decidePlaybackPlan(probe);
    expect(plan.mode).toBe('direct');
    expect(plan.noAudio).toBe(true);
    expect(plan.selectedAudio).toBeNull();
    const args = buildFfmpegCompatArgs('C:\\media\\silent.mp4', plan, probe, 0);
    expect(args).toContain('-an');
    expect(args).not.toContain('aac');
  });

  it('falls back to video transcode for HEVC when runtime does not report HEVC support', () => {
    const probe = makeProbe({
      container: '.mkv',
      videoCodec: 'hevc',
      audioCodec: 'eac3',
      audioStreams: [makeTrack({ codec: 'eac3', language: 'hin', channels: 6, isDefault: true })],
    });
    const plan = decidePlaybackPlan(probe, { allowHevcNative: false });
    expect(plan.mode).toBe('transcode');
    expect(plan.remuxVideo).toBe(false);
    expect(plan.remuxAudio).toBe(false);
  });

  it('transcodes 10-bit H.264 High 10 (yuv420p10le) because Chromium lacks Hi10P decode', () => {
    const probe = makeProbe({
      container: '.mkv',
      videoCodec: 'h264',
      videoProfile: 'High 10',
      videoPixFmt: 'yuv420p10le',
      audioCodec: 'ac3',
      audioStreams: [makeTrack({ codec: 'ac3', language: 'hin', channels: 6, isDefault: true })],
    });
    const plan = decidePlaybackPlan(probe, { allowHevcNative: true });
    expect(plan.mode).toBe('transcode');
    expect(plan.remuxVideo).toBe(false);
    expect(plan.remuxAudio).toBe(false);
  });
});
