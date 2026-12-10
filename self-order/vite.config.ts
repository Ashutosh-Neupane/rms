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
      scope: '/order/',
      base: '/assets/trevo/order/',
      // Include the offline fallback page in the precache manifest.
      includeAssets: ['offline.html'],
      manifest: {
        name: 'Trevo Order',
        short_name: 'Order',
        description: 'Scan to browse the menu and place your order.',
        start_url: '/order/',
        scope: '/order/',
        // fullscreen removes all browser chrome — ideal for kiosk tablets.
        display: 'fullscreen',
        orientation: 'any',
        background_color: '#ffffff',
        theme_color: '#059669',
        categories: ['food'],
        icons: [
          {
            src: '/assets/trevo/brand/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        // Kiosk tablets must show something when the network drops briefly.
        navigateFallback: '/assets/trevo/order/offline.html',
        navigateFallbackDenylist: [/^\/api\//, /^\/assets\/trevo\/(?!order)/],
        runtimeCaching: [
          {
            // Menu items and images — cache first so the menu loads instantly.
            urlPattern: /^\/api\/method\/trevo\.trevo\.api\.self_ordering\./,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'trevo-menu-cache',
              expiration: { maxEntries: 100, maxAgeSeconds: 60 * 5 },
            },
          },
          {
            // Item images served from Frappe files.
            urlPattern: /^\/files\//,
            handler: 'CacheFirst',
            options: {
              cacheName: 'trevo-images',
              expiration: { maxEntries: 200, maxAgeSeconds: 60 * 60 * 24 },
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
    outDir: "../trevo/public/order",
    emptyOutDir: true,
  },
})
