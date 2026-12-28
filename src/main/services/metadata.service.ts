import { processMetadataTask } from '../workers/metadata.worker';
import { prisma } from '../db';

export class MetadataService {
  public extractMetadata(filePath:string) {return processMetadataTask(filePath);}

  public async backfillVideo(videoId: string, filePath: string) {
    try {
      const video = await prisma.video.findUnique({
        where: { id: videoId }
      });
      if (!video) return null;

      // Check if metadata is missing or set to defaults
      const needsBackfill =
        !video.duration ||
        video.duration === 0 ||
        !video.resolution ||
        video.resolution === 'Unknown' ||
        !video.codec ||
        video.codec === 'Unknown' ||
        !video.size ||
        video.size === 0;

      if (needsBackfill) {
        const meta = await this.extractMetadata(filePath);
        if (meta) {
          return await prisma.video.update({
            where: { id: videoId },
            data: {
              duration: meta.duration || video.duration,
              resolution: meta.resolution || video.resolution,
              codec: meta.codec || video.codec,
              size: meta.size || video.size
            }
          });
        }
      }
      return video;
    } catch (err) {
      console.error(`[MetadataService] Error backfilling video ${videoId}:`, err);
      return null;
    }
  }
}
