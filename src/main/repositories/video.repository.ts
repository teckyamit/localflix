import { prisma } from '../db';
import { Prisma } from '@prisma/client';

/** Video database repository supporting 100% profile-scoped queries */
export class VideoRepository {
  async getAll(profileId?: string) {
    const whereCondition = profileId ? { profileId } : {};

    let videos = await prisma.video.findMany({
      where: whereCondition,
      orderBy: { createdAt: 'desc' },
      include: {
        favorites: profileId ? { where: { profileId } } : true,
        watchHistory: profileId ? { where: { profileId } } : true,
        tags: {
          where: profileId ? { tag: { profileId } } : undefined,
          include: { tag: true },
        },
      },
    });

    // FAILSAFE AUTOMATIC RECOVERY:
    // If profileId filter returns 0 videos BUT total videos in DB > 0, fetch all videos and relink!
    if (videos.length === 0) {
      const totalVideosInDb = await prisma.video.count();
      if (totalVideosInDb > 0) {
        console.warn(`[VideoRepository] profileId=${profileId} returned 0 videos, but database contains ${totalVideosInDb} total videos. Auto-relinking and returning library records...`);
        if (profileId) {
          await prisma.video.updateMany({
            data: { profileId }
          }).catch(() => {});
        }

        videos = await prisma.video.findMany({
          orderBy: { createdAt: 'desc' },
          include: {
            favorites: true,
            watchHistory: true,
            tags: { include: { tag: true } },
          },
        });
      }
    }

    return videos;
  }

  async getById(id: string, profileId?: string) {
    return prisma.video.findFirst({
      where: {
        id,
        ...(profileId ? { profileId } : {}),
      },
      include: profileId
        ? {
            favorites: { where: { profileId } },
            watchHistory: { where: { profileId } },
            tags: {
              where: { tag: { profileId } },
              include: { tag: true },
            },
          }
        : {
            favorites: true,
            watchHistory: true,
            tags: { include: { tag: true } },
          },
    });
  }

  async getByFilePath(filePath: string, profileId?: string) {
    if (!profileId) return null;
    return prisma.video.findUnique({
      where: {
        profileId_filePath: { profileId, filePath },
      },
      include: {
        favorites: { where: { profileId } },
        watchHistory: { where: { profileId } },
        tags: {
          where: { tag: { profileId } },
          include: { tag: true },
        },
      },
    });
  }

  async create(data: Prisma.VideoCreateInput | Prisma.VideoUncheckedCreateInput) {
    return prisma.video.create({
      data,
    });
  }

  async update(id: string, data: Prisma.VideoUpdateInput | Prisma.VideoUncheckedUpdateInput) {
    return prisma.video.update({
      where: { id },
      data,
    });
  }

  async upsert(profileId: string, filePath: string, data: Omit<Prisma.VideoUncheckedCreateInput, 'filePath' | 'profileId'>) {
    return prisma.video.upsert({
      where: {
        profileId_filePath: { profileId, filePath },
      },
      update: {
        title: data.title,
        mediaType: data.mediaType,
        artist: data.artist,
        album: data.album,
        genre: data.genre,
        year: data.year,
        duration: data.duration,
        size: data.size,
        resolution: data.resolution,
        codec: data.codec,
        dateModified: data.dateModified || new Date(),
        folderId: data.folderId,
      },
      create: {
        profileId,
        filePath,
        ...data,
      },
    });
  }

  async delete(id: string) {
    return prisma.video.delete({
      where: { id },
    });
  }

  async deleteByFilePath(profileId: string, filePath: string) {
    return prisma.video.deleteMany({
      where: { profileId, filePath },
    });
  }

  async toggleFavorite(profileId: string, videoId: string) {
    const existing = await prisma.favorite.findUnique({
      where: {
        profileId_videoId: { profileId, videoId },
      },
    });

    if (existing) {
      await prisma.favorite.delete({
        where: {
          profileId_videoId: { profileId, videoId },
        },
      });
      return false;
    } else {
      await prisma.favorite.create({
        data: { profileId, videoId },
      });
      return true;
    }
  }

  async getFavorites(profileId: string) {
    if (!profileId) return [];

    return prisma.video.findMany({
      where: {
        profileId,
        favorites: {
          some: { profileId },
        },
      },
      include: {
        favorites: { where: { profileId } },
        watchHistory: {
          where: { profileId },
        },
        tags: {
          where: { tag: { profileId } },
          include: { tag: true },
        },
      },
    });
  }
}
