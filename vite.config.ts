import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        // Custom service worker (src/sw.ts) so we control offline navigation,
        // push notifications and background sync — all checked by app-store
        // packagers such as PWABuilder.
        strategies: 'injectManifest',
        srcDir: 'src',
        filename: 'sw.ts',
        registerType: 'autoUpdate',
        injectRegister: false,
        includeAssets: ['favicon.ico', 'apple-touch-icon.png', 'icon.svg', 'icons/*.png', 'screenshots/*.png'],
        injectManifest: {
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,webp,woff,woff2}'],
          globIgnores: ['screenshots/**'],
        },
        manifest: {
          id: '/',
          name: 'RideApp Mobility & Dispatch',
          short_name: 'RideApp',
          description:
            'Dual-role mobility platform for riders, verified drivers, real-time dispatch, fare estimation, and trip settlements.',
          lang: 'en',
          dir: 'ltr',
          start_url: '/?source=pwa',
          scope: '/',
          display: 'standalone',
          display_override: ['standalone', 'minimal-ui'],
          orientation: 'portrait',
          theme_color: '#0F766E',
          background_color: '#F8FAFC',
          categories: ['travel', 'navigation', 'business', 'lifestyle'],
          prefer_related_applications: false,
          launch_handler: {client_mode: ['navigate-existing', 'auto']},
          handle_links: 'preferred',
          edge_side_panel: {preferred_width: 420},
          icons: [
            ...[48, 72, 96, 128, 144, 152, 192, 256, 384, 512].map((size) => ({
              src: `/icons/icon-${size}.png`,
              sizes: `${size}x${size}`,
              type: 'image/png',
              purpose: 'any' as const,
            })),
            {src: '/icons/maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable'},
            {src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable'},
            {src: '/icons/monochrome-512.png', sizes: '512x512', type: 'image/png', purpose: 'monochrome'},
            {src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any'},
          ],
          shortcuts: [
            {
              name: 'Book a ride',
              short_name: 'Ride',
              description: 'Open RideApp to request a trip or check fares.',
              url: '/?source=shortcut-ride',
              icons: [{src: '/icons/icon-96.png', sizes: '96x96', type: 'image/png'}],
            },
            {
              name: 'Admin portal',
              short_name: 'Admin',
              description: 'Manage drivers, verifications and dispatch.',
              url: '/admin?source=shortcut-admin',
              icons: [{src: '/icons/icon-96.png', sizes: '96x96', type: 'image/png'}],
            },
          ],
          screenshots: [
            {
              src: '/screenshots/mobile-signin.png',
              sizes: '1080x1920',
              type: 'image/png',
              form_factor: 'narrow',
              label: 'Sign in or register as a rider or driver',
            },
            {
              src: '/screenshots/mobile-register.png',
              sizes: '1080x1920',
              type: 'image/png',
              form_factor: 'narrow',
              label: 'Register with a verified phone number and email',
            },
            {
              src: '/screenshots/desktop-signin.png',
              sizes: '1920x1080',
              type: 'image/png',
              form_factor: 'wide',
              label: 'RideApp on desktop',
            },
          ],
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
      }),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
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
