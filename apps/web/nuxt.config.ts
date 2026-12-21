// https://nuxt.com/docs/api/configuration/nuxt-config
//
// The web app is rendered in the browser only (ssr: false) and built to static files. Everything
// it shows needs a session, so there is nothing for a server to render, and an installable app
// that opens without a connection needs a shell that works on its own. The same build can later be
// wrapped for the phone.
//
// The browser talks to one origin. In development that is this dev server, which passes /api on
// to the API; in production the API serves these files itself.

import { fileURLToPath } from 'node:url'
import { version } from './package.json'

const API_TARGET = process.env.BASELINE_API_URL || 'http://127.0.0.1:8787'

export default defineNuxtConfig({
  modules: [
    '@nuxt/eslint',
    '@nuxt/ui',
    '@pinia/nuxt',
    '@pinia/colada-nuxt',
    '@vueuse/nuxt',
    '@nuxtjs/i18n',
    '@vite-pwa/nuxt'
  ],

  ssr: false,

  devtools: {
    enabled: true
  },

  app: {
    head: {
      title: 'Baseline',
      htmlAttrs: { lang: 'pl' },
      meta: [
        // viewport-fit=cover lets the layout use the whole screen of a phone; the safe areas are
        // handled in CSS. No user-scalable=no: zooming must keep working.
        { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
        { name: 'theme-color', content: '#0f766e', media: '(prefers-color-scheme: light)' },
        { name: 'theme-color', content: '#09090b', media: '(prefers-color-scheme: dark)' },
        { name: 'apple-mobile-web-app-capable', content: 'yes' },
        { name: 'apple-mobile-web-app-status-bar-style', content: 'black-translucent' },
        { name: 'apple-mobile-web-app-title', content: 'Baseline' },
        // A private app: nothing in it is for search engines.
        { name: 'robots', content: 'noindex, nofollow' }
      ],
      link: [
        { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
        { rel: 'apple-touch-icon', href: '/pwa/apple-touch-icon.png' }
      ]
    }
  },

  css: ['~/assets/css/main.css'],

  ui: {
    eslint: {
      rules: {
        'no-unknown-classes': 'error',
        'no-conflicting-classes': 'error'
      }
    }
  },

  runtimeConfig: {
    public: {
      version
    }
  },

  // Reachable from a phone or another computer in the same network, at this computer's address
  // there. The API accepts that address as the app's own only outside production (src/http/origins.ts).
  devServer: {
    host: '0.0.0.0'
  },

  compatibilityDate: '2026-06-30',

  nitro: {
    // Decoders pdf.js asks for by name when a leaflet has pictures of a rarer kind (utils/leaflet-pages.ts).
    publicAssets: [{ dir: fileURLToPath(new URL('./node_modules/pdfjs-dist/wasm', import.meta.url)), baseURL: '/pdfjs' }],
    devProxy: {
      // The Host header is kept, so the API sees the request as coming to the public address.
      '/api': { target: `${API_TARGET}/api`, changeOrigin: false }
    }
  },

  eslint: {
    config: {
      stylistic: {
        commaDangle: 'never',
        braceStyle: '1tbs'
      }
    }
  },

  i18n: {
    // One address for every language: the language is a setting of the person, not part of the URL.
    strategy: 'no_prefix',
    defaultLocale: 'pl',
    locales: [
      { code: 'pl', name: 'Polski', language: 'pl-PL', file: 'pl.json' }
    ],
    vueI18n: './i18n.config.ts',
    detectBrowserLanguage: false
  },

  // Every icon is part of the build. By default a client-rendered app asks a public icon service
  // for each icon the first time it is shown: a third party that learns when the app is opened,
  // and that is not there without a connection.
  icon: {
    provider: 'none',
    fallbackToApi: false,
    serverBundle: false,
    clientBundle: {
      // Names are found by reading the sources, so they must be written out in full
      // ('i-lucide-check'), never put together at run time. tests/unit/icons.test.ts checks that.
      scan: {
        globInclude: ['app/**/*.{vue,ts}']
      }
    }
  },

  pwa: {
    // A new version waits until the person agrees to reload. Swapping the files under a workout
    // that is being logged could lose what is on the screen.
    registerType: 'prompt',
    manifest: {
      id: '/',
      name: 'Baseline',
      short_name: 'Baseline',
      description: 'Nawyki, trening, żywienie, dziennik i plan dnia w jednym miejscu.',
      lang: 'pl',
      dir: 'ltr',
      start_url: '/',
      scope: '/',
      display: 'standalone',
      orientation: 'portrait',
      background_color: '#09090b',
      theme_color: '#0f766e',
      categories: ['health', 'fitness', 'lifestyle', 'productivity'],
      icons: [
        { src: '/pwa/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: '/pwa/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
        { src: '/pwa/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
      ]
    },
    generateSW: {
      // The shell: enough to open the app without a connection.
      globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}', 'muscles/*.webp'],
      // Reading a leaflet needs a connection anyway. pdf.js itself is .mjs, so it is not here either.
      globIgnores: ['pdfjs/**'],
      cleanupOutdatedCaches: true,
      navigateFallback: '/',
      // Never answer an API or auth request with the app shell.
      navigateFallbackDenylist: [/^\/api\//],
      runtimeCaching: [
        // Health data is never kept in the browser's HTTP cache storage. What must be available
        // offline is stored deliberately, in the app's own database.
        { urlPattern: /^\/api\//, handler: 'NetworkOnly' },
        // Drawings of exercises: kept once seen, for a gym without a signal. Not part of the shell,
        // because few people need all of them.
        {
          urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith('/exercises/'),
          handler: 'StaleWhileRevalidate',
          options: { cacheName: 'exercise-drawings', expiration: { maxEntries: 300 }, cacheableResponse: { statuses: [200] } }
        }
      ]
    },
    client: {
      installPrompt: true
    },
    devOptions: {
      enabled: false
    }
  }
})
