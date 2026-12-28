import { Prisma } from '@prisma/client';
import { prisma } from '../db';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { shell } from 'electron';

export interface DuplicateReason {
  label: string;
  matched: boolean;
}

type DuplicateVideoRecord = Prisma.VideoGetPayload<{
  include: {
    watchHistory: true;
    favorites: true;
    tags: { include: { tag: true } };
  };
}>;

export interface DuplicatePair {
  id: string;
  originalVideo: DuplicateVideoRecord;
  duplicateVideo: DuplicateVideoRecord;
  reasons: DuplicateReason[];
  confidenceScore: number; // 0 - 100
  detectionLevel: number; // 1 to 5
}

function calculateLevenshteinDistance(a: string, b: string): number {
  const matrix: number[][] = [];
  for (let i = 0; i <= b.length; i++) {
    matrix[i] = [i];
  }
  for (let j = 0; j <= a.length; j++) {
    matrix[0][j] = j;
  }
  for (let i = 1; i <= b.length; i++) {
    for (let j = 1; j <= a.length; j++) {
      if (b.charAt(i - 1).toLowerCase() === a.charAt(j - 1).toLowerCase()) {
        matrix[i][j] = matrix[i - 1][j - 1];
      } else {
        matrix[i][j] = Math.min(
          matrix[i - 1][j - 1] + 1,
          matrix[i][j - 1] + 1,
          matrix[i - 1][j] + 1
        );
      }
    }
  }
  return matrix[b.length][a.length];
}

function calculateNameSimilarity(str1: string, str2: string): number {
  const clean1 = str1.toLowerCase().replace(/[^a-z0-9]/g, '');
  const clean2 = str2.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!clean1 || !clean2) return 0;
  if (clean1 === clean2) return 100;
  const dist = calculateLevenshteinDistance(clean1, clean2);
  const maxLen = Math.max(clean1.length, clean2.length);
  return Math.max(0, Math.round(((maxLen - dist) / maxLen) * 100));
}

export async function computeFileHash(filePath: string): Promise<string | null> {
  return new Promise((resolve) => {
    if (!fs.existsSync(filePath)) return resolve(null);
    try {
      // Fast hash for large files: hash first 1MB + middle 1MB + last 1MB + size
      const stat = fs.statSync(filePath);
      const hash = crypto.createHash('sha256');
      hash.update(`size:${stat.size}`);

      const fd = fs.openSync(filePath, 'r');
      const chunkSize = 1024 * 1024; // 1MB
      const buffer = Buffer.alloc(chunkSize);

      // Read start
      const bytesReadStart = fs.readSync(fd, buffer, 0, chunkSize, 0);
      hash.update(buffer.subarray(0, bytesReadStart));

      // Read middle
      if (stat.size > chunkSize * 2) {
        const midPos = Math.floor(stat.size / 2);
        const bytesReadMid = fs.readSync(fd, buffer, 0, chunkSize, midPos);
        hash.update(buffer.subarray(0, bytesReadMid));
      }

      // Read end
      if (stat.size > chunkSize * 3) {
        const endPos = stat.size - chunkSize;
        const bytesReadEnd = fs.readSync(fd, buffer, 0, chunkSize, endPos);
        hash.update(buffer.subarray(0, bytesReadEnd));
      }

      fs.closeSync(fd);
      resolve(hash.digest('hex'));
    } catch {
      resolve(null);
    }
  });
}

export class DuplicateDetectorService {
  async scanDuplicates(profileId?: string): Promise<DuplicatePair[]> {
    const whereClause: Prisma.VideoWhereInput = {
      ignoredDuplicate: false
    };
    if (profileId) {
      whereClause.profileId = profileId;
    }

    const videos = await prisma.video.findMany({
      where: whereClause,
      include: {
        watchHistory: true,
        favorites: true,
        tags: { include: { tag: true } }
      }
    });

    const duplicates: DuplicatePair[] = [];
    const processedPairs = new Set<string>();

    for (let i = 0; i < videos.length; i++) {
      for (let j = i + 1; j < videos.length; j++) {
        const v1 = videos[i];
        const v2 = videos[j];

        const pairKey = [v1.id, v2.id].sort().join('_');
        if (processedPairs.has(pairKey)) continue;

        const reasons: DuplicateReason[] = [];
        let score = 0;
        let primaryLevel = 5;

        // Level 1: Hash comparison
        let hashMatch = false;
        if (v1.fileHash && v2.fileHash) {
          hashMatch = v1.fileHash === v2.fileHash;
        } else if (v1.filePath && v2.filePath && v1.size === v2.size && v1.size > 0) {
          // If sizes match, compute hashes on demand
          const h1 = v1.fileHash || (await computeFileHash(v1.filePath));
          const h2 = v2.fileHash || (await computeFileHash(v2.filePath));
          if (h1 && !v1.fileHash) {
            await prisma.video.update({ where: { id: v1.id }, data: { fileHash: h1 } }).catch(() => {});
            v1.fileHash = h1;
          }
          if (h2 && !v2.fileHash) {
            await prisma.video.update({ where: { id: v2.id }, data: { fileHash: h2 } }).catch(() => {});
            v2.fileHash = h2;
          }
          if (h1 && h2) {
            hashMatch = h1 === h2;
          }
        }

        reasons.push({ label: 'Same Hash', matched: hashMatch });
        if (hashMatch) {
          score += 60;
          primaryLevel = Math.min(primaryLevel, 1);
        }

        // Level 2: Size comparison
        const sizeMatch = v1.size > 0 && v2.size > 0 && Math.abs(v1.size - v2.size) < 1024; // within 1KB
        reasons.push({ label: 'Same Size', matched: sizeMatch });
        if (sizeMatch) {
          score += 20;
          primaryLevel = Math.min(primaryLevel, 2);
        }

        // Level 3: Duration comparison
        const durMatch = v1.duration > 0 && v2.duration > 0 && Math.abs(v1.duration - v2.duration) <= 2; // within 2 seconds
        reasons.push({ label: 'Same Duration', matched: durMatch });
        if (durMatch) {
          score += 15;
          primaryLevel = Math.min(primaryLevel, 3);
        }

        // Level 4: Filename similarity
        const name1 = path.basename(v1.filePath || v1.title);
        const name2 = path.basename(v2.filePath || v2.title);
        const nameSim = calculateNameSimilarity(name1, name2);
        const nameMatch = nameSim >= 80;
        reasons.push({ label: `Similar Name (${nameSim}%)`, matched: nameMatch });
        if (nameMatch) {
          score += 15;
          primaryLevel = Math.min(primaryLevel, 4);
        }

        // Level 5: Folder similarity
        const folder1 = path.basename(v1.folder || path.dirname(v1.filePath));
        const folder2 = path.basename(v2.folder || path.dirname(v2.filePath));
        const folderSim = calculateNameSimilarity(folder1, folder2);
        const folderMatch = folderSim >= 70;
        reasons.push({ label: 'Similar Folder Structure', matched: folderMatch });
        if (folderMatch) {
          score += 10;
        }

        // Cap score at 100
        const finalScore = Math.min(100, score);

        // Threshold for declaring a duplicate pair
        if (finalScore >= 60 || hashMatch || (sizeMatch && durMatch)) {
          processedPairs.add(pairKey);

          // Determine original vs duplicate (prefer video with watch history or earlier creation)
          const v1Points = (v1.watchHistory ? 10 : 0) + (v1.favorites?.length ? 5 : 0);
          const v2Points = (v2.watchHistory ? 10 : 0) + (v2.favorites?.length ? 5 : 0);

          let original = v1;
          let duplicate = v2;
          if (v2Points > v1Points) {
            original = v2;
            duplicate = v1;
          }

          duplicates.push({
            id: pairKey,
            originalVideo: original,
            duplicateVideo: duplicate,
            reasons,
            confidenceScore: finalScore,
            detectionLevel: primaryLevel
          });
        }
      }
    }

    return duplicates;
  }

  async resolveDuplicateAction(actionPayload: {
    pairId: string;
    action: 'play_original' | 'play_duplicate' | 'reveal_original' | 'reveal_duplicate' | 'delete_duplicate' | 'ignore' | 'never_suggest';
    originalId: string;
    duplicateId: string;
  }): Promise<{ success: boolean; message?: string }> {
    const { action, duplicateId } = actionPayload;

    if (action === 'ignore' || action === 'never_suggest') {
      await prisma.video.update({
        where: { id: duplicateId },
        data: { ignoredDuplicate: true }
      });
      return { success: true, message: 'Duplicate suggestion dismissed.' };
    }

    if (action === 'delete_duplicate') {
      const duplicateVideo = await prisma.video.findUnique({ where: { id: duplicateId } });
      if (!duplicateVideo) return { success: false, message: 'Duplicate video record not found.' };

      // A library action must never move or delete a source file.
      await prisma.video.delete({ where: { id: duplicateId } });
      return { success: true, message: 'Duplicate removed from library.' };
    }

    if (action === 'reveal_duplicate' || action === 'reveal_original') {
      const targetId = action === 'reveal_original' ? actionPayload.originalId : actionPayload.duplicateId;
      const targetVideo = await prisma.video.findUnique({ where: { id: targetId } });
      if (targetVideo?.filePath && fs.existsSync(targetVideo.filePath)) {
        shell.showItemInFolder(targetVideo.filePath);
        return { success: true };
      }
      return { success: false, message: 'File path does not exist on disk.' };
    }

    return { success: true };
  }
}

export const duplicateDetectorService = new DuplicateDetectorService();
