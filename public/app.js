import { Motor, vistaFoto, vistaPlanta, vistaMaqueta, encuadre, anguloInicial, proyectar, rayo } from './motor.js';
import { LOFT, seVen, corta as cortaFijo } from './piso.js';
import { FOTOS } from './piso/fotos.js';
import {
  TIPOS,
  GRUPOS,
  ORDEN,
  ACABADOS,
  TELAS,
  completar,
  geometria,
  partes,
  rango,
  arrimada,
  gradosDe,
} from './muebles.js';
import { comprobar, ajustar, paredCerca, entreParedes, hueco } from './avisos.js';
import { aMundo, aLocal, poli, envuelve, acerca, coloca } from './sitio.js';
import { EJEMPLOS } from './piso/ejemplos.js';
import { nuevoId, cm, tope, num, sanear, deEjemplo, codificar, descodificar } from './disenos.js';
import { panelLuz, sanearLuz } from './panel-luz.js';
import { panelAire, sanearAire } from './panel-aire.js';

const $ = s => document.querySelector(s),
  $$ = s => [...document.querySelectorAll(s)];
const esc = s =>
  String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const espera = ms => new Promise(r => setTimeout(r, ms));
const semilla = id => {
  let h = 7;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 9973;
  return h + 1;
};
const CLAVE = 'amuebla:' + LOFT.id,
  AZUL = [28 / 255, 111 / 255, 179 / 255],
  ancha = matchMedia('(min-width:980px)');

// ---------- estado ----------
// panel: '' | 'cat' | 'editar'. silla: cuál de las sillas de la mesa elegida. ver: solo mirar, no se puede cambiar nada
// sim: qué simulación tiene el panel abierto, '' | 'luz' | 'aire'. luz y aire: sus ajustes y si están puestas
const E = { dis: [], cur: '', modo: '3d', foto: FOTOS[0]?.id, sel: null, silla: null, panel: '', ver: false, sim: '', luz: { si: false }, aire: { si: false } }; // prettier-ignore
const D = () => E.dis.find(d => d.id === E.cur) || E.dis[0],
  sel = () => E.sel && D().muebles.find(m => m.id === E.sel),
  sillasDe = m => TIPOS[m.tipo].sillas?.(m.p) || [];
function leer() {
  let g = null;
  try {
    g = JSON.parse(localStorage.getItem(CLAVE));
  } catch {}
  const l = (g?.dis || []).map(sanear).filter(Boolean);
  E.luz = { ...sanearLuz(g?.luz), si: false };
  E.aire = { ...sanearAire(g?.aire), si: false };
  if (l.length) {
    E.dis = l;
    E.cur = l.some(d => d.id === g.cur) ? g.cur : l[0].id;
    if (['3d', 'plano', ...(FOTOS.length ? ['foto'] : [])].includes(g.modo)) E.modo = g.modo;
    if (FOTOS.some(f => f.id === g.foto)) E.foto = g.foto;
    E.ver = !!g.ver && l.some(d => d.muebles.length);
    return;
  }
  E.dis = [{ id: nuevoId(), nombre: 'Mi diseño', muebles: [] }];
  E.cur = E.dis[0].id;
}
function escribir() {
  try {
    localStorage.setItem(
      CLAVE,
      JSON.stringify({ dis: E.dis, cur: E.cur, modo: E.modo, foto: E.foto, ver: E.ver, luz: E.luz, aire: E.aire }),
    );
  } catch {}
}

// historial de cambios
const H = { l: [], i: -1 };
function hito() {
  const s = JSON.stringify({ cur: E.cur, m: D().muebles });
  if (H.l[H.i] === s) return;
  H.l.splice(H.i + 1);
  H.l.push(s);
  if (H.l.length > 100) H.l.shift();
  H.i = H.l.length - 1;
}
function ir(n) {
  if (n < 0 || n >= H.l.length) return;
  H.i = n;
  const s = JSON.parse(H.l[n]);
  if (!E.dis.some(d => d.id === s.cur)) return;
  E.cur = s.cur;
  D().muebles = s.m;
  if (!sel()) E.sel = null;
  E.silla = null;
  montar();
  revisar();
  escribir();
  pintar();
  redibuja(true);
}

// ---------- vistas ----------
let motor,
  luz,
  aire,
  pend = false,
  vivo = false,
  escala = 1,
  sw = 1,
  sh = 1,
  resumen = { avisos: [], pasos: [] },
  malos = new Set();
const lz = $('#lienzo'),
  gl = $('#gl'),
  capa = $('#capa');
const Z = { '3d': { az: 0, el: 0.9, k: 1, x: LOFT.W / 2, z: LOFT.D / 2 }, plano: { k: 1, x: 0, y: 0 } },
  ZF = Object.fromEntries(FOTOS.map(f => [f.id, { k: 1, x: 0, y: 0 }]));
const zAct = () => (E.modo === 'foto' ? ZF[E.foto] : Z[E.modo]),
  vertical = () => sh > sw * 1.05,
  editando = () => E.panel === 'editar' && !ancha.matches,
  SUP = () => (editando() ? 0 : 58); // SUP: alto de las pestañas
// de noche, el fondo se apaga
let fondo = AZUL;
function ponFondo() {
  const c = luz?.calle ?? null,
    t = c === null ? 1 : tope((Math.log10(c + 1) - 0.8) / 2.4, 0, 1);
  fondo = [13, 25, 41].map((v, i) => (v / 255) * (1 - t) + AZUL[i] * t);
  $('#escena').style.background = `rgb(${fondo.map(v => Math.round(v * 255))})`;
}
function vista(modo = E.modo, w = sw, h = sh, z, foto = E.foto) {
  return modo === 'foto'
    ? vistaFoto(motor, foto, w, h, z || ZF[foto], fondo)
    : modo === 'plano'
      ? vistaPlanta(w, h, z || Z.plano, fondo, z ? 0 : SUP())
      : vistaMaqueta(w, h, z || Z['3d'], fondo, z ? 0 : SUP());
}
// la foto llena la pantalla en vertical; en horizontal se ve entera
const llenar = id => {
  const f = motor.fotos[id],
    e = Math.min(sw / f.W, sh / f.H);
  return vertical() ? Math.min(2.6, Math.max(sw / (f.W * e), sh / (f.H * e))) : 1;
};
function entero(modo) {
  if (modo === 'foto') for (const f of FOTOS) Object.assign(ZF[f.id], { k: llenar(f.id), x: 0, y: 0, mano: false });
  else if (modo === 'plano') Object.assign(Z.plano, { k: 1, x: 0, y: 0, mano: false });
  else {
    const a = anguloInicial(sw, sh);
    Object.assign(Z['3d'], a, { k: 1, x: LOFT.W / 2, z: LOFT.D / 2, mano: false, d0: encuadre(sw, sh, a, SUP()) });
  }
}
// al pasar la pantalla de alta a ancha, la maqueta se da la vuelta a la vista de todos
let nGira = 0;
function gira3d() {
  const z = Z['3d'],
    de = { az: z.az, el: z.el },
    n = ++nGira,
    t0 = performance.now(),
    dur = E.modo !== '3d' || matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : 420;
  entero('3d');
  if (!dur) return;
  const a = { az: z.az, el: z.el },
    cuadro = t => {
      if (n !== nGira || G) return;
      const u = tope((t - t0) / dur, 0, 1),
        e = u * u * (3 - 2 * u);
      for (const k of ['az', 'el']) z[k] = de[k] + (a[k] - de[k]) * e;
      z.d0 = encuadre(sw, sh, z, SUP());
      vivo = u < 1;
      redibuja();
      if (u < 1) requestAnimationFrame(cuadro);
    };
  cuadro(t0);
}
function medir() {
  const r = lz.getBoundingClientRect();
  if (r.width < 10 || r.height < 10 || (Math.abs(r.width - sw) < 1 && Math.abs(r.height - sh) < 1)) return;
  const v0 = vertical(),
    antes = sw > 1;
  sw = r.width;
  sh = r.height;
  for (const f of FOTOS)
    if (motor.fotos[f.id] && !ZF[f.id].mano) Object.assign(ZF[f.id], { k: llenar(f.id), x: 0, y: 0 });
  if (!antes) entero('3d');
  else if (v0 !== vertical() && !Z['3d'].mano && E.panel !== 'editar') gira3d();
  else Z['3d'].d0 = encuadre(sw, sh, Z['3d'], SUP());
  limites();
}
function limites() {
  const z = zAct();
  if (E.modo === '3d') {
    z.el = tope(z.el, 0.12, 1.5);
    z.k = tope(z.k, 0.6, 5);
    z.x = tope(z.x, 0, LOFT.W);
    z.z = tope(z.z, 0, LOFT.D);
  } else {
    z.k = tope(z.k, 1, 6);
    const v = vista(),
      w = v.caja ? v.caja[2] : ((v.vertical ? LOFT.D : LOFT.W) + 1) * v.esc,
      h = v.caja ? v.caja[3] : ((v.vertical ? LOFT.W : LOFT.D) + 1) * v.esc,
      mx = Math.max(0, (w - sw) / 2),
      my = Math.max(0, (h - (sh - (v.caja ? 0 : SUP()))) / 2);
    z.x = tope(z.x, -mx, mx);
    z.y = tope(z.y, -my, my);
  }
  const am = E.modo === 'foto' && z.k > 1.03,
    b = $('#todo');
  b.hidden = editando() || (E.modo === 'foto' ? !am && !vertical() : !z.mano);
  b.textContent = E.modo === 'foto' ? (am ? 'Foto entera' : 'Ampliar') : 'Ver entero';
  redibuja();
}
let tAnt = 0;
function pedir() {
  if (!pend && motor) {
    pend = true;
    requestAnimationFrame(tick);
  }
}
function tick(t) {
  pend = false;
  if (!motor || document.hidden || sw < 10) return;
  if (G?.t === 'mueve' && G.act) paso();
  const seg = (t - tAnt) / 1000;
  if (vivo) {
    const dt = t - tAnt;
    if (dt > 45 && dt < 400) escala = Math.max(0.5, escala - 0.07);
    else if (dt < 21) escala = Math.min(1, escala + 0.01);
  }
  tAnt = t;
  const dpr = Math.min(devicePixelRatio || 1, 2) * (vivo ? escala : 1),
    w = Math.max(2, Math.round(sw * dpr)),
    h = Math.max(2, Math.round(sh * dpr));
  if (gl.width !== w || gl.height !== h) {
    motor.r.setSize(w, h, false);
    motor.tocar();
  }
  if (motor.fotograma(vista(), w, h, vivo, Math.min(0.1, seg)) && (!vivo || motor.aire)) pedir();
}
function redibuja(sombra) {
  motor?.tocar(sombra);
  pintarCapa();
  pedir();
}

// ---------- muebles en el motor ----------
const claves = new Map();
function pintarMueble(m, ab) {
  const k = JSON.stringify(m.p) + (ab ?? '');
  if (claves.get(m.id) !== k) {
    motor.poner(m.id, geometria(m.tipo, m.p, semilla(m.id), ab), TIPOS[m.tipo].separa);
    claves.set(m.id, k);
  }
  motor.mover(m.id, m.x, m.p.y || 0, m.z, m.giro);
}
function montar() {
  if (!motor) return;
  const ids = new Set(D().muebles.map(m => m.id));
  for (const id of [...motor.items.keys()])
    if (!ids.has(id)) {
      motor.quitar(id);
      claves.delete(id);
    }
  D().muebles.forEach(m => pintarMueble(m));
  luz?.rehace();
  aire?.rehace();
}
function revisar() {
  resumen = comprobar(D().muebles);
  malos = new Set(resumen.avisos.filter(a => a.nivel === 2).flatMap(a => a.ids));
  marcas();
}
// tras un cambio terminado
function tras() {
  hito();
  revisar();
  luz.rehace();
  aire.rehace();
  escribir();
  pintar();
  redibuja(true);
}

// cinta en el suelo alrededor del mueble elegido; en rojo, los que chocan
function marcas() {
  if (!motor) return;
  const l = [],
    s = sel(),
    az = [0.012, 0.16, 0.45],
    ro = [0.62, 0.035, 0.012];
  const tira = (m, r, col) => {
    const e = 0.012,
      w = 0.055,
      a = { x0: r.x0 - e, x1: r.x1 + e, z0: r.z0 - e, z1: r.z1 + e };
    for (const q of [
      { x0: a.x0 - w, x1: a.x1 + w, z0: a.z0 - w, z1: a.z0 },
      { x0: a.x0 - w, x1: a.x1 + w, z0: a.z1, z1: a.z1 + w },
      { x0: a.x0 - w, x1: a.x0, z0: a.z0, z1: a.z1 },
      { x0: a.x1, x1: a.x1 + w, z0: a.z0, z1: a.z1 },
    ])
      l.push({ p: poli(giraComo(m, r), corre(r, q)), color: col, alfa: 0.96 });
  };
  // una silla girada se marca girada: se dibuja como un mueble aparte, con su centro y su giro
  const centro = r => [(r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2],
    giraComo = (m, r) => {
      if (!r.g) return m;
      const [x, z] = aMundo(m, ...centro(r));
      return { x, z, giro: m.giro + r.g };
    },
    corre = (r, q) => {
      if (!r.g) return q;
      const [x, z] = centro(r);
      return { x0: q.x0 - x, x1: q.x1 - x, z0: q.z0 - z, z1: q.z1 - z };
    };
  const suelo = m => {
    const r = partes(m.tipo, m.p).filter(r => !r.silla && r.y0 < 0.5);
    return r.length ? r : [{ x0: -m.p.w / 2, x1: m.p.w / 2, z0: -m.p.d / 2, z1: m.p.d / 2 }];
  };
  for (const m of D().muebles) if (malos.has(m.id) && m !== s) for (const r of suelo(m).slice(0, 1)) tira(m, r, ro);
  if (s && E.silla !== null) for (const r of partes(s.tipo, s.p)) r.n === E.silla && tira(s, r, az);
  else if (s) for (const r of suelo(s)) tira(s, r, malos.has(s.id) ? ro : az);
  motor.marcas(l);
}

// ---------- anotaciones del plano: puertas y distancias (solo se miran, no se tocan) ----------
function medidas4(m) {
  const [x0, z0, x1, z1] = envuelve(m),
    cx = (x0 + x1) / 2,
    cz = (z0 + z1) / 2,
    ob = LOFT.fijos.filter(f => !f.leve && f.y0 < m.p.h).map(f => f.p),
    r = [];
  if (!TIPOS[m.tipo].suelo)
    for (const o of D().muebles)
      if (o !== m && !TIPOS[o.tipo].suelo) {
        const [a, b, c, d] = envuelve(o);
        ob.push([
          [a, b],
          [c, b],
          [c, d],
          [a, d],
        ]);
      }
  for (const [dx, dz, o, lim] of [
    [-1, 0, [x0, cz], x0],
    [1, 0, [x1, cz], LOFT.W - x1],
    [0, -1, [cx, z0], z0],
    [0, 1, [cx, z1], LOFT.D - z1],
  ]) {
    let d = lim;
    for (const p of ob) {
      const s = cortaFijo([o[0], 0, o[1]], [dx, 0, dz], { p, y0: -1, y1: 1 });
      if (s !== null && s < d) d = s;
    }
    if (d > 0.025) r.push({ a: o, b: [o[0] + dx * d, o[1] + dz * d], d });
  }
  return r;
}
function pintarCapa() {
  if (!motor || sw < 10) return;
  let s = '';
  if (E.modo === 'plano') {
    const v = vista(),
      P = (x, z) => proyectar(v, [x, 0.02, z], sw, sh),
      L = (a, b, c) =>
        `<path d="M${a.x.toFixed(1)} ${a.y.toFixed(1)}L${b.x.toFixed(1)} ${b.y.toFixed(1)}" fill="none" stroke-linecap="round" ${c}/>`;
    for (const p of LOFT.puertas) {
      if (p.corredera) {
        s += L(P(...p.eje), P(...p.cierre), 'stroke="#14171a" stroke-opacity=".6" stroke-width="2.5"');
        continue;
      }
      const e = P(...p.eje),
        a = P(...p.abre),
        c = P(...p.cierre),
        r = p.r * v.esc,
        g = (a.x - e.x) * (c.y - e.y) - (a.y - e.y) * (c.x - e.x) > 0 ? 1 : 0;
      s += `<path d="M${e.x} ${e.y}L${a.x} ${a.y}A${r} ${r} 0 0 ${g} ${c.x} ${c.y}" fill="none" stroke="#14171a" stroke-opacity=".6" stroke-width="1.5"/>`;
    }
    const m = sel();
    if (m)
      for (const c of medidas4(m)) {
        const a = P(...c.a),
          b = P(...c.b);
        s +=
          L(a, b, 'stroke="#fff" stroke-width="5" stroke-opacity=".85"') +
          L(a, b, 'stroke="#1c6fb3" stroke-width="2.5"');
        const x = (a.x + b.x) / 2,
          y = (a.y + b.y) / 2,
          t = cm(c.d) + ' cm',
          w = t.length * 7.6 + 12;
        if (Math.hypot(a.x - b.x, a.y - b.y) > 18)
          s += `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><rect x="${-w / 2}" y="-12" width="${w}" height="24" rx="5" fill="#1c6fb3" stroke="#fff" stroke-width="1.5"/><text y="5" text-anchor="middle" fill="#fff" font-family="Barlow,sans-serif" font-weight="600" font-size="14.5">${t}</text></g>`;
      }
  }
  capa.innerHTML = s;
}

// ---------- qué mueble hay bajo el dedo ----------
function corta(o, d, r) {
  let a = 0,
    b = 1e9;
  for (const [k, lo, hi] of [
    [0, r.x0, r.x1],
    [1, r.y0, r.y1],
    [2, r.z0, r.z1],
  ]) {
    if (Math.abs(d[k]) < 1e-9) {
      if (o[k] < lo || o[k] > hi) return null;
      continue;
    }
    let u = (lo - o[k]) / d[k],
      w = (hi - o[k]) / d[k];
    if (u > w) [u, w] = [w, u];
    a = Math.max(a, u);
    b = Math.min(b, w);
    if (a > b) return null;
  }
  return a;
}
// recuadro que ocupa en pantalla un mueble o una sola de sus sillas
function enPantalla(m, v, n = null) {
  let q = [9e9, 9e9, -9e9, -9e9];
  for (const r of partes(m.tipo, m.p)) {
    if (n !== null && r.n !== n) continue;
    for (const [X, Z] of poli(m, r))
      for (const y of [r.y0, r.y1]) {
        const p = proyectar(v, [X, y, Z], sw, sh);
        if (p.w < 0.1) return null;
        q = [Math.min(q[0], p.x), Math.min(q[1], p.y), Math.max(q[2], p.x), Math.max(q[3], p.y)];
      }
  }
  return q;
}
// qué parte de un mueble queda a la vista, de 0 a 1. En una foto cuenta la foto entera, y nada si hay una pared delante
function aLaVista(m, v) {
  const q = enPantalla(m, v),
    [x, y, w, h] = v.caja || [0, 0, sw, sh],
    parte = (a, b, c, d) => Math.max(0, Math.min(b, d) - Math.max(a, c)) / Math.max(1, b - a);
  if (!q || (v.modo === 'foto' && !seVen(v.ojo, [m.x, (m.p.y || 0) + m.p.h / 2, m.z]))) return 0;
  return parte(q[0], q[2], x, x + w) * parte(q[1], q[3], y, y + h);
}
const fuera = (q, x, y) => Math.hypot(Math.max(q[0] - x, 0, x - q[2]), Math.max(q[1] - y, 0, y - q[3]));
const tocado = (x, y, dedo) => bajoDedo(x, y, dedo)?.m || null;
// { m, n }: el mueble y, si lo tocado es una de sus sillas, cuál
function bajoDedo(x, y, dedo) {
  const v = vista(),
    { o, d } = rayo(v, x, y, sw, sh),
    s = sel();
  // el elegido manda si es pequeño y el dedo cae cerca: un dedo tapa más que una silla
  if (dedo && s && !TIPOS[s.tipo].suelo) {
    const q = enPantalla(s, v, E.silla);
    if (q && q[2] - q[0] < 90 && q[3] - q[1] < 120 && fuera(q, x, y) < 16 && (E.silla !== null || !sillasDe(s).length))
      return { m: s, n: E.silla };
  }
  let tapa = 1e9;
  if (E.modo !== 'plano')
    for (const f of LOFT.fijos) {
      if (f.leve || (E.modo === '3d' && !f.suelto)) continue;
      const t = cortaFijo(o, d, f);
      if (t !== null) tapa = Math.min(tapa, t);
    }
  let mejor = null;
  for (const m of D().muebles) {
    const a = aLocal(m, o[0], o[2]),
      b = aLocal(m, o[0] + d[0], o[2] + d[2]),
      O = [a[0], o[1], a[1]],
      V = [b[0] - a[0], d[1], b[1] - a[1]];
    for (const r of partes(m.tipo, m.p)) {
      let t = corta(O, V, { ...r, x0: r.x0 - 0.02, x1: r.x1 + 0.02, z0: r.z0 - 0.02, z1: r.z1 + 0.02 });
      if (t === null || t > tapa + 0.03) continue;
      if (TIPOS[m.tipo].suelo) t += 60;
      // en la maqueta la parte alta de un tabique se transparenta: se elige lo que se ve detrás
      else if (E.modo === '3d' && TIPOS[m.tipo].separa && O[1] + V[1] * t > 1) t += 30;
      if (!mejor || t < mejor.t) mejor = { t, m, n: r.n ?? null };
    }
  }
  if (mejor && !TIPOS[mejor.m.tipo].suelo) return mejor;
  // nada justo debajo: vale el mueble más cercano al dedo
  let c = null;
  for (const m of D().muebles) {
    if (TIPOS[m.tipo].suelo) continue;
    const q = enPantalla(m, v);
    if (!q) continue;
    const e = fuera(q, x, y);
    if (e < (dedo ? 20 : 5) && (!c || e < c.e)) c = { e, m, n: null };
  }
  return c || mejor;
}
// punto del suelo que hay bajo el dedo o, con «alto», el que está a esa altura: el techo, para lo que cuelga de él
function enSuelo(x, y, alto = 0) {
  const { o, d } = rayo(vista(), x, y, sw, sh),
    s = Math.sign(alto - o[1]) || -1,
    t = (alto - o[1]) / (s * Math.max(s * d[1], 0.035));
  return [o[0] + d[0] * (s * d[1] > 0.035 ? t : Math.min(t, 14)), o[2] + d[2] * (s * d[1] > 0.035 ? t : Math.min(t, 14))]; // prettier-ignore
}
// punto de la pared que hay bajo el dedo, con su altura
function enMuro(x, y) {
  const { o, d } = rayo(vista(), x, y, sw, sh);
  let m = null;
  for (const p of LOFT.paredes) {
    const c = d[0] * p.n[0] + d[2] * p.n[1],
      t = ((p.a[0] - o[0]) * p.n[0] + (p.a[1] - o[2]) * p.n[1]) / c;
    if (c > -0.01 || t <= 0 || (m && t > m.t)) continue;
    const X = o[0] + d[0] * t,
      Y = o[1] + d[1] * t,
      Q = o[2] + d[2] * t,
      L = Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]),
      s = ((X - p.a[0]) * (p.b[0] - p.a[0]) + (Q - p.a[1]) * (p.b[1] - p.a[1])) / L;
    if (s > -0.05 && s < L + 0.05 && Y > 0 && Y < LOFT.H) m = { t, x: X, y: Y, z: Q };
  }
  return m;
}

// ---------- gestos: arrastrar un mueble lo mueve, arrastrar fuera gira o desplaza la vista ----------
const dedos = new Map();
let G = null,
  tocaSuelo = false;
const pos = e => {
    const r = lz.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  },
  boton = e => e.target.closest?.('button');
function pista(t, ms = 3600) {
  const p = $('#pista');
  p.innerHTML = t ? `<span>${esc(t)}</span>` : '';
  clearTimeout(pista.t);
  if (t && ms) pista.t = setTimeout(() => (p.innerHTML = ''), ms);
}
// sin esto, la app que contiene la página puede quedarse con el gesto y cortar el arrastre
for (const t of ['touchstart', 'touchmove'])
  lz.addEventListener(
    t,
    e => {
      if (!boton(e) && e.cancelable) e.preventDefault();
    },
    { passive: false },
  );
function agarrar(m, p, n = null) {
  const q = n === null ? null : sillasDe(m)[n],
    [x, z] = q ? aMundo(m, q[0], q[1]) : [m.x, m.z],
    c = TIPOS[m.tipo].cuelga,
    alto = c === 'techo' ? m.p.y + m.p.h : c === 'pared' ? m.p.y + m.p.h / 2 : 0;
  return { t: 'mueve', m, n: q ? n : null, p, u: p, a: proyectar(vista(), [x, alto, z], sw, sh), alto };
}
lz.addEventListener('pointerdown', e => {
  if (boton(e) || !motor) return;
  e.preventDefault();
  document.activeElement?.blur?.();
  try {
    lz.setPointerCapture(e.pointerId);
  } catch {}
  if (e.isPrimary) dedos.clear();
  const p = pos(e);
  dedos.set(e.pointerId, p);
  if (dedos.size === 2) {
    if (G?.t === 'mueve' && G.act) soltar();
    const [a, b] = [...dedos.values()];
    G = {
      t: 'pinza',
      d: Math.hypot(a.x - b.x, a.y - b.y),
      c: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      z: { ...zAct() },
    };
    return;
  }
  if (dedos.size > 2) return;
  const dedo = e.pointerType !== 'mouse',
    q = e.button || E.ver ? null : bajoDedo(p.x, p.y, dedo);
  if (q) {
    // las sillas van con su mesa. Tocar una cuando la mesa ya está elegida la suelta: a partir de ahí se arrastra sola
    G = agarrar(q.m, p, E.sel === q.m.id && E.silla !== null ? q.n : null);
    G.toca = E.sel === q.m.id ? q.n : null;
    G.dedo = dedo;
    lz.classList.add('lleva');
  } else G = { t: 'vista', p, z: { ...zAct() }, boton: e.button, may: e.shiftKey };
});
lz.addEventListener('pointermove', e => {
  if (!motor) return;
  const p = pos(e);
  if (!dedos.has(e.pointerId)) {
    if (e.pointerType === 'mouse' && !G) lz.classList.toggle('sobre', !E.ver && !boton(e) && !!tocado(p.x, p.y));
    return;
  }
  dedos.set(e.pointerId, p);
  if (!G) return;
  if (G.t === 'pinza') {
    if (dedos.size < 2) return;
    const [a, b] = [...dedos.values()];
    vivo = true;
    zoom(G.z, Math.hypot(a.x - b.x, a.y - b.y) / G.d, G.c, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    return;
  }
  const dx = p.x - G.p.x,
    dy = p.y - G.p.y;
  if (!G.act) {
    if (Math.hypot(dx, dy) < (e.pointerType === 'mouse' ? 3 : 6)) return;
    G.act = vivo = true;
    if (G.t === 'mueve' && (E.sel !== G.m.id || E.silla !== G.n)) elegir(G.m.id, G.n);
  }
  if (G.t === 'mueve') {
    G.u = p;
    G.alt = e.altKey;
    pedir();
  } else {
    const z = zAct(),
      z0 = G.z;
    z.mano = true;
    if (E.modo === '3d') {
      if (G.boton || G.may) panea(z, z0, dx, dy);
      else {
        z.az = z0.az - dx * 0.007;
        z.el = tope(z0.el + dy * 0.006, 0.12, 1.5);
        z.d0 = encuadre(sw, sh, z, SUP()); // un piso alargado ocupa más de lado: que siga cabiendo al girarlo
      }
    } else {
      z.x = z0.x + dx;
      z.y = z0.y + dy;
    }
    limites();
  }
});
// un paso del arrastre por fotograma; cerca del borde, la vista ampliada se desplaza sola
function paso() {
  const { u, p, a, m } = G,
    z = zAct();
  if (E.modo !== '3d' && z.k > 1.03) {
    const b = 34,
      v = 7,
      x0 = z.x,
      y0 = z.y;
    if (u.x < b) z.x += v;
    if (u.x > sw - b) z.x -= v;
    if (u.y < b) z.y += v;
    if (u.y > sh - b) z.y -= v;
    if (z.x !== x0 || z.y !== y0) {
      limites();
    }
  }
  const px = a.x + u.x - p.x,
    py = a.y + u.y - p.y,
    cuelga = TIPOS[m.tipo].cuelga,
    muro = cuelga === 'pared' && E.modo !== 'plano' && enMuro(px, py),
    [x, y] = muro ? [muro.x, muro.z] : enSuelo(px, py, G.alto);
  if (G.n !== null) llevarSilla(m, G.n, x, y);
  else if (cuelga) {
    // en la pared se mueve también a lo alto, de centímetro en centímetro
    if (muro) m.p = { ...m.p, y: tope(cm(muro.y - m.p.h / 2) / 100, 0.1, LOFT.H - m.p.h) };
    Object.assign(m, ajustar(m, x, y, D().muebles, !G.alt));
    motor.mover(m.id, m.x, m.p.y, m.z, m.giro);
    luz.lleva();
  } else {
    if (!G.alt && !m.libre && TIPOS[m.tipo].pared && !(m.p.y > 0)) {
      // de espaldas a la pared que tenga cerca, si girado cabe ahí
      const w = paredCerca(m, x, y, D().muebles),
        q = w && w.giro !== m.giro && acerca({ ...m, giro: w.giro }, x, y);
      if (q && Math.hypot(q[0] - x, q[1] - y) < 0.6) m.giro = w.giro;
    }
    Object.assign(m, ajustar(m, x, y, D().muebles, !G.alt));
    motor.mover(m.id, m.x, m.p.y || 0, m.z, m.giro);
    if (deLuz(m)) luz.lleva();
  }
  malos = new Set(
    comprobar(D().muebles, m.id)
      .avisos.filter(a => a.nivel === 2)
      .flatMap(a => a.ids),
  );
  marcas();
  motor.tocar(true);
  pintarCapa();
}
// mueve una silla de una mesa sin mover la mesa
function llevarSilla(m, n, X, Z, a) {
  const T = TIPOS[m.tipo],
    l = sillasDe(m).map(q => [...q]),
    [x, z] = aLocal(m, X, Z);
  let q = [x, z, a ?? l[n][2]];
  if (a === undefined) q = arrimada(q, m.p);
  const suelta = {
      tipo: 'silla',
      giro: (m.giro + gradosDe(q[2])) % 360,
      p: completar('silla', { tipo: T.estiloSilla(m.p) }),
    },
    s = acerca(suelta, ...aMundo(m, q[0], q[1]));
  if (!s) return;
  l[n] = [...aLocal(m, ...s), q[2]];
  m.p = T.conSillas(m.p, l);
  pintarMueble(m);
}
function soltar() {
  const g = G;
  G = null;
  vivo = false;
  lz.classList.remove('lleva');
  if (!g) return;
  if (g.t === 'mueve') {
    if (!g.act) return elegir(g.m.id, g.toca);
    G = g;
    paso();
    G = null;
    if (!E.usado) {
      E.usado = 1;
      pista('');
    }
    return tras();
  }
  if (g.t === 'vista' && !g.act && !g.boton) {
    if (E.ver) return tocarVer(g.p);
    const s = sel();
    if (tocaSuelo && s) {
      const [x, y] = enSuelo(g.p.x, g.p.y, TIPOS[s.tipo].cuelga === 'techo' ? LOFT.H : 0);
      if (E.silla !== null) llevarSilla(s, E.silla, x, y);
      else Object.assign(s, ajustar(s, x, y, D().muebles));
      pintarMueble(s);
      return tras();
    }
    return elegir(null);
  }
  redibuja();
}
lz.addEventListener('pointerup', e => {
  if (!dedos.has(e.pointerId)) return;
  const p = pos(e);
  if (G?.t === 'mueve') G.u = p;
  dedos.delete(e.pointerId);
  if (G?.t === 'pinza') {
    G = null;
    vivo = false;
    dedos.clear();
    redibuja();
  } else soltar();
});
lz.addEventListener('pointercancel', e => {
  if (!dedos.has(e.pointerId)) return;
  dedos.delete(e.pointerId);
  const g = G;
  if (g?.t !== 'mueve') {
    G = null;
    vivo = false;
    redibuja();
    return;
  }
  // algo ajeno a la página ha cortado el arrastre: queda la alternativa de tocar el sitio
  if (g.act) soltar();
  else {
    G = null;
    vivo = false;
    elegir(g.m.id, g.toca);
  }
  tocaSuelo = true;
  pista('Toca el suelo donde quieras ponerlo', 6000);
});
lz.addEventListener('contextmenu', e => e.preventDefault());
lz.addEventListener(
  'wheel',
  e => {
    if (!motor || boton(e)) return;
    e.preventDefault();
    const p = pos(e);
    zoom({ ...zAct() }, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0014)), p, p);
    vivo = true;
    clearTimeout(lz.r);
    lz.r = setTimeout(() => {
      vivo = false;
      redibuja();
    }, 160);
  },
  { passive: false },
);
function zoom(z0, f, c0, c1) {
  const z = zAct();
  z.mano = true;
  if (E.modo === '3d') {
    z.k = z0.k * f;
    panea(z, z0, c1.x - c0.x, c1.y - c0.y);
  } else {
    const k = tope(z0.k * f, 1, 6),
      r = k / z0.k;
    z.k = k;
    z.x = c1.x - sw / 2 - (c0.x - sw / 2 - z0.x) * r;
    z.y = c1.y - sh / 2 - (c0.y - sh / 2 - z0.y) * r;
  }
  limites();
}
function panea(z, z0, dx, dy) {
  const e = (z0.d0 * 0.46) / z0.k / sh,
    c = Math.cos(z0.az),
    s = Math.sin(z0.az),
    a = -dx * e,
    b = (-dy * e) / Math.max(0.35, Math.sin(z0.el));
  z.x = z0.x + a * c + b * s;
  z.z = z0.z - a * s + b * c;
}

// ---------- editar o solo ver ----------
function quehacer(ver) {
  if (E.panel === 'editar') cerrarEditar();
  pista('');
  Object.assign(E, { ver, panel: '', sel: null, silla: null });
  escribir();
  marcas();
  pintar(true);
  medir();
  redibuja();
}
// en el modo Ver, tocar no elige nada: abre y cierra lo que se pueda abrir
function tocarVer(p) {
  const m = tocado(p.x, p.y, true);
  if (m && deLuz(m)) encender(m);
  else if (m && abrible(m)) abrir(m);
}

// ---------- acciones ----------
function elegir(id, n = null) {
  if ((E.sel !== id || E.silla !== n) && E.panel === 'editar') cerrarEditar();
  if (id && E.sel !== id && !E.vistoSillas && sillasDe(D().muebles.find(m => m.id === id)).length > 1) {
    E.vistoSillas = 1;
    pista('Toca una silla para moverla sola', 4500);
  }
  E.sel = id;
  E.silla = n;
  if (id && E.panel === 'cat') E.panel = '';
  marcas();
  pintar(true);
  redibuja();
}
function anadir(tipo) {
  const m = { id: nuevoId(), tipo, x: LOFT.centro[0], z: LOFT.centro[1], giro: 0, p: completar(tipo) };
  E.panel = '';
  const foto = E.modo === 'foto',
    entera = f => vista('foto', sw, sh, { k: 1, x: 0, y: 0 }, f),
    v = foto ? entera(E.foto) : vista();
  Object.assign(
    m,
    hueco(m, D().muebles, c => aLaVista(c, v)),
  );
  D().muebles.push(m);
  pintarMueble(m);
  E.sel = m.id;
  E.silla = null;
  // si en esta foto no hay sitio para él, se pasa a la que mejor lo enseña
  let otra = foto && aLaVista(m, v) < 0.3;
  if (otra) {
    const [k, f] = FOTOS.map(f => [aLaVista(m, entera(f.id)), f.id]).sort((a, b) => b[0] - a[0])[0];
    if (k < 0.3) modo('3d');
    else {
      otra = f !== E.foto;
      E.foto = f;
      fotoSel();
    }
  }
  // en el móvil la foto no cabe entera: se corre lo justo para que se vea lo que se acaba de poner
  const q = E.modo === 'foto' && enPantalla(m, vista()),
    mete = (a, b, l) => (b - a > l - 24 ? (l - a - b) / 2 : a < 12 ? 12 - a : b > l - 12 ? l - 12 - b : 0);
  if (q) {
    zAct().x += mete(q[0], q[2], sw);
    zAct().y += mete(q[1], q[3], sh);
    limites();
  }
  tras();
  if (otra) pista('En la otra foto no cabía, aquí se ve mejor', 5000);
  else if (!E.usado) pista('Arrástralo para colocarlo', 7000);
  return m;
}
function quitar(m) {
  if (E.panel === 'editar') cerrarEditar();
  if (E.silla !== null) {
    const l = sillasDe(m).filter((_, i) => i !== E.silla);
    m.p = TIPOS[m.tipo].conSillas(m.p, l);
    E.silla = null;
    pintarMueble(m);
    return tras();
  }
  const l = D().muebles;
  l.splice(l.indexOf(m), 1);
  motor.quitar(m.id);
  claves.delete(m.id);
  E.sel = null;
  tras();
}
// gira sin salirse: se aparta lo justo de la pared. Con «g» se prueba ese giro; si no cabe, devuelve false
function ponGiro(m, g) {
  const giro = ((g % 360) + 360) % 360,
    q = coloca({ ...m, giro });
  if (!q || Math.hypot(q.x - m.x, q.z - m.z) > 1.2) return false;
  Object.assign(m, { giro, ...q, libre: true });
  pintarMueble(m);
  return true;
}
const NOGIRA = 'Girado no cabe aquí. Llévalo a un sitio más amplio';
function girar(m, g) {
  if (E.silla !== null) {
    const q = sillasDe(m)[E.silla];
    llevarSilla(m, E.silla, ...aMundo(m, q[0], q[1]), q[2] - (Math.sign(g) * Math.PI) / 4);
    return tras();
  }
  const base = Math.round(m.giro / 15) * 15;
  // si de lado no cabe, el siguiente que quepa
  if (![1, 2, 3].some(k => ponGiro(m, base + g * k))) pista(NOGIRA, 4000);
  tras();
}
function duplicar(m) {
  const n = { ...m, id: nuevoId(), p: { ...m.p } },
    [x0, z0, x1, z1] = envuelve(m),
    w = x1 - x0,
    d = z1 - z0;
  let mejor = null;
  for (const [a, b] of [
    [w, 0],
    [-w, 0],
    [0, d],
    [0, -d],
    [w + 0.1, d],
    [0.3, 0.3],
  ]) {
    const c = { ...n, ...ajustar(n, m.x + a, m.z + b, [], false) },
      s = comprobar([...D().muebles, c], c.id).avisos.reduce((t, q) => t + (q.nivel === 2 ? 10 : 1), 0);
    if (!mejor || s < mejor[0]) mejor = [s, c];
  }
  D().muebles.push(mejor[1]);
  pintarMueble(mejor[1]);
  E.sel = n.id;
  E.silla = null;
  tras();
}
// todas las sillas a su sitio de partida
function recolocar(m) {
  E.silla = null;
  if (m.p.sil) m.p = { ...m.p, sil: '' };
  const q = acerca(m, m.x, m.z);
  if (q) [m.x, m.z] = q;
  pintarMueble(m);
  tras();
}
// encender y apagar una lámpara
const deLuz = m => !!TIPOS[m.tipo].luces && TIPOS[m.tipo].campos.some(c => c.k === 'on' && (!c.si || c.si(m.p)));
function encender(m) {
  m.p = { ...m.p, on: !m.p.on };
  pintarMueble(m);
  tras();
}
let anim = 0;
const abrible = m => TIPOS[m.tipo].campos.some(c => c.k === 'abierto' && (!c.si || c.si(m.p)));
function abrir(m) {
  m.p.abierto = !m.p.abierto;
  const a = m.p.abierto ? 0 : 1,
    b = 1 - a,
    t0 = performance.now(),
    dur = matchMedia('(prefers-reduced-motion:reduce)').matches ? 1 : 380,
    n = ++anim;
  if (m.tipo === 'sofa') {
    pintarMueble(m);
    return tras();
  }
  vivo = true;
  const cuadro = t => {
    if (n !== anim) return;
    const u = Math.min(1, (t - t0) / dur),
      e = u * u * (3 - 2 * u);
    pintarMueble(m, Math.max(0.001, a + (b - a) * e));
    motor.tocar(true);
    pedir();
    if (u < 1) requestAnimationFrame(cuadro);
    else {
      vivo = false;
      claves.delete(m.id);
      pintarMueble(m);
      tras();
    }
  };
  requestAnimationFrame(cuadro);
}
// Cambia una medida u opción. Si así no cabe donde está, una medida se queda en lo más que cabe y una opción no cambia
function cambiar(m, k, v, fin) {
  const T = TIPOS[m.tipo],
    c = T.campos.find(c => c.k === k),
    antes = m.p,
    con = v => {
      const p = { ...antes, [k]: v };
      T.alCambiar?.(p, k, antes);
      return completar(m.tipo, p);
    },
    talla = p =>
      partes(m.tipo, p).reduce(
        (a, r) => [Math.max(a[0], -r.x0), Math.max(a[1], r.x1), Math.max(a[2], -r.z0), Math.max(a[3], r.z1)],
        [0, 0, 0, 0],
      ),
    t0 = talla(antes),
    [ux, uz] = aMundo({ ...m, x: 0, z: 0 }, 0, 1);
  // sitio que tendría con esas medidas, sin apartarse más de lo que ha crecido
  const prueba = p => {
    const f = T.pared || T.cuelga === 'pared' ? (p.d - antes.d) / 2 : 0, // si crece de fondo, la espalda se queda en su sitio
      x = m.x + ux * f,
      z = m.z + uz * f,
      q = coloca({ ...m, p }, x, z),
      crece = talla(p).reduce((s, t, i) => s + Math.abs(t - t0[i]), 0);
    return q && Math.hypot(q.x - x, q.z - z) <= crece + 0.02 ? { p, ...q } : null;
  };
  let r = prueba(con(v));
  if (!r && (c?.t === 'cm' || c?.t === 'n')) {
    const u = c.t === 'cm' ? 100 : 1;
    let a = Math.round(antes[k] * u),
      b = Math.round(v * u);
    while (Math.abs(b - a) > 1) {
      const n = Math.round((a + b) / 2),
        q = prueba(con(n / u));
      if (q) [a, r] = [n, q];
      else b = n;
    }
    pista('Aquí ya no cabe más. Llévalo a un sitio más amplio', 3500);
  } else if (!r) pista('Así no cabe aquí. Llévalo antes a un sitio más amplio', 4500);
  if (r) Object.assign(m, r);
  pintarMueble(m);
  if (fin) return tras();
  marcas();
  $('#fMed').textContent = medidas(m);
  vivo = true;
  redibuja(true);
  clearTimeout(cambiar.t);
  cambiar.t = setTimeout(() => {
    vivo = false;
    redibuja(true);
  }, 200);
}
// alarga un separador hasta lo que tenga a cada lado
function dePared(m) {
  const e = entreParedes(m, D().muebles);
  if (!e) return pista('Aquí no cabe. Muévelo un poco y prueba otra vez', 5000);
  m.p = completar(m.tipo, { ...m.p, w: e.w });
  m.x = e.x;
  m.z = e.z;
  pintarMueble(m);
  tras();
}
// en el móvil, al cambiar un mueble la vista se acerca a él y luego vuelve
let zAntes = null;
function editar(m) {
  pista('');
  E.panel = 'editar';
  zAntes = { modo: E.modo, z: { ...zAct() }, foto: E.foto };
  pintar(true);
  medir();
  acercar(m);
}
function acercar(m) {
  if (ancha.matches) return;
  const z = zAct();
  if (E.modo === '3d') Object.assign(z, { x: m.x, z: m.z, k: 1.75 });
  else {
    Object.assign(z, { k: E.modo === 'foto' ? Math.max(1.3, llenar(E.foto)) : 1.9, x: 0, y: 0 });
    const q = proyectar(vista(), [m.x, m.p.h / 2, m.z], sw, sh);
    if (q.w > 0.1) {
      z.x = sw / 2 - q.x;
      z.y = sh / 2 - q.y;
    }
  }
  limites();
}
function cerrarEditar() {
  E.panel = '';
  pintar();
  if (zAntes) {
    const z = zAntes.modo === 'foto' ? ZF[zAntes.foto] : Z[zAntes.modo];
    Object.assign(z, zAntes.z);
    zAntes = null;
  }
  medir();
  Z['3d'].d0 = encuadre(sw, sh, Z['3d'], SUP());
  limites();
}

// ---------- panel del mueble ----------
const titulo = m => (m.tipo === 'otro' ? m.p.nombre : TIPOS[m.tipo].nombre),
  // de lo que cuelga interesa el tamaño, no la caja que ocupa
  medidas = ({ tipo, p }) => (TIPOS[tipo].cuelga ? `${cm(p.w)} cm` : `${cm(p.w)} × ${cm(p.d)} × ${cm(p.h)} cm`);
const listaAvisos = l =>
  l
    .map(
      a =>
        `<button class="fila" ${a.ids.length ? `data-ir="${a.ids[0]}"` : ''}><i class="n${a.nivel}"></i><b>${esc(a.txt)}</b></button>`,
    )
    .join('');
function pintar(arriba) {
  const s = sel(),
    app = $('#app'),
    n = D().muebles.length,
    cp = $('#campos');
  if (!s && E.panel === 'editar') E.panel = '';
  app.toggleAttribute('data-ver', E.ver);
  $$('.quehacer button').forEach(b => b.setAttribute('aria-selected', (b.dataset.v === '1') === E.ver));
  app.toggleAttribute('data-sel', !!s);
  app.toggleAttribute('data-editar', E.panel === 'editar');
  app.toggleAttribute('data-cat', E.panel === 'cat');
  app.dataset.sim = E.sim;
  $('#bLuz').setAttribute('aria-pressed', E.luz.si);
  $('#bAire').setAttribute('aria-pressed', E.aire.si);
  $('#nomDis').textContent = D().nombre;
  $('#bCmp').hidden = E.dis.length < 2;
  $('#deshacer').disabled = H.i <= 0;
  $('#rehacer').disabled = H.i >= H.l.length - 1;
  $('#pieT').innerHTML = E.ver
    ? 'Arrastra para mirar alrededor. Toca un armario para abrirlo'
    : n
      ? 'Toca un mueble para girarlo, cambiarlo o quitarlo'
      : 'El loft está vacío. ' +
        (EJEMPLOS.length ? '<button class="lk" data-ej>Ver un ejemplo</button>' : 'Empieza por el mueble más grande');
  const na = resumen.avisos.length,
    ch = $('#aviso');
  ch.hidden = !na || E.ver;
  ch.className = 'flota' + (na && resumen.avisos[0].nivel === 2 ? ' n2' : '');
  ch.lastElementChild.textContent = na === 1 ? '1 aviso' : na + ' avisos';
  const y = cp.scrollTop,
    foco = document.activeElement?.id;
  $('#acts').hidden = !s;
  $('#fX').hidden = !s;
  if (s) {
    const una = E.silla !== null;
    $('#fNom').textContent = una ? 'Silla' : titulo(s);
    $('#fMed').textContent = una ? 'Arrástrala para moverla sola' : medidas(s);
    for (const a of ['recolocar', 'entera']) $(`[data-a=${a}]`).hidden = !una;
    for (const a of ['editar', 'copiar']) $(`[data-a=${a}]`).hidden = una;
    $('[data-a=recolocar]').disabled = !s.p.sil;
    $('[data-a=entera] span').textContent = titulo(s) + ' entera';
    const ab = $('[data-a=abrir]');
    ab.hidden = una || !abrible(s);
    ab.lastElementChild.textContent = s.p.abierto ? 'Cerrar' : 'Abrir';
    const lu = $('[data-a=luz]');
    lu.hidden = una || !deLuz(s);
    lu.lastElementChild.textContent = s.p.on ? 'Apagar' : 'Encender';
    lu.classList.toggle('on', !!s.p.on);
    $('[data-a=girar]').hidden = !una && !gira(s);
    $('#bEditar').setAttribute('aria-pressed', E.panel === 'editar');
    $('#bEditar').lastElementChild.textContent = E.panel === 'editar' ? 'Listo' : 'Cambiar';
    if (E.panel === 'editar' || ancha.matches) cp.innerHTML = campos(s);
  } else if (ancha.matches) {
    $('#fNom').textContent = n ? (n === 1 ? '1 mueble' : n + ' muebles') : 'Loft vacío';
    $('#fMed').textContent = '';
    cp.innerHTML = n
      ? listaAvisos(resumen.avisos) +
        D()
          .muebles.map(
            m => `<button class="fila" data-ir="${m.id}"><b>${esc(titulo(m))}</b><small>${medidas(m)}</small></button>`,
          )
          .join('')
      : '<p style="color:var(--sua);padding:10px 0 6px">Arrastra un mueble de la izquierda hasta el loft para empezar.</p>' +
        (EJEMPLOS.length ? '<button class="btn" data-ej>Ver un ejemplo</button>' : '');
  }
  cp.scrollTop = arriba ? 0 : y;
  if (foco) document.getElementById(foco)?.focus({ preventScroll: true });
}
const PORC = (v, a, b) => (((v - a) / (b - a)) * 100).toFixed(1) + '%';
function campo(c, m) {
  const v = m.p[c.k],
    [min, max] = rango(c, m.p),
    id = 'c-' + c.k,
    L = esc(c.l),
    l = L.toLowerCase();
  if (c.t === 'cm') {
    const a = cm(min),
      b = cm(max),
      n = cm(v);
    return `<div class="f fila2"><label for="${id}">${L}</label><div class="pas"><button data-k="${c.k}" data-paso="-1" aria-label="Menos ${l}">−</button><input id="${id}" data-k="${c.k}" data-cm type="number" inputmode="numeric" min="${a}" max="${b}" value="${n}"><span>cm</span><button data-k="${c.k}" data-paso="1" aria-label="Más ${l}">+</button></div><input type="range" id="${id}-r" data-k="${c.k}" min="${a}" max="${b}" step="1" value="${n}" style="--v:${PORC(n, a, b)}" aria-label="${L}"></div>`;
  }
  if (c.t === 'n')
    return `<div class="f fila2"><span class="l">${L}</span><div class="pas"><button data-k="${c.k}" data-paso="-1" aria-label="Menos ${l}">−</button><output>${v}</output><button data-k="${c.k}" data-paso="1" aria-label="Más ${l}">+</button></div></div>`;
  if (c.t === 'op')
    return `<div class="f"><span class="l">${L}</span><div class="ops" role="group" aria-label="${L}">${c.o.map(([a, t]) => `<button data-k="${c.k}" data-v="${a}" aria-pressed="${a === v}">${t}</button>`).join('')}</div></div>`;
  if (c.t === 'si')
    return `<div class="f fila2"><span class="l" id="${id}">${L}</span><button class="sw" role="switch" data-k="${c.k}" data-sw aria-checked="${!!v}" aria-labelledby="${id}"></button></div>`;
  if (c.t === 'aca' || c.t === 'tela') {
    const T = c.tabla || (c.t === 'aca' ? ACABADOS : TELAS),
      prop = String(v)[0] === '#';
    return `<div class="f"><span class="l">${L}</span><div class="cols" role="group" aria-label="${L}">${Object.entries(
      T,
    )
      .map(
        ([a, [n, h]]) =>
          `<button data-k="${c.k}" data-v="${a}" aria-pressed="${a === v}" aria-label="${n}" title="${n}"><i style="--c:${h}"></i></button>`,
      )
      .join(
        '',
      )}<label title="Otro color" ${prop ? 'aria-pressed="true"' : ''}><i ${prop ? `style="background:${esc(v)}"` : ''}></i><input type="color" id="${id}" data-k="${c.k}" value="${prop ? esc(v) : '#8899aa'}" aria-label="Otro color para ${l}"></label></div></div>`;
  }
  return `<div class="f"><label for="${id}">${L}</label><input type="text" id="${id}" data-k="${c.k}" maxlength="30" value="${esc(v)}"></div>`;
}
// lo redondo que cuelga del techo y lo que va en la pared no se giran
const gira = m => !TIPOS[m.tipo].cuelga || (TIPOS[m.tipo].cuelga === 'techo' && m.p.w !== m.p.d);
const campoGiro = g =>
  `<div class="f fila2"><label for="c-giro">Giro</label><div class="pas"><button data-gir="-15" aria-label="Girar 15 grados a la izquierda">−</button><input id="c-giro" type="number" inputmode="numeric" min="0" max="359" value="${Math.round(g)}"><span>°</span><button data-gir="15" aria-label="Girar 15 grados a la derecha">+</button></div></div>`;
function campos(m) {
  if (E.silla !== null) return campoGiro(gradosDe(sillasDe(m)[E.silla][2]));
  return (
    listaAvisos(resumen.avisos.filter(a => a.ids.includes(m.id))).replace(/data-ir="[^"]*"/g, 'disabled') +
    (TIPOS[m.tipo].separa ? '<button class="btn" id="bEntre">Ajustar de pared a pared</button>' : '') +
    (m.p.sil ? '<button class="btn" id="bRecoloca">Recolocar las sillas</button>' : '') +
    (TIPOS[m.tipo].dato ? `<p class="dato">${TIPOS[m.tipo].dato(m.p)}</p>` : '') +
    TIPOS[m.tipo].campos
      .filter(c => c.k !== 'abierto' && (!c.si || c.si(m.p)))
      .map(c => campo(c, m))
      .join('') +
    (gira(m) ? campoGiro(m.giro) : '')
  );
}
// giro escrito o por pasos, del mueble o de la silla elegida
function giraA(m, g) {
  if (E.silla !== null) {
    const q = sillasDe(m)[E.silla];
    llevarSilla(m, E.silla, ...aMundo(m, q[0], q[1]), (-g * Math.PI) / 180);
  } else if (!ponGiro(m, g)) pista(NOGIRA, 4000);
  tras();
}
const cp = $('#campos');
cp.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  const m = sel(),
    d = b.dataset;
  if ('ej' in d) return ponEjemplo();
  if (d.ir) return elegir(d.ir);
  if (!m) return;
  if (b.id === 'bEntre') return dePared(m);
  if (b.id === 'bRecoloca') return recolocar(m);
  if (d.gir) return giraA(m, (E.silla === null ? m.giro : gradosDe(sillasDe(m)[E.silla][2])) + +d.gir);
  const c = TIPOS[m.tipo].campos.find(c => c.k === d.k);
  if (!c) return;
  if ('sw' in d) return cambiar(m, c.k, !m.p[c.k], true);
  if (d.v !== undefined) return cambiar(m, c.k, d.v, true);
  if (d.paso) {
    const s = +d.paso,
      [min, max] = rango(c, m.p),
      v =
        c.t === 'cm'
          ? tope((cm(m.p[c.k]) + s * (cm(m.p[c.k]) % 5 || c.max < 0.8 ? 1 : 5)) / 100, min, max)
          : tope(m.p[c.k] + s, min, max);
    if (v !== m.p[c.k]) cambiar(m, c.k, v, true);
  }
});
cp.addEventListener('input', e => {
  const i = e.target,
    k = i.dataset.k,
    m = sel();
  if (!m || !k) return;
  if (i.type === 'range') {
    i.style.setProperty('--v', PORC(+i.value, +i.min, +i.max));
    document.getElementById('c-' + k).value = i.value;
    cambiar(m, k, i.value / 100, false);
  } else if (i.type === 'color') {
    i.previousElementSibling.style.background = i.value;
    cambiar(m, k, i.value, false);
  } else if (i.type === 'text') {
    m.p[k] = i.value.slice(0, 30) || 'Otro mueble';
    $('#fNom').textContent = m.p[k];
  }
});
cp.addEventListener('change', e => {
  const i = e.target,
    k = i.dataset.k,
    m = sel();
  if (!m) return;
  if (i.id === 'c-giro') return giraA(m, num(i.value, 0));
  if (!k) return;
  const c = TIPOS[m.tipo].campos.find(c => c.k === k);
  if (c.t === 'cm') cambiar(m, k, tope(num(i.value, cm(m.p[k])) / 100, ...rango(c, m.p)), true);
  else if (i.type === 'color') cambiar(m, k, i.value, true);
  else tras();
});
$('#acts').addEventListener('click', e => {
  const a = e.target.closest('[data-a]')?.dataset.a,
    m = sel();
  if (!m || !a) return;
  ({
    girar: () => girar(m, 90),
    abrir: () => abrir(m),
    luz: () => encender(m),
    editar: () => (E.panel === 'editar' ? cerrarEditar() : editar(m)),
    copiar: () => duplicar(m),
    quitar: () => quitar(m),
    recolocar: () => recolocar(m),
    entera: () => elegir(m.id),
  })[a]();
});
$('#fX').onclick = () => elegir(null);
$$('.quehacer').forEach(
  q =>
    (q.onclick = e => {
      const b = e.target.closest('button');
      if (b && motor) quehacer(b.dataset.v === '1');
    }),
);
$('#bAdd').onclick = () => {
  E.panel = 'cat';
  pintar();
  $('#cat .sube').scrollTop = 0;
  $('#catX').focus({ preventScroll: true });
};

// ---------- luz según la hora ----------
function simular(cual) {
  if (E.panel === 'editar') cerrarEditar();
  E.panel = '';
  E.sim = E.sim === cual ? '' : cual;
  if (E.sim && !E[E.sim].si) {
    E[E.sim].si = true;
    (E.sim === 'luz' ? luz : aire).pon(E[E.sim]);
  }
  if (E.sim) elegir(null);
  escribir();
  pintar();
  medir();
}
$('#bLuz').onclick = () => motor && simular('luz');
$('#bAire').onclick = () => motor && simular('aire');
const ponerPaneles = () => {
  luz = panelLuz($('#luz'), {
    motor,
    muebles: () => D().muebles,
    nombre: m => esc(titulo(m)),
    encender,
    elegir: m => (E.ver ? null : elegir(m.id)),
    anadir() {
      if (E.ver) quehacer(false);
      verGrupo(GRUPOS.findIndex(g => g[0] === 'Lámparas'));
      E.panel = 'cat';
      pintar();
    },
    pinta(v) {
      ponFondo();
      vivo = v;
      redibuja(true);
    },
    guarda: escribir,
    cierra: () => simular('luz'),
    quita() {
      E.luz.si = false;
      luz.pon(null);
      simular('luz');
    },
  });
  aire = panelAire($('#aire'), {
    motor,
    muebles: () => D().muebles,
    pinta: () => pedir(),
    guarda: escribir,
    cierra: () => simular('aire'),
    quita() {
      E.aire.si = false;
      aire.pon(null);
      simular('aire');
    },
  });
};
$('#catX').onclick = $('#velo').onclick = () => {
  E.panel = '';
  pintar();
  $('#bAdd').focus({ preventScroll: true });
};
$('#pie').addEventListener('click', e => {
  if (e.target.closest('[data-ej]')) ponEjemplo();
});
ancha.addEventListener('change', () => {
  if (E.panel === 'editar') cerrarEditar();
  E.panel = '';
  pintar();
});

// ---------- catálogo: tocar añade; con ratón también se arrastra ----------
function verGrupo(g) {
  $$('#grupos button').forEach((b, i) => b.setAttribute('aria-pressed', i === g));
  $('.cats').innerHTML = GRUPOS[g][1]
    .map(t => {
      const i = ORDEN.indexOf(t);
      return `<button class="cat" data-nuevo="${t}"><i style="background-position:${-(i % 4) * 104}px ${-(i >> 2) * 78}px"></i>${TIPOS[t].nombre}</button>`;
    })
    .join('');
  $('#cat .sube').scrollTop = 0;
}
$('#grupos').innerHTML = GRUPOS.map(([t], i) => `<button data-g="${i}">${t}</button>`).join('');
$('#grupos').onclick = e => {
  const b = e.target.closest('[data-g]');
  if (b) verGrupo(+b.dataset.g);
};
verGrupo(0);
$('.cats').addEventListener('click', e => {
  const b = e.target.closest('[data-nuevo]');
  if (b && motor) anadir(b.dataset.nuevo);
});
$('.cats').addEventListener('pointerdown', e => {
  const b = e.target.closest('[data-nuevo]');
  if (!b || e.pointerType !== 'mouse' || e.button || !motor) return;
  const x0 = e.clientX,
    y0 = e.clientY;
  let m = null;
  const mv = ev => {
    if (!m && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 8) return;
    document.body.style.cursor = 'grabbing';
    const p = pos(ev);
    if (!m) {
      if (p.x < 0 || p.y < 0 || p.x > sw || p.y > sh) return;
      const alto = TIPOS[b.dataset.nuevo].cuelga === 'techo' ? LOFT.H : 0,
        q = enSuelo(p.x, p.y, alto);
      m = { id: nuevoId(), tipo: b.dataset.nuevo, x: q[0], z: q[1], giro: 0, p: completar(b.dataset.nuevo) };
      D().muebles.push(m);
      pintarMueble(m);
      E.sel = m.id;
      vivo = true;
      G = { t: 'mueve', act: true, m, n: null, p, u: p, a: p, alto };
    }
    G.u = p;
    G.alt = ev.altKey;
    pedir();
  };
  const up = () => {
    removeEventListener('pointermove', mv);
    removeEventListener('pointerup', up);
    document.body.style.cursor = '';
    if (m) {
      addEventListener(
        'click',
        ev => {
          ev.stopPropagation();
          ev.preventDefault();
        },
        { capture: true, once: true },
      );
      E.usado = 1;
      soltar();
    }
  };
  addEventListener('pointermove', mv);
  addEventListener('pointerup', up);
});

// ---------- diseños ----------
const nombreLibre = b => {
  let n = b,
    i = 2;
  while (E.dis.some(d => d.nombre === n)) n = `${b} ${i++}`;
  return n;
};
function usar(d) {
  if (E.panel === 'editar') cerrarEditar();
  E.cur = d.id;
  E.sel = E.silla = null;
  E.panel = '';
  if (!d.muebles.length) E.ver = false; // un loft vacío es para empezar a colocar
  H.l = [];
  H.i = -1;
  montar();
  tras();
}
function nuevo(d) {
  E.dis.push(d);
  usar(d);
}
function ponEjemplo() {
  const e = EJEMPLOS.find(e => !E.dis.some(d => d.nombre === e.nombre)) || EJEMPLOS[0],
    d = deEjemplo(e),
    vacio = !D().muebles.length;
  d.nombre = nombreLibre(e.nombre);
  nuevo(d);
  if (vacio) pista('Es un ejemplo. Tu diseño vacío sigue guardado', 4500);
}
const minis = new Map(),
  firma = d => JSON.stringify(d.muebles.map(m => [m.tipo, m.x, m.z, m.giro, m.p]));
const cuantos = d =>
    d.muebles.length ? (d.muebles.length === 1 ? '1 mueble' : d.muebles.length + ' muebles') : 'Vacío',
  paraMotor = d => d.muebles.map(m => ({ ...m, sem: semilla(m.id) }));
function pintarDis() {
  $('#lDis').innerHTML = E.dis
    .map(
      d =>
        `<div class="dis${d.id === E.cur ? ' sel' : ''}" data-d="${d.id}"><button data-abre><div class="h"></div><span><b>${esc(d.nombre)}</b><small>${cuantos(d)}</small></span></button>${d.id === E.cur ? `<div class="mas"><button class="btn" data-nom>Cambiar nombre</button><button class="btn" data-dup>Duplicar</button><button class="btn" data-bor>${E.dis.length > 1 ? 'Borrar' : 'Vaciar'}</button></div>` : ''}</div>`,
    )
    .join('');
  $('#bCmp2').hidden = E.dis.length < 2;
  miniaturas();
}
async function miniaturas() {
  const W = 208,
    H = 156,
    a = { ...anguloInicial(W, H), k: 1, x: LOFT.W / 2, z: LOFT.D / 2 };
  for (const d of E.dis) {
    const el = $(`[data-d="${d.id}"] .h`),
      f = firma(d);
    if (!el) continue;
    if (!minis.has(f)) {
      await espera(20);
      if (!$('#dDis').open) return;
      minis.set(f, motor.fija(vistaMaqueta(W, H, a, AZUL), W, H, 3, paraMotor(d)));
      redibuja(true);
    }
    el.replaceWith(minis.get(f));
  }
}
$('#bDis').onclick = () => {
  $('#dDis').showModal();
  pintarDis();
};
$('#nVacio').onclick = () => {
  $('#dDis').close();
  nuevo({ id: nuevoId(), nombre: nombreLibre('Diseño ' + (E.dis.length + 1)), muebles: [] });
  pista('Loft vacío. Añade el primer mueble', 3600);
};
$('#bEj2').onclick = () => {
  $('#dDis').close();
  ponEjemplo();
};
$('#lDis').addEventListener('click', e => {
  const c = e.target.closest('[data-d]'),
    b = e.target.closest('button');
  if (!c || !b) return;
  const d = E.dis.find(d => d.id === c.dataset.d);
  if ('abre' in b.dataset) {
    $('#dDis').close();
    if (d.id !== E.cur) usar(d);
    return;
  }
  if ('dup' in b.dataset) {
    $('#dDis').close();
    nuevo({
      id: nuevoId(),
      nombre: nombreLibre(d.nombre.slice(0, 32) + ' (copia)'),
      muebles: d.muebles.map(m => ({ ...m, id: nuevoId(), p: { ...m.p } })),
    });
    return pista('Copia lista. El original no se toca', 3600);
  }
  if ('nom' in b.dataset) {
    const i = document.createElement('input');
    i.type = 'text';
    i.maxLength = 40;
    i.value = d.nombre;
    i.setAttribute('aria-label', 'Nombre del diseño');
    c.querySelector('.mas').replaceWith(i);
    i.focus();
    i.select();
    let hecho = false;
    const fin = () => {
      if (hecho) return;
      hecho = true;
      const v = i.value.trim();
      if (v) d.nombre = v.slice(0, 40);
      escribir();
      pintar();
      pintarDis();
    };
    i.onblur = fin;
    i.onkeydown = k => {
      if (k.key === 'Enter') fin();
    };
    return;
  }
  if ('bor' in b.dataset) {
    if (b.dataset.bor !== 'si') {
      b.dataset.bor = 'si';
      b.textContent = E.dis.length > 1 ? '¿Borrar del todo?' : '¿Vaciar?';
      b.style.color = '#c0301c';
      return;
    }
    if (E.dis.length > 1) {
      E.dis.splice(E.dis.indexOf(d), 1);
      usar(E.dis[0]);
    } else {
      d.muebles = [];
      montar();
      E.sel = null;
      tras();
    }
    pintarDis();
  }
});

// ---------- comparar: dos diseños enteros, vistos desde el mismo sitio ----------
const C = { a: '', b: '', v: FOTOS.length ? 'foto:' + FOTOS[0].id : '3d', n: 0 },
  lado = l => $(`#dCmp [data-l=${l}]`);
function abrirCmp() {
  if (E.dis.length < 2) return;
  C.a = E.cur;
  if (!E.dis.some(d => d.id === C.b) || C.b === C.a)
    C.b = (E.dis.find(d => d.id !== C.a && d.muebles.length) || E.dis.find(d => d.id !== C.a)).id;
  $('#cmpF').innerHTML =
    [
      ['3d', '3D'],
      ['plano', 'Plano'],
    ]
      .map(([v, t]) => `<button data-v="${v}">${t}</button>`)
      .join('') +
    FOTOS.map(
      f => `<button data-v="foto:${f.id}" aria-label="Foto: ${f.nombre}"><img alt="" src="${f.url}"></button>`,
    ).join('');
  $('#dCmp').showModal();
  pintarCmp();
}
async function pintarCmp() {
  const n = ++C.n,
    dd = l => E.dis.find(d => d.id === C[l]);
  $$('#cmpF button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === C.v));
  for (const l of 'ab') {
    const d = dd(l),
      r = comprobar(d.muebles).avisos,
      L = lado(l);
    L.querySelector('select').innerHTML = E.dis
      .map(o => `<option value="${o.id}" ${o === d ? 'selected' : ''}>${esc(o.nombre)}</option>`)
      .join('');
    L.querySelector('p').textContent =
      cuantos(d) +
      (d.muebles.length
        ? '. ' +
          (r.length
            ? r[0].txt.split('. ')[0] +
              (r.length > 1 ? ` (y ${r.length - 1} ${r.length > 2 ? 'avisos' : 'aviso'} más)` : '')
            : 'Todo cabe y se pasa bien')
        : '');
  }
  const el = lado('a').querySelector('.im'),
    W = Math.min(1100, Math.round(el.clientWidth * Math.min(devicePixelRatio || 1, 2))),
    H = Math.round((W * el.clientHeight) / el.clientWidth),
    [m, f] = C.v.split(':'),
    z = { k: 1, x: 0, y: 0 };
  if (m === 'foto') {
    const o = motor.fotos[f],
      e = Math.min(W / o.W, H / o.H);
    z.k = Math.max(W / (o.W * e), H / (o.H * e));
  }
  const v =
    m === 'foto'
      ? vistaFoto(motor, f, W, H, z, AZUL)
      : m === 'plano'
        ? vistaPlanta(W, H, z, AZUL)
        : vistaMaqueta(W, H, { ...anguloInicial(W, H), k: 1, x: LOFT.W / 2, z: LOFT.D / 2 }, AZUL);
  for (const lotes of [1, 9])
    for (const l of 'ab') {
      await espera(16);
      if (n !== C.n || !$('#dCmp').open) return;
      luz.con(dd(l).muebles);
      lado(l)
        .querySelector('.im')
        .replaceChildren(motor.fija(v, W, H, lotes, paraMotor(dd(l))));
    }
}
$('#bCmp').onclick = abrirCmp;
$('#bCmp2').onclick = () => {
  $('#dDis').close();
  abrirCmp();
};
$('#dCmp').addEventListener('change', e => {
  const l = e.target.closest('[data-l]')?.dataset.l;
  if (!l) return;
  const o = l === 'a' ? 'b' : 'a';
  if (e.target.value === C[o]) C[o] = C[l];
  C[l] = e.target.value;
  pintarCmp();
});
$('#cmpF').onclick = e => {
  const b = e.target.closest('[data-v]');
  if (b) {
    C.v = b.dataset.v;
    pintarCmp();
  }
};
$('#dCmp').addEventListener('click', e => {
  if (!e.target.closest('[data-abrir]')) return;
  const d = E.dis.find(d => d.id === C[e.target.closest('[data-l]').dataset.l]);
  $('#dCmp').close();
  if (d.id !== E.cur) usar(d);
});
$('#dCmp').addEventListener('close', () => {
  C.n++;
  montar();
  redibuja(true);
});

// ---------- compartir ----------
async function recibir() {
  const h = location.hash;
  if (!/^#d=./.test(h)) return false;
  try {
    history.replaceState(null, '', location.pathname + location.search);
  } catch {}
  try {
    const d = await descodificar(h.slice(3)),
      igual = E.dis.find(o => firma(o) === firma(d));
    E.ver = d.muebles.length > 0; // quien recibe un diseño, primero lo mira
    if (igual) E.cur = igual.id;
    else {
      if (E.dis.length === 1 && !E.dis[0].muebles.length) E.dis = [];
      d.nombre = nombreLibre(d.nombre);
      E.dis.push(d);
      E.cur = d.id;
    }
    E.sel = null;
    escribir();
    return true;
  } catch (e) {
    E.malEnlace =
      e.message === 'otro piso'
        ? 'Ese diseño es de otro piso y aquí no encaja'
        : 'Ese enlace está incompleto. Pide que te lo envíen otra vez';
    return false;
  }
}
let enlace = '';
// incrustada en otra página no hay dirección que enviar ni se pueden guardar archivos
$('#bShare').hidden = window.top !== window.self;
$('#bShare').onclick = async () => {
  const web = /^https?:$/.test(location.protocol);
  $('#sEnlace').hidden = !web;
  $('#sNota').textContent = web
    ? 'Quien abra el enlace verá este diseño en su navegador y podrá cambiarlo en su propia copia. No necesita cuenta.'
    : 'Para enviar diseños por enlace, abre la app desde su dirección web.';
  $('#dShare').showModal();
  enlace = location.href.split('#')[0] + '#d=' + (await codificar(D()));
};
$('#sEnlace').onclick = async () => {
  if (!enlace) return;
  const o = { title: 'Amuebla el loft', text: D().nombre, url: enlace };
  if (navigator.share && matchMedia('(pointer:coarse)').matches) {
    try {
      await navigator.share(o);
      $('#dShare').close();
      return;
    } catch (e) {
      if (e?.name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(enlace);
    $('#dShare').close();
    pista('Enlace copiado. Pégalo donde quieras');
  } catch {
    $('#sNota').innerHTML =
      `Copia este enlace:<br><input type="text" readonly value="${esc(enlace)}" onfocus="this.select()">`;
  }
};
$('#sImg').onclick = async () => {
  const b = $('#sImg'),
    t = b.textContent;
  b.textContent = 'Preparando la imagen';
  await espera(40);
  const f = motor.fotos[E.foto],
    W = E.modo === 'foto' ? Math.min(1600, f.W) : 1600,
    h = E.modo === 'foto' ? Math.round((W * f.H) / f.W) : 1200,
    z = E.modo === '3d' ? { ...Z['3d'], d0: undefined } : { k: 1, x: 0, y: 0 },
    c = motor.fija(vista(E.modo, W, h, z), W, h, 14);
  redibuja(true);
  c.toBlob(
    x => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(x);
      a.download = 'loft.jpg';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 20000);
      b.textContent = t;
      $('#dShare').close();
      pista('Imagen guardada en tus descargas');
    },
    'image/jpeg',
    0.92,
  );
};

// ---------- botones de vista, avisos, teclado ----------
function modo(m) {
  if (E.panel === 'editar') cerrarEditar();
  E.modo = m;
  $$('#modos button').forEach(b => b.setAttribute('aria-selected', b.dataset.m === m));
  $('#fotos').hidden = m !== 'foto';
  lz.classList.toggle('enfoto', m === 'foto');
  escribir();
  limites();
}
$('#modos').onclick = e => {
  const b = e.target.closest('[data-m]');
  if (b && motor) modo(b.dataset.m);
};
$('#fotos').onclick = e => {
  const b = e.target.closest('[data-f]');
  if (!b) return;
  E.foto = b.dataset.f;
  fotoSel();
  escribir();
  limites();
};
const fotoSel = () => $$('#fotos button').forEach(b => b.setAttribute('aria-pressed', b.dataset.f === E.foto));
$('#todo').onclick = () => {
  if (E.modo === 'foto') {
    const z = ZF[E.foto];
    Object.assign(z, { k: z.k > 1.03 ? 1 : llenar(E.foto), x: 0, y: 0, mano: true });
  } else entero(E.modo);
  limites();
};
$('#aviso').onclick = () => {
  const p = resumen.pasos.filter(p => p.cm < 90);
  $('#lAv').innerHTML =
    listaAvisos(resumen.avisos) + (p.length ? '' : '<p class="nota">Se pasa bien hasta el baño y la cocina.</p>');
  $('#dAv').showModal();
};
$('#lAv').addEventListener('click', e => {
  const b = e.target.closest('[data-ir]');
  if (b) {
    $('#dAv').close();
    elegir(b.dataset.ir);
  }
});
$('#deshacer').onclick = () => ir(H.i - 1);
$('#rehacer').onclick = () => ir(H.i + 1);
$$('dialog [data-x]').forEach(b => (b.onclick = () => b.closest('dialog').close()));
$$('dialog').forEach(d =>
  d.addEventListener('click', e => {
    if (e.target === d) d.close();
  }),
);
addEventListener('keydown', e => {
  if (e.target.closest?.('input,select,dialog') || !motor) return;
  if (E.ver) return;
  const m = sel(),
    k = e.key.toLowerCase(),
    c = e.ctrlKey || e.metaKey;
  if (c && k === 'z') {
    e.preventDefault();
    return ir(H.i + (e.shiftKey ? 1 : -1));
  }
  if (c && k === 'y') {
    e.preventDefault();
    return ir(H.i + 1);
  }
  if (!m) return;
  if (c && k === 'd') {
    e.preventDefault();
    return duplicar(m);
  }
  if (c) return;
  if (k === 'r') return girar(m, e.shiftKey ? -90 : 90);
  if (k === 'delete' || k === 'backspace') {
    e.preventDefault();
    return quitar(m);
  }
  if (k === 'escape') return elegir(null);
  const f = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[k];
  if (f) {
    e.preventDefault();
    const una = E.silla === null ? null : sillasDe(m)[E.silla],
      [x, z] = una ? aMundo(m, una[0], una[1]) : [m.x, m.z],
      a = proyectar(vista(), [x, 0, z], sw, sh),
      q = enSuelo(a.x + f[0] * 30, a.y + f[1] * 30),
      dx = q[0] - x,
      dz = q[1] - z,
      s = e.shiftKey ? 0.01 : 0.05,
      h = Math.abs(dx) > Math.abs(dz),
      nx = x + (h ? Math.sign(dx) * s : 0),
      nz = z + (h ? 0 : Math.sign(dz) * s);
    if (una) llevarSilla(m, E.silla, nx, nz, una[2]);
    else Object.assign(m, ajustar(m, nx, nz, [], false));
    pintarMueble(m);
    marcas();
    redibuja(true);
    clearTimeout(ir.t);
    ir.t = setTimeout(tras, 300);
  }
});

// ---------- arranque ----------
const rotas = new Set();
const traer = (f, vez = 0) =>
  new Promise((ok, mal) => {
    const i = new Image();
    i.onload = () =>
      i
        .decode()
        .catch(() => {})
        .then(() => ok(i));
    i.onerror = () => (vez < 2 ? setTimeout(() => traer(f, vez + 1).then(ok, mal), 400) : mal(new Error('sin foto')));
    i.src = f.url + (vez ? '?' + vez : '');
  });
async function arrancar() {
  $('#nota').textContent = LOFT.nota;
  $('[data-m=foto]').hidden = !FOTOS.length;
  $('#bEj2').hidden = !EJEMPLOS.length;
  leer();
  const recibido = await recibir();
  $('#nomDis').textContent = D().nombre;
  try {
    motor = new Motor(gl);
    ponerPaneles();
  } catch (e) {
    $('#carga').innerHTML =
      '<span>Este navegador no puede mostrar gráficos 3D. Prueba con Chrome, Edge, Firefox o Safari actualizados.</span>';
    throw e;
  }
  $('#fotos div').innerHTML = FOTOS.map(
    f => `<button data-f="${f.id}" aria-label="${f.nombre}"><img alt="" src="${f.url}"></button>`,
  ).join('');
  fotoSel();
  await Promise.all(
    FOTOS.map(f =>
      traer(f)
        .then(i => motor.cargarFoto(f.id, i, f.cam))
        .catch(() => rotas.add(f.id)),
    ),
  );
  // si una foto no llega, se sigue sin ella
  for (const id of rotas) {
    FOTOS.splice(
      FOTOS.findIndex(f => f.id === id),
      1,
    );
    $(`[data-f="${id}"]`).remove();
  }
  if (rotas.has(E.foto)) E.foto = FOTOS[0]?.id;
  if (!FOTOS.length && E.modo === 'foto') E.modo = '3d';
  $('[data-m=foto]').hidden = !FOTOS.length;
  fotoSel();
  gl.addEventListener('webglcontextlost', e => {
    e.preventDefault();
    $('#carga').hidden = false;
    $('#carga').innerHTML = '<span>La imagen se ha parado. Vuelve a abrir la página: tu diseño está guardado.</span>';
  });
  medir();
  montar();
  hito();
  revisar();
  pintar(true);
  modo(E.modo);
  $('#carga').hidden = true;
  new ResizeObserver(medir).observe(lz);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) redibuja();
  });
  addEventListener('hashchange', async () => {
    if (await recibir()) {
      montar();
      H.l = [];
      H.i = -1;
      tras();
      pista('Diseño recibido. Pulsa Editar para cambiarlo en tu copia', 5200);
    }
  });
  if (E.malEnlace) pista(E.malEnlace, 6000);
  else if (recibido) pista('Diseño recibido. Pulsa Editar para cambiarlo en tu copia', 5200);
  window.loft = {
    centro: LOFT.centro,
    pt: (x, z) => proyectar(vista(), [x, 0, z], sw, sh),
    E,
    Z,
    ZF,
    motor,
    vista,
    tocado,
    enPantalla,
    anadir,
    elegir,
    modo,
    redibuja,
    codificar,
    descodificar,
    comprobar,
    D,
    tam: () => [sw, sh],
  };
}
arrancar();
