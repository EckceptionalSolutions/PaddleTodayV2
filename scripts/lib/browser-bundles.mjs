import { readFile, readdir } from 'node:fs/promises';
import { join, basename } from 'node:path';
import { gzipSync } from 'node:zlib';

export async function measureBrowserBundles(root) {
  const chunks = new Map(await Promise.all((await readdir(join(root, '_astro'))).filter(name => name.endsWith('.js')).map(async name => {
    const body = await readFile(join(root, '_astro', name));
    return [name, { bytes: body.length, gzipBytes: gzipSync(body).length, text: body.toString() }];
  })));
  function dependencies(name, selected = new Set()) {
    if (!chunks.has(name)) throw new Error('Missing Astro script ' + name);
    if (selected.has(name)) return selected;
    selected.add(name);
    for (const match of chunks.get(name).text.matchAll(/(?:from|import(?:\s*\()?)\s*(["'])((?:\.{1,2}\/|\/_astro\/)[^"'?#]+\.js)(?:[?#][^"']*)?\1/g)) dependencies(basename(match[2]), selected);
    return selected;
  }
  const pages = {};
  for (const page of ['index.html', 'weekend/index.html']) {
    const html = await readFile(join(root, page), 'utf8');
    const selected = new Set();
    for (const match of html.matchAll(/<script\b[^>]*\ssrc\s*=\s*(["'])\/_astro\/([^"'?#]+\.js)(?:[?#][^"']*)?\1/gi)) dependencies(match[2], selected);
    if (!selected.size) throw new Error('No Astro scripts measured for ' + page);
    pages[page] = { files: [...selected].sort(), bytes: [...selected].reduce((n, name) => n + chunks.get(name).bytes, 0),
      gzipBytes: [...selected].reduce((n, name) => n + chunks.get(name).gzipBytes, 0) };
  }
  return { date: new Date().toISOString().slice(0, 10), root, description: 'Astro scripts and their literal ESM imports from built page script tags. Gzip level six per file. Inline scripts and third-party requests excluded.',
    galleryChunks: [...chunks].filter(([name]) => name.startsWith('route-gallery.')).map(([name, value]) => ({ name, bytes: value.bytes, gzipBytes: value.gzipBytes })), pages };
}
