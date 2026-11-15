import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import sitemap from '@astrojs/sitemap';
import { cloudflarePagesApiBridgePlugin } from './scripts/local-pages-api-middleware.mjs';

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
      i18n: {
        defaultLocale: 'en',
        locales: {
          en: 'en',
          de: 'de',
          fr: 'fr',
          ru: 'ru',
          it: 'it',
          es: 'es',
        },
      },
      lastmod: new Date(),
      filter: (page) => !page.includes('/404') && !page.includes('/booking-confirmation'),
    }),
  ],
  vite: {
    plugins: [tailwindcss(), cloudflarePagesApiBridgePlugin(process.cwd())],
    build: {
      assetsInlineLimit: 0,
    },
  },
});
