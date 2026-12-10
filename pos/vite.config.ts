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
      // SW is injected into the built output; Frappe serves it from /assets/trevo/pos/
      // The scope must match the basename the app runs under.
      scope: '/pos/',
      base: '/assets/trevo/pos/',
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
          { src: '/assets/trevo/brand/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/assets/trevo/brand/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/assets/trevo/brand/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Cache the app shell and static assets so the app opens with no connection.
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        // No fixed fallback page: the page file is a template the server fills in. The real page is kept below.
        navigateFallback: null,
        runtimeCaching: [
          {
            // The page the server last gave for /pos/... or /kitchen/..., reused for every page of that app
            // when there is no connection (the app itself then draws the screen from its saved data).
            urlPattern: ({ request, url }: { request: Request; url: URL }) =>
              request.mode === 'navigate' && (url.pathname.startsWith('/pos/') || url.pathname.startsWith('/kitchen/')),
            handler: 'NetworkFirst',
            options: {
              cacheName: 'trevo-pages',
              networkTimeoutSeconds: 4,
              plugins: [
                {
                  cacheKeyWillBeUsed: async ({ request }: { request: Request }) => {
                    const u = new URL(request.url);
                    return new URL('/' + u.pathname.split('/')[1] + '/', u.origin).href;
                  },
                },
              ],
            },
          },
          {
            // Frappe API reads: network first; with no connection (or a very slow one) the last
            // answer is used, so menu, tables and profile are there offline. Cleared on logout.
            urlPattern: ({ url, request }: { url: URL; request: Request }) =>
              request.method === 'GET' && url.pathname.startsWith('/api/'),
            handler: 'NetworkFirst',
            options: {
              cacheName: 'trevo-api-cache',
              networkTimeoutSeconds: 5,
              cacheableResponse: { statuses: [200] },
              expiration: { maxEntries: 300, maxAgeSeconds: 60 * 60 * 24 * 7 },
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
    outDir: "../trevo/public/pos",
    emptyOutDir: true,
  },
})
