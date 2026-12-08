import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const previewMode = process.env.BASE44_PREVIEW_MODE === '1';
const sandboxDomain = process.env.BASE44_SANDBOX_HOST_DOMAIN;

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 3000,
    strictPort: true,
    allowedHosts: previewMode && sandboxDomain ? [`.${sandboxDomain}`] : undefined,
    proxy: {
      '/api': {
        target: process.env.API_URL ?? 'http://api:8000',
        changeOrigin: true,
      },
    },
  },
});
