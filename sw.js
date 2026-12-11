/* Town Team price checker - offline support */
var CACHE = 'tt-price-v4';
var CDN = 'https://cdn.jsdelivr.net/npm/';
var SHELL = ['./', './index.html', './app.html', './1-index.html',
  './manifest.json', './icon-192.png', './icon-512.png', './icon-maskable-512.png', './apple-touch-icon-180.png'];
var ENGINE = [
  CDN + 'tesseract.js@5.1.1/dist/tesseract.min.js',
  CDN + 'tesseract.js@5.1.1/dist/worker.min.js',
  CDN + 'tesseract.js-core@v5.1.0/tesseract-core-simd-lstm.wasm.js',
  CDN + 'tesseract.js-core@v5.1.0/tesseract-core-simd-lstm.wasm',
  CDN + 'tesseract.js-core@v5.1.0/tesseract-core-lstm.wasm.js',
  CDN + 'tesseract.js-core@v5.1.0/tesseract-core-lstm.wasm',
  CDN + '@tesseract.js-data/eng@1.0.0/4.0.0_best_int/eng.traineddata.gz'
];
/* camera-recovery helper appended to the price page (harmless on any page) */
var PATCH = "<script>(function () {\n  try {\n    if (window.__ttCamFix) return;\n    window.__ttCamFix = 1;\n    var DENIED = 'الكاميرا مقفولة للصفحة دي في إعدادات كروم. اضغط علامة الضبط (أو القفل) جنب العنوان ← الأذونات ← الكاميرا ← سماح، وبعدين اضغط «حاول تاني».';\n    var BUSY = 'الكاميرا مشغولة في تاب تاني أو تطبيق. اقفل التاب التاني واضغط «حاول تاني».';\n    var OTHER = 'الكاميرا مش متاحة دلوقتي. اضغط «حاول تاني»، أو صوّر سطر الرقم.';\n    var KEY = 'الكاميرا المباشرة مش متاحة';\n    var last = 0;\n\n    function permState(cb) {\n      try {\n        if (navigator.permissions && navigator.permissions.query) {\n          navigator.permissions.query({ name: 'camera' }).then(function (p) { cb(p && p.state || ''); }).catch(function () { cb(''); });\n          return;\n        }\n      } catch (e) { }\n      cb('');\n    }\n\n    function enhance() {\n      var all = document.querySelectorAll('div'), target = null, i;\n      for (i = 0; i < all.length; i++) {\n        if (all[i].children.length === 0 && (all[i].textContent || '').indexOf(KEY) >= 0) { target = all[i]; break; }\n      }\n      if (!target || target.getAttribute('data-ttcam')) return;\n      target.setAttribute('data-ttcam', '1');\n      permState(function (st) {\n        target.textContent = st === 'denied' ? DENIED : (st === 'granted' ? BUSY : OTHER);\n      });\n      var ov = target.parentNode;\n      if (!ov || ov.getAttribute('data-ttcam2')) return;\n      ov.setAttribute('data-ttcam2', '1');\n      var b = document.createElement('button');\n      b.type = 'button';\n      b.textContent = 'حاول تاني';\n      b.style.cssText = 'position:absolute;bottom:88px;left:50%;transform:translateX(-50%);min-width:150px;padding:13px 22px;border:0;border-radius:14px;background:#fff;color:#b5162d;font:inherit;font-size:16px;font-weight:800';\n      b.addEventListener('click', function () {\n        var btns = ov.querySelectorAll('button'), j;\n        for (j = 0; j < btns.length; j++) {\n          if ((btns[j].textContent || '').trim() === 'إغلاق') { btns[j].click(); break; }\n        }\n        setTimeout(function () {\n          var l = document.getElementById('scanCamLabel');\n          if (l) l.click();\n        }, 150);\n      });\n      ov.appendChild(b);\n    }\n\n    function tick() {\n      var now = Date.now();\n      if (now - last < 400) return;\n      last = now;\n      try {\n        if ((document.body.textContent || '').indexOf(KEY) < 0) return;\n        enhance();\n      } catch (e) { }\n    }\n\n    function start() {\n      try {\n        var mo = new MutationObserver(tick);\n        mo.observe(document.body, { childList: true, subtree: true });\n      } catch (e) { }\n      tick();\n    }\n    if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);\n  } catch (e) { }\n})();</script>";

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
      }).catch(function () { });
    }));
  }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil((async function () {
    var keys = await caches.keys();
    await Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    try { await self.clients.claim(); } catch (x) { }
    var c = await caches.open(CACHE);
    for (var i = 0; i < ENGINE.length; i++) {
      var u = ENGINE[i];
      try {
        if (await c.match(u)) continue;
        var r = await grab(u);
        if (r) await c.put(u, r);
      } catch (x) { }
    }
  })());
});

function patched(res) {
  return res.clone().text().then(function (txt) {
    var i = txt.lastIndexOf('</body>');
    if (i < 0) return res;
    var out = txt.slice(0, i) + PATCH + txt.slice(i);
    var h = new Headers();
    h.set('Content-Type', 'text/html; charset=utf-8');
    return new Response(out, { status: 200, statusText: 'OK', headers: h });
  }).catch(function () { return res; });
}

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url;
  try { url = new URL(req.url); } catch (x) { return; }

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
        if (net && net.ok) {
          var out = net;
          if (/\/app\.html$/i.test(url.pathname) || /\/$/.test(url.pathname)) {
            out = await patched(net);
          }
          try { c.put(req, out.clone()); } catch (x) { }
          return out;
        }
        if (net) return net;
      } catch (err) {
        var hit = await c.match(req, { ignoreSearch: true })
          || await c.match(abs('./1-index.html'))
          || await c.match(abs('./index.html'));
        if (hit) return hit;
        throw err;
      }
      var hit2 = await c.match(req, { ignoreSearch: true });
      if (hit2) return hit2;
      return new Response('', { status: 504 });
    }
    var cached = await c.match(req, { ignoreSearch: true });
    if (cached) return cached;
    try {
      var res = await fetch(req);
      if (res && res.ok) c.put(req, res.clone());
      return res;
    } catch (err2) {
      var hit3 = await c.match(req, { ignoreSearch: true });
      if (hit3) return hit3;
      throw err2;
    }
  })());
});
