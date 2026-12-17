// https://nuxt.com/docs/api/configuration/nuxt-config
const isTunnelMode = process.env.NUXT_TUNNEL === "true";

const extraAllowedHosts = (process.env.NUXT_ALLOWED_HOSTS ?? "")
  .split(",")
  .map((host) => host.trim())
  .filter((host) => host.length > 0);

// Whitelist domain tunnel berawalan titik (diizinkan Vite & Nuxt CLI) untuk mencegah DNS rebinding
const allowedTunnelHosts = [
  ".trycloudflare.com",
  ".ngrok-free.app",
  ".ngrok-free.dev",
  ".ngrok.io",
  ...extraAllowedHosts,
];

export default defineNuxtConfig({
  ssr: false,
  modules: ["@nuxtjs/tailwindcss", "@nuxt/icon/module"],
  tailwindcss: {
    config: {
      darkMode: "class",
    },
  },
  compatibilityDate: "2025-07-15",
  devtools: { enabled: !isTunnelMode },
  vite: {
    server: {
      allowedHosts: allowedTunnelHosts,
      hmr: isTunnelMode ? false : undefined,
    },
    preview: {
      allowedHosts: allowedTunnelHosts,
    },
  },
  nitro: {
    ignore: ["**/excel/**", "**/data/**"],
  },
  app: {
    head: {
      htmlAttrs: {
        lang: "id",
      },
      title: "ProjectBM - Amazon Brand Matcher - AKA Algorithm Benchmark",
      meta: [
        {
          name: "description",
          content:
            "Website analisis dan perbandingan efisiensi algoritma Naive String Matching (Iteratif vs Rekursif) berbasis Amazon Products Dataset 2023.",
        },
      ],
      link: [
        { rel: "preconnect", href: "https://fonts.googleapis.com" },
        {
          rel: "preconnect",
          href: "https://fonts.gstatic.com",
          crossorigin: "",
        },
        {
          rel: "stylesheet",
          href: "https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600&family=JetBrains+Mono:wght@400;500&display=swap",
        },
      ],
    },
  },
});
