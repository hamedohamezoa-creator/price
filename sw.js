/* Town Team price checker - offline support */
var CACHE = 'tt-price-v4';
var CDN = 'https://cdn.jsdelivr.net/npm/';
var SHELL = ['./', './index.html', './1-index.html'];
var ENGINE = [
  CDN + 'tesseract.js@5.1.1/dist/tesseract.min.js',
  CDN + 'tesseract.js@5.1.1/dist/worker.min.js',
  CDN + 'tesseract.js-core@v5.1.0/tesseract-core-simd-lstm.wasm.js',
  CDN + 'tesseract.js-core@v5.1.0/tesseract-core-simd-lstm.wasm',
  CDN + 'tesseract.js-core@v5.1.0/tesseract-core-lstm.wasm.js',
  CDN + 'tesseract.js-core@v5.1.0/tesseract-core-lstm.wasm',
  CDN + '@tesseract.js-data/eng@1.0.0/4.0.0_best_int/eng.traineddata.gz'
];

function abs(u) { return new URL(u, self.registration.scope).href; }

function grab(url) {
  return fetch(url, { mode: 'cors', credentials: 'omit', cache: 'force-cache' })
    .then(function (r) { return (r && r.ok) ? r : null; })
    .catch(function () { return null; });
}

self.addEventListener('install', function (e) {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return Promise.all(SHELL.map(function (u) {
      return fetch(abs(u), { cache: 'reload' }).then(function (r) {
        if (r && r.ok) return c.put(abs(u), r);
      }).catch(function () {});
    }));
  }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil((async function () {
    var keys = await caches.keys();
    await Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    try { await self.clients.claim(); } catch (x) {}
    // warm the OCR engine in the background so scanning keeps working with no internet
    var c = await caches.open(CACHE);
    for (var i = 0; i < ENGINE.length; i++) {
      var u = ENGINE[i];
      try {
        if (await c.match(u)) continue;
        var r = await grab(u);
        if (r) await c.put(u, r);
      } catch (x) {}
    }
  })());
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url;
  try { url = new URL(req.url); } catch (x) { return; }

  // OCR engine + language data from the CDN: serve from cache, refresh when online
  if (url.hostname === 'cdn.jsdelivr.net') {
    e.respondWith((async function () {
      var c = await caches.open(CACHE);
      var hit = await c.match(req.url, { ignoreSearch: true });
      if (hit) return hit;
      var r = await grab(req.url);
      if (r) { await c.put(req.url, r.clone()); return r; }
      throw new Error('offline');
    })());
    return;
  }

  if (url.origin !== self.location.origin) return;
  if (url.pathname.indexOf(new URL(self.registration.scope).pathname) !== 0) return;

  e.respondWith((async function () {
    var c = await caches.open(CACHE);
    if (req.mode === 'navigate') {
      try {
        var net = await fetch(req);
        if (net && net.ok) c.put(req, net.clone());
        return net;
      } catch (err) {
        var hit = await c.match(req, { ignoreSearch: true })
          || await c.match(abs('./1-index.html'))
          || await c.match(abs('./index.html'));
        if (hit) return hit;
        throw err;
      }
    }
    var cached = await c.match(req, { ignoreSearch: true });
    if (cached) return cached;
    try {
      var res = await fetch(req);
      if (res && res.ok) c.put(req, res.clone());
      return res;
    } catch (err2) {
      var hit2 = await c.match(req, { ignoreSearch: true });
      if (hit2) return hit2;
      throw err2;
    }
  })());
});
