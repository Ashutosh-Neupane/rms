import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { fileURLToPath } from 'url'
import { dirname, resolve } from 'path'

// Runs inside the service worker, where `caches` exists; it is not part of this file's Node types.
declare const caches: { match(url: string, options?: { ignoreSearch?: boolean }): Promise<Response | undefined> }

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
        // No navigateFallback: workbox would answer EVERY page open under /order/ with that file
        // (even online), which showed "Menu unavailable" for /order/menu. Pages come from the
        // network; the offline page is shown only when the network really fails (below).
        navigateFallback: undefined,
        runtimeCaching: [
          {
            urlPattern: ({ request }: { request: Request }) => request.mode === 'navigate',
            handler: 'NetworkOnly',
            options: {
              plugins: [
                {
                  // Network failed: show the cached offline page (it is cached with a revision suffix).
                  handlerDidError: async () => caches.match('/assets/trevo/order/offline.html', { ignoreSearch: true }),
                },
              ],
            },
          },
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
