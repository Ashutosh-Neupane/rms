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
      // SW is injected into the built output; Frappe serves it from /assets/ury/pos/
      // The scope must match the basename the app runs under.
      scope: '/pos/',
      base: '/assets/ury/pos/',
      manifest: {
        name: 'Trevo POS',
        short_name: 'Trevo POS',
        description: 'Restaurant point of sale — tables, KOT, billing.',
        start_url: '/pos/',
        scope: '/pos/',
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
        // Cache the app shell and static assets; never cache Frappe API calls.
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        navigateFallback: null,
        runtimeCaching: [
          {
            // Frappe API — network first, fall back to cache for GET reads.
            urlPattern: /^\/api\//,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'ury-api-cache',
              networkTimeoutSeconds: 10,
              expiration: { maxEntries: 50, maxAgeSeconds: 300 },
            },
          },
          {
            // Google Fonts — cache first after first load.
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
    outDir: "../ury/public/pos",
    emptyOutDir: true,
  },
})
