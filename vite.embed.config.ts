import { defineConfig } from 'vite';

/** The table as a part of its own, for the lab: npx vite build --config vite.embed.config.ts */
export default defineConfig({
  publicDir: false,
  build: { target: 'es2022', outDir: 'dist-embed', emptyOutDir: true, lib: { entry: 'src/embed/table.ts', formats: ['es'], fileName: () => 'neural-table.js' } },
});
