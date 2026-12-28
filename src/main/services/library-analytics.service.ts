import {categoryCounts,mostWatched,playable,resumable} from '../../shared/catalog';
import type {Kind} from '../../shared/organization';
import { missingIds } from '../workspace';
import { databaseFile, prisma } from '../db';
import fs from 'fs';
import path from 'path';
import { app } from 'electron';

export interface LibraryAnalyticsDashboardData {
  totalVideos: number;
  moviesCount: number;
  tvShowsCount: number;
  coursesCount: number;
  episodesCount: number;
  totalDurationHours: number;
  totalDurationDays: number;
  totalStorageSizeBytes: number;
  avgDurationSecs: number;
  avgDailyWatchTimeMins?: number;
  completedVideosCount: number;
  remainingVideosCount: number;
  continueWatchingCount: number;
  largestFolder?: { name: string; path: string; sizeBytes: number; videoCount: number };
  largestFile?: { title: string; path: string; sizeBytes: number };
  mostWatchedFolder?: { name: string; watchCount: number };
  mostWatchedVideo?: { title: string; playCount: number; duration: number };
  mostUsedTag?: { name: string; count: number };
  databaseSizeBytes: number;
  thumbnailCacheSizeBytes: number;
  duplicateCount: number;
  brokenFilesCount: number;
  healthScore: number;
}

export class LibraryAnalyticsService {
  async getDashboardAnalytics(profileId: string,kind:Kind): Promise<LibraryAnalyticsDashboardData> {
    const videos = await prisma.video.findMany({
      where: {profileId},
      include: {
        watchHistory: {where:{profileId}},
        tags: { include: { tag: true } }
      }
    });
    const missing=await missingIds(videos);
    const eligible=playable(videos,profileId,missing,kind);

    const folders = await prisma.folder.findMany({
      where: profileId ? { profileId } : undefined,
      include: { videos: { where: { profileId } } }
    });

    const totalVideos = videos.length;
    const {MOVIE:moviesCount,TV_SHOW:tvShowsCount,COURSE:coursesCount}=categoryCounts(videos,kind);
    const episodesCount = tvShowsCount;

    const totalDurationSecs = videos.reduce((acc, curr) => acc + (curr.duration || 0), 0);
    const totalDurationHours = Math.round((totalDurationSecs / 3600) * 10) / 10;
    const totalDurationDays = Math.round((totalDurationHours / 24) * 10) / 10;

    const totalStorageSizeBytes = videos.reduce((acc, curr) => acc + (curr.size || 0), 0);
    const avgDurationSecs = totalVideos > 0 ? Math.round(totalDurationSecs / totalVideos) : 0;

    const completedVideosCount = videos.filter((v) => v.watchHistory?.[0]?.completed).length;
    const remainingVideosCount = totalVideos - completedVideosCount;
    const continueWatchingCount = eligible.filter(resumable).length;

    // Find largest file
    let largestFile: LibraryAnalyticsDashboardData['largestFile'] = undefined;
    if (videos.length > 0) {
      const sortedBySize = [...videos].sort((a, b) => (b.size || 0) - (a.size || 0));
      const topFile = sortedBySize[0];
      if (topFile && topFile.size > 0) {
        largestFile = {
          title: topFile.title || path.basename(topFile.filePath),
          path: topFile.filePath,
          sizeBytes: topFile.size
        };
      }
    }

    // Find largest folder
    let largestFolder: LibraryAnalyticsDashboardData['largestFolder'] = undefined;
    if (folders.length > 0) {
      const folderStats = folders.map((f) => {
        const folderSize = f.videos.reduce((acc, v) => acc + (v.size || 0), 0);
        return { name: f.name, path: f.path, sizeBytes: folderSize, videoCount: f.videos.length };
      });
      folderStats.sort((a, b) => b.sizeBytes - a.sizeBytes);
      if (folderStats[0]) {
        largestFolder = folderStats[0];
      }
    }

    // Find most watched video
    let mostWatchedVideo: LibraryAnalyticsDashboardData['mostWatchedVideo'] = undefined;
    const playedVideos=mostWatched(videos,profileId,missing,kind);
    if(playedVideos.length>0){
      const topPlayed = playedVideos[0];
      mostWatchedVideo = {
        title: topPlayed.title || path.basename(topPlayed.filePath),
        playCount: topPlayed.watchHistory![0].playCount ?? 1,
        duration: topPlayed.duration
      };
    }

    // Tag counts
    const tagCountMap = new Map<string, number>();
    for (const v of videos) {
      for (const vt of v.tags) {
        if (vt.tag?.name) {
          tagCountMap.set(vt.tag.name, (tagCountMap.get(vt.tag.name) || 0) + 1);
        }
      }
    }

    let mostUsedTag: LibraryAnalyticsDashboardData['mostUsedTag'] = undefined;
    if (tagCountMap.size > 0) {
      const sortedTags = Array.from(tagCountMap.entries()).sort((a, b) => b[1] - a[1]);
      mostUsedTag = { name: sortedTags[0][0], count: sortedTags[0][1] };
    }

    // Calculate DB & Cache size
    let databaseSizeBytes = 0;
    try {
      if (fs.existsSync(databaseFile)) {
        databaseSizeBytes = fs.statSync(databaseFile).size;
      }
    } catch {}

    let thumbnailCacheSizeBytes = 0;
    try {
      const cacheDir = path.join(app.getPath('userData'), 'thumbnails');
      if (fs.existsSync(cacheDir)) {
        const files = fs.readdirSync(cacheDir);
        for (const file of files) {
          try {
            thumbnailCacheSizeBytes += fs.statSync(path.join(cacheDir, file)).size;
          } catch {}
        }
      }
    } catch {}

    const brokenFilesCount = missing.size;
    const healthScore = Math.max(0, Math.min(100, 100 - brokenFilesCount * 5));

    return {
      totalVideos,
      moviesCount,
      tvShowsCount,
      coursesCount,
      episodesCount,
      totalDurationHours,
      totalDurationDays,
      totalStorageSizeBytes,
      avgDurationSecs,
      completedVideosCount,
      remainingVideosCount,
      continueWatchingCount,
      largestFolder,
      largestFile,
      mostWatchedVideo,
      mostUsedTag,
      databaseSizeBytes,
      thumbnailCacheSizeBytes,
      duplicateCount: 0,
      brokenFilesCount,
      healthScore
    };
  }
}

export const libraryAnalyticsService = new LibraryAnalyticsService();
