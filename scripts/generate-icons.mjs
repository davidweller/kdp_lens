import { writeFileSync, mkdirSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const dir = join(__dirname, '../src/assets/icons');
mkdirSync(dir, { recursive: true });

// Minimal valid 1x1 green PNG
const pngBase64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const buf = Buffer.from(pngBase64, 'base64');

for (const size of [16, 48, 128]) {
  writeFileSync(join(dir, `icon${size}.png`), buf);
  console.log(`Wrote icon${size}.png`);
}
