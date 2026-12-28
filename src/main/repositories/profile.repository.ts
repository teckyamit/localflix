import { prisma } from '../db';

/** Profile repository managing purpose profiles */
export class ProfileRepository {
  async ensureDefaultProfiles() {
    if(await prisma.profile.count())return;
    await prisma.$transaction(async tx=>{
      if(await tx.profile.count())return;
      const study=await tx.profile.create({data:{name:'Study',avatar:'📚',isDefault:true}});
      await tx.profile.create({data:{name:'Entertainment',avatar:'🎬'}});
      const data={activeProfileId:study.id,defaultProfileId:study.id};
      await tx.settings.upsert({where:{id:'global_settings'},create:data,update:data});
    });
  }

  async getAll() {
    await this.ensureDefaultProfiles();
    return prisma.profile.findMany({
      orderBy: { createdAt: 'asc' },
      include: {
        folders: true,
      },
    });
  }

  async getById(id: string) {
    return prisma.profile.findUnique({
      where: { id },
      include: {
        folders: true,
      },
    });
  }

  async getActive() {
    await this.ensureDefaultProfiles();
    const settings = await prisma.settings.findUnique({
      where: { id: 'global_settings' },
    });

    if (settings?.activeProfileId) {
      const profile = await prisma.profile.findUnique({
        where: { id: settings.activeProfileId },
        include: {
          folders: true,
        },
      });
      if (profile) return profile;
    }

    const defaultProfile =
      (await prisma.profile.findFirst({
        where: { isDefault: true },
        include: { folders: true },
      })) ||
      (await prisma.profile.findFirst({
        orderBy: { createdAt: 'asc' },
        include: { folders: true },
      }));

    if (defaultProfile) {
      await prisma.settings.upsert({
        where: { id: 'global_settings' },
        create: { id: 'global_settings', activeProfileId: defaultProfile.id, defaultProfileId: defaultProfile.id },
        update: { activeProfileId: defaultProfile.id },
      });
      return defaultProfile;
    }

    return null;
  }

  async create(name: string, avatar: string = '📚', isDefault: boolean = false) {
    if (isDefault) {
      await prisma.profile.updateMany({
        data: { isDefault: false },
      });
    }

    const profile = await prisma.profile.create({
      data: {
        name,
        avatar: avatar || '📚',
        isDefault,
      },
      include: {
        folders: true,
      },
    });

    if (isDefault) {
      await prisma.settings.upsert({
        where: { id: 'global_settings' },
        create: { id: 'global_settings', defaultProfileId: profile.id },
        update: { defaultProfileId: profile.id },
      });
    }

    return profile;
  }

  async update(id: string, data: { name?: string; avatar?: string; isDefault?: boolean }) {
    if (data.isDefault) {
      await prisma.profile.updateMany({
        where: { id: { not: id } },
        data: { isDefault: false },
      });

      await prisma.settings.upsert({
        where: { id: 'global_settings' },
        create: { id: 'global_settings', defaultProfileId: id },
        update: { defaultProfileId: id },
      });
    }

    return prisma.profile.update({
      where: { id },
      data,
      include: {
        folders: true,
      },
    });
  }

  async delete(id: string) {
    const count = await prisma.profile.count();
    if (count <= 1) {
      throw new Error('Cannot delete the only remaining profile');
    }

    const active = await this.getActive();
    if (active && active.id === id) {
      const fallback = await prisma.profile.findFirst({
        where: { id: { not: id } },
      });
      if (fallback) {
        await this.setActive(fallback.id);
      }
    }

    return prisma.profile.delete({
      where: { id },
    });
  }

  async setActive(id: string) {
    const profile = await prisma.profile.findUnique({
      where: { id },
      include: { folders: true },
    });
    if (!profile) throw new Error('Profile not found');

    await prisma.settings.upsert({
      where: { id: 'global_settings' },
      create: { id: 'global_settings', activeProfileId: id },
      update: { activeProfileId: id },
    });

    return profile;
  }

  async setDefault(id: string) {
    await prisma.profile.updateMany({
      data: { isDefault: false },
    });

    const updated = await prisma.profile.update({
      where: { id },
      data: { isDefault: true },
      include: { folders: true },
    });

    await prisma.settings.upsert({
      where: { id: 'global_settings' },
      create: { id: 'global_settings', defaultProfileId: id },
      update: { defaultProfileId: id },
    });

    return updated;
  }
}
