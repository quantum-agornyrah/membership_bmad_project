export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: false },

  // App source lives in app/ (pages, components, plugins, stores, assets).
  // In Nuxt 3 the app/ layout is opt-in (it is automatic in Nuxt 4), so both
  // are pinned explicitly; server/ stays at the project root. Static assets
  // live in app/public/ — this Nuxt version mounts only <srcDir>/public
  // (root-level public/ would 404, and the publicDir option is unsupported).
  srcDir: 'app',
  serverDir: 'server',

  modules: ['@pinia/nuxt', '@vite-pwa/nuxt'],

  css: ['~/assets/main.css'],

  // E04 story 4.4 (REQ-12) — the PDF export embeds the roundel, and public/
  // files are not reliably present on a serverless FS, so the PNG rides along
  // inside the server bundle via Nitro server assets. The dir is relative to
  // server/ (Nitro's srcDir), i.e. app/public/ where the logo lives.
  // Nuxt 3.21 types the nitro block with a fallback shape that omits
  // `serverAssets`, which Nitro itself fully supports (verified: the export's
  // logo load works in dev and after `nuxt build`). If the fallback type ever
  // grows the key, the directive below will flag it — drop it then.
  nitro: {
    // @ts-expect-error serverAssets is absent from Nuxt's fallback nitro type
    serverAssets: [{ baseName: 'branding', dir: '../app/public' }]
  },

  // PWA (owner, Dec 2026): installable app shell — manifest + service worker
  // generated at build time by @vite-pwa/nuxt. Deliberate privacy posture:
  // the service worker precaches ONLY the static shell (JS/CSS/fonts/icons);
  // there is no runtime caching, so no page and no /api response is ever
  // stored on a device — member data lives in Postgres only, never in the
  // phone. autoUpdate = each deploy replaces stale caches silently.

  pwa: {
    registerType: 'autoUpdate',
    // SSR + login-gated: there is no static '/' to serve offline, and cached
    // pages would break the privacy posture — so the key must EXIST (the
    // module defaults it to '/' only when absent, which crashes sw.js with
    // "non-precached-url"; diagnosed here 2026-12-18).
    generateSW: {
      navigateFallback: undefined
    },
    manifest: {
      name: 'CYO Membership',
      short_name: 'CYO',
      description: 'Membership register — St. John the Baptist Parish CYO, Akweley, Kasoa.',
      lang: 'en',
      theme_color: '#006830',
      background_color: '#f6f8f6',
      display: 'standalone',
      start_url: '/',
      icons: [
        { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
        { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
        { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
        { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
      ]
    }
  },

  app: {
    head: {
      title: 'CYO Membership',
      htmlAttrs: { lang: 'en' },
      meta: [
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' }
      ],
      // E04 story 4.1 (REQ-03) — the roundel doubles as the tab favicon.
      link: [{ rel: 'icon', type: 'image/png', href: '/cyo-logo.png' }]
    }
  }
})
