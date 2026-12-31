import { svelte } from '@sveltejs/vite-plugin-svelte';
import type { Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

/** The styles stand in the page itself. Whoever opened it for the first time looked at a white sheet until a second file had come; now the black ground is there with the first bytes. */
const stylesInside = (): Plugin => ({
  name: 'styles-inside',
  apply: 'build',
  transformIndexHtml: {
    order: 'post',
    handler: (html, { bundle = {} }) =>
      html.replace(/<link rel="stylesheet"[^>]*href="\.\/(assets\/[^"]+\.css)"[^>]*>/g, (link, file: string) => {
        const sheet = bundle[file];
        if (sheet?.type !== 'asset') return link;
        delete bundle[file];
        return `<style>${String(sheet.source).trim().replaceAll('url(./', 'url(./assets/')}</style>`;
      }),
  },
});

// Relative base so the same build works at user.github.io/<repo>/ and on a custom domain.
export default defineConfig({
  base: './',
  build: { target: 'es2022' },
  plugins: [
    svelte(),
    stylesInside(),
    // A private preview must not leave a service worker behind: PREVIEW=1 builds without one.
    ...(process.env.PREVIEW
      ? []
      : [
          VitePWA({
            registerType: 'autoUpdate',
            injectRegister: 'inline', // as a file of its own it stood in the head, and nothing was painted before it had come
            includeAssets: ['icon.svg'],
            // skipWaiting, clientsClaim: a new version takes over at once. The plugin sees to these two by itself only as long as it also chooses how the worker is registered.
            workbox: { skipWaiting: true, clientsClaim: true, globPatterns: ['**/*.{js,css,html,svg,png,webp,woff2,txt}'], globIgnores: ['**/og.*', '**/*512*', '**/*vietnamese*'], maximumFileSizeToCacheInBytes: 4e6, navigateFallback: 'index.html', cleanupOutdatedCaches: true },
            manifest: {
              name: 'NeuralNudge',
              lang: 'en',
              short_name: 'NeuralNudge',
              description: 'What AI is, to touch: one dial that multiplies, then more of them, until they read your handwriting.',
              display: 'standalone',
              start_url: '.',
              scope: '.',
              background_color: '#040405',
              theme_color: '#040405',
              icons: [
                { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
                { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
                { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
              ],
            },
          }),
        ]),
  ],
  test: { include: ['src/**/*.test.ts'] },
});
