// @ts-check
import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import sitemap from '@astrojs/sitemap';

// Production gate, resolved at build time. The build pipeline does not set
// NEXT_PUBLIC_BUILD_ENV, so default to production; preview/dev builds can
// opt out by setting NEXT_PUBLIC_BUILD_ENV=development explicitly.
const buildEnv = process.env.NEXT_PUBLIC_BUILD_ENV ?? 'production';

// Fixed content-modification dates (not build time) for pages whose lastmod must
// reflect when the page content actually changed.
/** @type {Record<string, string>} */
const PINNED_LASTMOD = {
  'https://pvfcalculator.com/flange-shipping-weight-calculator/': '2026-12-16',
  'https://pvfcalculator.com/blind-flange-weight-calculator/': '2026-12-27',
  'https://pvfcalculator.com/bolt-circle-calculator/': '2026-12-31',
  'https://pvfcalculator.com/pipe-wall-thickness-calculator/': '2027-01-02',
};

/**
 * @param {{ url: string }} item
 * @returns {{ url: string }}
 */
function pinLastmod(item) {
  const key = item.url.endsWith('/') ? item.url : `${item.url}/`;
  const pinned = PINNED_LASTMOD[key];
  return pinned ? { ...item, lastmod: pinned } : item;
}

export default defineConfig({
  site: 'https://pvfcalculator.com',
  integrations: [
    sitemap({
      filter: (page) => !page.includes('/thanks/'),
      serialize: pinLastmod,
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
