import { fileURLToPath, URL } from "node:url";
import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

/** Origem (esquema + host + porta) de uma URL; vazio se inválida. */
function originOf(url: string | undefined): string {
  if (!url) return "";
  try {
    return new URL(url).origin;
  } catch {
    return "";
  }
}

/**
 * CSP por <meta http-equiv> (research.md §10). Só no build: no dev server o Vite e o
 * plugin React injetam um script inline de recarga que a política bloquearia.
 */
function cspPlugin(apiBaseUrl: string | undefined): Plugin {
  const api = originOf(apiBaseUrl);
  const withApi = (base: string) => (api ? `${base} ${api}` : base);
  const policy = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' https://fonts.googleapis.com",
    "font-src https://fonts.gstatic.com",
    `img-src ${withApi("'self'")}`,
    `media-src ${withApi("'self'")}`,
    `connect-src ${withApi("'self'")}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");
  return {
    name: "nocturne-csp",
    apply: "build",
    transformIndexHtml(html) {
      // Logo após <meta charset> e viewport: a política vale para tudo o que vem depois.
      const meta = `<meta http-equiv="Content-Security-Policy" content="${policy}" />`;
      const anchor = /<meta name="viewport"[^>]*>/;
      if (!anchor.test(html)) throw new Error("index.html sem <meta name=viewport>: CSP não injetada");
      return html.replace(anchor, (m) => `${m}\n    ${meta}`);
    },
  };
}

/** Padrões de desenvolvimento (contracts/routes.md §4), usados quando não há .env. */
const ENV_DEFAULTS: Record<string, string> = {
  VITE_API_BASE_URL: "http://localhost:8000",
  VITE_PUBLIC_SITE_URL: "http://localhost:5173",
  VITE_API_MODE: "http",
  VITE_MAX_VIDEO_SIZE_MB: "500",
  VITE_MAX_VIDEO_DURATION_SECONDS: "600",
  VITE_NARRATION_TEXT_MAX_CHARS: "12000",
  VITE_POLL_INTERVAL_MS: "3000",
  VITE_SESSION_WARNING_SECONDS: "300",
  VITE_MOCK_SESSION_SECONDS: "7200",
};

export default defineConfig(({ mode }) => {
  const fileEnv = loadEnv(mode, process.cwd(), "VITE_");
  // Ordem de precedência: variável do processo > .env > padrão. Ficam em process.env para
  // que o Vite as exponha em import.meta.env e no %VITE_*% do index.html.
  for (const [key, value] of Object.entries(ENV_DEFAULTS)) {
    process.env[key] ??= fileEnv[key] ?? value;
  }
  // Sem barra final, para compor %VITE_PUBLIC_SITE_URL%/og.png.
  if (process.env.VITE_PUBLIC_SITE_URL) {
    process.env.VITE_PUBLIC_SITE_URL = process.env.VITE_PUBLIC_SITE_URL.replace(/\/+$/, "");
  }
  return {
    plugins: [react(), cspPlugin(process.env.VITE_API_BASE_URL)],
    resolve: {
      alias: {
        "@": fileURLToPath(new URL("./app", import.meta.url)),
      },
    },
    server: {
      // CORS do backend aceita http://localhost:5173 (contracts/routes.md §4).
      port: 5173,
      strictPort: true,
    },
    build: {
      outDir: "dist",
      sourcemap: false,
    },
  };
});
