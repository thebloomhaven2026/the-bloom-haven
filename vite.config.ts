import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// GitHub Pages serves this project under /the-bloom-haven/.
// Keep the root path for local development.
export default defineConfig({
  base: process.env.GITHUB_ACTIONS ? '/the-bloom-haven/' : '/',
  plugins: [react()],
});
