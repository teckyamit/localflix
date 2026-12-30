import { rememberChoice, reorder } from '../services/study-playlists';
import { prisma } from '../db';

/** Playlist repository managing profile-scoped playlists and media */
export class PlaylistRepository {
  async getAll(profileId?: string) {
    if (!profileId) return [];

    return prisma.playlist.findMany({
      where: { profileId },
      include: {
        studySource:true,
        videos: {
          where:{video:{profileId}},
          include: {
            video: {
              include: {
                favorites: { where: { profileId } },
                watchHistory: { where: { profileId } },
              },
            },
          },
          orderBy: [{ order: 'asc' },{videoId:'asc'}],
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
        studySource:true,
        videos: {
          where:{video:{profileId:playlist.profileId}},
          include: {
            video: {
              include: {
                favorites: { where: { profileId: playlist.profileId } },
                watchHistory: { where: { profileId: playlist.profileId } },
              },
            },
          },
          orderBy: [{ order: 'asc' },{videoId:'asc'}],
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
    return prisma.$transaction(async tx=>{
      // Retain the folder key even after deleting all playlist-specific choices.
      const source=await tx.studySource.findUnique({where:{playlistId:id}});
      if(source){
        const folderId=source.folderId;
        await tx.studyOverride.deleteMany({where:{folderId}});
        await tx.studySource.update({where:{folderId},data:{pending:false,playlistId:null}});
      }
      return tx.playlist.delete({where:{id}});
    });
  }

  async addVideo(playlistId: string, videoId: string) {
    return prisma.$transaction(async tx => {
      const playlist = await tx.playlist.findUniqueOrThrow({ where:{id:playlistId} });
      await tx.video.findFirstOrThrow({where:{id:videoId,profileId:playlist.profileId}});
      await rememberChoice(tx,playlistId,videoId,false);
      const last = await tx.playlistVideo.aggregate({where:{playlistId},_max:{order:true}});
      return tx.playlistVideo.upsert({ where:{playlistId_videoId:{playlistId,videoId}},
        create:{playlistId,videoId,order:(last._max.order ?? -1)+1},update:{} });
    });
  }

  async removeVideo(playlistId: string, videoId: string) {
    return prisma.$transaction(async tx=>{
      await rememberChoice(tx,playlistId,videoId,true);
      return tx.playlistVideo.delete({where:{playlistId_videoId:{playlistId,videoId}}});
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
    return prisma.$transaction(tx=>reorder(tx,playlistId,videoOrders));
  }
}
