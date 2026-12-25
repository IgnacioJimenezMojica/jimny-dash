/* =========================================================
   recuperar.js: suma los km que el carro anduvo mientras la app
   estaba cerrada o tapada por otra (el radio, por ejemplo).

   El navegador solo entrega el GPS mientras la página está a la
   vista, así que esos km no se ven. Al volver se compara el
   último punto contado con el punto nuevo:
   - Con internet: distancia por carretera entre los dos (OSRM).
   - Sin internet: línea recta por 1,3 (queda como "aproximado").

   Los km recuperados suman al odómetro, al viaje y a la gasolina,
   pero se llevan aparte de los que la app sí vio: así se puede
   comparar con el tablero y no ensucian el consumo aprendido.

   Lo que no puede saber: si saliste y volviste al mismo punto, o
   si tomaste una ruta que no era la más rápida. Eso lo corrige el
   odómetro del tablero.
   ========================================================= */
(function () {
  'use strict';

  var W = window.jimnyWidgets, db = window.jimnyDB;
  if (!W || !db) return;

  var OSRM = 'https://router.project-osrm.org/route/v1/driving/';
  var CLAVE = 'jimny-ultimo';       // último punto contado y saltos por resolver
  var PRECISION = 30;               // la misma del viaje: peor que esto no cuenta
  var SALTO_S = 15;                 // más de esto entre dos posiciones: widgets.js no lo suma
  var CONFIRMAR = 3;                // posiciones seguidas para confiar en el punto nuevo
  var MINIMO_M = 250;               // menos que esto es el mismo lugar (o error del GPS)
  var MAXIMO_M = 800000;            // más que esto es un punto malo
  var FACTOR_RECTA = 1.3;           // línea recta a carretera, cuando no hay ruta
  var VEL_MAX = 36, VEL_MEDIA = 11; // m/s: tope creíble (130 km/h) y media sin ruta (40 km/h)
  var VEL_IMPOSIBLE = 70;           // m/s entre dos posiciones seguidas: punto malo
  var REINTENTO_MS = 20000, SIN_RUTA_MS = 3 * 60000; // sin internet: tras 3 min se aproxima
  var GUARDAR_MS = 3000, MAX_LISTA = 50;

  var sesion = Date.now() + '-' + Math.random().toString(36).slice(2, 7);
  var g = leer();
  var previo = null, candidato = null, guardado = 0, pidiendo = false;

  function leer() {
    var x = null;
    try { x = JSON.parse(localStorage.getItem(CLAVE) || 'null'); } catch (e) { /* nada */ }
    return { punto: x && x.punto || null, saltos: x && Array.isArray(x.saltos) ? x.saltos : [] };
  }
  function guardar() {
    guardado = performance.now();
    try { localStorage.setItem(CLAVE, JSON.stringify(g)); } catch (e) { /* sin almacenamiento */ }
  }

  function conf() { return db.datos().recuperar; }
  function relojMs() { var L = window.jimnyLuz; return L && L.ahoraMs ? L.ahoraMs() : Date.now(); }
  function horaSegura() { var L = window.jimnyLuz; return !!(L && L.estado && L.estado.verificada); }

  // Cambia cuando se corrige el odómetro (no se usa la fecha: esa se puede reparar sola)
  function lectura() { var o = db.datos().odometro; return o.lecturas.length + ':' + o.base; }

  // Punto con lo necesario para saber después cuánto tiempo pasó y si algo se corrigió a mano
  function crearPunto(d) {
    return { lat: d.latitud, lon: d.longitud, t: d.t, rumbo: d.rumbo !== null && d.kmh >= 5 ? Math.round(d.rumbo) : null,
      ms: relojMs(), seguro: horaSegura(), sesion: sesion, reloj: Date.now(), perf: performance.now(),
      lectura: lectura(), tanque: db.datos().consumo.tanque.cuando };
  }

  // Segundos entre dos puntos, o null si no se sabe (la pantalla a veces arranca con la hora mal)
  function segundosEntre(a, b) {
    var s;
    if (a.sesion === b.sesion) s = Math.max(b.reloj - a.reloj, b.perf - a.perf) / 1000;
    else if (a.seguro && b.sesion === sesion && horaSegura()) s = (relojMs() - (performance.now() - b.perf) - a.ms) / 1000;
    else if (a.seguro && b.seguro) s = (b.ms - a.ms) / 1000;
    return s > 0 ? s : null;
  }

  // ---------- Detectar el salto ----------
  window.addEventListener('jimny-gps', function (ev) {
    var d = ev.detail || {};
    if (d.apagado) { previo = null; candidato = null; return; }
    if (!(d.precision <= PRECISION)) return;
    var p = crearPunto(d);
    var dt = previo ? (p.t - previo.t) / 1000 : 0;
    var seguido = !!previo && dt > 0 && dt <= SALTO_S;

    if (conf().activo === false) { candidato = null; g.punto = p; }
    else if (candidato) {
      if (seguido && W.distancia(previo, p) <= VEL_IMPOSIBLE * dt + 50) candidato.n++;
      else { candidato.hasta = p; candidato.n = 1; } // no eran seguidas: el salto llega hasta aquí
      if (candidato.n >= CONFIRMAR) { revisar(g.punto, candidato.hasta); candidato = null; g.punto = p; guardar(); }
    }
    else if (g.punto && !seguido) candidato = { hasta: p, n: 1 };
    else g.punto = p;

    previo = p;
    if (!candidato && performance.now() - guardado > GUARDAR_MS) guardar();
  });
  window.addEventListener('pagehide', guardar);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') guardar(); });

  function revisar(desde, hasta) {
    var recta = W.distancia(desde, hasta);
    if (recta < MINIMO_M || recta > MAXIMO_M) return;
    g.saltos.push({ desde: desde, hasta: hasta });
    guardar();
    resolver();
  }

  // ---------- Calcular cuánto fue ----------
  // Con el rumbo se evita que la ruta salga del carril contrario y sume una vuelta que no diste
  function urlRuta(a, b, conRumbo) {
    var u = OSRM + a.lon.toFixed(5) + ',' + a.lat.toFixed(5) + ';' + b.lon.toFixed(5) + ',' + b.lat.toFixed(5) + '?overview=false&alternatives=false&steps=false';
    if (conRumbo) u += '&bearings=' + [a, b].map(function (p) { return p.rumbo === null ? '' : (p.rumbo % 360) + ',60'; }).join(';');
    return u;
  }
  function pedir(a, b, conRumbo) {
    return fetch(urlRuta(a, b, conRumbo)).then(function (r) {
      return r.json().then(function (j) {
        if (j && j.code === 'Ok' && j.routes && j.routes[0]) return j.routes[0];
        if (conRumbo) return pedir(a, b, false); // no hay calle en ese rumbo: sin él
        throw new Error('sin ruta');
      });
    });
  }

  function resolver() {
    if (pidiendo || !g.saltos.length) return;
    var s = g.saltos[0];
    // El odómetro se corrigió a mano (o se registró un llenado) después del último punto: ya está contado
    if (s.desde.lectura !== lectura()) { quitar(s); return; }
    if (!s.vence) s.vence = performance.now() + SIN_RUTA_MS;
    if (performance.now() > s.vence) { aplicar(s, null); return; }
    if (!window.fetch || navigator.onLine === false) return;
    pidiendo = true;
    pedir(s.desde, s.hasta, s.desde.rumbo !== null || s.hasta.rumbo !== null).then(function (r) {
      pidiendo = false;
      if (s.desde.lectura !== lectura()) quitar(s); else aplicar(s, r);
    }).catch(function () { pidiendo = false; });
  }
  function quitar(s) {
    var i = g.saltos.indexOf(s);
    if (i >= 0) g.saltos.splice(i, 1);
    guardar();
    if (g.saltos.length) setTimeout(resolver, 1000);
  }
  g.saltos.forEach(function (s) { s.vence = 0; }); // lo que quedó pendiente se intenta otra vez
  setInterval(resolver, REINTENTO_MS);
  setTimeout(resolver, 4000);
  window.addEventListener('online', function () { setTimeout(resolver, 1500); });

  function medir(s, ruta) {
    var recta = W.distancia(s.desde, s.hasta), seg = segundosEntre(s.desde, s.hasta);
    var metros = ruta ? ruta.distance : recta * FACTOR_RECTA, porRuta = !!ruta;
    // Una ruta con un rodeo enorme es que el punto cayó en otra calle
    if (porRuta && metros > recta * 5 + 2000) { metros = recta * FACTOR_RECTA; porRuta = false; }
    metros = Math.max(recta, metros);
    // No pudo andar más de lo que da el tiempo que pasó
    if (seg !== null && metros > seg * VEL_MAX) { metros = Math.max(recta, seg * VEL_MAX); porRuta = false; }
    var manejando = porRuta && ruta.duration > 0 ? ruta.duration : metros / VEL_MEDIA;
    return { metros: metros, segundos: seg !== null ? Math.min(seg, manejando) : manejando, porRuta: porRuta };
  }

  function aplicar(s, ruta) {
    var m = medir(s, ruta);
    // Si las rayitas se corrigieron después del último punto, el tanque ya trae ese gasto
    var tanqueCorregido = s.desde.tanque !== db.datos().consumo.tanque.cuando;
    var litros = window.jimnyConsumo ? window.jimnyConsumo.gastarSinVer(m.metros / 1000, tanqueCorregido) : 0;
    db.sumarRecuperados(m.metros);
    W.sumarRecuperado(m.metros, m.segundos, litros);
    conf().lista.unshift({ fecha: relojMs(), km: Math.round(m.metros / 100) / 10, litros: Math.round(litros * 100) / 100, porRuta: m.porRuta });
    if (conf().lista.length > MAX_LISTA) conf().lista.length = MAX_LISTA;
    db.guardar();
    quitar(s);
  }

  // Para pruebas desde la consola
  window.jimnyRecuperar = { estado: function () { return { guardado: g, candidato: candidato }; }, medir: medir, urlRuta: urlRuta, resolver: resolver };
})();
