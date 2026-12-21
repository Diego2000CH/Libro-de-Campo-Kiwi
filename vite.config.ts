import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

function resolveAppBuildId(): string {
  const fromRuntime = (
    process.env.VITE_APP_BUILD_ID ||
    process.env.APP_RUNTIME_BUILD_ID ||
    ''
  ).trim();
  if (fromRuntime) return fromRuntime;
  return `build-${Date.now().toString(36)}`;
}

function appVersionJsonPlugin(buildId: string): Plugin {
  let outDir = 'dist';
  return {
    name: 'app-version-json-plugin',
    configResolved(config) {
      outDir = config.build.outDir || 'dist';
    },
    closeBundle() {
      try {
        const targetDir = path.resolve(__dirname, outDir);
        fs.mkdirSync(targetDir, { recursive: true });
        fs.writeFileSync(
          path.join(targetDir, 'version.json'),
          JSON.stringify(
            {
              buildId,
              builtAt: new Date().toISOString(),
            },
            null,
            2
          ),
          'utf8'
        );
      } catch (err) {
        console.warn('No se pudo escribir version.json:', err);
      }
    },
  };
}

function pwaDevSwHmrGuardPlugin(): Plugin {
  const hmrDisabled = process.env.DISABLE_HMR === 'true';
  return {
    name: 'pwa-dev-sw-hmr-guard',
    apply: 'serve',
    enforce: 'post',
    transform(code, id) {
      if (!id.includes('pwa-entry-point-loaded')) return null;
      if (hmrDisabled) {
        return {
          code: code.replace(
            /function registerDevSW\s*\([^)]*\)\s*\{[\s\S]*?\n\}/,
            'function registerDevSW() {}'
          ),
          map: null,
        };
      }
      return {
        code: code.replace(
          /function registerDevSW\s*\([^)]*\)\s*\{[\s\S]*?\n\}/,
          `function registerDevSW() {
  if (!import.meta.hot) return;
  import.meta.hot.on('vite:ws:connect', () => {
    try {
      Promise.resolve(import.meta.hot?.send?.('vite-pwa-plugin:dev-ready')).catch(() => {});
    } catch {}
  });
}`
        ),
        map: null,
      };
    },
  };
}

export default defineConfig(() => {
  const appBuildId = resolveAppBuildId();

  return {
    define: {
      'import.meta.env.VITE_APP_BUILD_ID': JSON.stringify(appBuildId),
    },
    plugins: [
      react(),
      tailwindcss(),
      appVersionJsonPlugin(appBuildId),
      pwaDevSwHmrGuardPlugin(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'apple-touch-icon.png',
          'icon.svg',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
          'sw-push.js',
        ],
        manifest: {
          id: '/',
          name: 'Cuaderno de Campo Kiwis & Trazabilidad',
          short_name: 'Huerto Kiwi',
          description:
            'Sistema integral de gestión agronómica, trazabilidad QR, laboratorio, auditoría SAG/GlobalGAP y operación offline en terreno.',
          theme_color: '#064e3b',
          background_color: '#fafaf9',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          importScripts: ['/sw-push.js'],
          skipWaiting: true,
          clientsClaim: true,
          cleanupOutdatedCaches: true,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          globIgnores: ['**/firebase-runtime-config.js'],
          maximumFileSizeToCacheInBytes: 12 * 1024 * 1024,
          navigateFallbackDenylist: [
            /^\/api\//,
            /^\/__\//,
            /^\/version\.json$/,
            /^\/firebase-runtime-config\.js$/,
          ],
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: true,
          type: 'classic',
        },
      }),
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
