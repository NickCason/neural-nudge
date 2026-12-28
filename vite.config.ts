import { svelte } from '@sveltejs/vite-plugin-svelte';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

// Relative base so the same build works at user.github.io/<repo>/ and on a custom domain.
export default defineConfig({
  base: './',
  build: { target: 'es2022' },
  plugins: [
    svelte(),
    // A private preview must not leave a service worker behind: PREVIEW=1 builds without one.
    ...(process.env.PREVIEW
      ? []
      : [
          VitePWA({
            registerType: 'autoUpdate',
            includeAssets: ['icon.svg'],
            workbox: { globPatterns: ['**/*.{js,css,html,svg,png,webp,woff2,txt}'], globIgnores: ['**/og.*', '**/*512*', '**/*vietnamese*'], maximumFileSizeToCacheInBytes: 4e6, navigateFallback: 'index.html', cleanupOutdatedCaches: true },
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
