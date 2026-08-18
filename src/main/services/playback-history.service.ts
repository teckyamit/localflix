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

    const safeDuration = Math.max(0, duration);
    const safeCurrentTime = Math.max(0, currentTime);
    const now = new Date();

    const existing = await prisma.watchHistory.findUnique({
      where: {
        profileId_videoId: { profileId, videoId }
      }
    });

    if (existing) {
      const prevDuration = typeof existing.duration === 'number' ? existing.duration : 0;
      const effectiveDuration = safeDuration > 0 ? safeDuration : prevDuration;
      const watchPercentage = effectiveDuration > 0 ? Math.min(100, Math.max(0, (safeCurrentTime / effectiveDuration) * 100)) : 0;
      const remainingSeconds = effectiveDuration > 0 ? effectiveDuration - safeCurrentTime : 999999;
      const completed = effectiveDuration > 0 && (watchPercentage >= 95 || remainingSeconds <= 60);
      const prevCompletedAt = existing.completedAt || null;

      return prisma.watchHistory.update({
        where: {
          profileId_videoId: { profileId, videoId }
        },
        data: {
          lastPosition: safeCurrentTime,
          duration: effectiveDuration,
          watchPercentage,
          completed,
          lastWatched: now,
          completedAt: completed ? (prevCompletedAt || now) : null
        }
      });
    } else {
      const watchPercentage = safeDuration > 0 ? Math.min(100, Math.max(0, (safeCurrentTime / safeDuration) * 100)) : 0;
      const remainingSeconds = safeDuration > 0 ? safeDuration - safeCurrentTime : 999999;
      const completed = safeDuration > 0 && (watchPercentage >= 95 || remainingSeconds <= 60);

      return prisma.watchHistory.create({
        data: {
          profileId,
          videoId,
          lastPosition: safeCurrentTime,
          duration: safeDuration,
          watchPercentage,
          completed,
          lastWatched: now,
          playCount: 1,
          startedAt: now,
          completedAt: completed ? now : null
        }
      });
    }
  }

  async recordStart(profileId: string, videoId: string, duration: number = 0) {
    if (!profileId || !videoId) return null;
    const now = new Date();

    const existing = await prisma.watchHistory.findUnique({
      where: {
        profileId_videoId: { profileId, videoId }
      }
    });

    if (existing) {
      return prisma.watchHistory.update({
        where: {
          profileId_videoId: { profileId, videoId }
        },
        data: {
          playCount: existing.playCount + 1,
          lastWatched: now
        }
      });
    } else {
      return prisma.watchHistory.create({
        data: {
          profileId,
          videoId,
          lastPosition: 0,
          duration,
          watchPercentage: 0,
          completed: false,
          lastWatched: now,
          playCount: 1,
          startedAt: now
        }
      });
    }
  }

  async getProgress(profileId: string, videoId: string) {
    if (!profileId || !videoId) return null;
    return prisma.watchHistory.findUnique({
      where: {
        profileId_videoId: { profileId, videoId }
      }
    });
  }

  async getAllHistory(profileId: string) {
    if (!profileId) return [];

    return prisma.watchHistory.findMany({
      where: { profileId },
      orderBy: { lastWatched: 'desc' },
      include: { video: true }
    });
  }
}
