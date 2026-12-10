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
      scope: '/trevo/',
      base: '/assets/trevo/trevo/',
      manifest: {
        name: 'Trevo Restaurant',
        short_name: 'Trevo',
        description: 'Restaurant management — reports, menu, tables, staff.',
        start_url: '/trevo/',
        scope: '/trevo/',
        display: 'standalone',
        orientation: 'any',
        background_color: '#ffffff',
        theme_color: '#059669',
        categories: ['business', 'food'],
        icons: [
          { src: '/assets/trevo/brand/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/assets/trevo/brand/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/assets/trevo/brand/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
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
              cacheName: 'trevo-api-cache',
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
    outDir: "../trevo/public/trevo",
    emptyOutDir: true,
  },
})
