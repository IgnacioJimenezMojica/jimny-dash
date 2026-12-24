/* =========================================================
   luz.js: día, atardecer/amanecer y noche en automático.

   - La hora sale del reloj de la pantalla (el del sistema), pero
     la pantalla del carro no guarda la hora apagada: ha arrancado
     el 15 de enero de 2025 y el 30 de septiembre de 2028 a las
     5:16 p. m. Por eso, en este orden:
       1. internet: la cabecera Date de la propia página (versión
          web), si el reloj está corrido más de 90 s;
       2. GPS: la hora de la posición, solo si es la de los
          satélites (llega distinta al reloj, igual dos veces);
       3. a mano: un aviso en la pantalla deja poner la hora;
       4. estimada: si el reloj no tiene sentido (antes de 2026,
          antes de lo último confirmado, meses adelante o igual a
          una hora falsa ya vista) se parte de la última hora
          confirmada hasta que llegue 1, 2 o 3.
     Solo se guarda la hora confirmada (1, 2 o 3).
   - No usa horas fijas: calcula la altura del sol para la
     ubicación (la del GPS si ya hay una, si no Ciudad de Panamá).
       sol a más de 3 grados ........ día
       entre 3 y -7 grados .......... atardecer o amanecer
       más de 7 grados bajo el horizonte ... noche
   - Sin JavaScript, el botón de luz cambia entre día y noche a mano.
   ========================================================= */
(function () {
  'use strict';

  var raiz = document.documentElement;
  var radios = { auto: document.getElementById('luz-auto'), dia: document.getElementById('luz-dia'), noche: document.getElementById('luz-noche') };
  var etiquetaFase = document.querySelector('.l-auto .fase');
  var PANAMA = { lat: 8.9824, lon: -79.5199 };
  var SOL_DIA = 3, SOL_NOCHE = -7;
  var estado = { desfase: 0, fuenteHora: 'pantalla', fase: null, elevacion: null, confiable: true, verificada: false, gpsComoReloj: null };
  // Un reloj que marque antes de 2026 está mal seguro (la pantalla arranca en enero de 2025)
  var FECHA_MINIMA = Date.UTC(2026, 0, 1);

  // ---------- Hora ----------
  function ahoraMs() { return Date.now() + estado.desfase; }
  function ahora() { return new Date(ahoraMs()); }

  var DIA = 86400000;
  // Con esta hora arrancó la pantalla de Nacho entre noviembre y diciembre de 2026 (5:16 p. m.)
  var RELOJES_FALSOS = [Date.UTC(2028, 8, 30, 22, 16, 0)];
  var ARRANQUE = Date.now();          // el reloj de la pantalla al abrir la página, tal cual

  // Última hora CONFIRMADA (internet, satélites del GPS o puesta a mano). Antes se guardaba
  // cualquier hora, y así se quedó pegada la hora falsa de la pantalla (30 de septiembre de
  // 2028, 5:16 p. m.): por eso las guardadas sin "v: 2" no se usan.
  function leerConfirmada() {
    try { var u = JSON.parse(localStorage.getItem('jimny-reloj') || 'null'); return u && u.v === 2 && u.ms > FECHA_MINIMA ? u.ms : null; } catch (e) { return null; }
  }
  function guardarConfirmada() {
    if (!estado.verificada) return;
    try { localStorage.setItem('jimny-reloj', JSON.stringify({ v: 2, ms: ahoraMs() })); } catch (e) { /* nada */ }
  }
  // Horas con las que la pantalla arranca cuando pierde el reloj (se aprenden al corregirse)
  function leerMalas() { try { var m = JSON.parse(localStorage.getItem('jimny-reloj-malo') || '[]'); return Array.isArray(m) ? m : []; } catch (e) { return []; } }
  function anotarMala(ms) {
    var m = leerMalas().filter(function (x) { return Math.abs(x - ms) > DIA; });
    m.unshift(ms);
    try { localStorage.setItem('jimny-reloj-malo', JSON.stringify(m.slice(0, 5))); } catch (e) { /* nada */ }
  }

  // ¿El reloj de la pantalla está mal? (sin internet no hay cómo saberlo seguro: se mira si
  // tiene sentido con lo último confirmado y con las horas falsas que ya se vieron)
  function relojDudoso(t) {
    if (t < FECHA_MINIMA) return 'antes de 2026';
    var conf = leerConfirmada();
    if (conf !== null && t < conf - 5 * 60000) return 'atrasado';
    if (conf !== null && t > conf + 120 * DIA) return 'adelantado meses';
    // Horas falsas ya vistas en esta pantalla (la de fábrica y las que se aprenden al corregir)
    var malas = RELOJES_FALSOS.concat(leerMalas());
    for (var i = 0; i < malas.length; i++) if (t >= malas[i] - 3600000 && t <= malas[i] + 12 * 3600000) return 'la hora falsa con que arranca la pantalla';
    return '';
  }

  // Sin hora confirmada todavía: la fecha más nueva que tenga sentido entre lo guardado
  // (lecturas del odómetro y viajes); si no hay nada, el 1 de enero de 2026
  function ultimaGuardada() {
    var mejor = FECHA_MINIMA;
    try {
      var d = JSON.parse(localStorage.getItem('jimny-db') || 'null') || {};
      var fechas = ((d.odometro && d.odometro.lecturas) || []).map(function (l) { return new Date(l.fecha).getTime(); })
        .concat((d.viajes || []).map(function (v) { return v.fin; }));
      fechas.forEach(function (t) { if (typeof t === 'number' && t > mejor && !relojDudoso(t)) mejor = t; });
    } catch (e) { /* nada */ }
    return mejor;
  }

  function fijarDesfase(ms, fuente) {
    var cambio = ms - estado.desfase;
    // Si al confirmar resulta que la pantalla arrancó más de 1 h corrida, esa hora de arranque se aprende
    if (Math.abs(ms) > 3600000) anotarMala(ARRANQUE);
    estado.desfase = ms;
    estado.fuenteHora = fuente;
    estado.confiable = true;
    estado.verificada = true;
    guardarConfirmada();
    try { window.dispatchEvent(new CustomEvent('jimny-hora', { detail: { desfase: ms, cambio: cambio, fuente: fuente } })); } catch (e) { /* nada */ }
    pintarAviso();
  }

  // Al arrancar: si el reloj no tiene sentido, se parte de la última hora confirmada
  (function () {
    try { localStorage.removeItem('jimny-desfase'); } catch (e) { /* era de una versión anterior */ }
    var motivo = relojDudoso(ARRANQUE);
    if (motivo) {
      var conf = leerConfirmada();
      estado.desfase = (conf !== null ? conf : ultimaGuardada()) - ARRANQUE;
      estado.fuenteHora = 'estimada (el reloj de la pantalla vino mal: ' + motivo + '; falta internet, GPS o ponerla a mano)';
      estado.confiable = false;
    } else {
      estado.fuenteHora = 'pantalla (sin confirmar todavía)';
    }
  })();

  // La hora del GPS. En algunos equipos es la de los satélites y en otros es el mismo reloj de
  // la pantalla: si llega igual al reloj no dice nada. Si llega distinta (más de 1 min) dos
  // veces seguidas con la misma diferencia, es la de los satélites y se usa, para adelante o
  // para atrás (así se corrige el reloj que arranca en 2025 o en 2028).
  var candidatoGPS = null;
  function horaDelGPS(ms) {
    if (typeof ms !== 'number' || ms < FECHA_MINIMA) return;
    if (estado.fuenteHora.indexOf('internet') === 0) return;      // internet manda
    var dif = ms - Date.now();
    if (Math.abs(dif) < 60000) { estado.gpsComoReloj = Math.abs(dif) < 5000; candidatoGPS = null; return; }
    if (estado.verificada && Math.abs(dif - estado.desfase) < 60000) return;  // ya está así
    if (candidatoGPS !== null && Math.abs(candidatoGPS - dif) < 5000) {
      candidatoGPS = null;
      fijarDesfase(dif, 'GPS (satélites; reloj de la pantalla corrido ' + Math.round(dif / 60000) + ' min)');
      actualizar();
    } else candidatoGPS = dif;
  }

  // Puesta a mano: hora y minutos (la fecha se deduce de la última confirmada) o fecha completa
  function ponerHora(hh, mm, fechaMs) {
    var t;
    if (typeof fechaMs === 'number') t = fechaMs;
    else {
      var base = new Date(leerConfirmada() || ahoraMs());
      base.setHours(hh, mm, 0, 0);
      t = base.getTime();
      // Si queda antes de lo último confirmado, es del día siguiente
      var conf = leerConfirmada();
      if (conf !== null && t < conf - 30 * 60000) t += DIA;
    }
    fijarDesfase(t - Date.now(), 'puesta a mano');
    actualizar();
  }

  // Aviso en la pantalla cuando la hora no se pudo confirmar: con un toque se pone a mano
  var aviso = document.querySelector('.aviso-hora');
  function pintarAviso() {
    if (!aviso) return;
    aviso.hidden = estado.confiable;
    var campo = aviso.querySelector('input');
    if (campo && !estado.confiable) { var a = ahora(); campo.value = ('0' + a.getHours()).slice(-2) + ':' + ('0' + a.getMinutes()).slice(-2); }
  }
  if (aviso) {
    var campoHora = aviso.querySelector('input');
    if (campoHora) campoHora.addEventListener('change', function () {
      var p = (campoHora.value || '').split(':');
      if (p.length >= 2) ponerHora(+p[0], +p[1]);
    });
  }

  function revisarHoraInternet() {
    if (!/^https?:$/.test(location.protocol) || !window.fetch || navigator.onLine === false) return;
    var antes = Date.now();
    fetch(location.href, { method: 'HEAD', cache: 'no-store' }).then(function (r) {
      var cabecera = r.headers.get('Date');
      if (!cabecera) return;
      var despues = Date.now();
      var servidor = new Date(cabecera).getTime() + (despues - antes) / 2;
      var diferencia = servidor - despues;
      // La cabecera solo trae segundos; menos de 90 s de diferencia no vale la pena
      var d = Math.abs(diferencia) > 90000 ? diferencia : 0;
      fijarDesfase(d, d ? 'internet (reloj de la pantalla corrido ' + Math.round(diferencia / 60000) + ' min)' : 'internet (el reloj de la pantalla está bien)');
      actualizar();
    }).catch(function () { /* sin internet: se queda con la hora de la pantalla */ });
  }

  // ---------- Ubicación ----------
  function ubicacion() {
    var g = window.jimnyGPS && window.jimnyGPS.estado && window.jimnyGPS.estado.anterior;
    if (g && g.c) return { lat: g.c.latitude, lon: g.c.longitude };
    try {
      var p = JSON.parse(localStorage.getItem('jimny-pos') || 'null');
      if (p && typeof p.lat === 'number') return p;
    } catch (e) { /* sin almacenamiento */ }
    return PANAMA;
  }

  // ---------- Altura del sol (fórmulas simplificadas del Almanaque Náutico, error menor a 1 grado) ----------
  function elevacionSol(fecha, lat, lon) {
    var rad = Math.PI / 180;
    var d = fecha.getTime() / 86400000 + 2440587.5 - 2451545.0;       // días desde el año 2000
    var g = (357.529 + 0.98560028 * d) * rad;                         // anomalía media
    var q = 280.459 + 0.98564736 * d;                                 // longitud media
    var L = (q + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * rad; // longitud eclíptica
    var e = (23.439 - 0.00000036 * d) * rad;                          // inclinación del eje
    var ar = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));      // ascensión recta
    var dec = Math.asin(Math.sin(e) * Math.sin(L));                   // declinación
    var gmst = (18.697374558 + 24.06570982441908 * d) % 24;           // hora sidérea
    var angulo = (gmst * 15 + lon) * rad - ar;                        // ángulo horario
    var alt = Math.asin(Math.sin(lat * rad) * Math.sin(dec) + Math.cos(lat * rad) * Math.cos(dec) * Math.cos(angulo));
    return alt / rad;
  }

  // ---------- Aplicar ----------
  function actualizar() {
    var fecha = ahora(), u = ubicacion();
    var elev = elevacionSol(fecha, u.lat, u.lon);
    var fase = elev > SOL_DIA ? 'dia' : (elev > SOL_NOCHE ? 'crepusculo' : 'noche');
    estado.elevacion = elev;
    estado.fase = fase;
    raiz.classList.toggle('luz-noche', fase === 'noche');
    raiz.classList.toggle('luz-crepusculo', fase === 'crepusculo');
    raiz.classList.toggle('luz-diurna', fase === 'dia');
    var nombre = { dia: 'día', noche: 'noche', crepusculo: fecha.getHours() < 12 ? 'amanecer' : 'atardecer' }[fase];
    if (etiquetaFase) etiquetaFase.textContent = nombre;
    var enAjustes = document.querySelector('.a-fase');
    if (enAjustes) enAjustes.textContent = ' (ahora: ' + nombre + ')';
  }

  function modoActual() {
    for (var m in radios) if (radios[m] && radios[m].checked) return m;
    return 'dia';
  }

  // Arranca en automático, o en el último modo que se eligió
  var modo = 'auto';
  try { modo = localStorage.getItem('jimny-luz') || 'auto'; } catch (e) { /* sin almacenamiento */ }
  if (radios[modo]) radios[modo].checked = true;

  document.addEventListener('change', function (ev) {
    if (ev.target && ev.target.name === 'luz') {
      try { localStorage.setItem('jimny-luz', modoActual()); } catch (e) { /* sin almacenamiento */ }
    }
  });

  actualizar();
  setInterval(actualizar, 60000);
  setInterval(guardarConfirmada, 60000);
  window.addEventListener('pagehide', guardarConfirmada);
  pintarAviso();
  // La hora de cada posición del GPS
  window.addEventListener('jimny-gps', function (ev) { var d = ev.detail || {}; if (!d.apagado) horaDelGPS(d.t); });
  // La primera revisión espera un poco para no competir con la carga de la página; si el
  // reloj vino atrasado se revisa enseguida
  setTimeout(revisarHoraInternet, estado.confiable ? 3000 : 500);
  setInterval(revisarHoraInternet, 6 * 3600000);
  window.addEventListener('online', revisarHoraInternet);
  // Al volver a la página (por ejemplo después de apagar el carro) se recalcula enseguida
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') actualizar(); });

  window.jimnyLuz = { estado: estado, actualizar: actualizar, elevacionSol: elevacionSol, ahora: ahora, ahoraMs: ahoraMs, FECHA_MINIMA: FECHA_MINIMA, horaDelGPS: horaDelGPS, ponerHora: ponerHora, relojDudoso: relojDudoso };
})();
