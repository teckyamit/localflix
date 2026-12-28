const extension = (file: string) => file.match(/\.[^.\\/]+$/)?.[0].toLowerCase() ?? '';

export type MediaType = 'MOVIE' | 'TV_SHOW' | 'MUSIC_VIDEO' | 'MUSIC' | 'OTHER_VIDEO';

export const AUDIO_EXTENSIONS = new Set([
  '.mp3',
  '.flac',
  '.wav',
  '.aac',
  '.m4a',
  '.ogg',
  '.opus',
  '.wma',
  '.aiff',
  '.alac',
]);

export const VIDEO_EXTENSIONS = new Set([
  '.mp4',
  '.mkv',
  '.avi',
  '.mov',
  '.wmv',
  '.flv',
  '.webm',
  '.m4v',
  '.mpeg',
  '.mpg',
  '.ts',
]);

// Keep ALL_SUPPORTED_EXTENSIONS for backwards compatibility, but map to video extensions only
export const ALL_SUPPORTED_EXTENSIONS = VIDEO_EXTENSIONS;

const tv =
  /(?:^|[^a-z0-9])(?:s\d{1,3}[ ._-]*e\d{1,4}|\d{1,2}x\d{1,3}|season[ ._-]*\d+|ep(?:isode)?[ ._-]*\d+|tv[ ._-]*shows?|(?:web[ ._-]*)?series|episodes?)(?![a-z0-9])/i;
const song =
  /(?:^|[^a-z0-9])(?:songs?|music(?:[ ._-]*videos?)?|official[ ._-]*(?:music[ ._-]*)?video|lyrics?|lyrical|ost|soundtrack|karaoke|remix|unplugged|mv|track|albums?|artists?|concerts?)(?![a-z0-9])/i;
const other = /(?:^|[^a-z0-9])(?:clips?|recordings?|gameplay|screen[ ._-]*recording)(?![a-z0-9])/i;
export interface ClassificationOptions {
  title?: string;
  duration?: number;
  artist?: string | null;
  album?: string | null;
  genre?: string | null;
}

export class MediaClassifier {
  static classify(filePath: string, options?: ClassificationOptions): MediaType {
    if (this.isAudio(filePath)) return 'MUSIC';
    const text = filePath + ' ' + (options?.title ?? '');
    if (song.test(text) || /^(music|songs?|music video)$/i.test(options?.genre?.trim() ?? ''))
      return 'MUSIC_VIDEO';
    if (tv.test(text)) return 'TV_SHOW';
    if (other.test(text)) return 'OTHER_VIDEO';
    if ((options?.artist || options?.album) && options?.duration && options.duration <= 600)
      return 'MUSIC_VIDEO';
    return 'MOVIE';
  }
  static isAudio(filePath: string): boolean {
    const ext = extension(filePath);
    return AUDIO_EXTENSIONS.has(ext);
  }

  static isVideo(filePath: string): boolean {
    const ext = extension(filePath);
    return VIDEO_EXTENSIONS.has(ext);
  }
}
