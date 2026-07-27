import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// User GitHub Pages site (hideonhouse.github.io) serves from the repo root.
// Source lives in app/. Vite builds into app/dist (a clean, gitignored dir);
// the deploy script then syncs dist/index.html + dist/assets/ to the repo
// root. Building into a scratch dir keeps stale hashed assets from piling up.
export default defineConfig({
  root: 'app',
  base: '/',
  plugins: [react()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    assetsDir: 'assets',
  },
})
