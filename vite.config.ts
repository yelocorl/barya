import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const PRODUCTION_META_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data: blob:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

/**
 * Injects a strict Content-Security-Policy meta tag into production dist/index.html
 * without breaking Vite HMR / React Fast Refresh during local `vite dev`.
 */
function baryaProductionCspPlugin(): Plugin {
  return {
    name: 'barya-production-csp',
    apply: 'build',
    transformIndexHtml() {
      return [
        {
          tag: 'meta',
          attrs: {
            'http-equiv': 'Content-Security-Policy',
            content: PRODUCTION_META_CSP,
          },
          injectTo: 'head-prepend',
        },
      ];
    },
  };
}

export default defineConfig({
  // Relative base ensures assets load identically on GitHub Pages (/barya/), Cloudflare Pages (/), and Capacitor
  base: './',
  plugins: [react(), tailwindcss(), baryaProductionCspPlugin()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    // Explicitly disable production source maps so /assets/*.js.map is never published
    sourcemap: false,
  },
});
