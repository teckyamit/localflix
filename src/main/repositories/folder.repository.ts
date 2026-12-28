import { prisma } from '../db';

export class FolderRepository {
  async getAll(profileId: string) {
    if (!profileId) return [];
    return prisma.folder.findMany({
      where: { profileId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getById(id: string) {
    return prisma.folder.findUnique({
      where: { id },
    });
  }

  async getByPath(profileId: string, path: string) {
    if (!profileId || !path) return null;
    return prisma.folder.findUnique({
      where: {
        profileId_path: { profileId, path },
      },
    });
  }

  async create(data: { profileId: string; path: string; name: string }, study = false) {
    return prisma.folder.create({
      data: {
        ...(study ? {studySource:{create:{}}} : {}),
        profileId: data.profileId,
        path: data.path,
        name: data.name,
        status: 'IDLE',
        totalFiles: 0,
        totalSize: 0,
        thumbnailCount: 0,
        watcherEnabled: true,
      },
    });
  }

  async update(
    id: string,
    data: {
      status?: string;
      lastScan?: Date | null;
      totalFiles?: number;
      totalSize?: number;
      thumbnailCount?: number;
      watcherEnabled?: boolean;
    }
  ) {
    return prisma.folder.update({
      where: { id },
      data,
    });
  }

  async updateByPath(
    profileId: string,
    path: string,
    data: {
      status?: string;
      lastScan?: Date | null;
      totalFiles?: number;
      totalSize?: number;
      thumbnailCount?: number;
      watcherEnabled?: boolean;
    }
  ) {
    return prisma.folder.update({
      where: {
        profileId_path: { profileId, path },
      },
      data,
    });
  }

  async delete(id: string) {
    return prisma.folder.delete({
      where: { id },
    });
  }

  async deleteByPath(profileId: string, path: string) {
    return prisma.folder.delete({
      where: {
        profileId_path: { profileId, path },
      },
    });
  }
}
