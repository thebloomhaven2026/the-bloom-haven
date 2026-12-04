import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: process.env.GITHUB_ACTIONS ? '/the-bloom-haven/' : '/',
  plugins: [react()],
  build: {
    rollupOptions: {
      input: ['index.html', 'sales.html']
    }
  }
});

