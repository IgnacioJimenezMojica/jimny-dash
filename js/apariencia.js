/* =========================================================
   apariencia.js: color del carro y estilo de la escena
   (Ajustes > Controles).

   - Colores originales del Jimny de tres puertas. El marfil, el
     amarillo y el azul también salieron con el techo negro.
   - Estilo "3D" (js/escena3d.js) o "Clásico" (los dibujos en SVG).
     Si la pantalla no puede con el 3D, se queda en Clásico y aquí
     se dice por qué.
   - Se guarda en la base de datos del carro (db.js), así también
     va en el respaldo.
   ========================================================= */
(function () {
  'use strict';

  var db = window.jimnyDB, D = window.jimny3D;
  var bloque = document.querySelector('.a-apariencia');
  if (!db || !bloque) return;

  // hex: el del botón. dibujo: el del carro clásico, sin la luz del render
  var COLORES = [
    { id: 'jungla', nombre: 'Verde selva (Jungle Green)', hex: '#5f6b55', dibujo: '#627058' },
    { id: 'blanco', nombre: 'Blanco (Superior White)', hex: '#f1f2f0' },
    { id: 'gris', nombre: 'Gris medio (Medium Gray)', hex: '#8b9091' },
    { id: 'negro', nombre: 'Negro azulado perla (Bluish Black Pearl)', hex: '#14181f', dibujo: '#20252d' },
    { id: 'plata', nombre: 'Plata metálico (Silky Silver)', hex: '#c3c7ca' },
    { id: 'marfil', nombre: 'Marfil metálico (Chiffon Ivory)', hex: '#d3c6a5', techo: true },
    { id: 'amarillo', nombre: 'Amarillo (Kinetic Yellow)', hex: '#d6df24', techo: true },
    { id: 'azul', nombre: 'Azul metálico (Brisk Blue)', hex: '#2385cd', techo: true },
  ];
  // ?estilo=clasico o ?estilo=3d en la dirección: para probar, sin cambiar lo guardado
  var forzado = (/[?&]estilo=(3d|clasico)/.exec(location.search) || [])[1] || null;

  function datos() { return db.datos().apariencia; }
  function a(n) { return bloque.querySelector('[data-a="' + n + '"]'); }
  function color() { var c = datos().color; return COLORES.filter(function (x) { return x.id === c; })[0] || COLORES[0]; }
  function estilo() { return forzado || datos().estilo; }

  function aplicar() {
    var c = color();
    document.querySelector('.carro').style.setProperty('--color-carro', c.dibujo || c.hex);
    if (!D) return;
    D.pintar(c.id + (c.techo && datos().techoNegro ? '-negro' : ''));
    if (estilo() === '3d') { if (!D.activo() && !D.motivo()) D.encender(); }
    else if (D.activo()) D.apagar();
  }

  function pintar() {
    var c = color(), caja = a('colores');
    if (!caja.children.length) COLORES.forEach(function (x) {
      var b = document.createElement('button'); b.type = 'button'; b.setAttribute('data-color', x.id); b.style.backgroundColor = x.hex; b.title = x.nombre; b.setAttribute('aria-label', x.nombre); caja.appendChild(b);
    });
    [].forEach.call(caja.children, function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-color') === c.id)); });
    a('color-nombre').textContent = c.nombre + (c.techo && datos().techoNegro ? ', techo negro' : '');
    bloque.querySelector('.a-techo').hidden = !c.techo; document.getElementById('a-techo').checked = !!datos().techoNegro;
    var en3d = !!(D && D.activo()), motivo = D ? D.motivo() || (en3d ? '' : datos().motivo || '') : 'falta el archivo de la escena 3D';
    [].forEach.call(bloque.querySelectorAll('[data-estilo-escena]'), function (b) { b.setAttribute('aria-pressed', String((b.getAttribute('data-estilo-escena') === '3d') === en3d)); });
    a('estilo-ayuda').textContent = motivo ? 'Quedó en Clásico: ' + motivo + '. Toca 3D para intentarlo otra vez.' : 'El 3D se ve mejor. Si la pantalla se pone lenta, usa el Clásico; si va muy lenta, se cambia solo.';
  }

  bloque.hidden = false;
  bloque.addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-color]'), e = ev.target.closest('[data-estilo-escena]');
    if (b) { datos().color = b.getAttribute('data-color'); db.guardar(); }
    if (e) { forzado = null; datos().estilo = e.getAttribute('data-estilo-escena'); datos().motivo = ''; db.guardar(); if (D && datos().estilo === '3d' && !D.activo()) D.encender(); }
    if (b || e) { aplicar(); pintar(); }
  });
  document.getElementById('a-techo').addEventListener('change', function (ev) { datos().techoNegro = ev.target.checked; db.guardar(); aplicar(); pintar(); });
  window.addEventListener('jimny-3d', function (ev) {
    // Si se apagó por lento, se recuerda: la próxima vez abre directo en Clásico
    var m = ev.detail && ev.detail.motivo; if (m && /lento/.test(m) && !forzado) { datos().estilo = 'clasico'; datos().motivo = m; db.guardar(); }
    pintar();
  });
  // Al importar un respaldo cambia la base de datos: se vuelve a leer
  window.addEventListener('jimny-db', function () { aplicar(); pintar(); });

  aplicar(); pintar();
  window.jimnyApariencia = { COLORES: COLORES, color: color, estilo: estilo };
})();
