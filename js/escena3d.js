/* =========================================================
   escena3d.js: la escena en 3D (estilo "3D" de Ajustes > Controles).

   El carro, los árboles, las casas y las montañas se modelaron en
   Blender y se guardaron como imágenes (carpeta img/). Aquí se
   arman con WebGL en perspectiva de verdad:
   - Todo está en metros. La cámara mira de frente al costado del
     carro, un poco adelantada y a 1,9 m de alto: por eso se ven la
     parrilla y el capó, y las ruedas siguen siendo círculos.
   - Cada objeto tiene su profundidad (z): se ve más chico y pasa más
     lento mientras más lejos está. El piso es un plano real.
   - Las ruedas giran lo que avanza el carro, y la carrocería se
     mueve con los baches y al frenar o acelerar.
   - De noche alumbran los faros, los postes y las ventanas.

   El cielo, el sol, la luna, las nubes y la lluvia siguen siendo los
   de siempre (CSS); este lienzo va encima, transparente.

   Si la pantalla no tiene WebGL, o no le da para moverlo fluido, se
   vuelve solo al estilo "Clásico" (los dibujos en SVG).
   ========================================================= */
(function () {
  'use strict';

  var raiz = document.documentElement;
  var lienzo = document.querySelector('.lienzo3d');
  var D3 = window.JIMNY_3D;                 // medidas de las imágenes (js/escena3d-datos.js)
  if (!lienzo || !D3) return;

  // ---------- Cámara (la misma con la que se hicieron las imágenes) ----------
  var CAM_ALTO = 1.9, CAM_DIST = 8, CAM_X = 5;      // metros; CAM_X: cuánto va adelante del centro del carro
  var MARCO = { x0: -2.15, x1: 2.65, z0: -0.30, z1: 2.10 };   // lo que cubre la imagen del carro
  var SOMBRA = { x0: -4.4, x1: 2.8, z0: -0.5, z1: 1.3 };
  var EJES = [0.979, -1.0235], NARIZ = 1.56, COLA = -1.51, RADIO = 0.3465, CUADROS = 24, VUELTA = Math.PI * 2 / 5; // el rin se repite cada 72 grados
  var ESCALA = 0.178;      // alto de un metro junto al carro, en altos de pantalla
  var PISO = 0.144;        // altura del piso junto al carro, desde abajo

  // ---------- Escenas ----------
  // z: profundidad en metros (0 = costado del carro). filas: de atrás hacia adelante.
  //   [z, cada cuántos m, desorden, probabilidad, [piezas], escala mínima, escala máxima]
  var ESCENAS = {
    carretera: { vel: 6.2, via: 'asfalto', lado: 'pasto', borde: [-1.25, 5.9], acera: 0, lineas: [-0.72, 2.42, 5.5, 1], tinte: [1, 1, 1], bache: 0.004,
      bruma: ['#d2e9f5', 0.010], lejos: [25, 0.05], medio: [15, 0.042], lamparas: [6.9, 26, 'lamp'],
      filas: [[46, 9, 1, 0.75, ['arbA', 'arbB', 'arbC', 'palA'], 0.9, 1.25], [27, 8, 1, 0.55, ['arbB', 'arbA', 'arbuA', 'palB'], 0.8, 1.2], [15, 9, 1, 0.55, ['arbC', 'arbF', 'palA', 'arbuA', 'arbA'], 0.8, 1.1],
        [9.6, 4, 0, 1, ['alam'], 1, 1], [8.6, 58, 0.3, 1, ['senal'], 1, 1], [8.4, 2.6, 1, 0.7, ['pasA', 'pasB', 'arbuB'], 0.9, 1.4], [6.5, 4, 0, 1, ['baranda'], 1, 1, 0.55]],
      frente: [[-1.75, 1.5, 1, 0.62, ['pasA', 'pasB'], 0.7, 1.0], [-1.55, 13, 0, 1, ['hito'], 1, 1]], trafico: 34 },
    alrededores: { vel: 3.6, via: 'asfalto', lado: 'pasto', borde: [-1.25, 5.5], acera: 7.3, lineas: [0, 2.3, 0, 2], tinte: [1.12, 1.1, 1.06], bache: 0.005,
      bruma: ['#cfe9f5', 0.010], lejos: [22, 0.045], medio: [13, 0.036], lamparas: [6.0, 19, 'lamp'],
      filas: [[40, 8, 1, 0.8, ['arbA', 'arbB', 'palA'], 0.9, 1.2], [22, 9, 1, 0.75, ['arbC', 'arbA', 'palB', 'casB', 'casD'], 0.85, 1.05], [9.4, 11.5, 0.12, 1, ['casA', 'casB', 'casC', 'casD', 'casA', 'casC', 'capi', 'casB', 'casD'], 1, 1],
        [8.6, 11.5, 0.05, 0.9, ['palA', 'arbF', 'palB', 'plat', 'arbB'], 0.72, 0.9, 1, 0.5], [7.9, 4, 0, 0.55, ['cerca'], 1, 1], [7.6, 3.1, 1, 0.55, ['arbuB', 'arbuA', 'pasA'], 0.8, 1.1]],
      frente: [[-2.0, 3.4, 1, 0.30, ['arbuB'], 0.7, 0.85]], trafico: 60 },
    ciudad: { vel: 3.3, via: 'asfalto', lado: 'acera', borde: [-1.25, 5.8], acera: 99, lineas: [0, 2.35, 0, 3], tinte: [0.93, 0.94, 0.97], bache: 0.003,
      bruma: ['#d5e6f1', 0.012], lejos: [31, 0.045], medio: [21, 0.036], lamparas: [6.3, 17, 'lamp'],
      filas: [[24, 11, 0.1, 1, ['ediD', 'ediB', 'ediA', 'ediC'], 1, 1.1], [10.2, 9.2, 0.05, 1, ['locA', 'ediC', 'locB', 'ediA', 'locC', 'ediB', 'locA', 'ediD', 'locB'], 0.92, 0.92],
        [6.9, 8.5, 0.1, 0.75, ['arbB', 'arbF', 'palB'], 0.72, 0.85, 1, 0.5], [6.8, 34, 0.1, 0.8, ['para'], 1, 1, 1, 0.25], [6.5, 12, 0.2, 0.7, ['bote'], 1, 1, 1, 0.75], [6.2, 51, 0, 1, ['sema'], 1, 1, 1, 0.1]],
      frente: [], trafico: 17 },
    barriada: { vel: 2.9, via: 'asfalto', lado: 'tierra', borde: [-1.25, 5.0], acera: 6.1, lineas: [0, 0, 0, 0], tinte: [1.02, 0.99, 0.94], bache: 0.011, parches: 1,
      bruma: ['#d9ebe9', 0.011], lejos: [26, 0.045], medio: [17, 0.036], lamparas: [0, 0, ''], postes: [5.7, 14],
      filas: [[21, 7.5, 0.4, 0.9, ['barB', 'barD', 'arbA', 'barC', 'palA'], 0.95, 1.1], [7.2, 8.6, 0.06, 1, ['barA', 'barB', 'barC', 'abar', 'barD', 'barA', 'barB', 'barC'], 1, 1],
        [6.6, 8.6, 0.05, 0.6, ['plat', 'arbuB', 'palB', 'arbuA'], 0.7, 0.9, 1, 0.5]],
      frente: [], trafico: 55 },
    tierra: { vel: 3.2, via: 'tierra', lado: 'seco', borde: [-1.5, 4.6], acera: 0, lineas: [0, 0, 0, 0], tinte: [1, 1, 1], bache: 0.022, huellas: 1, polvo: 1,
      bruma: ['#f0dfbd', 0.011], lejos: [24, 0.045], medio: [13, 0.036], lamparas: [0, 0, ''],
      filas: [[44, 11, 1, 0.6, ['secB', 'rocaC', 'cacA'], 0.9, 1.3], [25, 9, 1, 0.6, ['secB', 'matS', 'rocaC', 'cacA'], 0.8, 1.1], [13, 8, 1, 0.6, ['cacA', 'secA', 'rocaA', 'matS', 'cacB'], 0.8, 1.1],
        [8.2, 4, 0, 1, ['alamT'], 1, 1, 0.6], [7.2, 2.6, 1, 0.65, ['pasS', 'matS', 'rocaB'], 0.8, 1.2], [5.6, 4.2, 1, 0.55, ['rocaB', 'pasS'], 0.6, 1]],
      frente: [[-1.95, 2.3, 1, 0.6, ['pasS', 'rocaB', 'pasS'], 0.6, 0.9]], trafico: 0 },
    montana: { vel: 2.3, via: 'grava', lado: 'pasto', borde: [-1.45, 4.3], acera: 0, lineas: [0, 0, 0, 0], tinte: [1, 1, 1], bache: 0.034, huellas: 1,
      bruma: ['#dbe9f4', 0.013], lejos: [31, 0.045], medio: [17, 0.036], lamparas: [0, 0, ''],
      filas: [[38, 4.5, 1, 0.9, ['pinA', 'pinB', 'pinA'], 0.9, 1.25], [21, 4.6, 1, 0.75, ['pinA', 'pinB', 'penC', 'pinC'], 0.85, 1.15], [11.5, 5, 1, 0.7, ['pinB', 'pinC', 'penA', 'pinA', 'penC'], 0.75, 1.05],
        [6.8, 2.8, 1, 0.75, ['penA', 'pinC', 'penB', 'pasB', 'arbuA'], 0.6, 0.95], [5.0, 3.0, 1, 0.65, ['penB', 'pasA', 'pasB'], 0.6, 1]],
      frente: [[-1.9, 2.1, 1, 0.6, ['penB', 'pasB', 'pasA'], 0.55, 0.85]], trafico: 0 },
  };

  // El pasto se apaga un poco (más en la montaña) para que no quede chillón
  var BLANCO = [1, 1, 1], PASTO = { pasto0: [0.95, 0.84, 0.86], pasto1: [0.86, 0.80, 0.84] };

  // ---------- Utilidades ----------
  function rgb(h) { return [parseInt(h.substr(1, 2), 16) / 255, parseInt(h.substr(3, 2), 16) / 255, parseInt(h.substr(5, 2), 16) / 255]; }
  function mez(a, b, t) { return a + (b - a) * t; }
  function mez3(a, b, t) { return [mez(a[0], b[0], t), mez(a[1], b[1], t), mez(a[2], b[2], t)]; }
  function azar(i, s) { var x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return x - Math.floor(x); }
  function ruido(x, s) { var i = Math.floor(x), f = x - i; f = f * f * (3 - 2 * f); return mez(azar(i, s), azar(i + 1, s), f) * 2 - 1; }
  function limitar(x, a, b) { return x < a ? a : x > b ? b : x; }

  var gl = null, listo = false, activo = false, motivo = '';
  var P = {}, T = {}, buf, datosV, nV = 0, MAXV = 9000, CAMPOS = 11;
  var est = { d: 0, noche: 0, crep: 0, gris: 0, lluvia: 0, vel: 0, pitch: 0, sube: 0, vPitch: 0, vSube: 0, escena: null, antes: null, fundido: 1, color: null, t: 0, polvo: [], calidad: 1, faros: 0 };
  var W = 0, H = 0, S = 0, xv = 0, yh = 0, y0 = 0, xc = 0;   // tamaño, px por metro, punto de fuga, horizonte, piso

  // ---------- Sombreadores ----------
  var PRE = '#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n';
  var V_SPRITE = 'attribute vec2 aP;attribute vec2 aU;attribute vec4 aL;attribute vec3 aF;uniform vec2 uR;varying vec2 vU;varying vec4 vL;varying vec3 vF;' +
    'void main(){vU=aU;vL=aL;vF=aF;gl_Position=vec4(aP.x/uR.x*2.-1.,1.-aP.y/uR.y*2.,0.,1.);}';
  // vF: x = bruma, y = de qué atlas sale, z = cuánto se ven sus luces de noche
  var F_SPRITE = PRE + 'varying vec2 vU;varying vec4 vL;varying vec3 vF;uniform sampler2D uA,uB,uAn,uBn;uniform vec3 uNiebla;uniform float uEmi;' +
    'void main(){vec4 c;vec3 e;if(vF.y<.5){c=texture2D(uA,vU);e=texture2D(uAn,vU).rgb;}else{c=texture2D(uB,vU);e=texture2D(uBn,vU).rgb;}' +
    'vec3 k=c.rgb*vL.rgb;k=mix(k,uNiebla*c.a,vF.x);k+=e*uEmi*vF.z*(1.-vF.x*.6)*c.a;gl_FragColor=vec4(k,c.a)*vL.a;}';
  // Tira del fondo (montañas, edificios lejanos): se repite a lo ancho
  var F_TIRA = PRE + 'varying vec2 vU;varying vec4 vL;varying vec3 vF;uniform sampler2D uA,uAn;uniform vec3 uNiebla;uniform float uEmi;uniform float uBase;' +
    'void main(){vec4 c=texture2D(uA,vU);float f=clamp(vF.x+(1.-vF.y)*vF.z,0.,1.);vec3 k=mix(c.rgb*vL.rgb,uNiebla*c.a,f);k+=texture2D(uAn,vU).rgb*uEmi*c.a*(1.-f*.5);gl_FragColor=vec4(k,c.a)*vL.a*smoothstep(0.,uBase,vF.y);}';
  // Brillos y polvo: mancha suave sin imagen
  var F_BRILLO = PRE + 'varying vec2 vU;varying vec4 vL;varying vec3 vF;void main(){float a;' +
    'if(vF.x<.5){float r=length(vU);a=max(0.,1.-r);a=a*a*(vF.y>.5?1.:(1.+2.*pow(max(0.,1.-r*3.),2.)));}' +                               // redondo
    'else{float x=vU.x,y=vU.y/(.06+x*1.0);a=max(0.,1.-abs(y));a=a*a*(1.-x)*(1.-x)*smoothstep(0.,.03,x);}' +                                     // haz de faro
    'gl_FragColor=vec4(vL.rgb*vL.a*a,vF.y*vL.a*a);}';
  // Piso: de cada punto de la pantalla se saca dónde cae en el plano, en metros
  var V_PISO = 'attribute vec2 aP;uniform vec2 uR;varying vec2 vP;void main(){vP=aP;gl_Position=vec4(aP.x/uR.x*2.-1.,1.-aP.y/uR.y*2.,0.,1.);}';
  var F_PISO = PRE + 'varying vec2 vP;uniform sampler2D uVia,uLado,uAcera;uniform vec4 uC;uniform vec4 uG;uniform vec2 uBorde;uniform float uAceraZ;uniform vec4 uLin;uniform vec3 uTinte;uniform vec3 uTinteL;' +
    'uniform vec3 uAmb;uniform vec3 uNiebla;uniform float uDens;uniform float uAlfa;uniform float uFaros;uniform vec4 uLamp;uniform float uHuella;uniform float uParche;uniform float uMojado;uniform float uCarro;' +
    'float bor(float d,float a){return clamp(d/a+.5,0.,1.);}' +
    'float haz(float dx,float dz){float a=abs(dz-dx*.03)/(.35+dx*.42);return dx<0.?0.:smoothstep(1.,.12,a)*smoothstep(.15,2.2,dx)*exp(-dx*.13);}' +
    'void main(){float k=(vP.y-uC.y)/(uG.x*uC.z);k=max(k,.004);float Z=uG.y/k,z=Z-uG.y;float xr=(vP.x-uC.x)/(k*uC.z)+uG.z;float x=xr+uG.w;' +       // xr: respecto al carro
    'float az=Z*Z/(uG.y*uG.x*uC.z),ax=1./(k*uC.z);vec2 q=vec2(x,z);' +
    'vec3 lado=texture2D(uLado,q/3.6).rgb;vec3 l2=texture2D(uLado,q/23.).rgb;lado*=.55+.45*l2/max(.05,dot(l2,vec3(.333)))*1.;lado=mix(lado,texture2D(uLado,q/14.).rgb,smoothstep(10.,45.,z)*.6)*uTinteL;' +
    'float on=(uLin.w<.5||uHuella>.5)?(texture2D(uLado,q/5.).g-.5)*1.1:0.;' +
    'vec3 via=texture2D(uVia,q/3.2).rgb*uTinte;float m=texture2D(uVia,q/17.).g;via*=.72+.60*m;' +
    // roderas: más lisas y claras donde pisan las llantas
    'float r1=exp(-pow((z-.1)/.34,2.))+exp(-pow((z-1.5)/.34,2.));float r2=exp(-pow((z-2.9)/.34,2.))+exp(-pow((z-4.3)/.34,2.));' +
    'if(uHuella>.5){via*=1.+.13*r1+.08*r2;float s=sin(x*20.+z*7.);via*=1.-.07*r1*smoothstep(-.1,.8,s)*smoothstep(26.,8.,z);}else via*=1.-.07*(r1+r2);' +
    'if(uParche>.5){vec2 c=floor(q/vec2(6.3,2.1));vec2 h=fract(sin(vec2(dot(c,vec2(12.9,78.2)),dot(c,vec2(39.3,11.1))))*43758.5);vec2 f=fract(q/vec2(6.3,2.1));vec2 b=abs(f-.5-(h-.5)*.3)-vec2(.07+.09*h.x,.16+.10*h.y);float p=step(.45,h.x)*(1.-bor(max(b.x*6.3,b.y*2.1),.03+ax));via*=1.-.20*p;}' +
    // líneas pintadas
    'float g=texture2D(uVia,q/1.7).g;float gas=.70+.45*g;' +
    'if(uLin.w>.5){float an=.06;float bl=0.;if(uLin.w<1.5){bl=max(1.-bor(abs(z-uLin.x)-an,az),1.-bor(abs(z-uLin.z)-an,az));}' +
    'float fr=abs(fract(x/8.)-.5)*8.;float ra=1.-bor(fr-1.55,ax*1.5);float ce=0.;if(uLin.w<2.5)ce=(1.-bor(abs(z-uLin.y)-an,az))*ra;else ce=max(1.-bor(abs(z-uLin.y-.11)-.045,az),1.-bor(abs(z-uLin.y+.11)-.045,az));' +
    'via=mix(via,vec3(.93,.93,.90)*gas,clamp(bl,0.,1.)*.9);via=mix(via,(uLin.w>1.5&&uLin.w<2.5)?vec3(.93,.93,.90)*gas:vec3(.98,.76,.16)*gas,clamp(ce,0.,1.)*.92);}' +
    'float zz=z+on*.8;float en=bor(zz-uBorde.x,az+.02)*(1.-bor(zz-uBorde.y,az+.02));vec3 c=mix(lado,via,en);' +
    'if(uHuella<.5&&uAceraZ<.5){float tr=bor(z-uBorde.y,az)*(1.-smoothstep(uBorde.y,uBorde.y+.9,z+on))+(1.-bor(z-uBorde.x,az))*smoothstep(uBorde.x-.5,uBorde.x,z+on);c=mix(c,texture2D(uVia,q/2.1).rgb*vec3(1.22,1.12,.95),tr*.75);}' +
    'if(uAceraZ>.5){vec3 ac=texture2D(uAcera,q/2.4).rgb;float fa=bor(z-uBorde.y,az)*(1.-bor(z-uAceraZ,az));float na=1.-bor(z-uBorde.x,az);c=mix(c,ac,max(fa,na));' +
    'float cu=bor(z-uBorde.y,az)*(1.-bor(z-uBorde.y-.16,az))+(1.-bor(z-uBorde.x,az))*bor(z-uBorde.x+.16,az);c=mix(c,vec3(.80,.79,.75),cu);float so=(1.-bor(z-uBorde.y,az))*bor(z-uBorde.y+.13,az);c*=1.-.45*so;}' +
    'c*=1.-.32*uMojado*en;' +
    'vec3 luz=uAmb;float ld=xr-1.56;luz+=uFaros*vec3(1.,.90,.70)*(haz(ld,z-.33)+haz(ld,z-1.27))*1.05;luz+=uFaros*vec3(.9,.08,.04)*.30*exp(-pow((xr+2.4)/.9,2.)-pow((z-.8)/1.1,2.));' +
    'if(uLamp.y>0.){float lx=mod(x-uLamp.w+uLamp.y*.5,uLamp.y)-uLamp.y*.5;vec2 w=vec2(lx,z-uLamp.x+1.9)/vec2(4.6,3.4);luz+=uLamp.z*vec3(1.,.80,.52)*.95/(1.+pow(dot(w,w),1.5)*2.2);}' +
    'c*=luz;c+=uMojado*en*uNiebla*.16*smoothstep(0.,14.,z);float f=1.-exp(-max(0.,z-3.)*uDens);c=mix(c,uNiebla,f);gl_FragColor=vec4(c,1.)*uAlfa*smoothstep(0.,2.5,vP.y-uC.y);}';

  function programa(v, f, un, at) {
    function sh(t, s) { var o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; }
    var p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, v)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, f));
    at.forEach(function (n, i) { gl.bindAttribLocation(p, i, n); });
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    var r = { p: p }; un.forEach(function (n) { r[n] = gl.getUniformLocation(p, n); }); return r;
  }

  // ---------- Imágenes ----------
  var aniso = null, cargas = {};
  function direccion(n) { return (window.JIMNY_IMG && window.JIMNY_IMG[n]) || 'img/' + n + '.webp'; }
  function textura(n, op) {
    if (T[n]) return Promise.resolve(T[n]);
    if (cargas[n]) return cargas[n];
    cargas[n] = new Promise(function (bien, mal) {
      var im = new Image();
      im.onload = function () {
        delete cargas[n];
        if (!gl || gl.isContextLost()) { mal(new Error('sin WebGL')); return; }
        var t = gl.createTexture(), o = op || {}; gl.bindTexture(gl.TEXTURE_2D, t);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !o.opaca);
        try { gl.texImage2D(gl.TEXTURE_2D, 0, o.opaca ? gl.RGB : gl.RGBA, o.opaca ? gl.RGB : gl.RGBA, gl.UNSIGNED_BYTE, im); } catch (e) { mal(e); return; }
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, o.repS ? gl.REPEAT : gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, o.repT ? gl.REPEAT : gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.generateMipmap(gl.TEXTURE_2D);
        if (aniso && o.repT) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(4, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
        T[n] = t; bien(t);
      };
      im.onerror = function () { delete cargas[n]; mal(new Error('no cargó ' + n)); };
      im.src = direccion(n);
    });
    return cargas[n];
  }
  function borrarTextura(n) { if (T[n]) { gl.deleteTexture(T[n]); delete T[n]; } }
  function negra() { var t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0])); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); return t; }

  function cargarEscena(e) {
    var c = ESCENAS[e], l = [textura(e), textura(e + '-fondo', { repS: true }), textura('suelo-' + c.via, { opaca: true, repS: true, repT: true }), textura('suelo-' + c.lado, { opaca: true, repS: true, repT: true })];
    if (c.acera) l.push(textura('suelo-acera', { opaca: true, repS: true, repT: true }));
    if (D3.noche[e]) l.push(textura(e + '-n', { opaca: true }));
    if (D3.noche[e + '-fondo']) l.push(textura(e + '-fondo-n', { opaca: true, repS: true }));
    return Promise.all(l);
  }
  // Solo se quedan en memoria la escena actual y la anterior (cada una pesa unos MB en la pantalla)
  var recientes = [];
  function recordar(e) {
    recientes = [e].concat(recientes.filter(function (x) { return x !== e; }));
    while (recientes.length > 2) { var v = recientes.pop(); ['', '-n', '-fondo', '-fondo-n'].forEach(function (s) { borrarTextura(v + s); }); }
  }

  // ---------- Vértices ----------
  function vert(x, y, u, v, l, a, f, s, e) {
    var i = nV * CAMPOS; datosV[i] = x; datosV[i + 1] = y; datosV[i + 2] = u; datosV[i + 3] = v; datosV[i + 4] = l[0]; datosV[i + 5] = l[1]; datosV[i + 6] = l[2]; datosV[i + 7] = a; datosV[i + 8] = f; datosV[i + 9] = s; datosV[i + 10] = e; nV++;
  }
  function cuadro(x0, y0_, x1, y1, u0, v0, u1, v1, l, a, f, s, e, l2) {
    if (nV > MAXV - 6) return;
    var b = l2 || l;   // l: luz abajo, l2: luz arriba
    vert(x0, y0_, u0, v0, b, a, f, s, e); vert(x1, y0_, u1, v0, b, a, f, s, e); vert(x0, y1, u0, v1, l, a, f, s, e);
    vert(x1, y0_, u1, v0, b, a, f, s, e); vert(x1, y1, u1, v1, l, a, f, s, e); vert(x0, y1, u0, v1, l, a, f, s, e);
  }
  // Cuadro girado (para la carrocería, que cabecea)
  function giro(px, py, an, x0, yt, x1, yb, u0, v0, u1, v1, l, a, f, s, e) {
    var c = Math.cos(an), n = Math.sin(an), q = [[x0, yt, u0, v0], [x1, yt, u1, v0], [x0, yb, u0, v1], [x1, yb, u1, v1]].map(function (p) { var dx = p[0] - px, dy = p[1] - py; return [px + dx * c - dy * n, py + dx * n + dy * c, p[2], p[3]]; });
    [0, 1, 2, 1, 3, 2].forEach(function (i) { vert(q[i][0], q[i][1], q[i][2], q[i][3], l, a, f, s, e); });
  }
  function soltar(pr) {
    if (!nV) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, datosV.subarray(0, nV * CAMPOS));
    if (pr) gl.useProgram(pr.p);
    gl.drawArrays(gl.TRIANGLES, 0, nV); nV = 0;
  }
  function unir(i, t) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); }

  // ---------- Perspectiva ----------
  // x: metros respecto al centro del carro
  function kDe(z) { return CAM_DIST / (CAM_DIST + z); }
  function px(x, k) { return xv + (x - CAM_X) * k * S; }
  function py(y, k) { return yh + (CAM_ALTO - y) * k * S; }

  function medir() {
    var w = lienzo.clientWidth, h = lienzo.clientHeight; if (!w || !h) return;
    // Nunca más de 900 líneas: en pantallas chicas no se nota y ahorra bastante
    var r = Math.min(window.devicePixelRatio || 1, 900 / h, 1.5) * est.calidad;
    W = Math.max(2, Math.round(w * r)); H = Math.max(2, Math.round(h * r));
    if (lienzo.width !== W || lienzo.height !== H) { lienzo.width = W; lienzo.height = H; }
    S = H * ESCALA; xc = W * 0.45; y0 = H * (1 - PISO); yh = y0 - CAM_ALTO * S; xv = xc + CAM_X * S;
  }

  // ---------- Luz del momento ----------
  function marcado(id) { var e = document.getElementById(id); return !!(e && e.checked); }
  function luzDelMomento(dt) {
    var auto = marcado('luz-auto'), n = marcado('luz-noche') || (auto && raiz.classList.contains('luz-noche')) ? 1 : 0, c = auto && raiz.classList.contains('luz-crepusculo') ? 1 : 0;
    var g = raiz.classList.contains('clima-tormenta') ? 1 : raiz.classList.contains('clima-lluvia') ? 0.85 : raiz.classList.contains('clima-nublado') ? 0.6 : raiz.classList.contains('clima-parcial') ? 0.15 : 0;
    var ll = raiz.classList.contains('clima-lluvia') || raiz.classList.contains('clima-tormenta') ? 1 : 0, p = est.nuevo ? 1 : Math.min(1, dt * 1.6);
    est.nuevo = false; est.noche += (n - est.noche) * p; est.crep += (c - est.crep) * p; est.gris += (g - est.gris) * p; est.lluvia += (ll - est.lluvia) * p; est.faros = Math.max(est.noche, est.crep * 0.55, est.lluvia * 0.35);
  }
  function luces(c) {
    var N = est.noche, C = est.crep, G = est.gris, dia = mez3([1, 1, 1], [0.70, 0.75, 0.81], G), amb = mez3(mez3(dia, mez3([0.88, 0.68, 0.58], [0.48, 0.46, 0.52], G), C), [0.105, 0.135, 0.235], N);
    var b = mez3(rgb(c.bruma[0]), [0.70, 0.745, 0.79], Math.min(1, G * 1.15)); if (G > 0.7) b = mez3(b, [0.56, 0.60, 0.65], (G - 0.7) / 0.3 * 0.7);
    b = mez3(mez3(b, mez3([0.95, 0.63, 0.42], [0.60, 0.55, 0.58], G), C), mez3([0.125, 0.180, 0.330], [0.115, 0.145, 0.205], G), N);
    return { amb: amb, bruma: b, dens: c.bruma[1] * (1 + G * 0.9), emi: Math.max(N, C * 0.45) };
  }
  // Luz de faros y postes sobre un objeto parado en (x, z)
  function luzEn(x, z, c, L) {
    var l = [L.amb[0], L.amb[1], L.amb[2]], f = est.faros * est.noche;
    if (f > 0.01) {
      var dx = x - NARIZ; if (dx > 0.3 && dx < 26) { var a = Math.abs(z - 0.8 - dx * 0.03) / (0.6 + dx * 0.50), i = f * Math.max(0, 1 - a) * Math.exp(-dx * 0.10) * 0.95; l[0] += i; l[1] += i * 0.9; l[2] += i * 0.7; }
      if (c.lamparas[1]) { var P_ = c.lamparas[1], w = x + est.d, e = w - Math.round(w / P_) * P_, dz = z - c.lamparas[0] + 1.2, j = est.noche * 0.55 / (1 + Math.pow((e * e) / 20 + (dz * dz) / 14, 1.4)); l[0] += j; l[1] += j * 0.80; l[2] += j * 0.52; }
    }
    return l;
  }

  // ---------- Dibujar una escena ----------
  // Primera pasada: solo la sombra de cada objeto en el piso (mancha suave corrida hacia atrás, como la del sol)
  var soloSombras = false, SIN_SOMBRA = { pasA: 1, pasB: 1, pasS: 1, alam: 1, alamT: 1, baranda: 1 };
  function pieza(n, x, z, esc, c, L, a, ea, luz, espejo) {
    var m = D3.piezas[n]; if (!m) return;
    if (soloSombras) {
      if (SIN_SOMBRA[n] || z > 30) return;
      var ks = kDe(z), an = m[2] / m[4] * esc, fl = n === 'lamp' || n === 'poste' || n === 'sema' || n === 'hito' || n === 'senal', es = /^car[A-C]$/.test(n), cx = (m[2] / 2 - m[5]) / m[4] * esc, rx = (fl ? 0.55 : es ? an * 0.50 : an * 0.52) * ks * S, dz = es ? 0.9 : fl ? 0.1 : Math.min(2.2, an * 0.28), k2 = kDe(z + dz);
      brillo(px(x + (fl ? 0 : cx) - (es ? 0.1 : dz * 0.5), k2), py(0, k2), rx, [0, 0, 0], (es ? 0.95 : fl ? 0.45 : 0.62) * a * (1 - 0.45 * est.noche) * (1 - 0.35 * est.gris), 1, Math.max(2, (py(0, kDe(z - (es ? 0.35 : 0.3))) - py(0, kDe(z + dz * 2.1))) * (fl ? 0.8 : 0.62)));
      return;
    }
    var k = kDe(z), q = k * S / m[4] * esc, x0 = px(x, k) - m[5] * q, yb = py(0, k) + m[6] * q, w = m[2] * q, h = m[3] * q;
    if (x0 > W || x0 + w < 0) return;
    var A = D3.atlas[m[7]], u0 = m[0] / A[0], v0 = m[1] / A[1], u1 = (m[0] + m[2]) / A[0], v1 = (m[1] + m[3]) / A[1], f = z > 3 ? 1 - Math.exp(-(z - 3) * L.dens) : 0;
    if (espejo) { var t = u0; u0 = u1; u1 = t; }
    var l = luz || luzEn(x, z, c, L), l2 = est.noche > 0.02 ? mez3(l, L.amb, 0.55) : l;
    cuadro(x0, yb - h, x0 + w, yb, u0, v0, u1, v1, l, a, f, ea === undefined ? (m[7] === 'comun' ? 0 : 1) : ea, L.emi, l2);
  }
  // Recorre los puestos de una fila que se ven en pantalla: i es fijo en el mundo, así siempre sale lo mismo en el mismo lugar
  function recorrer(z, paso, margen, fn, corr) {
    var k = kDe(z), a = CAM_X + (0 - xv) / (k * S) - margen + est.d, b = CAM_X + (W - xv) / (k * S) + margen + est.d, i0 = Math.floor(a / paso - (corr || 0)), i1 = Math.ceil(b / paso - (corr || 0));
    for (var i = i0; i <= i1; i++) fn(i, (i + (corr || 0)) * paso - est.d);
  }
  function fila(f, j, c, L, a) {
    recorrer(f[0], f[1], 9, function (i, x) {
      if (azar(i, j + 3) > f[3]) return;
      if (f[7] !== undefined && f[7] < 1 && ruido((x + est.d) / 60, j + 40) * 0.5 + 0.5 > f[7]) return;   // tramos sin baranda o cerca
      var lista = f[4], n = lista.length > 6 ? lista[((i % lista.length) + lista.length) % lista.length] : lista[Math.floor(azar(i, j + 11) * lista.length) % lista.length];
      pieza(n, x + (azar(i, j + 5) - 0.5) * f[2] * f[1], f[0] + (azar(i, j + 9) - 0.5) * f[2] * f[0] * 0.10, mez(f[5], f[6], azar(i, j + 7)), c, L, a);
    }, f[8] || 0);
  }
  function tira(e, r, alto, vel, z, L, a, sube) {
    // r: 0 = lejos, 1 = medio. La imagen trae las dos tiras, una sobre otra
    var h = H * alto / 100, w = h * 8, u0 = (est.d * vel * S) / w, yb = yh + H * sube, v0 = r * 0.5 + 0.004, v1 = (r + 1) * 0.5 - 0.004, f = r ? 0.24 : 0.42, g = r ? 0.30 : 0.42;
    u0 -= Math.floor(u0); f += (1 - f) * est.gris * 0.35; var l = [L.amb, L.amb];
    vert(0, yb - h, u0, v0, l[0], a, f, 1, g); vert(W, yb - h, u0 + W / w, v0, l[0], a, f, 1, g); vert(0, yb, u0, v1, l[0], a, f, 0, g); vert(W, yb - h, u0 + W / w, v0, l[0], a, f, 1, g); vert(W, yb, u0 + W / w, v1, l[0], a, f, 0, g); vert(0, yb, u0, v1, l[0], a, f, 0, g);
    var p = P.tira; gl.useProgram(p.p); unir(0, T[e + '-fondo']); unir(1, T[e + '-fondo-n'] || T.negra); gl.uniform2f(p.uR, W, H); gl.uniform3fv(p.uNiebla, L.bruma); gl.uniform1f(p.uEmi, L.emi); gl.uniform1f(p.uBase, r ? 0.20 : 0.06); gl.uniform1i(p.uA, 0); gl.uniform1i(p.uAn, 1); soltar();
  }
  function usarSprites(e, L) {
    var p = P.sprite; gl.useProgram(p.p); unir(0, T.comun); unir(1, T[e]); unir(2, T['comun-n'] || T.negra); unir(3, T[e + '-n'] || T.negra);
    gl.uniform1i(p.uA, 0); gl.uniform1i(p.uB, 1); gl.uniform1i(p.uAn, 2); gl.uniform1i(p.uBn, 3); gl.uniform2f(p.uR, W, H); gl.uniform3fv(p.uNiebla, L.bruma); gl.uniform1f(p.uEmi, 1);
  }
  function brillo(x, y, r, col, a, solido, ry) { var q = ry || r; cuadro(x - r, y - q, x + r, y + q, -1, -1, 1, 1, col, a, 0, solido ? 1 : 0, 0); }
  function soltarBrillos() { gl.useProgram(P.brillo.p); gl.uniform2f(P.brillo.uR, W, H); soltar(); }

  // Cables colgando entre los postes de la barriada
  function cables(c, L, a) {
    var z = c.postes[0], paso = c.postes[1], k = kDe(z), b = D3.blanco, u = b[0], v = b[1], g = mez3([0.10, 0.11, 0.12], L.bruma, 0.12); g = [g[0] * L.amb[0], g[1] * L.amb[1], g[2] * L.amb[2]];
    recorrer(z, paso, paso, function (i, x) {
      [[-0.85, 7.98], [0.35, 7.98], [0.85, 7.98], [0, 7.08], [0.1, 6.55]].forEach(function (q, j) {
        var ant = null;
        for (var s = 0; s <= 8; s++) { var t = s / 8, X = px(x + q[0] + paso * t, k), Y = py(q[1] - 4 * (0.45 + 0.12 * j) * t * (1 - t), k), e = Math.max(0.55, 0.013 * k * S);
          if (ant) { vert(ant[0], ant[1] - e, u, v, g, a, 0, 0, 0); vert(X, Y - e, u, v, g, a, 0, 0, 0); vert(ant[0], ant[1] + e, u, v, g, a, 0, 0, 0); vert(X, Y - e, u, v, g, a, 0, 0, 0); vert(X, Y + e, u, v, g, a, 0, 0, 0); vert(ant[0], ant[1] + e, u, v, g, a, 0, 0, 0); }
          ant = [X, Y]; }
      });
    });
  }

  function piso(c, L, a) {
    var p = P.piso; gl.useProgram(p.p); unir(0, T['suelo-' + c.via]); unir(1, T['suelo-' + c.lado]); unir(2, c.acera ? T['suelo-acera'] : T.negra);
    gl.uniform1i(p.uVia, 0); gl.uniform1i(p.uLado, 1); gl.uniform1i(p.uAcera, 2); gl.uniform2f(p.uR, W, H);
    // La posición se pasa recortada para no perder precisión; 6854,4 es múltiplo de todos los dibujos que se repiten
    var d = est.d % 6854.4; gl.uniform4f(p.uC, xv, yh, S, 0); gl.uniform4f(p.uG, CAM_ALTO, CAM_DIST, CAM_X, d);
    gl.uniform2f(p.uBorde, c.borde[0], c.borde[1]); gl.uniform1f(p.uAceraZ, c.acera); gl.uniform4fv(p.uLin, c.lineas); gl.uniform3fv(p.uTinte, c.tinte); gl.uniform3fv(p.uTinteL, PASTO[c.lado + (c.huellas ? 1 : 0)] || BLANCO); gl.uniform3fv(p.uAmb, L.amb); gl.uniform3fv(p.uNiebla, L.bruma);
    gl.uniform1f(p.uDens, L.dens); gl.uniform1f(p.uAlfa, a); gl.uniform1f(p.uFaros, est.faros * est.noche); var lp = c.lamparas[1]; gl.uniform4f(p.uLamp, c.lamparas[0], lp, est.noche, lp ? d - (est.d - Math.round(est.d / lp) * lp) : 0);
    gl.uniform1f(p.uHuella, c.huellas ? 1 : 0); gl.uniform1f(p.uParche, c.parches ? 1 : 0); gl.uniform1f(p.uMojado, est.lluvia);
    [[0, yh], [W, yh], [0, H], [W, yh], [W, H], [0, H]].forEach(function (q) { vert(q[0], q[1], 0, 0, [0, 0, 0], 0, 0, 0, 0); }); soltar();
  }

  // Carros que vienen por el otro carril
  var trafico = [];
  function moverTrafico(c, dt) {
    var v = c.vel, izq = CAM_X + (0 - xv) / (kDe(3.2) * S) - 7, der = CAM_X + (W - xv) / (kDe(3.2) * S) + 7;
    trafico = trafico.filter(function (t) { t.x -= (est.vel + v * 0.85) * dt; return t.x > izq; });
    est.prox = (est.prox === undefined ? 6 : est.prox) - (est.vel + v * 0.85) * dt;
    if (c.trafico && est.prox <= 0) { trafico.push({ x: der, n: ['carA', 'carB', 'carC'][Math.floor(Math.random() * 3)] }); est.prox = c.trafico * (0.5 + Math.random() * 1.3); }
  }

  function escena(e, a, conTrafico) {
    var c = ESCENAS[e], L = luces(c); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    tira(e, 0, c.lejos[0], c.lejos[1] * 0.25, 1, L, a, 0.012);
    piso(c, L, a); tira(e, 1, c.medio[0], c.medio[1], 1, L, a, 0.030);
    // sombras de los árboles y casas, luego los objetos de atrás hacia adelante
    var lam = c.lamparas, pue = false, pos = false;
    soloSombras = true; c.filas.forEach(function (f, j) { fila(f, j, c, L, a); });
    if (lam[1]) recorrer(lam[0], lam[1], 6, function (i, x) { pieza(lam[2], x, lam[0], 1, c, L, a, 0); });
    if (c.postes) recorrer(c.postes[0], c.postes[1], 6, function (i, x) { pieza('poste', x, c.postes[0], 1, c, L, a, 0); });
    if (conTrafico) trafico.forEach(function (t) { pieza(t.n, t.x, 3.1, 1, c, L, a, 0); });
    soloSombras = false; soltarBrillos();
    usarSprites(e, L);
    c.filas.forEach(function (f, j) {
      if (lam[1] && !pue && f[0] < lam[0]) { pue = true; recorrer(lam[0], lam[1], 6, function (i, x) { pieza(lam[2], x, lam[0], 1, c, L, a, 0); }); }
      if (c.postes && !pos && f[0] < c.postes[0]) { pos = true; postes(); }
      fila(f, j, c, L, a);
    });
    function postes() { recorrer(c.postes[0], c.postes[1], 6, function (i, x) { pieza('poste', x, c.postes[0], 1, c, L, a, 0); }); cables(c, L, a); }
    if (lam[1] && !pue) recorrer(lam[0], lam[1], 6, function (i, x) { pieza(lam[2], x, lam[0], 1, c, L, a, 0); });
    if (c.postes && !pos) postes();
    if (conTrafico) trafico.forEach(function (t) { pieza(t.n, t.x, 3.1, 1, c, L, a, 0); });
    soltar(P.sprite);
    if (est.noche > 0.02) {   // resplandor de los postes y de los faros que vienen
      gl.blendFunc(gl.ONE, gl.ONE);
      if (lam[1]) recorrer(lam[0], lam[1], 6, function (i, x) { var k = kDe(lam[0] - 1.88), X = px(x, k), Y = py(7.5, k); brillo(X, Y, 0.95 * k * S, [1, 0.80, 0.52], 0.55 * est.noche * a); });
      if (conTrafico) trafico.forEach(function (t) { var k = kDe(3.25), X = px(t.x - 2.05, k), Y = py(0.70, k); brillo(X, Y, 0.62 * k * S, [1, 0.93, 0.78], 0.85 * est.noche * a); brillo(X - 1.6 * k * S, py(0, kDe(3.4)), 1.9 * k * S, [1, 0.9, 0.7], 0.20 * est.noche * a, 0, 0.22 * k * S); });
      soltarBrillos();
    }
    return L;
  }

  // ---------- El carro ----------
  function carro(c, L) {
    var u = S, X = xc, k1 = est.noche, l = [L.amb[0], L.amb[1], L.amb[2]], i;
    // De noche la carrocería no se pierde: le llega algo de la luna y de los postes que pasa
    l = mez3(l, [0.27, 0.30, 0.40], k1); if (c.lamparas[1] && k1 > 0.02) { var q = luzEn(0.4, 1.2, c, L); l = [l[0] + (q[0] - L.amb[0]) * 0.75, l[1] + (q[1] - L.amb[1]) * 0.75, l[2] + (q[2] - L.amb[2]) * 0.75]; }
    var p = P.sprite; gl.useProgram(p.p); gl.uniform1f(p.uEmi, 0); gl.uniform2f(p.uR, W, H); unir(2, T.negra); unir(3, T.negra);
    function X_(x) { return X + x * u; } function Y_(y) { return y0 - y * u; }
    // Sombra: la del sol se quita de noche o con el cielo gris; la de contacto se queda siempre
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); unir(1, T.sombra); var sol = (1 - k1) * (1 - est.gris * 0.85) * (1 - est.crep * 0.5);
    cuadro(X_(SOMBRA.x0), Y_(SOMBRA.z1), X_(SOMBRA.x1), Y_(SOMBRA.z0), 0, 0.5, 1, 1, [1, 1, 1], 0.95 - 0.25 * k1, 0, 1, 0);
    if (sol > 0.01) cuadro(X_(SOMBRA.x0), Y_(SOMBRA.z1), X_(SOMBRA.x1), Y_(SOMBRA.z0), 0, 0, 1, 0.5, [1, 1, 1], sol * 0.92, 0, 1, 0);
    soltar(p);
    // Reflejo en la calle mojada
    unir(1, T[est.texCarro]);
    if (est.lluvia > 0.02) { var o = est.lluvia * 0.30, b = [0.75 * l[0], 0.78 * l[1], 0.85 * l[2]], ya = Y_(-0.02), yb = Y_(-0.95); cuadro(X_(MARCO.x0), ya, X_(MARCO.x1), yb, 0, 1 - 0.30 / 2.4, 1, 1 - 1.55 / 2.4, b, o * 0.35, 0, 1, 0); soltar(p); }
    // Huecos de las ruedas (casi negros) y ruedas
    var r = est.d / RADIO, fr = ((r / VUELTA) % 1 + 1) % 1 * CUADROS, i0 = Math.floor(fr), t = fr - i0, giroV = est.vel / RADIO, bo = limitar((giroV - 7) / 24, 0, 0.75), R_ = D3.ruedas, bl = D3.blanco;
    unir(0, T.comun);
    for (i = 0; i < 2; i++) { var hx = EJES[i]; cuadro(X_(hx - 0.33), Y_(0.72), X_(hx + 0.40), Y_(0.44), bl[0], bl[1], bl[0], bl[1], [0.018, 0.018, 0.02], 1, 0, 0, 0); cuadro(X_(hx - 0.27), Y_(0.46), X_(hx + 0.27), Y_(0.16), bl[0], bl[1], bl[0], bl[1], [0.018, 0.018, 0.02], 1, 0, 0, 0); }
    soltar(p); unir(1, T.ruedas);
    for (i = 0; i < 2; i++) {
      var y = est.rueda[i], x0 = X_(EJES[i] + R_.x0), x1 = X_(EJES[i] + R_.x1), yt = Y_(R_.z1 + y), yb2 = Y_(R_.z0 + y);
      var dib = function (n, a) { n += i * (CUADROS + 1); var cx = n % R_.col, cy = Math.floor(n / R_.col), m = 0.5; cuadro(x0, yt, x1, yb2, (cx * R_.cel + m) / R_.w, (cy * R_.cel + m) / R_.h, ((cx + 1) * R_.cel - m) / R_.w, ((cy + 1) * R_.cel - m) / R_.h, l, a, 0, 1, 0); };
      dib(i0 % CUADROS, 1); if (t > 0.04) dib((i0 + 1) % CUADROS, t); if (bo > 0.02) dib(CUADROS, bo);
    }
    soltar(p);
    // Carrocería, con el cabeceo
    unir(1, T[est.texCarro]); var sy = est.sube * u, gx = X_(-0.03), gy = Y_(0.45) - sy;
    if (est.texAntes && est.mezcla < 1) { unir(1, T[est.texAntes]); giro(gx, gy, -est.pitch, X_(MARCO.x0), Y_(MARCO.z1) - sy, X_(MARCO.x1), Y_(MARCO.z0) - sy, 0, 0, 1, 1, l, 1, 0, 1, 0); soltar(p); unir(1, T[est.texCarro]); }
    giro(gx, gy, -est.pitch, X_(MARCO.x0), Y_(MARCO.z1) - sy, X_(MARCO.x1), Y_(MARCO.z0) - sy, 0, 0, 1, 1, l, est.texAntes ? est.mezcla : 1, 0, 1, 0); soltar(p);
    // Luces
    var F = est.faros; if (F > 0.02) {
      var cs = Math.cos(-est.pitch), sn = Math.sin(-est.pitch), pt = function (x, y, z) { var k = kDe(z), a = X + (CAM_X + (x - CAM_X) * k) * u, b = y0 - (CAM_ALTO + (y - CAM_ALTO) * k) * u - sy, dx = a - gx, dy = b - gy; return [gx + dx * cs - dy * sn, gy + dx * sn + dy * cs]; };
      gl.blendFunc(gl.ONE, gl.ONE); var f1 = pt(NARIZ, 0.88, 0.327), f2 = pt(NARIZ, 0.88, 1.263), tr = pt(COLA, 0.565, 0.02);
      if (k1 > 0.02) { var lg = 7.5 * u; [[f1, 0.17], [f2, 0.12]].forEach(function (h) { cuadro(h[0][0], h[0][1] - lg * 0.30, h[0][0] + lg, h[0][1] + lg * 0.30, 0, -0.95, 1, 1.15, [1, 0.92, 0.72], h[1] * k1, 1, 0, 0); }); }
      brillo(f2[0], f2[1], 0.30 * u, [1, 0.95, 0.82], 0.70 * F); brillo(f1[0], f1[1], 0.42 * u, [1, 0.95, 0.82], 0.95 * F); brillo(f1[0], f1[1], 0.13 * u, [1, 1, 0.95], 0.9 * F);
      brillo(tr[0], tr[1], (est.frena > 0.2 ? 0.40 : 0.27) * u, [1, 0.13, 0.07], (est.frena > 0.2 ? 1 : 0.75) * F); soltarBrillos();
    } else if (est.frena > 0.2) { gl.blendFunc(gl.ONE, gl.ONE); brillo(X_(COLA), Y_(0.565) - sy, 0.22 * u, [1, 0.13, 0.07], 0.7); soltarBrillos(); }
    // Polvo
    if (est.polvo.length) {
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); est.polvo.forEach(function (g) { var v = 1 - g.t / g.vida; brillo(X_(g.x), Y_(g.y), g.r * u, [0.82 * Math.max(l[0], 0.2), 0.66 * Math.max(l[1], 0.2), 0.46 * Math.max(l[2], 0.2)], g.a * v * Math.min(1, g.t * 7), 1, g.r * u * 0.72); }); soltarBrillos();
    }
  }
  function mover(c, dt) {
    var g = window.jimnyGPS && window.jimnyGPS.estado, ritmo = marcado('pausa') ? 0 : (g ? g.ritmo : 1), v = c.vel * ritmo, ac = (v - est.vel) / Math.max(dt, 0.008);
    if (reducido) v *= 0.5;
    est.acel = (est.acel || 0) * 0.9 + limitar(ac, -9, 9) * 0.1; est.vel = v; est.d += v * dt; est.t += dt;
    est.frena = (est.frena || 0) * 0.92 + (est.acel < -0.35 ? 0.08 : 0);
    // Baches: cada eje pasa por el mismo punto del camino en su momento
    est.rueda = est.rueda || [0, 0]; var am = c.bache * Math.min(1, v / 1.2);
    for (var i = 0; i < 2; i++) { var s = est.d + EJES[i]; est.rueda[i] = am * 0.45 * (ruido(s * 1.9, 5) + 0.6 * ruido(s * 4.3, 6)); }
    // Resortes: la carrocería sigue a los ejes con retraso, y se inclina al acelerar o frenar
    var obS = (est.rueda[0] + est.rueda[1]) * 0.5 + am * 0.9 * ruido(est.d * 0.55, 8), obP = (est.rueda[0] - est.rueda[1]) / 2.0 * 1.1 + am * 0.5 * ruido(est.d * 0.37, 9) + limitar(est.acel * 0.0042, -0.018, 0.014), n = Math.min(4, Math.ceil(dt / 0.016)), h = dt / n;
    for (i = 0; i < n; i++) { est.vSube += ((obS - est.sube) * 95 - est.vSube * 7.5) * h; est.sube += est.vSube * h; est.vPitch += ((obP - est.pitch) * 80 - est.vPitch * 7) * h; est.pitch += est.vPitch * h; }
    // Polvo de la rueda de atrás
    est.polvo = est.polvo.filter(function (q) { q.t += dt; q.x -= (v * 0.72 + 0.3) * dt; q.y += 0.34 * dt; q.r += (0.55 + v * 0.10) * dt; return q.t < q.vida; });
    if (c.polvo && !est.lluvia && v > 0.5) { est.cuota = (est.cuota || 0) + dt * (5 + v * 2.4); while (est.cuota > 1 && est.polvo.length < 40) { est.cuota--; est.polvo.push({ x: EJES[Math.random() < 0.75 ? 1 : 0] - 0.30 - Math.random() * 0.15, y: 0.10 + Math.random() * 0.12, r: 0.13 + Math.random() * 0.10, a: 0.20 + Math.random() * 0.16, vida: 1.3 + Math.random() * 1.0, t: 0 }); } }
    moverTrafico(c, dt);
  }

  // ---------- Cada cuadro ----------
  var antes = 0, pedido = 0, reducido = false, medidas = { n: 0, s: 0, malo: 0 };
  try { reducido = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { /* nada */ }
  function escenaPedida() { var r = document.querySelector('input[name="escena"]:checked'); return r ? r.id.replace('esc-', '') : 'carretera'; }
  function cambiarEscena() {
    var e = escenaPedida(); if (e === est.escena || est.pidiendo === e || !ESCENAS[e]) return;
    est.pidiendo = e;
    cargarEscena(e).then(function () { if (est.pidiendo !== e) return; est.pidiendo = null; recordar(e); est.antes = est.escena; est.escena = e; est.fundido = est.antes ? 0 : 1; }).catch(function (x) { est.pidiendo = null; fallar('no se pudieron cargar las imágenes de ' + e + ' (' + x.message + ')'); });
  }
  function dibujar() {
    var c = ESCENAS[est.escena]; medir(); gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND);
    if (est.antes && est.fundido < 1 && T[est.antes]) escena(est.antes, 1, true);
    var L = escena(est.escena, est.antes ? est.fundido : 1, !est.antes);
    if (T[est.texCarro] && T.ruedas) carro(c, L);
    if (c.frente.length) { gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); usarSprites(est.escena, L); c.frente.forEach(function (f, j) { fila(f, j + 60, c, L, 1); }); soltar(P.sprite); }
  }
  function cuadroNuevo(t) {
    pedido = 0; if (!activo) return;
    var ms = antes ? t - antes : 16; antes = t; var dt = limitar(ms / 1000, 0.001, 0.1);
    cambiarEscena();
    if (est.escena) {
      est.fundido = Math.min(1, est.fundido + dt / 0.9); if (est.fundido >= 1) est.antes = null;
      if (est.texAntes) { est.mezcla = Math.min(1, est.mezcla + dt / 0.5); if (est.mezcla >= 1) est.texAntes = null; }
      luzDelMomento(dt); mover(ESCENAS[est.escena], dt); dibujar();
      if (!raiz.classList.contains('con-3d')) raiz.classList.add('con-3d');
      vigilar(ms);
    }
    pedido = requestAnimationFrame(cuadroNuevo);
  }
  // Si va lento, primero baja la resolución y, si ni así, vuelve al estilo Clásico
  function vigilar(ms) {
    if (document.hidden || ms > 400 || est.fijo) return;
    if (est.t < 2.5) return; medidas.n++; medidas.s += ms; if (medidas.n < 90) return;
    var m = medidas.s / medidas.n; medidas.n = medidas.s = 0; est.ms = m;
    if (m > 30 && est.calidad > 0.55) { est.calidad = Math.max(0.55, est.calidad - 0.18); medidas.malo = 0; }
    else if (m > 55) { if (++medidas.malo >= 4) { fallar('la pantalla lo mueve muy lento (' + Math.round(1000 / m) + ' cuadros por segundo)'); } }
    else medidas.malo = 0;
  }
  function seguir() { if (activo && !pedido && !document.hidden) { antes = 0; pedido = requestAnimationFrame(cuadroNuevo); } }

  // ---------- Encender y apagar ----------
  function preparar() {
    if (gl) return true;
    var op = { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' };
    gl = lienzo.getContext('webgl', op) || lienzo.getContext('experimental-webgl', op); if (!gl) { motivo = 'esta pantalla no tiene WebGL'; return false; }
    try { armar(); } catch (e) { gl = null; motivo = 'WebGL no pudo arrancar (' + e.message + ')'; return false; }
    lienzo.addEventListener('webglcontextlost', function (e) { e.preventDefault(); listo = false; if (pedido) cancelAnimationFrame(pedido); pedido = 0; raiz.classList.remove('con-3d'); });
    lienzo.addEventListener('webglcontextrestored', function () { T = {}; cargas = {}; est.escena = est.antes = null; recientes = []; armar(); if (activo) arrancar(); });
    return true;
  }
  function armar() {
    var at = ['aP', 'aU', 'aL', 'aF']; aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    P.sprite = programa(V_SPRITE, F_SPRITE, ['uR', 'uA', 'uB', 'uAn', 'uBn', 'uNiebla', 'uEmi'], at); P.tira = programa(V_SPRITE, F_TIRA, ['uR', 'uA', 'uAn', 'uNiebla', 'uEmi', 'uBase'], at); P.brillo = programa(V_SPRITE, F_BRILLO, ['uR'], at);
    P.piso = programa(V_PISO, F_PISO, ['uR', 'uVia', 'uLado', 'uAcera', 'uC', 'uG', 'uBorde', 'uAceraZ', 'uLin', 'uTinte', 'uTinteL', 'uAmb', 'uNiebla', 'uDens', 'uAlfa', 'uFaros', 'uLamp', 'uHuella', 'uParche', 'uMojado'], at);
    datosV = new Float32Array(MAXV * CAMPOS); buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, datosV.byteLength, gl.DYNAMIC_DRAW);
    [[0, 2, 0], [1, 2, 2], [2, 4, 4], [3, 3, 8]].forEach(function (q) { gl.enableVertexAttribArray(q[0]); gl.vertexAttribPointer(q[0], q[1], gl.FLOAT, false, CAMPOS * 4, q[2] * 4); });
    T.negra = negra();
  }
  function arrancar() {
    est.nuevo = true;
    Promise.all([textura('comun'), textura('comun-n', { opaca: true }), textura('ruedas'), textura('sombra'), pintar(est.pedido || 'jungla')]).then(function () { listo = true; seguir(); }).catch(function (e) { fallar('no se pudieron cargar las imágenes (' + e.message + ')'); });
  }
  function encender() {
    if (activo) return true; motivo = '';
    if (!preparar()) { avisar(); return false; }
    activo = true; medidas = { n: 0, s: 0, malo: 0 };
    if (listo) seguir(); else arrancar();
    avisar(); return true;
  }
  function apagar() { activo = false; if (pedido) cancelAnimationFrame(pedido); pedido = 0; raiz.classList.remove('con-3d'); avisar(); }
  function fallar(m) { motivo = m; apagar(); }
  function avisar() { try { window.dispatchEvent(new CustomEvent('jimny-3d', { detail: { activo: activo, motivo: motivo } })); } catch (e) { /* navegador viejo */ } }
  // Color del carro: una imagen por color; se funde con la anterior
  function pintar(c) {
    if (D3.colores.indexOf(c) < 0) c = 'jungla'; est.pedido = c; if (!gl) return Promise.resolve();
    var n = 'carro-' + c; return textura(n).then(function () { if (est.pedido !== c || est.texCarro === n) return; var v = est.texCarro; est.texAntes = v || null; est.mezcla = v ? 0 : 1; est.texCarro = n; Object.keys(T).forEach(function (q) { if (/^carro-/.test(q) && q !== n && q !== v) borrarTextura(q); }); });
  }

  document.addEventListener('visibilitychange', function () { if (document.hidden) { if (pedido) cancelAnimationFrame(pedido); pedido = 0; } else if (listo) seguir(); });
  // Nubes con volumen para el cielo (se usan en CSS)
  raiz.style.setProperty('--img-nubes', 'url("' + direccion('nubes') + '")'); raiz.style.setProperty('--img-nubes-densas', 'url("' + direccion('nubes-densas') + '")');

  window.jimny3D = { encender: encender, apagar: apagar, pintar: pintar, colores: D3.colores, estado: est, dibujar: function () { dibujar(); }, activo: function () { return activo; }, listo: function () { return raiz.classList.contains('con-3d'); }, motivo: function () { return motivo; }, _escenas: ESCENAS };
})();
