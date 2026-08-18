import { prisma } from '../db';

export class TagRepository {
  async getAll(profileId?: string) {
    if (!profileId) return [];
    return prisma.tag.findMany({
      where: { profileId },
      include: {
        videos: {
          include: {
            video: true,
          },
        },
      },
      orderBy: {
        name: 'asc',
      },
    });
  }

  async create(profileId: string, name: string) {
    const normalized = name.trim();
    return prisma.tag.upsert({
      where: {
        profileId_name: {
          profileId,
          name: normalized,
        },
      },
      update: {},
      create: {
        profileId,
        name: normalized,
      },
    });
  }

  async delete(id: string) {
    return prisma.tag.delete({
      where: { id },
    });
  }

  async tagVideo(videoId: string, tagId: string) {
    return prisma.videoTag.upsert({
      where: {
        videoId_tagId: { videoId, tagId },
      },
      update: {},
      create: { videoId, tagId },
    });
  }

  async untagVideo(videoId: string, tagId: string) {
    return prisma.videoTag.deleteMany({
      where: { videoId, tagId },
    });
  }

  async tagVideosBulk(profileId: string, videoIds: string[], tagNames: string[]) {
    const tagPromises = tagNames.map(async (name) => {
      const normalized = name.trim();
      if (!normalized) return null;

      const tag = await prisma.tag.upsert({
        where: {
          profileId_name: {
            profileId,
            name: normalized,
          },
        },
        update: {},
        create: {
          profileId,
          name: normalized,
        },
      });

      const linkPromises = videoIds.map(async (videoId) => {
        return prisma.videoTag.upsert({
          where: {
            videoId_tagId: { videoId, tagId: tag.id },
          },
          update: {},
          create: { videoId, tagId: tag.id },
        });
      });

      return Promise.all(linkPromises);
    });

    await Promise.all(tagPromises);
    return { success: true };
  }
}
