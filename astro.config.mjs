import { fileURLToPath } from 'node:url';
import { buildGalleryVariants } from './scripts/build-gallery-variants.mjs';
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { isIndexableRoutePage } from './src/data/route-page-consolidations.ts';

const fallbackLocalSite = 'http://localhost:4321';
const productionSite = 'https://paddletoday.com';
const isProduction = process.env.NODE_ENV === 'production';
const site = process.env.SITE_URL || process.env.PUBLIC_SITE_URL || (isProduction ? productionSite : fallbackLocalSite);
const apiOrigin = process.env.CANOE_API_ORIGIN || 'http://127.0.0.1:4322';

if (isProduction && !process.env.SITE_URL && !process.env.PUBLIC_SITE_URL) {
  console.warn(
    `SITE_URL or PUBLIC_SITE_URL is not set; production canonicals and sitemap URLs will use ${productionSite}.`
  );
}

export default defineConfig({
  site,
  integrations: [
    {
      name: 'mobile-gallery-sizes',
      hooks: { 'astro:build:done': ({ dir }) => buildGalleryVariants(fileURLToPath(new URL('./public/', import.meta.url)), fileURLToPath(dir)) },
    },
    sitemap({
      filter: (page) => {
        const pathname = new URL(page).pathname.replace(/\/$/, '') || '/';
        const tripSlug = pathname.match(/^\/rivers\/([^/]+)$/)?.[1];
        if (tripSlug && !isIndexableRoutePage(tripSlug)) return false;
        return !['/404', '/404.html', '/admin', '/alerts/unsubscribe', '/favorites', '/request-river', '/trips', '/share', '/account', '/embed']
          .some((excluded) => pathname === excluded || pathname.startsWith(`${excluded}/`));
      },
    }),
  ],
  vite: {
    server: {
      proxy: {
        '/api': apiOrigin,
      },
    },
  },
});
