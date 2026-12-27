importScripts('/js/version.js');

const STATIC_CACHE = `mh-static-${self.APP_VERSION}`;
const ICONS_CACHE = `mh-icons-${self.APP_VERSION}`;

// Flag pour indiquer si une mise à jour est en cours
let updateInProgress = false;

// Uniquement les ressources critiques (chargement initial)
const URLS_TO_CACHE = [
  '/',
  '/index.html',
  '/mensu/',
  '/mensu/index.html',
  '/mensu/historique.html',
  '/aide.html',
  '/historique.html',
  '/mentions-legales.html',
  '/manifest.json',
  '/css/styles.css',
  '/css/core.css',
  '/css/hebdo.css',
  '/css/mensu.css',
  '/css/popup.css',
  '/css/app-shell.css',
  '/mensu/css/style.css',
  '/js/hebdo/app.js',
  '/js/hebdo/adapter.js',
  '/js/hebdo/config.js',
  '/js/hebdo/dataStore.js',
  '/js/hebdo/filterManager.js',
  '/js/hebdo/mapManager.js',
  '/js/hebdo/popupGenerator.js',
  '/js/hebdo/searchManager.js',
  '/js/hebdo/utils.js',
  '/js/mensu/adapter.js',
  '/js/mensu/config.js',
  '/js/mensu/dataStore.js',
  '/js/mensu/filterManager.js',
  '/js/mensu/map.js',
  '/js/mensu/normalize.js',
  '/js/mensu/popupGenerator.js',
  '/js/mensu/searchManager.js',
  '/js/mensu/app.js',
  '/js/core/mapControls.js',
  '/js/core/mapManager.js',
  '/js/core/notifications.js',
  '/js/core/utils.js',
  '/js/shared/config.js',
  '/js/shared/html.js',
  '/js/shared/azimuth.js',
  '/js/shared/popup.js',
  '/js/shared/serviceWorker.js',
  '/js/shared/appShell.js',
  '/css/googlefont/css2.css',
  '/css/googlefont/woff2/ahcfv8qz1zt6hCC5G4F_P4ASlU-YpnLl.woff2',
  '/css/googlefont/woff2/ahcfv8qz1zt6hCC5G4F_P4ASlUWYpnLl.woff2',
  '/css/googlefont/woff2/ahcfv8qz1zt6hCC5G4F_P4ASlUaYpnLl.woff2',
  '/css/googlefont/woff2/ahcfv8qz1zt6hCC5G4F_P4ASlUeYpnLl.woff2',
  '/css/googlefont/woff2/ahcfv8qz1zt6hCC5G4F_P4ASlUiYpnLl.woff2',
  '/css/googlefont/woff2/ahcfv8qz1zt6hCC5G4F_P4ASlUuYpg.woff2',
  '/css/leaflet/leaflet_v1.94.css',
  '/css/leaflet/MarkerCluster_v1.5.3.css',
  '/css/leaflet/MarkerCluster.Default_v1.5.3.css',
  '/css/leaflet/images/layers-2x.png',
  '/css/leaflet/images/layers.png',
  '/css/leaflet/images/marker-icon.png',
  '/js/leaflet/leaflet_v1.94.js',
  '/js/leaflet/leaflet.markercluster_v1.5.3.js',
  '/js/leaflet/images/marker-icon-2x.png',
  '/js/leaflet/images/marker-shadow.png',
  '/favicon.png',
  '/favicon.ico',
  '/favicon.svg',
  '/og-logo.png',
  '/apple-touch-icon.png'
];

// Installation : cache uniquement les ressources critiques
self.addEventListener('install', event => {
  console.log('SW installing version:', self.APP_VERSION);
  
  event.waitUntil(
    // D'abord, supprime TOUS les anciens caches
    caches.keys().then(keys => {
      return Promise.all(
        keys.map(key => {
          const isAppCache = key.startsWith('mh-static-') || key.startsWith('mh-icons-');
          if (isAppCache && key !== STATIC_CACHE && key !== ICONS_CACHE) {
            console.log('SW install: Deleting old cache:', key);
            return caches.delete(key);
          }
        })
      );
    }).then(() => {
      // Puis crée les nouveaux caches
      return Promise.all([
        caches.open(ICONS_CACHE),
        caches.open(STATIC_CACHE).then(async cache => {
          await Promise.all(
            URLS_TO_CACHE.map(async url => {
              try {
                await cache.add(url);
              } catch (e) {
                console.warn('Cache failed:', url, e);
              }
            })
          );
        })
      ]);
    }).then(() => {
      self.skipWaiting();
      console.log('SW install complete, version:', self.APP_VERSION);
    })
  );
});

// Activation : nettoie les anciens caches
self.addEventListener('activate', event => {
  console.log('SW activating, current version:', self.APP_VERSION);
  
  event.waitUntil(
    caches.keys().then(keys => {
      console.log('Activating - existing caches:', keys);
      return Promise.all(
        keys.map(key => {
          const isAppCache = key.startsWith('mh-static-') || key.startsWith('mh-icons-');
          const isCurrentCache = (key === STATIC_CACHE || key === ICONS_CACHE);
          if (isAppCache && !isCurrentCache) {
            console.log('SW activate: Deleting old cache:', key);
            return caches.delete(key);
          }
          if (isCurrentCache) console.log('SW activate: Keeping cache:', key);
          return Promise.resolve();
        })
      );
    }).then(() => {
      console.log('Cache cleanup complete, claiming clients');
      return self.clients.claim();
    })
  );
});

// Message handler pour les mises à jour
self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    console.log('SW: Skip waiting requested');
    self.skipWaiting();
  }
  if (event.data && event.data.type === 'UPDATE_DETECTED') {
    console.log('SW: Update detected, switching to Network-First strategy');
    updateInProgress = true;
  }
});

// Fetch : stratégies différentes selon le type de ressource
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  
  // Ignore les requêtes non-HTTP
  if (!url.protocol.startsWith('http')) return;

  // Les données évoluent indépendamment du code : elles restent toujours réseau-only.
  const isAppDataPath = url.origin === self.location.origin && url.pathname.startsWith('/files/');
  const isDataFile = /\.(?:csv|json|txt)$/i.test(url.pathname);
  if (isAppDataPath || isDataFile) {
    return;
  }

  // The version must be fresh on every visit so the page can request the matching worker.
  if (url.origin === self.location.origin && url.pathname === '/js/version.js') {
    event.respondWith(
      fetch(event.request).then(response => {
        if (response.ok) {
          return caches.open(STATIC_CACHE).then(cache => {
            cache.put(event.request, response.clone());
            return response;
          });
        }
        return caches.match(event.request).then(cached => cached || response);
      }).catch(() => caches.match(event.request))
    );
    return;
  }
  
  // Stratégie pour les icônes : Cache-First avec mise en cache automatique
  if (url.pathname.startsWith('/icons/') && 
      (url.pathname.endsWith('.svg') || url.pathname.endsWith('.avif'))) {
    event.respondWith(
      caches.open(ICONS_CACHE).then(cache => {
        return cache.match(event.request).then(cached => {
          // Fonction pour récupérer et mettre en cache
          const fetchAndCache = fetch(event.request).then(response => {
            if (response && response.ok) {
              cache.put(event.request, response.clone());
            }
            return response;
          }).catch(err => {
            console.warn('Icon fetch failed:', url.pathname, err);
            // Retourne une réponse vide en cas d'erreur
            return new Response('', { status: 404 });
          });
          
          // Si en cache, retourne le cache, sinon fetch
          return cached || fetchAndCache;
        });
      })
    );
    return;
  }
  
  // Stratégie pour les ressources statiques : Cache-First par défaut, Network-First si mise à jour
  if (url.origin === self.location.origin && 
      URLS_TO_CACHE.includes(url.pathname)) {
    
    if (updateInProgress) {
      // Network-First pendant une mise à jour
      event.respondWith(
        fetch(event.request).then(fetchResponse => {
          if (fetchResponse && fetchResponse.ok) {
            return caches.open(STATIC_CACHE).then(cache => {
              cache.put(event.request, fetchResponse.clone());
              return fetchResponse;
            });
          }
          return caches.match(event.request);
        }).catch(() => caches.match(event.request))
      );
    } else {
      // Cache-First en temps normal
      event.respondWith(
        caches.match(event.request).then(cached => {
          if (cached) {
            return cached;
          }
          return fetch(event.request).then(fetchResponse => {
            if (fetchResponse && fetchResponse.ok) {
              return caches.open(STATIC_CACHE).then(cache => {
                cache.put(event.request, fetchResponse.clone());
                return fetchResponse;
              });
            }
            return fetchResponse;
          });
        })
      );
    }
    return;
  }
  
  // Pour tout le reste : Network-First (données dynamiques, API, etc.)
  event.respondWith(
    fetch(event.request).catch(() => caches.match(event.request))
  );
});