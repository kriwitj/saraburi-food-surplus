import sharp from 'sharp';
import { fileURLToPath } from 'node:url';

// Render the code-native brand mark; keep maskable artwork within the safe zone.
const source = new URL('../public/icons/app.svg', import.meta.url);
for (const [name, size] of [['app-192.png', 192], ['app-512.png', 512], ['apple-touch-icon.png', 180]]) {
  await sharp(fileURLToPath(source)).resize(size, size).png().toFile(fileURLToPath(new URL(`../public/icons/${name}`, import.meta.url)));
}
