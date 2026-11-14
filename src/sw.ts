/// <reference lib="webworker" />
import { createStore, set } from 'idb-keyval';
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';

declare const self: ServiceWorkerGlobalScope;

const store = createStore('paperback', 'kv');

cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);

// SPA navigation fallback. API calls must always go to the network.
registerRoute(new NavigationRoute(createHandlerBoundToURL('/index.html'), { denylist: [/^\/api\//] }));

function firstHttpUrl(...values: (FormDataEntryValue | null)[]): string | null {
  for (const v of values) {
    if (typeof v !== 'string') continue;
    const m = v.match(/https?:\/\/[^\s<>"']+/i);
    if (m) return m[0];
  }
  return null;
}

async function handleShare(request: Request): Promise<Response> {
  try {
    const form = await request.formData();
    const pdf = form.get('pdf');
    if (pdf instanceof Blob && pdf.size > 0) {
      await set('pending-share', pdf, store);
      return Response.redirect('/?shared=file', 303);
    }
    const url = firstHttpUrl(form.get('url'), form.get('text'), form.get('title'));
    if (url) return Response.redirect(`/?shared=url&u=${encodeURIComponent(url)}`, 303);
  } catch {
    // fall through to the plain library
  }
  return Response.redirect('/', 303);
}

registerRoute(
  ({ url }) => url.pathname === '/share-target',
  ({ request }) => handleShare(request),
  'POST',
);

self.addEventListener('install', () => void self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
