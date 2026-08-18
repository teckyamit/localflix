import { prisma } from '../db';

/** Playlist repository managing profile-scoped playlists and media */
export class PlaylistRepository {
  async getAll(profileId?: string) {
    if (!profileId) return [];

    return prisma.playlist.findMany({
      where: { profileId },
      include: {
        videos: {
          include: {
            video: {
              include: {
                favorites: { where: { profileId } },
                watchHistory: { where: { profileId } },
              },
            },
          },
          orderBy: { order: 'asc' },
        },
      },
    });
  }

  async getById(id: string) {
    const playlist = await prisma.playlist.findUnique({
      where: { id },
    });
    if (!playlist) return null;

    return prisma.playlist.findUnique({
      where: { id },
      include: {
        videos: {
          include: {
            video: {
              include: {
                favorites: { where: { profileId: playlist.profileId } },
                watchHistory: { where: { profileId: playlist.profileId } },
              },
            },
          },
          orderBy: { order: 'asc' },
        },
      },
    });
  }

  async create(profileId: string, name: string, description?: string, coverImage?: string) {
    return prisma.playlist.create({
      data: {
        profileId,
        name,
        description,
        coverImage,
      },
    });
  }

  async update(id: string, name: string, description?: string, coverImage?: string) {
    return prisma.playlist.update({
      where: { id },
      data: {
        name,
        description,
        coverImage,
      },
    });
  }

  async delete(id: string) {
    return prisma.playlist.delete({
      where: { id },
    });
  }

  async addVideo(playlistId: string, videoId: string) {
    const count = await prisma.playlistVideo.count({
      where: { playlistId },
    });

    return prisma.playlistVideo.create({
      data: {
        playlistId,
        videoId,
        order: count,
      },
    });
  }

  async removeVideo(playlistId: string, videoId: string) {
    return prisma.playlistVideo.delete({
      where: {
        playlistId_videoId: {
          playlistId,
          videoId,
        },
      },
    });
  }

  async updateOrder(playlistId: string, videoId: string, order: number) {
    return prisma.playlistVideo.update({
      where: {
        playlistId_videoId: {
          playlistId,
          videoId,
        },
      },
      data: { order },
    });
  }

  async duplicate(id: string) {
    const source = await this.getById(id);
    if (!source) throw new Error('Source playlist not found');

    let newName = `${source.name} (Copy)`;
    let exists = true;
    let suffix = 1;
    while (exists) {
      const match = await prisma.playlist.findUnique({
        where: {
          profileId_name: {
            profileId: source.profileId,
            name: newName,
          },
        },
      });
      if (!match) {
        exists = false;
      } else {
        suffix++;
        newName = `${source.name} (Copy ${suffix})`;
      }
    }

    const copy = await prisma.playlist.create({
      data: {
        profileId: source.profileId,
        name: newName,
        description: source.description,
        coverImage: source.coverImage,
        isPinned: false,
        isFavorite: false,
      },
    });

    if (source.videos && source.videos.length > 0) {
      await prisma.$transaction(
        source.videos.map((v) =>
          prisma.playlistVideo.create({
            data: {
              playlistId: copy.id,
              videoId: v.videoId,
              order: v.order,
            },
          })
        )
      );
    }

    return this.getById(copy.id);
  }

  async togglePin(id: string) {
    const playlist = await prisma.playlist.findUnique({ where: { id } });
    if (!playlist) throw new Error('Playlist not found');
    return prisma.playlist.update({
      where: { id },
      data: { isPinned: !playlist.isPinned },
    });
  }

  async toggleFavorite(id: string) {
    const playlist = await prisma.playlist.findUnique({ where: { id } });
    if (!playlist) throw new Error('Playlist not found');
    return prisma.playlist.update({
      where: { id },
      data: { isFavorite: !playlist.isFavorite },
    });
  }

  async updateVideosOrder(playlistId: string, videoOrders: { videoId: string; order: number }[]) {
    return prisma.$transaction(
      videoOrders.map((vo) =>
        prisma.playlistVideo.update({
          where: {
            playlistId_videoId: {
              playlistId,
              videoId: vo.videoId,
            },
          },
          data: { order: vo.order },
        })
      )
    );
  }
}
