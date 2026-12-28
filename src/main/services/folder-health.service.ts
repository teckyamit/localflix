import { Prisma } from '@prisma/client';
import { prisma } from '../db';
import fs from 'fs';
import path from 'path';

export type FolderHealthStatus =
  | 'HEALTHY'
  | 'FOLDER_MISSING'
  | 'DRIVE_MISSING'
  | 'PERMISSION_DENIED'
  | 'FOLDER_RENAMED'
  | 'READ_ONLY'
  | 'PARTIALLY_MISSING';

export interface FolderHealthItem {
  id: string;
  folderPath: string;
  folderName: string;
  status: FolderHealthStatus;
  totalVideos: number;
  existingVideosOnDisk: number;
  missingVideosOnDisk: number;
  lastChecked: string;
  detailMessage: string;
}

export class FolderHealthService {
  async checkFolderHealth(profileId?: string): Promise<FolderHealthItem[]> {
    const whereClause: Prisma.FolderWhereInput = {};
    if (profileId) {
      whereClause.profileId = profileId;
    }

    const folders = await prisma.folder.findMany({
      where: whereClause,
      include: {
        videos: true
      }
    });

    const results: FolderHealthItem[] = [];

    for (const folder of folders) {
      let status: FolderHealthStatus = 'HEALTHY';
      let detailMessage = 'Folder accessible and all video files confirmed.';

      // Timestamp-based non-blocking check
      const rootExists = fs.existsSync(folder.path);

      if (!rootExists) {
        // Check if drive letter exists (e.g., E:\)
        const driveLetter = path.parse(folder.path).root;
        const driveExists = driveLetter ? fs.existsSync(driveLetter) : false;

        if (!driveExists) {
          status = 'DRIVE_MISSING';
          detailMessage = `Drive ${driveLetter} is disconnected or unavailable.`;
        } else {
          status = 'FOLDER_MISSING';
          detailMessage = 'Folder location missing or renamed on disk.';
        }
      } else {
        // Check permissions & write access
        try {
          fs.accessSync(folder.path, fs.constants.R_OK);
        } catch {
          status = 'PERMISSION_DENIED';
          detailMessage = 'Read permission denied for folder.';
        }

        // Fast video count verification
        let existingCount = 0;
        let missingCount = 0;

        for (const v of folder.videos) {
          if (v.filePath && fs.existsSync(v.filePath)) {
            existingCount++;
          } else {
            missingCount++;
          }
        }

        if (missingCount > 0 && existingCount > 0) {
          status = 'PARTIALLY_MISSING';
          detailMessage = `${missingCount} out of ${folder.videos.length} videos missing on disk.`;
        } else if (missingCount > 0 && existingCount === 0 && folder.videos.length > 0) {
          status = 'FOLDER_RENAMED';
          detailMessage = 'All videos missing from folder path; folder may have been moved or renamed.';
        }
      }

      results.push({
        id: folder.id,
        folderPath: folder.path,
        folderName: folder.name,
        status,
        totalVideos: folder.videos.length,
        existingVideosOnDisk: folder.videos.filter((v) => v.filePath && fs.existsSync(v.filePath)).length,
        missingVideosOnDisk: folder.videos.filter((v) => !v.filePath || !fs.existsSync(v.filePath)).length,
        lastChecked: new Date().toISOString(),
        detailMessage
      });
    }

    return results;
  }

  async relocateFolder(folderId: string, newFolderPath: string): Promise<{ success: boolean; message: string }> {
    if (!fs.existsSync(newFolderPath)) {
      return { success: false, message: 'New folder path does not exist on disk.' };
    }

    const folder = await prisma.folder.findUnique({
      where: { id: folderId },
      include: { videos: true }
    });

    if (!folder) return { success: false, message: 'Folder record not found.' };

    const oldPath = folder.path;
    const newName = path.basename(newFolderPath);

    await prisma.$transaction(async tx=>{
      await tx.folder.update({where:{id:folderId},data:{path:newFolderPath,name:newName}});
      for(const video of folder.videos){
        const relative=path.relative(oldPath,video.filePath);
        if(relative.startsWith('..')||path.isAbsolute(relative))throw new Error('File is outside original folder');
        const filePath=path.join(newFolderPath,relative);
        await tx.video.update({where:{id:video.id},data:{filePath,folder:path.dirname(filePath)}});
      }
    },{timeout:60000});
    return { success: true, message: 'Folder path relocated and all video paths updated successfully.' };
  }
}

export const folderHealthService = new FolderHealthService();
