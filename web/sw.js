/* =========================================================
   sw.js: service worker de la versión web.

   Con internet: siempre intenta traer la versión nueva
   (si tarda más de 3 s, usa la guardada).
   Sin internet: usa la copia guardada.

   construir.py reemplaza VERSION por una huella del index.html,
   así cada versión nueva limpia la copia vieja.
   ========================================================= */
var CACHE = 'jimny-__VERSION__';
var ARCHIVOS = [
  './',
  'index.html',
  'manifest.webmanifest',
  'iconos/icono-192.png',
  'iconos/icono-512.png',
  'iconos/icono-mascara-512.png',
  'iconos/icono-apple-180.png',
];
// Imágenes de la escena 3D: llevan su huella en el nombre, así que en una versión nueva
// solo se bajan las que cambiaron. Van en su propia caja, que no se borra al actualizar.
var CAJA_IMG = 'imagenes-jimny';
var IMAGENES = [/*__IMAGENES__*/];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(ARCHIVOS); }).then(function () { return self.skipWaiting(); }));
});

// Las imágenes se guardan después de activarse, de a poco: si falla el internet a la mitad,
// la app sirve igual y las que falten se guardan al usarlas o la próxima vez
function guardarImagenes() {
  return caches.open(CAJA_IMG).then(function (c) {
    return c.keys().then(function (hay) {
      var quiero = IMAGENES.map(function (n) { return new URL(n, self.registration.scope).href; });
      var tengo = hay.map(function (r) { return r.url; });
      hay.forEach(function (r) { if (quiero.indexOf(r.url) < 0) c.delete(r); });
      return quiero.filter(function (u) { return tengo.indexOf(u) < 0; }).reduce(function (p, u) {
        return p.then(function () { return c.add(u).catch(function () { /* luego */ }); });
      }, Promise.resolve());
    });
  });
}

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (nombres) {
      return Promise.all(nombres.filter(function (n) { return n.indexOf('jimny-') === 0 && n !== CACHE; })
        .map(function (n) { return caches.delete(n); }));
    }).then(function () { return self.clients.claim(); })
  );
  guardarImagenes();
});

function conTiempoLimite(promesa, ms) {
  return new Promise(function (ok, mal) {
    var t = setTimeout(function () { mal(new Error('tiempo')); }, ms);
    promesa.then(function (r) { clearTimeout(t); ok(r); }, function (e) { clearTimeout(t); mal(e); });
  });
}

self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;

  // La página: primero la red, si falla la copia guardada
  if (e.request.mode === 'navigate') {
    e.respondWith(
      conTiempoLimite(fetch(e.request), 3000).then(function (r) {
        var copia = r.clone();
        caches.open(CACHE).then(function (c) { c.put('index.html', copia); });
        return r;
      }).catch(function () {
        return caches.match('index.html');
      })
    );
    return;
  }

  // Imágenes 3D: primero la guardada; si no está, se baja y se guarda
  if (/\/img\/[^/]+\.webp$/.test(new URL(e.request.url).pathname)) {
    e.respondWith(caches.open(CAJA_IMG).then(function (c) {
      return c.match(e.request).then(function (r) {
        return r || fetch(e.request).then(function (n) { if (n.ok) c.put(e.request, n.clone()); return n; });
      });
    }));
    return;
  }

  // Lo demás (íconos, manifiesto): primero la copia guardada
  e.respondWith(caches.match(e.request).then(function (r) { return r || fetch(e.request); }));
});
