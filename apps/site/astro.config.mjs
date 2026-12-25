import { defineConfig } from 'astro/config';
// Brings the car pictures over from the apps, however the site is started.
import './scripts/copy-pictures.mjs';

export default defineConfig({
  output: 'static',
  build: { inlineStylesheets: 'auto' },
  // Every script stays an external file so the CSP can use script-src 'self' (no unsafe-inline). See tests/build.test.mjs.
  vite: { build: { assetsInlineLimit: 0 } },
});
