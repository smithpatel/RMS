import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  envDir: '../../../',
  plugins: [
    react(),
    VitePWA({ registerType: 'autoUpdate', includeAssets: ['favicon.svg'], manifest: { name: 'HireFlow', short_name: 'HireFlow', theme_color: '#102a43', background_color: '#f4f7f9', display: 'standalone', icons: [] } }),
  ],
  server: { port: 5173 },
});
