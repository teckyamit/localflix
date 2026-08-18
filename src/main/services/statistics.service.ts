import { prisma } from '../db';

export interface AppStatistics {
  totalVideos: number;
  totalSize: number;
  completedVideos: number;
  unwatchedVideos: number;
  continueWatchingCount: number;
  hoursWatched: number;
  favoritesCount: number;
  totalFolders: number;
  mediaTypeCounts: Record<string, number>;
}

export class StatisticsService {
  async getStatistics(profileId?: string): Promise<AppStatistics> {
    if (!profileId) {
      return {
        totalVideos: 0,
        totalSize: 0,
        completedVideos: 0,
        unwatchedVideos: 0,
        continueWatchingCount: 0,
        hoursWatched: 0,
        favoritesCount: 0,
        totalFolders: 0,
        mediaTypeCounts: {},
      };
    }

    const videos = await prisma.video.findMany({
      where: { profileId },
      include: {
        favorites: { where: { profileId } },
        watchHistory: { where: { profileId } },
      },
    });

    const totalFolders = await prisma.folder.count({
      where: { profileId },
    });

    const totalVideos = videos.length;
    let totalSize = 0;
    let completedVideos = 0;
    let unwatchedVideos = 0;
    let continueWatchingCount = 0;
    let totalWatchedSeconds = 0;
    let favoritesCount = 0;

    // Category breakdown by mediaType
    const mediaTypeCounts: Record<string, number> = {};

    for (const v of videos) {
      totalSize += v.size || 0;

      // Count by mediaType
      const mt = v.mediaType || 'MOVIE';
      mediaTypeCounts[mt] = (mediaTypeCounts[mt] || 0) + 1;

      const fav = Array.isArray(v.favorites) ? v.favorites[0] : v.favorites;
      if (fav) {
        favoritesCount++;
      }

      const hist = Array.isArray(v.watchHistory) ? v.watchHistory[0] : v.watchHistory;
      if (hist) {
        const pos = hist.lastPosition || 0;
        const dur = hist.duration || v.duration || 0;
        const pct = dur > 0 ? (pos / dur) * 100 : 0;
        const remaining = dur > 0 ? dur - pos : 999999;
        const isCompleted = dur > 0 && (pct >= 95 || remaining <= 60);

        totalWatchedSeconds += pos;

        if (isCompleted) {
          completedVideos++;
        } else if (pos > 5) {
          continueWatchingCount++;
        } else {
          unwatchedVideos++;
        }
      } else {
        unwatchedVideos++;
      }
    }

    const hoursWatched = Math.round((totalWatchedSeconds / 3600) * 10) / 10;

    return {
      totalVideos,
      totalSize,
      completedVideos,
      unwatchedVideos,
      continueWatchingCount,
      hoursWatched,
      favoritesCount,
      totalFolders,
      mediaTypeCounts,
    };
  }
}
