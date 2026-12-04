// registers the service worker (phones can add the game to the home screen and it opens like an app)
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
