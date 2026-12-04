import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { fileURLToPath } from 'url'
import { dirname, resolve } from 'path'

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      scope: '/ury/',
      base: '/assets/ury/ury/',
      manifest: {
        name: 'Trevo Restaurant',
        short_name: 'Trevo',
        description: 'Restaurant management — reports, menu, tables, staff.',
        start_url: '/ury/',
        scope: '/ury/',
        display: 'standalone',
        orientation: 'any',
        background_color: '#ffffff',
        theme_color: '#059669',
        categories: ['business', 'food'],
        icons: [
          { src: '/assets/ury/trevo/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/assets/ury/trevo/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/assets/ury/trevo/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        navigateFallback: null,
        runtimeCaching: [
          {
            urlPattern: /^\/api\//,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'ury-api-cache',
              networkTimeoutSeconds: 10,
              expiration: { maxEntries: 50, maxAgeSeconds: 300 },
            },
          },
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\//,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts',
              expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 },
            },
          },
        ],
      },
    }),
  ],
  resolve: {
    alias: {
      "@": resolve(__dirname, "./src"),
    },
    dedupe: ['react', 'react-dom'],
  },
  server: {
    fs: {
      allow: ['..'],
    },
  },
  build: {
    outDir: "../ury/public/ury",
    emptyOutDir: true,
  },
})
