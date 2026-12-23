import fs from 'node:fs';
import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import sitemap from '@astrojs/sitemap';
import { cloudflarePagesApiBridgePlugin } from './scripts/local-pages-api-middleware.mjs';

const indexableLocales = JSON.parse(
  fs.readFileSync(new URL('./src/data/guides/indexable-locales.json', import.meta.url), 'utf8')
);
const allowedLocalizedPaths = new Set([
  ...(indexableLocales.hubs || []).map((lang) => `/${lang}/travel-guide/`),
  ...Object.entries(indexableLocales.guides || {}).flatMap(([lang, slugs]) =>
    slugs.map((slug) => `/${lang}/travel-guide/${slug}/`)
  ),
]);

// https://astro.build/config
export default defineConfig({
  site: 'https://lankawayfinder.tours',
  trailingSlash: 'always',
  i18n: {
    defaultLocale: 'en',
    locales: ['en', 'de', 'fr', 'ru', 'it', 'es'],
    routing: 'manual',
  },
  build: {
    format: 'directory',
  },
  integrations: [
    sitemap({
      lastmod: new Date(),
      filter: (page) => {
        if (page.includes('/404') || page.includes('/booking-confirmation')) {
          return false;
        }
        const pathname = new URL(page).pathname;
        if (/^\/(de|fr|ru|it|es)(\/|$)/.test(pathname)) {
          return allowedLocalizedPaths.has(pathname);
        }
        return true;
      },
    }),
  ],
  vite: {
    plugins: [tailwindcss(), cloudflarePagesApiBridgePlugin(process.cwd())],
    build: {
      assetsInlineLimit: 0,
    },
  },
});
