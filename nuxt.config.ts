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

  modules: ['@pinia/nuxt'],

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
