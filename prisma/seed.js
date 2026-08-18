const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  console.info('Seeding database...');

  // Clear existing records
  await prisma.settings.deleteMany({});
  await prisma.videoTag.deleteMany({});
  await prisma.playlistVideo.deleteMany({});
  await prisma.playlist.deleteMany({});
  await prisma.favorite.deleteMany({});
  await prisma.watchHistory.deleteMany({});
  await prisma.tag.deleteMany({});
  await prisma.video.deleteMany({});

  // Seed global settings
  await prisma.settings.create({
    data: {
      id: 'global_settings',
      theme: 'dark',
      language: 'en',
      defaultFolder: null,
      playbackSpeed: 1.0,
      volume: 0.8,
      shuffle: false,
      repeat: false
    }
  });

  console.info('Database seeded successfully.');
}

main()
  .catch((e) => {
    console.error('Error during seeding:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
