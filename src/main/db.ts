import { PrismaClient } from '@prisma/client';
import path from 'path';
import fs from 'fs';
import { app } from 'electron';

function getDatabaseUrl(): string {
  let templateDbPath = path.join(process.cwd(), 'prisma', 'dev.db');
  if (app && app.isPackaged) {
    const packagedTemplate = path.join(app.getAppPath(), 'prisma', 'dev.db');
    if (fs.existsSync(packagedTemplate)) {
      templateDbPath = packagedTemplate;
    }
  }
  const isDev = !app || !app.isPackaged || process.env.NODE_ENV === 'development';

  if (!isDev && app && typeof app.getPath === 'function') {
    try {
      const userData = app.getPath('userData');
      if (!fs.existsSync(userData)) {
        fs.mkdirSync(userData, { recursive: true });
      }

      const targetDbPath = path.join(userData, 'database.db');

      // CRITICAL DATA PROTECTION: Only copy template if target database does NOT exist!
      // NEVER overwrite an existing user database file.
      if (fs.existsSync(templateDbPath) && !fs.existsSync(targetDbPath)) {
        fs.copyFileSync(templateDbPath, targetDbPath);
        console.info('[Prisma] Initialized user database from template dev.db at:', targetDbPath);
      }

      if (fs.existsSync(targetDbPath)) {
        return `file:${targetDbPath}`;
      }
    } catch (err) {
      console.warn('[Prisma] Error setting up userData database, falling back to dev.db:', err);
    }
  }

  return `file:${templateDbPath}`;
}

const dbUrl = getDatabaseUrl();
console.info('[Prisma] Active Database URL:', dbUrl);

export const prisma = new PrismaClient({
  datasources: {
    db: {
      url: dbUrl,
    },
  },
});

/**
 * AUTOMATIC SCHEMA MIGRATION & RECOVERY ENGINE
 * Runs on startup to verify SQLite table integrity, auto-add missing columns without data loss,
 * and repair any foreign key or profile alignment mismatches.
 */
export async function initializeAndVerifyDatabaseSchema(): Promise<{
  success: boolean;
  recoveredColumns: string[];
  relinkedRecordsCount: number;
  stats: Record<string, number>;
}> {
  const recoveredColumns: string[] = [];
  let relinkedRecordsCount = 0;

  try {
    console.info('[DatabaseRecovery] Starting automatic schema migration & health verification...');

    // 1. Non-destructive column additions for Video table
    const requiredVideoColumns = [
      { name: 'fileHash', type: 'TEXT' },
      { name: 'fps', type: 'REAL' },
      { name: 'bitrate', type: 'REAL' },
      { name: 'rating', type: 'REAL DEFAULT 0' },
      { name: 'ignoredDuplicate', type: 'BOOLEAN DEFAULT 0' },
      { name: 'isManualType', type: 'BOOLEAN DEFAULT 0' },
      { name: 'artist', type: 'TEXT' },
      { name: 'album', type: 'TEXT' },
      { name: 'genre', type: 'TEXT' },
      { name: 'year', type: 'INTEGER' }
    ];

    for (const col of requiredVideoColumns) {
      try {
        await prisma.$executeRawUnsafe(`ALTER TABLE "Video" ADD COLUMN "${col.name}" ${col.type};`);
        recoveredColumns.push(`Video.${col.name}`);
        console.info(`[DatabaseRecovery] Auto-added missing database column: Video.${col.name}`);
      } catch {
        // Column already exists in SQLite table
      }
    }

    // 2. Non-destructive column additions for Folder table
    const requiredFolderColumns = [
      { name: 'totalFiles', type: 'INTEGER DEFAULT 0' },
      { name: 'totalSize', type: 'REAL DEFAULT 0' },
      { name: 'thumbnailCount', type: 'INTEGER DEFAULT 0' },
      { name: 'watcherEnabled', type: 'BOOLEAN DEFAULT 1' }
    ];

    for (const col of requiredFolderColumns) {
      try {
        await prisma.$executeRawUnsafe(`ALTER TABLE "Folder" ADD COLUMN "${col.name}" ${col.type};`);
        recoveredColumns.push(`Folder.${col.name}`);
        console.info(`[DatabaseRecovery] Auto-added missing database column: Folder.${col.name}`);
      } catch {}
    }

    // 3. Profile & Global Settings Validation
    let profileCount = await prisma.profile.count();
    if (profileCount === 0) {
      const defaultProfile = await prisma.profile.create({
        data: {
          name: 'Study',
          avatar: '📚',
          isDefault: true
        }
      });
      await prisma.profile.create({
        data: {
          name: 'Entertainment',
          avatar: '🎬',
          isDefault: false
        }
      });
      await prisma.settings.upsert({
        where: { id: 'global_settings' },
        create: { id: 'global_settings', activeProfileId: defaultProfile.id, defaultProfileId: defaultProfile.id },
        update: { activeProfileId: defaultProfile.id, defaultProfileId: defaultProfile.id }
      });
      profileCount = 2;
    }

    const profiles = await prisma.profile.findMany();
    const validProfileIds = new Set(profiles.map((p) => p.id));
    let activeProfile = profiles.find((p) => p.isDefault) || profiles[0];

    const settings = await prisma.settings.findUnique({ where: { id: 'global_settings' } });
    if (settings?.activeProfileId && validProfileIds.has(settings.activeProfileId)) {
      const found = profiles.find((p) => p.id === settings.activeProfileId);
      if (found) activeProfile = found;
    } else {
      await prisma.settings.upsert({
        where: { id: 'global_settings' },
        create: { id: 'global_settings', activeProfileId: activeProfile.id, defaultProfileId: activeProfile.id },
        update: { activeProfileId: activeProfile.id, defaultProfileId: activeProfile.id }
      });
    }

    // 4. Automatic Foreign Key & Profile Alignment Repair
    // If videos exist but their profileId does not match any existing profile in validProfileIds, relink them!
    const orphanedVideos = await prisma.video.findMany({
      where: {
        profileId: { notIn: Array.from(validProfileIds) }
      }
    });

    if (orphanedVideos.length > 0) {
      console.warn(`[DatabaseRecovery] Found ${orphanedVideos.length} orphaned video(s) with invalid profileId. Relinking to active profile ${activeProfile.name} (${activeProfile.id})...`);
      const updateResult = await prisma.video.updateMany({
        where: {
          profileId: { notIn: Array.from(validProfileIds) }
        },
        data: {
          profileId: activeProfile.id
        }
      });
      relinkedRecordsCount += updateResult.count;
    }

    // Check orphaned WatchHistory, Playlists, Folders, Tags
    const orphanedHistory = await prisma.watchHistory.updateMany({
      where: { profileId: { notIn: Array.from(validProfileIds) } },
      data: { profileId: activeProfile.id }
    });
    relinkedRecordsCount += orphanedHistory.count;

    const orphanedFolders = await prisma.folder.updateMany({
      where: { profileId: { notIn: Array.from(validProfileIds) } },
      data: { profileId: activeProfile.id }
    });
    relinkedRecordsCount += orphanedFolders.count;

    const orphanedPlaylists = await prisma.playlist.updateMany({
      where: { profileId: { notIn: Array.from(validProfileIds) } },
      data: { profileId: activeProfile.id }
    });
    relinkedRecordsCount += orphanedPlaylists.count;

    // 5. Final Row Count Diagnostics Summary
    const stats = {
      videos: await prisma.video.count(),
      folders: await prisma.folder.count(),
      watchHistory: await prisma.watchHistory.count(),
      playlists: await prisma.playlist.count(),
      tags: await prisma.tag.count(),
      profiles: await prisma.profile.count(),
      settings: await prisma.settings.count()
    };

    console.info('[DatabaseRecovery] Schema verification & auto-recovery completed successfully!', {
      recoveredColumnsCount: recoveredColumns.length,
      relinkedRecordsCount,
      stats
    });

    return {
      success: true,
      recoveredColumns,
      relinkedRecordsCount,
      stats
    };
  } catch (err) {
    console.error('[DatabaseRecovery] Error during automatic database schema verification:', err);
    return {
      success: false,
      recoveredColumns,
      relinkedRecordsCount,
      stats: {}
    };
  }
}
