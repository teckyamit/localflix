const fs = require('fs');
const path = require('path');

async function main() {
  console.log('=== Performance Scale Test: Generating 10,000 Video Media Hierarchy ===');

  const testRootDir = path.join(__dirname, '../temp_benchmark_10k_media');
  if (fs.existsSync(testRootDir)) {
    fs.rmSync(testRootDir, { recursive: true, force: true });
  }
  fs.mkdirSync(testRootDir, { recursive: true });

  const totalFolders = 200;
  const filesPerFolder = 50;
  let totalFilesCreated = 0;

  const startTime = Date.now();

  for (let f = 1; f <= totalFolders; f++) {
    const folderPath = path.join(testRootDir, `folder_${String(f).padStart(3, '0')}`);
    fs.mkdirSync(folderPath, { recursive: true });

    for (let i = 1; i <= filesPerFolder; i++) {
      const filePath = path.join(folderPath, `scale_video_${String(i).padStart(3, '0')}.mp4`);
      fs.writeFileSync(filePath, Buffer.alloc(100));
      totalFilesCreated++;
    }
  }

  const duration = Date.now() - startTime;
  console.log(`✓ Generated ${totalFilesCreated} video files across ${totalFolders} folders in ${duration}ms.`);
  console.log(`Directory path: ${testRootDir}`);
}

main().catch(console.error);
