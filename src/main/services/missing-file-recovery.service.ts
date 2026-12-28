import { Prisma } from '@prisma/client';
import { prisma } from '../db';
import fs from 'fs';
import path from 'path';
import { computeFileHash } from './duplicate-detector.service';

export interface RelinkCandidate {
  missingVideoId: string;
  missingVideoTitle: string;
  oldPath: string;
  suggestedNewPath: string;
  confidenceScore: number; // 0 - 100
  matchReason: string;
}

export class MissingFileRecoveryService {
  async scanMissingFiles(profileId?: string): Promise<RelinkCandidate[]> {
    const whereClause: Prisma.VideoWhereInput = {};
    if (profileId) {
      whereClause.profileId = profileId;
    }

    const videos = await prisma.video.findMany({
      where: whereClause
    });

    const missingVideos = videos.filter((v) => !v.filePath || !fs.existsSync(v.filePath));
    if (missingVideos.length === 0) return [];

    // Fetch all active library folders to scan for candidate files
    const folders = await prisma.folder.findMany({
      where: profileId ? { profileId } : undefined
    });

    // Recursively collect all candidate files currently on disk
    const diskCandidates: { fullPath: string; fileName: string; size: number }[] = [];
    const scanDir = (dir: string) => {
      if (!fs.existsSync(dir)) return;
      try {
        const entries = fs.readdirSync(dir, { withFileTypes: true });
        for (const entry of entries) {
          const fullPath = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            scanDir(fullPath);
          } else if (entry.isFile()) {
            const ext = path.extname(entry.name).toLowerCase();
            if (['.mp4', '.mkv', '.avi', '.mov', '.webm', '.m4v', '.wmv', '.flv'].includes(ext)) {
              try {
                const stat = fs.statSync(fullPath);
                diskCandidates.push({ fullPath, fileName: entry.name, size: stat.size });
              } catch {}
            }
          }
        }
      } catch {}
    };

    for (const f of folders) {
      scanDir(f.path);
    }

    const candidates: RelinkCandidate[] = [];

    for (const missing of missingVideos) {
      const oldFileName = path.basename(missing.filePath || missing.title);

      for (const diskItem of diskCandidates) {
        // Skip if this file is already assigned to a working video
        if (videos.some((v) => v.filePath === diskItem.fullPath)) continue;

        let confidence = 0;
        let matchReason = '';

        // Check size & name match
        const isExactName = diskItem.fileName.toLowerCase() === oldFileName.toLowerCase();
        const isExactSize = missing.size > 0 && Math.abs(missing.size - diskItem.size) < 1024;

        if (isExactName && isExactSize) {
          confidence = 95;
          matchReason = 'Exact Filename & File Size match';
        } else if (isExactSize) {
          confidence = 80;
          matchReason = 'Exact File Size match';
        } else if (isExactName) {
          confidence = 75;
          matchReason = 'Exact Filename match';
        }

        // If hash exists on missing record, compute hash of candidate
        if (missing.fileHash) {
          const candidateHash = await computeFileHash(diskItem.fullPath);
          if (candidateHash && candidateHash === missing.fileHash) {
            confidence = 100;
            matchReason = 'Exact SHA-256 Hash match';
          }
        }

        if (confidence >= 75) {
          candidates.push({
            missingVideoId: missing.id,
            missingVideoTitle: missing.title || oldFileName,
            oldPath: missing.filePath,
            suggestedNewPath: diskItem.fullPath,
            confidenceScore: confidence,
            matchReason
          });
        }
      }
    }

    return candidates;
  }

  async relinkMissingFile(payload: { videoId: string; newFilePath: string }): Promise<{ success: boolean; message: string }> {
    const { videoId, newFilePath } = payload;
    if (!fs.existsSync(newFilePath)) {
      return { success: false, message: 'New file path does not exist on disk.' };
    }

    const existingVideo = await prisma.video.findUnique({ where: { id: videoId } });
    if (!existingVideo) return { success: false, message: 'Video record not found.' };

    const newFolder = path.dirname(newFilePath);
    const newTitle = existingVideo.title || path.basename(newFilePath, path.extname(newFilePath));

    // Update Video record preserving ID, watch history, favorites, tags, playlists!
    await prisma.video.update({
      where: { id: videoId },
      data: {
        filePath: newFilePath,
        folder: newFolder,
        title: newTitle,
        updatedAt: new Date()
      }
    });

    return { success: true, message: 'File successfully relinked! All watch history and metadata preserved.' };
  }
}

export const missingFileRecoveryService = new MissingFileRecoveryService();
