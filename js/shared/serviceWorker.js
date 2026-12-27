let updateReloadScheduled = false;

function showUpdateNotification() {
  if (updateReloadScheduled) return;
  updateReloadScheduled = true;
  const notification = document.createElement('div');
  notification.className = 'notification notification-success';
  notification.textContent = 'Une nouvelle version est disponible, actualisation en cours...';
  notification.style.cssText = `
    position: fixed;
    top: 20px;
    right: 20px;
    background: #4CAF50;
    color: white;
    padding: 12px 20px;
    border-radius: 4px;
    box-shadow: 0 2px 8px rgba(0,0,0,0.3);
    z-index: 10000;
    font-family: inherit;
    animation: slideIn 0.3s ease;
  `;
  document.body.appendChild(notification);
  setTimeout(() => window.location.reload(), 2000);
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;

  let resolveUpdateAvailable;
  window.updateAvailable = new Promise(resolve => {
    resolveUpdateAvailable = resolve;
  });
  window.showUpdateNotification = showUpdateNotification;

  const watchedWorkers = new WeakSet();
  let updateNotified = false;
  const watchInstallingWorker = (worker, registration) => {
    if (!worker || watchedWorkers.has(worker)) return;
    watchedWorkers.add(worker);
    const checkState = () => {
      if (worker.state !== 'installed' || !navigator.serviceWorker.controller || updateNotified) return;
      updateNotified = true;
      navigator.serviceWorker.controller.postMessage({ type: 'UPDATE_DETECTED' });
      resolveUpdateAvailable({ registration, isUpdateAvailable: true });
      showUpdateNotification();
    };
    worker.addEventListener('statechange', checkState);
    checkState();
  };

  const hadController = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.register(`/service-worker.js?v=${encodeURIComponent(self.APP_VERSION)}`, { scope: '/' })
    .then(registration => {
      console.log('SW registered successfully');
      registration.addEventListener('updatefound', () => {
        watchInstallingWorker(registration.installing, registration);
      });
      watchInstallingWorker(registration.installing, registration);
    })
    .catch(error => console.error('SW registration failed:', error));

  let controlled = hadController;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!controlled) {
      controlled = true;
      return;
    }
    if (updateReloadScheduled) return;
    window.location.reload();
  });
}

if (document.readyState === 'complete') {
  registerServiceWorker();
} else {
  window.addEventListener('load', registerServiceWorker, { once: true });
}
