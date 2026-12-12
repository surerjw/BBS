import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';

// https://vitejs.dev/config/
export default defineConfig({
  // GitHub Pages serves the game under /BBS/, but Vercel serves the build at the
  // site root. Fixing base to '/BBS/' makes every asset 404 on the Vercel Preview
  // and leaves a white screen, so use the root base on Vercel only.
  base: process.env.VERCEL ? '/' : '/BBS/',
  plugins: [react()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  optimizeDeps: {
    exclude: ['lucide-react'],
  },
});
