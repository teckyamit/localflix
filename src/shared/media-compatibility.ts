/**
 * Single source of truth for container, video, and audio playback compatibility decisions.
 * Used by both main-process streaming and renderer player fallback logic.
 */

export type PlaybackCompatMode = 'direct' | 'remux' | 'transcode';

export interface AudioStreamInfo {
  streamIndex: number; // Absolute FFprobe stream index
  audioIndex: number; // Relative audio stream index for ffmpeg -map 0:a:<index>
  codec: string;
  profile?: string;
  codecTag?: string;
  language: string;
  title?: string;
  channels: number;
  channelLayout?: string;
  sampleRate: number;
  sampleFormat?: string;
  bitRate?: number;
  isDefault: boolean;
  isForced: boolean;
  startTime: number;
  duration: number;
  nativeSupported: boolean;
  label: string;
}

export interface MediaStreamProbe {
  container: string;
  videoCodec: string | null;
  videoProfile?: string;
  videoPixFmt?: string;
  videoStartTime?: number;
  audioCodec: string | null;
  audioStreams?: AudioStreamInfo[];
  duration: number;
  hasVideo: boolean;
  hasAudio: boolean;
}

export interface PlaybackPlanOptions {
  forceTranscode?: boolean;
  audioIndex?: number;
  preferredLanguage?: string;
  allowHevcNative?: boolean;
}

export interface PlaybackPlan {
  mode: PlaybackCompatMode;
  remuxVideo: boolean;
  remuxAudio: boolean;
  audioTranscodeOnly: boolean;
  noAudio: boolean;
  selectedAudioIndex: number;
  selectedAudio: AudioStreamInfo | null;
  reason: string;
}

export const NATIVE_VIDEO_CODECS = new Set(['h264', 'vp8', 'vp9', 'av1']);
export const HEVC_VIDEO_CODECS = new Set(['hevc', 'h265']);

export const NATIVE_AUDIO_CODECS = new Set([
  'aac',
  'mp3',
  'opus',
  'vorbis',
  'flac',
  'pcm_s16le',
  'pcm_s24le',
  'pcm_f32le',
  'pcm_u8',
]);

/** Audio codecs guaranteed to mux cleanly inside fragmented MP4 for Chromium playback. */
export const FMP4_SAFE_AUDIO_CODECS = new Set(['aac']);

/**
 * Containers Chromium/Electron reliably fails to demux directly on Windows,
 * even when the inner elementary stream (e.g., H.264 in MPEG-TS) is compatible.
 */
export const COMPAT_CONTAINER_EXTENSIONS = new Set([
  '.avi',
  '.flv',
  '.wmv',
  '.mpeg',
  '.mpg',
  '.vob',
  '.ts',
  '.m2ts',
  '.asf',
]);

export const AUDIO_ONLY_NATIVE_EXTENSIONS = new Set([
  '.mp3',
  '.m4a',
  '.wav',
  '.flac',
  '.ogg',
  '.opus',
  '.aac',
]);

const LANGUAGE_LABELS: Record<string, string> = {
  hin: 'Hindi',
  hi: 'Hindi',
  eng: 'English',
  en: 'English',
  tam: 'Tamil',
  ta: 'Tamil',
  tel: 'Telugu',
  te: 'Telugu',
  mal: 'Malayalam',
  ml: 'Malayalam',
  kan: 'Kannada',
  kn: 'Kannada',
  ben: 'Bengali',
  bn: 'Bengali',
  mar: 'Marathi',
  mr: 'Marathi',
  pan: 'Punjabi',
  pa: 'Punjabi',
  urd: 'Urdu',
  ur: 'Urdu',
  spa: 'Spanish',
  es: 'Spanish',
  fra: 'French',
  fre: 'French',
  fr: 'French',
  deu: 'German',
  ger: 'German',
  de: 'German',
  jpn: 'Japanese',
  ja: 'Japanese',
  kor: 'Korean',
  ko: 'Korean',
  tha: 'Thai',
  th: 'Thai',
  zho: 'Chinese',
  chi: 'Chinese',
  zh: 'Chinese',
  ita: 'Italian',
  it: 'Italian',
  por: 'Portuguese',
  pt: 'Portuguese',
  rus: 'Russian',
  ru: 'Russian',
  ara: 'Arabic',
  ar: 'Arabic',
  men: 'Mende',
};

const CODEC_LABELS: Record<string, string> = {
  aac: 'AAC',
  ac3: 'AC3',
  eac3: 'E-AC3',
  dts: 'DTS',
  truehd: 'TrueHD',
  opus: 'Opus',
  vorbis: 'Vorbis',
  flac: 'FLAC',
  alac: 'ALAC',
  mp3: 'MP3',
  mp2: 'MP2',
  wmav2: 'WMA',
  pcm_s16le: 'PCM',
  pcm_s24le: 'PCM',
  pcm_f32le: 'PCM',
  pcm_u8: 'PCM',
};

export function formatAudioLanguage(lang?: string | null): string | null {
  if (!lang) return null;
  const clean = lang.trim().toLowerCase();
  if (!clean || clean === 'und' || clean === 'unknown' || clean === 'mul') return null;
  return LANGUAGE_LABELS[clean] || null;
}

export function formatAudioCodecLabel(codec?: string | null, profile?: string | null): string {
  const c = (codec || '').trim().toLowerCase();
  if (c === 'aac' && profile && /he-aac/i.test(profile)) return 'HE-AAC';
  return CODEC_LABELS[c] || (c ? c.toUpperCase() : 'Audio');
}

export function formatChannelLabel(channels: number, _layout?: string | null): string {
  if (channels === 1) return 'Mono';
  if (channels === 2) return 'Stereo';
  if (channels === 6) return '5.1';
  if (channels === 8) return '7.1';
  return channels > 0 ? `${channels}ch` : '';
}

export function formatAudioTrackLabel(
  track: Pick<AudioStreamInfo, 'language' | 'title' | 'codec' | 'profile' | 'channels' | 'channelLayout'>,
  audioIndex: number
): string {
  const langName = formatAudioLanguage(track.language);
  const baseName = langName || `Audio Track ${audioIndex + 1}`;
  const codecName = formatAudioCodecLabel(track.codec, track.profile);
  const chLabel = formatChannelLabel(track.channels, track.channelLayout);
  const tech = [codecName, chLabel].filter(Boolean).join(' ');
  return tech ? `${baseName} — ${tech}` : baseName;
}

export function isAudioCodecNative(codec?: string | null): boolean {
  if (!codec) return true;
  return NATIVE_AUDIO_CODECS.has(codec.toLowerCase());
}

export function needsProactiveCompatProbe(fileNameOrPath?: string | null): boolean {
  if (!fileNameOrPath) return false;
  const dot = fileNameOrPath.lastIndexOf('.');
  if (dot < 0) return false;
  return COMPAT_CONTAINER_EXTENSIONS.has(fileNameOrPath.slice(dot).toLowerCase());
}

export function resolvePreferredAudioTrack(
  audioStreams: AudioStreamInfo[] | undefined,
  preferredIndex?: number,
  preferredLanguage?: string
): AudioStreamInfo | null {
  if (!audioStreams || audioStreams.length === 0) return null;

  // 1. Explicit user-selected track always wins (never silently switch languages).
  if (
    typeof preferredIndex === 'number' &&
    Number.isInteger(preferredIndex) &&
    preferredIndex >= 0
  ) {
    const explicit = audioStreams.find((t) => t.audioIndex === preferredIndex);
    if (explicit) return explicit;
  }

  // 2. Profile/preferred language (prefer default or native-compatible stream within that language).
  if (preferredLanguage) {
    const want = preferredLanguage.trim().toLowerCase();
    const matches = audioStreams.filter((t) => {
      const code = (t.language || '').trim().toLowerCase();
      return code === want || formatAudioLanguage(code)?.toLowerCase() === want;
    });
    if (matches.length > 0) {
      return (
        matches.find((t) => t.isDefault && t.nativeSupported) ||
        matches.find((t) => t.nativeSupported) ||
        matches.find((t) => t.isDefault) ||
        matches[0]
      );
    }
  }

  // 3. Original default stream disposition.
  const def = audioStreams.find((t) => t.isDefault);
  if (def) return def;

  // 4. First available stream.
  return audioStreams[0];
}

function normalizeOptions(arg?: boolean | PlaybackPlanOptions): PlaybackPlanOptions {
  if (typeof arg === 'boolean') return { forceTranscode: arg };
  return arg || {};
}

export function decidePlaybackPlan(
  probe: MediaStreamProbe,
  optionsOrForceTranscode?: boolean | PlaybackPlanOptions
): PlaybackPlan {
  const opts = normalizeOptions(optionsOrForceTranscode);
  const forceTranscode = Boolean(opts.forceTranscode);
  const ext = probe.container.toLowerCase();
  const vCodec = probe.videoCodec?.toLowerCase() || null;
  const streams = probe.audioStreams && probe.audioStreams.length > 0 ? probe.audioStreams : undefined;
  const selectedAudio = resolvePreferredAudioTrack(streams, opts.audioIndex, opts.preferredLanguage);
  const selectedAudioIndex = selectedAudio ? selectedAudio.audioIndex : 0;
  const aCodec = (selectedAudio?.codec || probe.audioCodec)?.toLowerCase() || null;
  const noAudio = probe.hasVideo && (!probe.hasAudio || (streams !== undefined && streams.length === 0));

  const allowHevcNative = Boolean(opts.allowHevcNative);
  // Chromium does not decode 10-bit/12-bit H.264 (High 10 / yuv420p10le), unlike 10-bit HEVC.
  const isUnsupportedH264BitDepth =
    vCodec === 'h264' &&
    Boolean(
      (probe.videoPixFmt && /10|12/i.test(probe.videoPixFmt)) ||
        (probe.videoProfile && /high\s*10/i.test(probe.videoProfile))
    );
  const videoNative =
    !vCodec ||
    (NATIVE_VIDEO_CODECS.has(vCodec) && !isUnsupportedH264BitDepth) ||
    (allowHevcNative && HEVC_VIDEO_CODECS.has(vCodec));
  const audioNative = noAudio || !aCodec || isAudioCodecNative(aCodec);
  const fmp4AudioSafe = noAudio || !aCodec || FMP4_SAFE_AUDIO_CODECS.has(aCodec);
  const containerForced = COMPAT_CONTAINER_EXTENSIONS.has(ext);
  // Chromium exposes no HTMLVideoElement.audioTracks API, so choosing a non-first track requires stream mapping via FFmpeg.
  const nonPrimaryTrackSelected = selectedAudioIndex > 0;

  if (!probe.hasVideo && probe.hasAudio) {
    if (!forceTranscode && audioNative && !nonPrimaryTrackSelected && AUDIO_ONLY_NATIVE_EXTENSIONS.has(ext)) {
      return {
        mode: 'direct',
        remuxVideo: false,
        remuxAudio: true,
        audioTranscodeOnly: false,
        noAudio: false,
        selectedAudioIndex,
        selectedAudio,
        reason: 'Native audio playback',
      };
    }
    return {
      mode: audioNative && !forceTranscode ? 'remux' : 'transcode',
      remuxVideo: false,
      remuxAudio: audioNative && !forceTranscode,
      audioTranscodeOnly: !audioNative,
      noAudio: false,
      selectedAudioIndex,
      selectedAudio,
      reason: audioNative
        ? `Remuxing ${ext || 'audio'} container`
        : `Transcoding ${aCodec} audio to AAC`,
    };
  }

  if (!forceTranscode && videoNative && audioNative && !containerForced && !nonPrimaryTrackSelected) {
    return {
      mode: 'direct',
      remuxVideo: true,
      remuxAudio: true,
      audioTranscodeOnly: false,
      noAudio,
      selectedAudioIndex,
      selectedAudio,
      reason: noAudio ? 'Video has no audio track' : 'Native container and codecs',
    };
  }

  if (!forceTranscode && videoNative && probe.hasVideo) {
    const audioTranscodeOnly = !noAudio && !fmp4AudioSafe;
    const reason = audioTranscodeOnly
      ? `Copying ${vCodec || 'video'} and transcoding ${aCodec} audio to AAC`
      : nonPrimaryTrackSelected
      ? `Switching to audio track ${selectedAudioIndex + 1} (${selectedAudio?.label || aCodec || 'Audio'})`
      : `Remuxing ${vCodec || 'video'} from ${ext || 'container'} to MP4`;
    return {
      mode: 'remux',
      remuxVideo: true,
      remuxAudio: fmp4AudioSafe,
      audioTranscodeOnly,
      noAudio,
      selectedAudioIndex,
      selectedAudio,
      reason,
    };
  }

  return {
    mode: 'transcode',
    remuxVideo: false,
    remuxAudio: fmp4AudioSafe && !forceTranscode && !noAudio,
    audioTranscodeOnly: false,
    noAudio,
    selectedAudioIndex,
    selectedAudio,
    reason: forceTranscode
      ? 'Transcoding video and audio for compatibility'
      : `Transcoding ${vCodec || 'video'}${!fmp4AudioSafe && aCodec ? ` + ${aCodec}` : ''} to H.264/AAC`,
  };
}
