import { mkdir, readdir, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

export async function buildGalleryVariants(source, output) {
  const gallery = path.join(source, 'gallery');
  const sizes = { card: 640, hero: 1280 };
  const sources = [];
  async function collect(relative) {
    for (const entry of await readdir(path.join(gallery, relative), { withFileTypes: true })) {
      const file = path.join(relative, entry.name);
      if (entry.isDirectory()) {
        if (file !== 'fallbacks' && file !== 'variants') await collect(file);
      } else if (/\.(jpe?g|png|webp)$/i.test(file)) sources.push(file);
    }
  }
  await collect('');
  async function worker() {
    let file;
    while ((file = sources.pop()) !== undefined) {
      const original = path.join(gallery, file);
      const { size: originalBytes } = await stat(original);
      for (const [name, pixels] of Object.entries(sizes)) {
        const variant = await sharp(original).rotate().resize({
          width: pixels, height: pixels, fit: 'inside', withoutEnlargement: true,
        }).webp({ quality: 82 }).toBuffer();
        if (variant.length >= originalBytes) continue;
        const dest = path.join(output, 'gallery', 'variants', name, file + '.webp');
        await mkdir(path.dirname(dest), { recursive: true });
        await writeFile(dest, variant);
      }
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker));
}
