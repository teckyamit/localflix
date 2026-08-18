const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

async function convertPngToIco() {
  const pngPath = path.join(__dirname, '../build/icon.png');
  const icoPath = path.join(__dirname, '../build/icon.ico');

  const sizes = [16, 32, 48, 64, 128, 256];
  const pngBuffers = [];

  for (const size of sizes) {
    const buffer = await sharp(pngPath)
      .resize(size, size)
      .png()
      .toBuffer();
    pngBuffers.push({ size, buffer });
  }

  // Calculate ICO header and directory size
  const headerSize = 6;
  const directorySize = 16 * pngBuffers.length;
  
  const fileBuffer = Buffer.alloc(headerSize + directorySize);
  
  // ICO Header
  fileBuffer.writeUInt16LE(0, 0);     // Reserved
  fileBuffer.writeUInt16LE(1, 2);     // Type (1 = Icon)
  fileBuffer.writeUInt16LE(pngBuffers.length, 4); // Number of images

  let currentOffset = headerSize + directorySize;

  for (let i = 0; i < pngBuffers.length; i++) {
    const { size, buffer } = pngBuffers[i];
    const dirOffset = headerSize + (i * 16);

    // Width and Height (0 means 256)
    fileBuffer.writeUInt8(size === 256 ? 0 : size, dirOffset + 0);
    fileBuffer.writeUInt8(size === 256 ? 0 : size, dirOffset + 1);
    fileBuffer.writeUInt8(0, dirOffset + 2); // Color palette size
    fileBuffer.writeUInt8(0, dirOffset + 3); // Reserved
    fileBuffer.writeUInt16LE(1, dirOffset + 4); // Color planes
    fileBuffer.writeUInt16LE(32, dirOffset + 6); // Bits per pixel
    fileBuffer.writeUInt32LE(buffer.length, dirOffset + 8); // Image size in bytes
    fileBuffer.writeUInt32LE(currentOffset, dirOffset + 12); // Image data offset

    currentOffset += buffer.length;
  }

  // Concatenate everything
  const finalBuffer = Buffer.concat([
    fileBuffer,
    ...pngBuffers.map(x => x.buffer)
  ]);

  fs.writeFileSync(icoPath, finalBuffer);
  console.info('[ICO] Created multi-resolution icon.ico at:', icoPath);
}

convertPngToIco().catch(err => {
  console.error('[ICO] Error generating icon.ico:', err);
  process.exit(1);
});
