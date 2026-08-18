const { PrismaClient } = require('@prisma/client');
const path = require('path');
const fs = require('fs');

async function audit() {
  const dbPaths = [
    path.join(process.cwd(), 'prisma', 'dev.db'),
    path.join(process.env.APPDATA || '', 'localflix', 'database.db'),
    path.join(process.env.APPDATA || '', 'LocalFlix', 'database.db'),
    path.join(process.env.USERPROFILE || '', 'AppData', 'Roaming', 'localflix', 'database.db'),
    path.join(process.env.USERPROFILE || '', 'AppData', 'Roaming', 'LocalFlix', 'database.db')
  ];

  for (const dbPath of dbPaths) {
    if (fs.existsSync(dbPath)) {
      console.log('==================================================');
      console.log('FOUND DB:', dbPath);
      console.log('Stat size:', fs.statSync(dbPath).size, 'bytes, mtime:', fs.statSync(dbPath).mtime);
      const prisma = new PrismaClient({ datasources: { db: { url: 'file:' + dbPath } } });
      try {
        const profiles = await prisma.profile.findMany();
        console.log('Profiles:', profiles);
        const settings = await prisma.settings.findMany();
        console.log('Settings:', settings);
        const folders = await prisma.folder.findMany();
        console.log('Folders:', folders);
        const videoCount = await prisma.video.count();
        console.log('Total Videos:', videoCount);
        const videos = await prisma.video.findMany({ take: 10 });
        console.log('Sample Videos:', videos.map(v => ({ id: v.id, profileId: v.profileId, title: v.title, path: v.filePath })));
        const playlists = await prisma.playlist.findMany({ include: { videos: true } });
        console.log('Playlists:', playlists.map(p => ({ id: p.id, profileId: p.profileId, name: p.name, videoCount: p.videos.length })));
      } catch (err) {
        console.error('Err auditing', dbPath, err.message);
      } finally {
        await prisma.$disconnect();
      }
    }
  }
}
audit();
