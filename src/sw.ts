/// <reference lib="webworker" />
import { clientsClaim } from 'workbox-core';
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { CacheFirst, NetworkFirst, StaleWhileRevalidate } from 'workbox-strategies';
import { ExpirationPlugin } from 'workbox-expiration';
import { CacheableResponsePlugin } from 'workbox-cacheable-response';

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<{ url: string; revision: string | null }>;
};

// Take control right away so updates roll out without a manual reload.
self.skipWaiting();
clientsClaim();

// ---- App shell (precached at install time) ----
const precacheManifest = self.__WB_MANIFEST;
cleanupOutdatedCaches();
precacheAndRoute(precacheManifest);

// Every in-app navigation falls back to the cached SPA shell so the app opens offline.
// (The precache list is empty under `vite dev`, so only register it when the shell is cached.)
const isShell = (entry: string | { url: string }) =>
  ['index.html', '/index.html'].includes(typeof entry === 'string' ? entry : entry.url);
if (precacheManifest.some(isShell)) {
  registerRoute(
    new NavigationRoute(createHandlerBoundToURL('/index.html'), {
      denylist: [/^\/__\//, /^\/\.netlify\//, /^\/\.well-known\//, /^\/api\//],
    })
  );
}

// ---- Runtime caching ----
const cacheable = new CacheableResponsePlugin({ statuses: [0, 200] });

registerRoute(
  ({ url }) => url.origin === 'https://fonts.googleapis.com',
  new StaleWhileRevalidate({ cacheName: 'google-fonts-stylesheets', plugins: [cacheable] })
);

registerRoute(
  ({ url }) => url.origin === 'https://fonts.gstatic.com',
  new CacheFirst({
    cacheName: 'google-fonts-webfonts',
    plugins: [cacheable, new ExpirationPlugin({ maxEntries: 30, maxAgeSeconds: 60 * 60 * 24 * 365 })],
  })
);

// Map tiles and other remote images: serve from cache, refresh in the background.
registerRoute(
  ({ request, url }) => request.destination === 'image' && url.origin !== self.location.origin,
  new StaleWhileRevalidate({
    cacheName: 'remote-images',
    plugins: [cacheable, new ExpirationPlugin({ maxEntries: 300, maxAgeSeconds: 60 * 60 * 24 * 30 })],
  })
);

// Same-origin assets that were not precached (e.g. /src/assets/*).
registerRoute(
  ({ request, url }) =>
    url.origin === self.location.origin && ['image', 'font', 'style', 'script'].includes(request.destination),
  new StaleWhileRevalidate({
    cacheName: 'local-assets',
    plugins: [cacheable, new ExpirationPlugin({ maxEntries: 100, maxAgeSeconds: 60 * 60 * 24 * 30 })],
  })
);

// Same-origin JSON GET requests: prefer fresh data, fall back to cache when offline.
registerRoute(
  ({ request, url }) =>
    url.origin === self.location.origin && request.method === 'GET' && url.pathname.startsWith('/api/'),
  new NetworkFirst({
    cacheName: 'api-responses',
    networkTimeoutSeconds: 5,
    plugins: [cacheable, new ExpirationPlugin({ maxEntries: 50, maxAgeSeconds: 60 * 60 * 24 })],
  })
);

// ---- Messages from the page ----
self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

// ---- Push notifications ----
interface PushPayload {
  title?: string;
  body?: string;
  url?: string;
  tag?: string;
}

self.addEventListener('push', (event) => {
  let payload: PushPayload = {};
  try {
    payload = event.data?.json() ?? {};
  } catch {
    payload = { body: event.data?.text() };
  }

  const title = payload.title || 'RideApp';
  event.waitUntil(
    self.registration.showNotification(title, {
      body: payload.body || 'You have a new ride update.',
      icon: '/icons/icon-192.png',
      badge: '/icons/monochrome-512.png',
      tag: payload.tag,
      data: { url: payload.url || '/' },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL((event.notification.data?.url as string) || '/', self.location.origin).href;

  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of windows) {
        if (client.url === target && 'focus' in client) {
          return client.focus();
        }
      }
      if (windows[0]) {
        await windows[0].navigate(target);
        return windows[0].focus();
      }
      return self.clients.openWindow(target);
    })()
  );
});

// ---- Background & periodic sync ----
// Tell open windows to flush any queued work (e.g. ride requests made offline)
// once connectivity returns.
async function notifyClients(type: string) {
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  windows.forEach((client) => client.postMessage({ type }));
}

interface SyncEvent extends ExtendableEvent {
  readonly tag: string;
}

self.addEventListener('sync', ((event: SyncEvent) => {
  event.waitUntil(notifyClients(`SYNC:${event.tag}`));
}) as EventListener);

self.addEventListener('periodicsync', ((event: SyncEvent) => {
  event.waitUntil(notifyClients(`PERIODIC_SYNC:${event.tag}`));
}) as EventListener);
