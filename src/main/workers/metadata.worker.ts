import { parentPort } from 'worker_threads';
import type { FfprobeData } from 'fluent-ffmpeg';
import { runTool, stopMediaTools } from '../native-tools';
import { MediaClassifier } from '../../shared/services/mediaClassifier';

export interface MetadataWorkerTask {
  id: string;
  filePath: string;
}

export interface MetadataWorkerResult {
  id: string;
  filePath: string;
  meta: {
    duration: number;
    resolution: string;
    codec: string;
    size: number;
    artist?: string | null;
    album?: string | null;
    genre?: string | null;
    year?: number | null;
    tagTitle?: string | null;
    mediaType: string;
  } | null;
  error?: string;
}

export async function processMetadataTask(filePath: string): Promise<MetadataWorkerResult['meta']> {
  try {
    const output = await runTool('ffprobe', [
      '-show_streams',
      '-show_format',
      '-of',
      'json',
      filePath,
    ]);
    const metadata: FfprobeData = JSON.parse(output.toString());
    if (!metadata.streams?.length) return null;
    const format = metadata.format || {};
    const videoStream = metadata.streams?.find((s) => s.codec_type === 'video');
    const audioStream = metadata.streams?.find((s) => s.codec_type === 'audio');

    const duration = format.duration ? parseFloat(format.duration.toString()) : 0;
    const size = format.size ? parseInt(format.size.toString(), 10) : 0;
    const codec = videoStream?.codec_name || audioStream?.codec_name || 'Unknown';

    const tags = format.tags || {};
    const artist = (tags.artist || tags.ARTIST || tags.artist_sort || null)?.toString() || null;
    const album = (tags.album || tags.ALBUM || null)?.toString() || null;
    const genre = (tags.genre || tags.GENRE || null)?.toString() || null;
    const dateStr = (tags.date || tags.year || tags.DATE || tags.YEAR || null)?.toString() || null;
    const year = dateStr ? parseInt(dateStr.slice(0, 4), 10) || null : null;
    const tagTitle = (tags.title || tags.TITLE || null)?.toString() || null;

    let resolution = 'Audio';
    if (videoStream && videoStream.width && videoStream.height) {
      const w = videoStream.width;
      const h = videoStream.height;
      if (w >= 3840 || h >= 2160) resolution = '4K';
      else if (w >= 1920 || h >= 1080) resolution = '1080p';
      else if (w >= 1280 || h >= 720) resolution = '720p';
      else if (w >= 854 || h >= 480) resolution = '480p';
      else resolution = `${h}p`;
    }

    const mediaType = MediaClassifier.classify(filePath, {
      duration,
      artist,
      album,
      genre,
    });

    return {
      duration,
      resolution,
      codec,
      size,
      artist,
      album,
      genre,
      year,
      tagTitle,
      mediaType,
    };
  } catch {
    return null;
  }
}

// Worker thread listener
if (parentPort) {
  parentPort.on('message', async (task: MetadataWorkerTask | 'stop') => {
    if (task === 'stop') {
      stopMediaTools();
      parentPort?.close();
      return;
    }
    try {
      const meta = await processMetadataTask(task.filePath);
      parentPort?.postMessage({
        id: task.id,
        filePath: task.filePath,
        meta,
      } as MetadataWorkerResult);
    } catch (err) {
      parentPort?.postMessage({
        id: task.id,
        filePath: task.filePath,
        meta: null,
        error: (err as Error).message,
      } as MetadataWorkerResult);
    }
  });
}
