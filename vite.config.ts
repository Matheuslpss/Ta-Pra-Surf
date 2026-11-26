import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    // the three.js chunk is ~540 kB, but it's lazy loaded (only when a board is opened)
    chunkSizeWarningLimit: 600,
  },
});
