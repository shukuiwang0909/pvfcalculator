// @ts-check
import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import sitemap from '@astrojs/sitemap';

// Production gate, resolved at build time. Preview builds keep the fallback, so
// analytics tags are only injected when NEXT_PUBLIC_BUILD_ENV=production.
const buildEnv = process.env.NEXT_PUBLIC_BUILD_ENV ?? 'development';

export default defineConfig({
  site: 'https://pvfcalculator.com',
  integrations: [
    sitemap({
      filter: (page) => !page.includes('/thanks/'),
    }),
  ],
  vite: {
    define: {
      'import.meta.env.NEXT_PUBLIC_BUILD_ENV': JSON.stringify(buildEnv),
      __SITE_BUILD_ENV__: JSON.stringify(buildEnv),
    },
    plugins: [tailwindcss()],
  },
});
