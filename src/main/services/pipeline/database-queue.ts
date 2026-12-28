import {catalogChanged} from '../../catalogRevision';
import { prisma } from '../../db';

export interface VideoDbPayload {
  profileId: string;
  title: string;
  filePath: string;
  folder: string;
  mediaType: string;
  artist?: string | null;
  album?: string | null;
  genre?: string | null;
  year?: number | null;
  folderId?: string | null;
  size: number;
  duration: number;
  resolution: string;
  codec: string;
  dateModified: Date;
}

export class DatabaseQueue {
  private buffer: Array<
    | { type: 'UPSERT_VIDEO'; data: VideoDbPayload }
    | { type: 'UPDATE_FOLDER_REL'; videoId: string; folderId: string }
  > = [];
  constructor(
    private batchSize = 50,
    private onBatchCommitted?: (count: number) => void
  ) {}

  public get full() {
    return this.buffer.length >= this.batchSize;
  }

  public pushVideo(videoData: VideoDbPayload) {
    this.buffer.push({ type: 'UPSERT_VIDEO', data: videoData });
  }

  public pushFolderRelationUpdate(videoId: string, folderId: string) {
    this.buffer.push({ type: 'UPDATE_FOLDER_REL', videoId, folderId });
  }

  public async flush(): Promise<void> {
    if (this.buffer.length === 0) return;

    const currentBatch = [...this.buffer];
    this.buffer = [];

    const upsertOps = [];
    const updateRelOps = [];

    for (const item of currentBatch) {
      if (item.type === 'UPSERT_VIDEO') {
        const v = item.data;
        upsertOps.push(
          prisma.video.upsert({
            where: {
              profileId_filePath: { profileId: v.profileId, filePath: v.filePath },
            },
            update: {
              mediaType: v.mediaType,
              artist: v.artist,
              album: v.album,
              genre: v.genre,
              year: v.year,
              size: v.size,
              duration: v.duration,
              resolution: v.resolution,
              codec: v.codec,
              dateModified: v.dateModified,
              folderId: v.folderId,
            },
            create: {
              profileId: v.profileId,
              title: v.title,
              filePath: v.filePath,
              folder: v.folder,
              mediaType: v.mediaType,
              artist: v.artist,
              album: v.album,
              genre: v.genre,
              year: v.year,
              folderId: v.folderId,
              size: v.size,
              duration: v.duration,
              resolution: v.resolution,
              codec: v.codec,
              dateAdded: new Date(),
              dateModified: v.dateModified,
            },
          })
        );
      } else if (item.type === 'UPDATE_FOLDER_REL') {
        updateRelOps.push(
          prisma.video.update({
            where: { id: item.videoId },
            data: { folderId: item.folderId },
          })
        );
      }
    }

    if (upsertOps.length > 0 || updateRelOps.length > 0) {
      await prisma.$transaction([...upsertOps, ...updateRelOps]);
      catalogChanged();
      if (this.onBatchCommitted) {
        this.onBatchCommitted(currentBatch.length);
      }
    }
  }
}
