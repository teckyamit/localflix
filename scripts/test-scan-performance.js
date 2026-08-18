const fs = require('fs');
const path = require('path');

async function main() {
  console.log('=== Performance Benchmark: Generating 5,000 Dummy Video Files Structure ===');

  const testRootDir = path.join(__dirname, '../temp_benchmark_media');
  if (fs.existsSync(testRootDir)) {
    fs.rmSync(testRootDir, { recursive: true, force: true });
  }
  fs.mkdirSync(testRootDir, { recursive: true });

  const totalFolders = 100;
  const filesPerFolder = 50;
  let totalFilesCreated = 0;

  const startTime = Date.now();

  for (let f = 1; f <= totalFolders; f++) {
    const folderPath = path.join(testRootDir, `folder_${String(f).padStart(3, '0')}`);
    fs.mkdirSync(folderPath, { recursive: true });

    for (let i = 1; i <= filesPerFolder; i++) {
      const filePath = path.join(folderPath, `test_video_${String(i).padStart(3, '0')}.mp4`);
      // Write tiny dummy 100-byte content
      fs.writeFileSync(filePath, Buffer.alloc(100));
      totalFilesCreated++;
    }
  }

  const duration = Date.now() - startTime;
  console.log(`✓ Successfully generated ${totalFilesCreated} test files across ${totalFolders} folders in ${duration}ms.`);
  console.log(`Directory location: ${testRootDir}`);
}

main().catch(console.error);
