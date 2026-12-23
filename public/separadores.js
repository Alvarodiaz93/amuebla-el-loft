// Lo que separa espacios. Móvil: biombo y cortina. Fijo sin obra: el panel calado («celosia»). Con obra: tabique y cristalera.
// Mismo formato que muebles.js, que es quien los añade al catálogo; de ahí recibe los ayudantes.
// En las cajas de choque, «blando» marca lo que se aparta con la mano (una cortina, la hoja de una puerta):
// no corta el paso, aunque sí avisa si un mueble lo atraviesa.
import { K, T, RY, mul, lineal } from './malla.js';

// ---------- diseños calados ----------
// El panel fijo y el biombo comparten dibujos. Cada uno se describe por su sección: piezas que se repiten cada «paso».
// De ahí sale la geometría y también cuánta luz, aire y vista deja pasar.
const DISENOS = {
  listones: { liston: 0.04, sep: 0.06, d: 0.04 },
  girados: { liston: 0.1, sep: 0.02, giroL: '45' },
  doble: { liston: 0.07, sep: 0.05, d: 0.09 },
  horizontal: { liston: 0.04, sep: 0.05, d: 0.03 },
  cuadricula: { liston: 0.02, sep: 0.12, d: 0.03 },
  cuerdas: { liston: 0.008, sep: 0.02, d: 0.04 },
  tela: { liston: 0.03, sep: 0.7, d: 0.03 },
};
const GRUESO = 0.018; // de cada listón girado
const enPlanta = p => (Math.min(85, Math.max(5, +p.giroL || 45)) * Math.PI) / 180;
const sentido = p => (p.ladoL === 'der' ? -1 : 1); // desde qué lado dejan ver; vale igual por delante que por detrás
// piezas de un periodo: centro x, z, medio ancho, medio grueso y giro
export function seccion(p) {
  const { liston: l, sep, d } = p;
  if (p.dis === 'girados') {
    const a = enPlanta(p);
    return { paso: l * Math.cos(a) + GRUESO * Math.sin(a) + sep, piezas: [[0, 0, l / 2, GRUESO / 2, a * sentido(p)]] };
  }
  if (p.dis === 'doble') {
    const g = Math.min(0.02, d / 3),
      z = (d - g) / 2;
    return { paso: l + sep, piezas: [[0, z, l / 2, g / 2, 0], [(l + sep) / 2, -z, l / 2, g / 2, 0]] }; // prettier-ignore
  }
  return { paso: l + sep, piezas: [[0, 0, l / 2, (p.dis === 'cuerdas' ? l : d) / 2, 0]] };
}
// parte de los rayos que atraviesa la sección con un ángulo f respecto a la perpendicular
function pasan({ paso, piezas }, f) {
  const dx = Math.sin(f),
    dz = Math.cos(f),
    tapa = [];
  for (const [x, z, a, b, g] of piezas) {
    const m = (a * Math.abs(Math.cos(g) * dz - Math.sin(g) * dx) + b * Math.abs(Math.sin(g) * dz + Math.cos(g) * dx)) / dz; // prettier-ignore
    if (2 * m >= paso) return 0;
    const c = x - (z * dx) / dz - m,
      o = ((c % paso) + paso) % paso;
    tapa.push([o, o + 2 * m], [o - paso, o - paso + 2 * m]);
  }
  tapa.sort((a, b) => a[0] - b[0]);
  let libre = 0,
    fin = 0;
  for (const [a, b] of tapa) {
    if (a > fin) libre += Math.min(a, paso) - fin;
    fin = Math.max(fin, b);
    if (fin >= paso) return libre / paso;
  }
  return (libre + paso - fin) / paso;
}
// parte de hueco real, lo que cuenta para el aire
function hueco(p) {
  const { paso } = seccion(p);
  if (p.dis === 'girados') return Math.max(0, Math.sin(enPlanta(p)) - GRUESO / paso);
  if (p.dis === 'doble') return Math.min(p.sep, 2 * Math.max(0, p.d - 2 * Math.min(0.02, p.d / 3))) / paso;
  return (p.sep / paso) ** (p.dis === 'cuadricula' ? 2 : 1);
}
// Qué deja pasar un panel del suelo al techo, contando la parte ciega de abajo y lo que queda libre encima. Es una estimación:
// la luz es la que cruza en cualquier dirección más parte de la que rebota en las piezas, y lo que tapa es respecto a su propio alto
export function calado(p, techo) {
  const s = seccion(p);
  let t = 0,
    n = 0;
  for (let k = -16; k <= 16; k++) {
    const f = (k * Math.PI) / 36;
    t += pasan(s, f) * Math.cos(f);
    n += Math.cos(f);
  }
  let luz = t / n,
    vista = pasan(s, 0),
    aire = hueco(p);
  if (p.dis === 'cuadricula') [luz, vista] = [luz * luz, vista * vista];
  luz += 0.35 * Math.max(0, aire - luz);
  if (p.dis === 'tela') [luz, aire, vista] = [0.4, 0, 0];
  if (p.dis === 'madera') luz = aire = vista = 0;
  const h = Math.min(p.h, techo),
    b = Math.min(p.bajo || 0, h),
    todo = v => ((h - b) * v + techo - h) / techo;
  return { luz: todo(luz), aire: todo(aire), tapa: h ? (b + (h - b) * (1 - vista)) / h : 0 };
}

export function separadores({ med, ops, num, sino, aca, tel, acab, tela, metal, TECHO }) {
  const ALTURA = [ops('altura', 'Altura', [['techo', 'Hasta el techo'], ['medida', 'A medida']]), { ...med('h', 'Alto', 0.4, TECHO), si: p => p.altura === 'medida' }]; // prettier-ignore
  const alTecho = p => ({ h: p.altura === 'techo' ? TECHO : Math.min(p.h, TECHO) });
  const caja = (x0, x1, d, y0, y1, mas) => ({ x0, x1, z0: -d / 2, z1: d / 2, y0, y1, ...mas });
  const PASO = [
    ops('paso', 'Paso', [['no', 'Sin paso'], ['hueco', 'Hueco abierto'], ['corredera', 'Puerta corredera'], ['abatible', 'Puerta abatible']]), // prettier-ignore
    { ...med('hw', 'Ancho del paso', 0.6, 2.4), si: p => p.paso !== 'no' },
    { ...med('hx', 'Paso, desde la izquierda', 0, 7.4), si: p => p.paso !== 'no' },
    { k: 'abierto', t: 'si', l: 'Abierta', si: p => p.paso === 'corredera' || p.paso === 'abatible' },
  ];
  // dónde queda el paso: [desde, hasta, alto], sin salirse del tabique
  const paso = p => {
    if (p.paso === 'no') return null;
    const w = Math.min(p.hw, p.w), a = -p.w / 2 + Math.min(p.hx, p.w - w); // prettier-ignore
    return [a, a + w, p.h > 2.25 ? 2.08 : p.h];
  };
  // tramos macizos alrededor del paso: [x0, x1, y0, y1]
  const tramos = p => {
    const q = paso(p);
    if (!q) return [[-p.w / 2, p.w / 2, 0, p.h]];
    return [[-p.w / 2, q[0], 0, p.h], [q[1], p.w / 2, 0, p.h], [q[0], q[1], q[2], p.h]].filter(t => t[1] - t[0] > 0.005 && t[3] - t[2] > 0.005); // prettier-ignore
  };
  const partesMuro = p => {
    const q = paso(p), l = tramos(p).map(([a, b, y0, y1]) => caja(a, b, p.d, y0, y1)); // prettier-ignore
    if (q && (p.paso === 'corredera' || p.paso === 'abatible') && !p.abierto)
      l.push(caja(q[0], q[1], p.d, 0, q[2], { blando: true }));
    return l;
  };
  const usoMuro = p => {
    const q = paso(p);
    return q && p.paso === 'abatible' ? [{ x0: q[0], x1: q[1], z0: p.d / 2, z1: p.d / 2 + q[1] - q[0], txt: 'abrir la puerta', duro: 1 }] : []; // prettier-ignore
  };
  // hoja de la puerta: la corredera pasa por delante del tabique y la abatible gira sobre su canto izquierdo
  const puerta = (p, g, ab, dibuja) => {
    const q = paso(p);
    if (!q || p.paso === 'hueco') return;
    const w = q[1] - q[0], hueco = q[0] + p.w / 2, lado = hueco >= w * 0.8 || hueco > p.w / 2 - q[1] ? -1 : 1; // prettier-ignore
    if (p.paso === 'corredera') {
      g.con(T(q[0] - 0.02 + lado * ab * w, 0, p.d / 2 + 0.012), () => dibuja(w + 0.04, q[2] + 0.03, 0.036));
      const a = Math.min(q[0], q[0] + lado * w), b = Math.max(q[1], q[1] + lado * w); // prettier-ignore
      g.caja(a, b, q[2] + 0.05, q[2] + 0.085, p.d / 2 + 0.022, p.d / 2 + 0.034, metal('negro'), 0.002);
      for (const t of [0.12, 0.88]) g.caja(q[0] + lado * ab * w + w * t - 0.015, q[0] + lado * ab * w + w * t + 0.015, q[2] - 0.04, q[2] + 0.09, p.d / 2 + 0.034, p.d / 2 + 0.042, metal('negro'), 0.002); // prettier-ignore
    } else g.con(mul(T(q[0], 0, 0), RY(-ab * 1.5)), () => g.con(T(0, 0, -0.018), () => dibuja(w, q[2] - 0.004, 0.036)));
  };
  // rejilla de perfiles: marco, montantes y travesaños
  const perfiles = (g, x0, x1, y0, y1, z0, z1, m, c, f, t = 0.035) => {
    const f2 = t * 0.62;
    g.caja(x0, x0 + t, y0, y1, z0, z1, m, 0.002);
    g.caja(x1 - t, x1, y0, y1, z0, z1, m, 0.002);
    g.caja(x0 + t, x1 - t, y0, y0 + t, z0, z1, m, 0.002);
    g.caja(x0 + t, x1 - t, y1 - t, y1, z0, z1, m, 0.002);
    for (let i = 1; i < c; i++) { const x = x0 + ((x1 - x0) * i) / c; g.caja(x - f2 / 2, x + f2 / 2, y0 + t, y1 - t, z0, z1, m, 0.002); } // prettier-ignore
    for (let i = 1; i < f; i++) { const y = y0 + ((y1 - y0) * i) / f; g.caja(x0 + t, x1 - t, y - f2 / 2, y + f2 / 2, z0, z1, m, 0.002); } // prettier-ignore
  };
  const VIDRIO = { c: [0.9, 0.95, 0.95], k: K.vidrio, g: 1 };
  // dibuja un diseño dentro de un hueco
  const relleno = (g, p, x0, x1, y0, y1, m, te) => {
    const { paso, piezas } = seccion(p), tumba = p.dis === 'horizontal', L = tumba ? y1 - y0 : x1 - x0, n = Math.max(1, Math.round((L - p.sep) / paso)), q = (L - p.sep) / n; // prettier-ignore
    if (L < 0.02) return;
    if (p.dis === 'tela') {
      const k = Math.max(1, Math.round(L / 0.8)), a = (x1 - x0) / k, t = p.liston; // prettier-ignore
      for (let i = 0; i < k; i++) {
        const u = x0 + i * a, v = u + a; // prettier-ignore
        if (i) g.caja(u - t / 2, u + t / 2, y0, y1, -p.d / 2, p.d / 2, m, 0.002);
        g.caja(u, v, y0, y1, -0.002, 0.002, { ...te, k: K.visillo }, 0);
      }
      return;
    }
    const fila = (tumbada, L0, n, q) => {
      for (let i = 0; i < n; i++)
        for (const [x, z, a, b, gi] of piezas) {
          const c = L0 + p.sep / 2 + q * (i + 0.5) + x; // prettier-ignore
          if (x && c + a > (tumbada ? y1 : x1)) continue;
          if (tumbada) g.caja(x0, x1, c - a, c + a, -b, b, { ...m, a: 0 }, 0.002);
          else if (p.dis === 'cuerdas') g.barra([c, y0, z], [c, y1, z], a, te, 6);
          else if (gi) g.con(mul(T(c, 0, z), RY(gi)), () => g.caja(-a, a, y0, y1, -b, b, m, 0.002));
          else g.caja(c - a, c + a, y0, y1, z - b, z + b, m, 0.002);
        }
    };
    fila(tumba, tumba ? y0 : x0, n, q);
    if (p.dis === 'cuadricula') { const n2 = Math.max(1, Math.round((y1 - y0 - p.sep) / paso)); fila(true, y0, n2, (y1 - y0 - p.sep) / n2); } // prettier-ignore
  };

  return {
    // ---------------------------------------------------------------- BIOMBO
    biombo: {
      nombre: 'Biombo',
      def: {
        w: 1.7,
        h: 1.8,
        d: 0.25,
        hojas: 4,
        panel: 'listones',
        bajo: 0,
        color: 'roble',
        tela: 'crudo',
        abierto: true,
      },
      campos: [
        ops('panel', 'Diseño', [['listones', 'Listones'], ['girados', 'Listones girados'], ['horizontal', 'Horizontales'], ['rejilla', 'Rejilla'], ['cuerdas', 'Cuerdas'], ['tela', 'Tela'], ['madera', 'Madera']]), // prettier-ignore
        med('w', 'Ancho desplegado', 0.8, 3.6),
        med('h', 'Alto', 1.2, 2.3),
        num('hojas', 'Hojas', 2, 8),
        { ...med('bajo', 'Parte baja ciega', 0, 1.2), si: p => p.panel !== 'madera' },
        sino('abierto', 'Desplegado'),
        aca('color', 'Madera'),
        tel('tela', 'Tela', p => p.panel === 'tela' || p.panel === 'cuerdas'),
      ],
      dato: p => dato(calado({ ...DE_HOJA[p.panel], h: p.h, bajo: p.bajo }, TECHO)),
      medidas: p => ({ d: (p.w / p.hojas) * Math.tan(ANGULO) + 0.03 }),
      partes: p => {
        const L = p.w / p.hojas / Math.cos(ANGULO);
        return p.abierto ? [caja(-p.w / 2, p.w / 2, p.d, 0, p.h)] : [caja(-p.hojas * 0.02, p.hojas * 0.02, L, 0, p.h)];
      },
      hacer(p, g, ab) {
        const L = p.w / p.hojas / Math.cos(ANGULO), th = ANGULO + (1 - ab) * (1.52 - ANGULO), paso = L * Math.cos(th), m = acab(p.color, 1), t = 0.034, e = 0.022, q = tela(p.tela), y0 = 0.1, y1 = p.h; // prettier-ignore
        const sep = Math.max(paso, 0.04 * (1 - ab) + paso * ab);
        for (let i = 0; i < p.hojas; i++) {
          const x = (i - (p.hojas - 1) / 2) * sep;
          g.con(mul(T(x, 0, 0), RY(i % 2 ? th : -th)), () => {
            const a = -L / 2 + 0.003, b = L / 2 - 0.003; // prettier-ignore
            for (const x0 of [a, b - t]) g.caja(x0, x0 + t, 0, y1, -e / 2, e / 2, m, 0.003);
            const bajo = Math.max(y0 + t, Math.min(p.bajo, y1 - 0.2)), corte = p.bajo > y0 + 0.08 ? [y0, bajo - t, y1 - t - 0.01] : [y0, y1 - t - 0.01]; // prettier-ignore
            for (const y of corte) g.caja(a + t, b - t, y, y + t, -e / 2, e / 2, { ...m, a: 0 }, 0.002);
            const x0 = a + t, x1 = b - t, v0 = corte.at(-2) + t, v1 = y1 - t - 0.01; // prettier-ignore
            if (corte.length > 2) g.caja(x0, x1, y0 + t, bajo - t, -0.006, 0.006, m, 0);
            if (p.panel === 'madera') g.caja(x0, x1, v0, v1, -0.006, 0.006, m, 0);
            else relleno(g, DE_HOJA[p.panel], x0, x1, v0, v1, p.panel === 'rejilla' ? acab('robleclaro', 1) : m, q);
          });
        }
      },
    },

    // ---------------------------------------------------------------- CORTINA
    cortina: {
      nombre: 'Cortina',
      separa: true,
      def: { w: 2.2, altura: 'techo', h: TECHO, d: 0.14, tejido: 'tupida', sujecion: 'riel', recoge: 'lados', abierto: false, tela: 'crudo' }, // prettier-ignore
      campos: [
        med('w', 'Ancho', 0.5, 7),
        ...ALTURA,
        ops('tejido', 'Tejido', [['tupida', 'Tupida'], ['visillo', 'Visillo']]), // prettier-ignore
        ops('sujecion', 'Cuelga de', [['riel', 'Riel en el techo'], ['barra', 'Barra']]), // prettier-ignore
        ops('recoge', 'Se recoge', [['lados', 'A los dos lados'], ['izq', 'A la izquierda'], ['der', 'A la derecha']]), // prettier-ignore
        sino('abierto', 'Recogida'),
        tel('tela', 'Color'),
      ],
      medidas: alTecho,
      partes: p => {
        const s = recogida(p), y = [0.02, p.h]; // prettier-ignore
        if (!p.abierto) return [caja(-p.w / 2, p.w / 2, p.d, ...y, { blando: true })];
        return [['izq', -p.w / 2, -p.w / 2 + s], ['der', p.w / 2 - s, p.w / 2]].filter(([l]) => p.recoge === 'lados' || p.recoge === l).map(([, a, b]) => caja(a, b, p.d, ...y, { blando: true })); // prettier-ignore
      },
      hacer(p, g, ab) {
        const m = { ...tela(p.tela), k: p.tejido === 'visillo' ? K.visillo : K.cortina }, barra = p.sujecion === 'barra', y1 = p.h - (barra ? 0.05 : 0.025), W = p.w; // prettier-ignore
        if (barra) { g.barra([-W / 2 - 0.04, p.h - 0.03, 0], [W / 2 + 0.04, p.h - 0.03, 0], 0.012, metal('negro'), 12); for (const x of [-1, 1]) g.esfera(x * (W / 2 + 0.05), p.h - 0.03, 0, 0.02, 0.02, 0.02, metal('negro'), 12); } // prettier-ignore
        else g.caja(-W / 2, W / 2, p.h - 0.022, p.h, -0.018, 0.018, metal('blanco'), 0.002);
        const s = recogida(p), panos = p.recoge === 'lados' ? [[-W / 2, 0, -1], [0, W / 2, 1]] : [[-W / 2, W / 2, p.recoge === 'izq' ? -1 : 1]]; // prettier-ignore
        for (const [a0, b0, l] of panos) {
          const ancho = (b0 - a0) * (1 - ab) + s * ab, a = l < 0 ? a0 : b0 - ancho, ondas = Math.max(2, Math.round((b0 - a0) / 0.13)), n = ondas * 8, amp = 0.034 + 0.028 * ab; // prettier-ignore
          const pt = (i, y, k) => { const u = (i / n) * ondas * 2 * Math.PI; return [a + (ancho * i) / n + Math.sin(u * 0.37 + 1) * 0.004 * k, y, Math.sin(u) * amp * k + Math.sin(u * 0.31) * 0.008 * k]; }; // prettier-ignore
          const nor = (i, k) => { const p0 = pt(i - 0.5, 0, k), p1 = pt(i + 0.5, 0, k), dx = p1[0] - p0[0], dz = p1[2] - p0[2], q = Math.hypot(dx, dz) || 1; return [-dz / q, 0, dx / q]; }; // prettier-ignore
          const cortes = [
            [0.015, 1.12],
            [p.h * 0.45, 1],
            [y1 - 0.1, 0.86],
            [y1, 0.62],
          ]; // de abajo arriba: el vuelo se abre al caer
          g.parte();
          for (let j = 0; j < cortes.length - 1; j++) { const [ya, ka] = cortes[j], [yb, kb] = cortes[j + 1]; for (let i = 0; i < n; i++) g.cuad(pt(i, ya, ka), pt(i + 1, ya, ka), pt(i + 1, yb, kb), pt(i, yb, kb), nor(i, ka), nor(i + 1, ka), nor(i + 1, kb), nor(i, kb), m); } // prettier-ignore
        }
      },
    },

    // ---------------------------------------------------------------- PANEL FIJO (celosía)
    // fino y sin obra: se sujeta a suelo y techo. Sirve para probar cuánto separa cada dibujo sin cortar la luz ni el aire
    celosia: {
      nombre: 'Panel fijo',
      separa: true,
      muro: true,
      def: { w: 1.8, altura: 'techo', h: TECHO, dis: 'listones', ...DISENOS.listones, giroL: '45', ladoL: 'izq', bajo: 0, marco: true, color: 'roble', tela: 'crudo' }, // prettier-ignore
      campos: [
        ops('dis', 'Diseño', [['listones', 'Listones'], ['girados', 'Listones girados'], ['doble', 'Doble fila'], ['horizontal', 'Horizontales'], ['cuadricula', 'Cuadrícula'], ['cuerdas', 'Cuerdas'], ['tela', 'Tela']]), // prettier-ignore
        med('w', 'Largo', 0.3, 7),
        ...ALTURA,
        ops('giroL', 'Giro de los listones', [['30', 'Más cerrados'], ['45', 'A medias'], ['65', 'Más abiertos']], p => p.dis === 'girados'), // prettier-ignore
        ops('ladoL', 'Dejan ver desde', [['izq', 'La izquierda'], ['der', 'La derecha']], p => p.dis === 'girados'), // prettier-ignore
        { ...med('sep', 'Hueco entre piezas', 0.005, 0.3), si: p => p.dis !== 'tela' },
        { ...med('liston', 'Ancho de cada pieza', 0.01, 0.2), si: p => p.dis !== 'tela' && p.dis !== 'cuerdas' },
        { ...med('d', 'Grosor', 0.02, 0.2), si: p => p.dis !== 'girados' },
        med('bajo', 'Parte baja ciega', 0, 1.4),
        sino('marco', 'Con marco'),
        aca('color', 'Color'),
        tel('tela', 'Tela', p => p.dis === 'tela' || p.dis === 'cuerdas'),
      ],
      // cada dibujo tiene sus medidas de partida
      alCambiar: (p, k) => { if (k === 'dis') Object.assign(p, DISENOS[p.dis] || DISENOS.listones); }, // prettier-ignore
      dato: p => dato(calado(p, TECHO)),
      medidas: p => ({ ...alTecho(p), ...(p.dis === 'girados' ? { d: p.liston * Math.sin(enPlanta(p)) + GRUESO * Math.cos(enPlanta(p)) } : {}) }), // prettier-ignore
      partes: p => [caja(-p.w / 2, p.w / 2, p.d, 0, p.h)],
      hacer(p, g) {
        const m = acab(p.color, 1), te = { ...tela(p.tela), g: 0 }, t = p.marco ? 0.03 : 0, W = p.w / 2, z = p.d / 2, b = p.bajo > 0.06 ? Math.min(p.bajo, p.h - 0.1) : 0; // prettier-ignore
        if (t) {
          for (const y of [0, p.h - t]) g.caja(-W, W, y, y + t, -z, z, { ...m, a: 0 }, 0.002);
          for (const x of [-W, W - t]) g.caja(x, x + t, t, p.h - t, -z, z, m, 0.002);
        }
        if (b) g.caja(-W + t, W - t, t, b, -Math.min(z, 0.012), Math.min(z, 0.012), m, 0.001);
        if (b && t) g.caja(-W + t, W - t, b, b + t, -z, z, { ...m, a: 0 }, 0.002);
        relleno(g, p, -W + t, W - t, b ? b + t : t, p.h - t, m, te);
      },
    },

    // ---------------------------------------------------------------- TABIQUE
    tabique: {
      nombre: 'Tabique',
      separa: true,
      muro: true,
      def: { w: 2.5, altura: 'techo', h: TECHO, d: 0.1, paso: 'no', hw: 0.8, hx: 0.85, abierto: false, color: 'blanco', color2: 'blanco' }, // prettier-ignore
      campos: [med('w', 'Largo', 0.2, 9), ...ALTURA, med('d', 'Grosor', 0.05, 0.4), ...PASO, aca('color', 'Pintura'), aca('color2', 'Puerta', p => p.paso === 'corredera' || p.paso === 'abatible')], // prettier-ignore
      medidas: alTecho,
      partes: partesMuro,
      uso: usoMuro,
      hacer(p, g, ab) {
        const m = { ...acab(p.color), k: K.pintura, g: 0 }, r = { c: lineal('#efede8'), k: K.laca, g: 0.1 }, z = p.d / 2; // prettier-ignore
        for (const [a, b, y0, y1] of tramos(p)) {
          g.caja(a, b, y0, y1, -z, z, m, 0);
          // si llega al techo, por arriba se ve en negro, como los muros cortados del plano
          if (!y0 && y1 > TECHO - 0.01)
            g.caja(a, b, y1, y1 + 0.004, -z, z, { c: [0.012, 0.013, 0.015], k: K.plano, g: 0 }, 0);
          if (!y0)
            for (const s of [-1, 1]) g.caja(a, b, 0, 0.08, s > 0 ? z : -z - 0.012, s > 0 ? z + 0.012 : -z, r, 0.002);
        }
        puerta(p, g, ab, (w, h, e) => {
          g.caja(0, w, 0.006, h, 0, e, acab(p.color2, 1), 0.003);
          for (const s of [-1, 1])
            g.caja(w - 0.09, w - 0.072, 0.95, 1.13, s > 0 ? e : -0.018, s > 0 ? e + 0.018 : 0, metal('negro'), 0.003);
        });
      },
    },

    // ---------------------------------------------------------------- CRISTALERA
    cristalera: {
      nombre: 'Cristalera',
      separa: true,
      muro: true,
      def: { w: 2.4, altura: 'techo', h: TECHO, d: 0.05, col: 4, fil: 3, zocalo: 0, paso: 'no', hw: 0.8, hx: 0.8, abierto: false, color: 'negro' }, // prettier-ignore
      campos: [med('w', 'Largo', 0.4, 9), ...ALTURA, num('col', 'Cristales a lo ancho', 1, 14), num('fil', 'Cristales a lo alto', 1, 8), med('zocalo', 'Parte baja maciza', 0, 1.3), ...PASO, aca('color', 'Perfiles')], // prettier-ignore
      medidas: alTecho,
      partes: partesMuro,
      uso: usoMuro,
      hacer(p, g, ab) {
        const m = acab(p.color, 1), z = p.d / 2; // prettier-ignore
        const pano = (a, b, y0, y1, z0, z1, c) => {
          const s = y0 < 0.02 && p.zocalo > 0.02 ? Math.min(p.zocalo, y1 - y0 - 0.1) : 0, f = Math.max(1, Math.round((p.fil * (y1 - y0 - s)) / p.h)); // prettier-ignore
          if (s) g.caja(a, b, y0, y0 + s, z0, z1, m, 0.002);
          perfiles(g, a, b, y0 + s, y1, z0, z1, m, c, f);
          g.caja(a + 0.03, b - 0.03, y0 + s + 0.03, y1 - 0.03, (z0 + z1) / 2 - 0.002, (z0 + z1) / 2 + 0.002, VIDRIO, 0);
        };
        for (const [a, b, y0, y1] of tramos(p))
          pano(a, b, y0, y1, -z, z, Math.max(1, Math.round((p.col * (b - a)) / p.w)));
        puerta(p, g, ab, (w, h, e) => pano(0, w, 0.006, h, 0, e, Math.max(1, Math.round((p.col * w) / p.w))));
      },
    },
  };
}
const pc = v => Math.round(v * 20) * 5 + ' %';
const dato = c =>
  `Deja pasar cerca del ${pc(c.luz)} de la luz${c.aire < 0.03 ? ', pero no el aire' : ` y el ${pc(c.aire)} del aire`}. De frente tapa el ${pc(c.tapa)} de la vista`;
// los mismos dibujos, a la escala de una hoja de biombo
export const DE_HOJA = {
  listones: { dis: 'listones', liston: 0.022, sep: 0.028, d: 0.014 },
  girados: { dis: 'girados', liston: 0.05, sep: 0.012, giroL: '45' },
  horizontal: { dis: 'horizontal', liston: 0.032, sep: 0.024, d: 0.01 },
  rejilla: { dis: 'cuadricula', liston: 0.007, sep: 0.03, d: 0.006 },
  cuerdas: { dis: 'cuerdas', liston: 0.006, sep: 0.016, d: 0.02 },
  tela: { dis: 'tela', liston: 0.02, sep: 0.7, d: 0.01 },
  madera: { dis: 'madera', liston: 0.1, sep: 0, d: 0.01 },
};
const ANGULO = 0.46; // lo que se abre cada hoja del biombo respecto a la recta
// ancho que ocupa cada paño de cortina recogido
const recogida = p => Math.min(p.w / 2, Math.max(0.14, p.w * (p.recoge === 'lados' ? 0.08 : 0.14)));
