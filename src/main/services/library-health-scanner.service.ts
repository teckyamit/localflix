import path from 'node:path';
import { app } from 'electron';
import { Prisma } from '@prisma/client';
import { prisma } from '../db';
import fs from 'fs';
import { checkValidCacheFile } from './thumbnail.service';

export interface HealthIssueItem {
  id: string;
  type:
    | 'BROKEN_THUMBNAIL'
    | 'MISSING_FILE'
    | 'CORRUPTED_METADATA'
    | 'DUPLICATE_METADATA'
    | 'BROKEN_DATABASE_ENTRY'
    | 'EMPTY_FOLDER'
    | 'UNUSED_CACHE'
    | 'BROKEN_PLAYLIST';
  severity: 'WARNING' | 'ERROR' | 'INFO';
  title: string;
  description: string;
  targetId?: string;
  targetPath?: string;
  autoFixable: boolean;
}

export interface LibraryHealthReport {
  overallHealthScore: number; // 0 - 100
  totalIssuesCount: number;
  issues: HealthIssueItem[];
  scannedAt: string;
  cacheSizeBytes: number;
}

export class LibraryHealthScannerService {
  async runHealthDiagnostics(profileId?: string): Promise<LibraryHealthReport> {
    const whereClause: Prisma.VideoWhereInput = {};
    if (profileId) {
      whereClause.profileId = profileId;
    }

    const videos = await prisma.video.findMany({
      where: whereClause,
      include: {
        watchHistory: true,
        favorites: true,
        playlists: true,
        tags: true
      }
    });

    const folders = await prisma.folder.findMany({
      where: profileId ? { profileId } : undefined,
      include: { videos: true }
    });

    const playlists = await prisma.playlist.findMany({
      where: profileId ? { profileId } : undefined,
      include: { videos: { include: { video: true } } }
    });

    const issues: HealthIssueItem[] = [];

    // 1. Detect Missing Files & Broken Thumbnails & Corrupted Metadata
    for (const v of videos) {
      if (!v.filePath || !fs.existsSync(v.filePath)) {
        issues.push({
          id: `missing_${v.id}`,
          type: 'MISSING_FILE',
          severity: 'ERROR',
          title: 'Missing Video File',
          description: `File not found on disk: "${v.filePath || v.title}"`,
          targetId: v.id,
          targetPath: v.filePath,
          autoFixable: false
        });
      }

      if (v.thumbnail && !(await checkValidCacheFile(v.thumbnail, path.join(app.getPath('userData'), 'thumbnails')))) {
        issues.push({
          id: `thumb_${v.id}`,
          type: 'BROKEN_THUMBNAIL',
          severity: 'WARNING',
          title: 'Broken Thumbnail Cache',
          description: `Thumbnail file missing for "${v.title}"`,
          targetId: v.id,
          targetPath: v.thumbnail,
          autoFixable: true
        });
      }

      if (v.duration === 0 && fs.existsSync(v.filePath)) {
        issues.push({
          id: `meta_${v.id}`,
          type: 'CORRUPTED_METADATA',
          severity: 'WARNING',
          title: 'Missing/Zero Duration Metadata',
          description: `Metadata incomplete for "${v.title}"`,
          targetId: v.id,
          targetPath: v.filePath,
          autoFixable: true
        });
      }
    }

    // 2. Detect Empty Folders
    for (const f of folders) {
      if (f.videos.length === 0) {
        issues.push({
          id: `empty_folder_${f.id}`,
          type: 'EMPTY_FOLDER',
          severity: 'INFO',
          title: 'Empty Library Folder',
          description: `Folder contains 0 imported videos: "${f.path}"`,
          targetId: f.id,
          targetPath: f.path,
          autoFixable: false
        });
      }
    }

    // 3. Detect Broken Playlist items
    for (const pl of playlists) {
      const brokenEntries = pl.videos.filter((pv) => !pv.video || !pv.video.filePath || !fs.existsSync(pv.video.filePath));
      if (brokenEntries.length > 0) {
        issues.push({
          id: `playlist_${pl.id}`,
          type: 'BROKEN_PLAYLIST',
          severity: 'WARNING',
          title: 'Playlist Contains Missing Videos',
          description: `Playlist "${pl.name}" contains ${brokenEntries.length} missing video entries.`,
          targetId: pl.id,
          autoFixable: false
        });
      }
    }

    // Calculate health score (100 - total weighted errors)
    const errorCount = issues.filter((i) => i.severity === 'ERROR').length;
    const warningCount = issues.filter((i) => i.severity === 'WARNING').length;
    const healthScore = Math.max(0, Math.min(100, 100 - errorCount * 5 - warningCount * 2));

    return {
      overallHealthScore: healthScore,
      totalIssuesCount: issues.length,
      issues,
      scannedAt: new Date().toISOString(),
      cacheSizeBytes: 0
    };
  }

  async executeRepairAction(profileId:string,payload: { issueIds: string[]; action: string }): Promise<{ success: boolean; repairedCount: number }> {
    let count = 0;
    for (const issueId of payload.issueIds) {
      if (issueId.startsWith('thumb_')) {
        const videoId = issueId.replace('thumb_', '');
        count+=(await prisma.video.updateMany({where:{id:videoId,profileId},data:{thumbnail:null}})).count;
      }
    }
    return { success: true, repairedCount: count };
  }
}

export const libraryHealthScannerService = new LibraryHealthScannerService();
