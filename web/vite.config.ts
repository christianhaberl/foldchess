import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import pkg from './package.json' with { type: 'json' };

// Relative base: the same build runs under any URL path and inside the Android shell.
export default defineConfig({
  base: './',
  define: { __VERSION__: JSON.stringify(pkg.version) },
  worker: { format: 'es' },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false,
      manifestFilename: 'manifest.json',
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png,woff2,wasm}'], cleanupOutdatedCaches: true },
      manifest: {
        name: 'Foldchess', short_name: 'Foldchess', description: 'Chess for foldables: play, train, review.',
        version: pkg.version, start_url: './', scope: './', display: 'standalone', orientation: 'any',
        background_color: '#d9dfe3', theme_color: '#d9dfe3',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      } as never,
    }),
  ],
});
