import { mkdir } from 'fs/promises';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import sharp from 'sharp';

const __dirname = dirname(fileURLToPath(import.meta.url));
const source = join(__dirname, '../icon.png');
const dir = join(__dirname, '../src/assets/icons');
const sizes = [16, 48, 128];

await mkdir(dir, { recursive: true });

for (const size of sizes) {
  await sharp(source)
    .resize(size, size, { fit: 'cover', position: 'center' })
    .png()
    .toFile(join(dir, `icon${size}.png`));
  console.log(`Wrote icon${size}.png`);
}
