// Service Worker for offline support and caching
// Version - increment to force update
const CACHE_VERSION = 'v1';
const CACHE_NAME = `mojito-people-${CACHE_VERSION}`;

// Assets to cache immediately on install
const STATIC_ASSETS = [
  '/',
  '/static/css/main.css',
  '/static/js/main.js',
  '/logo.png',
  '/favicon.svg',
  '/manifest.json',
];

// Cache strategies
const CACHE_STRATEGIES = {
  // Static assets - cache first, fallback to network
  STATIC: 'cache-first',
  // API calls - network first, fallback to cache
  API: 'network-first',
  // Images - cache first with long TTL
  IMAGES: 'cache-first',
};

// Install event - cache static assets
self.addEventListener('install', (event) => {
  console.log('[Service Worker] Installing...');
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      console.log('[Service Worker] Caching static assets');
      return cache.addAll(STATIC_ASSETS).catch((err) => {
        console.warn('[Service Worker] Failed to cache some assets:', err);
      });
    })
  );
  // Activate immediately without waiting
  self.skipWaiting();
});

// Activate event - clean up old caches
self.addEventListener('activate', (event) => {
  console.log('[Service Worker] Activating...');
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames
          .filter((name) => name !== CACHE_NAME)
          .map((name) => {
            console.log('[Service Worker] Deleting old cache:', name);
            return caches.delete(name);
          })
      );
    })
  );
  // Take control of all clients immediately
  return self.clients.claim();
});

// Fetch event - implement caching strategies
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Skip non-GET requests and chrome-extension://
  if (request.method !== 'GET' || url.protocol === 'chrome-extension:') {
    return;
  }

  // Skip Supabase auth requests (they handle their own caching)
  if (url.hostname.includes('supabase.co') && url.pathname.includes('/auth/')) {
    return;
  }

  // API requests - network first, fallback to cache
  if (url.pathname.startsWith('/api/') || url.hostname.includes('onrender.com')) {
    event.respondWith(networkFirstStrategy(request));
    return;
  }

  // Static assets (JS, CSS) - cache first
  if (
    url.pathname.startsWith('/static/') ||
    request.headers.get('accept')?.includes('text/css') ||
    request.headers.get('accept')?.includes('application/javascript')
  ) {
    event.respondWith(cacheFirstStrategy(request));
    return;
  }

  // Images - cache first with long TTL
  if (
    request.headers.get('accept')?.includes('image/') ||
    url.pathname.match(/\.(jpg|jpeg|png|gif|webp|avif|svg)$/i)
  ) {
    event.respondWith(cacheFirstStrategy(request));
    return;
  }

  // HTML pages - network first with cache fallback
  if (request.headers.get('accept')?.includes('text/html')) {
    event.respondWith(networkFirstStrategy(request));
    return;
  }

  // Default - try network, fallback to cache
  event.respondWith(networkFirstStrategy(request));
});

// Cache-first strategy - good for static assets
async function cacheFirstStrategy(request) {
  try {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);

    if (cached) {
      return cached;
    }

    // Not in cache, fetch from network
    const response = await fetch(request);
    
    // Cache successful responses
    if (response.ok) {
      cache.put(request, response.clone());
    }

    return response;
  } catch (error) {
    console.error('[Service Worker] Cache-first error:', error);
    // Return offline page if available
    const cache = await caches.open(CACHE_NAME);
    const offline = await cache.match('/');
    return offline || new Response('Offline', { status: 503 });
  }
}

// Network-first strategy - good for API calls
async function networkFirstStrategy(request) {
  try {
    // Try network first
    const response = await fetch(request.clone());

    // Cache successful responses
    if (response.ok) {
      const cache = await caches.open(CACHE_NAME);
      cache.put(request, response.clone());
    }

    return response;
  } catch (error) {
    console.warn('[Service Worker] Network failed, trying cache:', error);
    
    // Network failed, try cache
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);

    if (cached) {
      return cached;
    }

    // No cache, return offline response
    if (request.url.includes('/api/')) {
      return new Response(
        JSON.stringify({ error: 'You are offline. Please check your connection.' }),
        {
          status: 503,
          headers: { 'Content-Type': 'application/json' },
        }
      );
    }

    // For HTML, try to return cached index.html
    const indexPage = await cache.match('/');
    return indexPage || new Response('Offline', { status: 503 });
  }
}

// Background sync for failed requests (optional enhancement)
self.addEventListener('sync', (event) => {
  if (event.tag === 'background-sync') {
    console.log('[Service Worker] Background sync triggered');
    // Could implement queued request replay here
  }
});

// Message handler for cache invalidation
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }

  if (event.data && event.data.type === 'CLEAR_CACHE') {
    caches.delete(CACHE_NAME).then(() => {
      event.ports[0].postMessage({ success: true });
    });
  }
});

