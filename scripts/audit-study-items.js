const { PrismaClient } = require('@prisma/client');
const path = require('path');
const fs = require('fs');

async function auditStudy() {
  const dbPath = path.join(process.cwd(), 'prisma', 'dev.db');
  const prisma = new PrismaClient({ datasources: { db: { url: 'file:' + dbPath } } });
  
  try {
    const studyProfile = await prisma.profile.findFirst({ where: { name: 'Study' } });
    console.log('Study Profile ID:', studyProfile.id);

    const studyVideos = await prisma.video.findMany({ where: { profileId: studyProfile.id } });
    console.log('Study Videos Count:', studyVideos.length);

    const mediaTypeCounts = {};
    studyVideos.forEach(v => {
      mediaTypeCounts[v.mediaType] = (mediaTypeCounts[v.mediaType] || 0) + 1;
    });
    console.log('Media Type Distribution for Study Videos:', mediaTypeCounts);

    const sample = studyVideos.slice(0, 5);
    console.log('Sample Study Videos:', sample.map(s => ({ id: s.id, title: s.title, mediaType: s.mediaType, filePath: s.filePath })));

  } catch (err) {
    console.error(err);
  } finally {
    await prisma.$disconnect();
  }
}
auditStudy();
