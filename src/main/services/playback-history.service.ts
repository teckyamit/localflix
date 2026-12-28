import { completion } from '../workspace';
import { prisma } from '../db';

export interface ProgressPayload {
  profileId?: string;
  videoId: string;
  currentTime: number;
  duration: number;
}

export class PlaybackHistoryService {
  async saveProgress(profileId: string, videoId: string, currentTime: number, duration: number) {
    if (!profileId || !videoId) return null;

    if (![currentTime, duration].every(Number.isFinite)) return null;
    const videoRow = await prisma.video.findFirst({
      where: { id: videoId, profileId },
      select: { id: true, duration: true },
    });
    if (!videoRow) return null;
    const where = { profileId_videoId: { profileId, videoId } };
    const previous = await prisma.watchHistory.findUnique({ where });
    const length =
      duration > 0 ? duration : previous?.duration || videoRow.duration || 0;
    const lastPosition = length > 0 ? Math.min(length, Math.max(0, currentTime)) : Math.max(0, currentTime);
    const watchPercentage = length > 0 ? Math.min(100, Math.max(0, (lastPosition * 100) / length)) : 0;
    const completed = completion(profileId, videoId, length, Boolean(previous?.completed));
    const data = {
      lastPosition,
      duration: length,
      watchPercentage,
      completed,
      lastWatched: new Date(),
      completedAt: completed ? previous?.completedAt || new Date() : null,
    };
    // Recover missing Video.duration once we have a valid positive duration without overwriting existing valid durations
    if ((!videoRow.duration || videoRow.duration <= 0) && length > 0) {
      await prisma.video.update({ where: { id: videoId }, data: { duration: length } }).catch(() => {});
    }
    return prisma.watchHistory.upsert({
      where,
      create: { profileId, videoId, playCount: currentTime > 0 ? 1 : 0, ...data },
      update: data,
    });
  }

  async recordStart(profileId: string, videoId: string, duration = 0) {
    if (!(await prisma.video.findFirst({ where: { id: videoId, profileId } }))) return null;
    return prisma.watchHistory.upsert({
      where: { profileId_videoId: { profileId, videoId } },
      create: { profileId, videoId, duration },
      update: { playCount: { increment: 1 }, lastWatched: new Date() },
    });
  }

  async getProgress(profileId: string, videoId: string) {
    if (!profileId || !videoId) return null;
    if(!await prisma.video.findFirst({where:{id:videoId,profileId}}))return null;
    return prisma.watchHistory.findUnique({
      where: {
        profileId_videoId: { profileId, videoId },
      },
    });
  }

  async getAllHistory(profileId: string) {
    if (!profileId) return [];

    return prisma.watchHistory.findMany({
      where: { profileId, video:{profileId} },
      orderBy: { lastWatched: 'desc' },
      include: { video: true },
    });
  }
}
