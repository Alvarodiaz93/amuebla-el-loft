// Lo que separa espacios. Móvil: biombo y cortina. Fijo: celosía, tabique y cristalera.
// Mismo formato que muebles.js, que es quien los añade al catálogo; de ahí recibe los ayudantes.
// En las cajas de choque, «blando» marca lo que se aparta con la mano (una cortina, la hoja de una puerta):
// no corta el paso, aunque sí avisa si un mueble lo atraviesa.
import { K, T, RY, mul, lineal } from './malla.js';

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

  return {
    // ---------------------------------------------------------------- BIOMBO
    biombo: {
      nombre: 'Biombo',
      def: { w: 1.7, h: 1.8, d: 0.25, hojas: 4, panel: 'tela', color: 'roble', tela: 'crudo', abierto: true },
      campos: [
        med('w', 'Ancho desplegado', 0.8, 3.6),
        med('h', 'Alto', 1.2, 2.3),
        num('hojas', 'Hojas', 2, 8),
        ops('panel', 'Panel', [['tela', 'Tela'], ['madera', 'Madera'], ['lamas', 'Lamas'], ['rejilla', 'Rejilla']]), // prettier-ignore
        sino('abierto', 'Desplegado'),
        aca('color', 'Estructura'),
        tel('tela', 'Tela', p => p.panel === 'tela'),
      ],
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
            for (const y of [y0, y1 - t - 0.01]) g.caja(a + t, b - t, y, y + t, -e / 2, e / 2, { ...m, a: 0 }, 0.002);
            const x0 = a + t, x1 = b - t, v0 = y0 + t, v1 = y1 - t - 0.01; // prettier-ignore
            if (p.panel === 'tela') g.caja(x0, x1, v0, v1, -0.004, 0.004, q, 0);
            else if (p.panel === 'madera') g.caja(x0, x1, v0, v1, -0.006, 0.006, m, 0);
            else if (p.panel === 'lamas')
              for (let y = v0 + 0.015; y < v1 - 0.03; y += 0.055) g.caja(x0, x1, y, y + 0.032, -0.005, 0.005, { ...m, a: 0 }, 0.001); // prettier-ignore
            else {
              const r = acab('robleclaro', 1), s = 0.036; // prettier-ignore
              for (let x = x0 + s / 2; x < x1; x += s) g.caja(x - 0.0035, x + 0.0035, v0, v1, -0.002, 0.002, r, 0);
              for (let y = v0 + s / 2; y < v1; y += s)
                g.caja(x0, x1, y - 0.0035, y + 0.0035, -0.003, 0.003, { ...r, a: 0 }, 0);
            }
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

    // ---------------------------------------------------------------- CELOSÍA
    celosia: {
      nombre: 'Celosía',
      separa: true,
      muro: true,
      def: { w: 2.4, altura: 'techo', h: TECHO, d: 0.1, liston: 0.04, sep: 0.08, base: true, color: 'roble' },
      campos: [
        med('w', 'Largo', 0.3, 7),
        ...ALTURA,
        med('sep', 'Hueco entre listones', 0.02, 0.25),
        med('liston', 'Ancho del listón', 0.02, 0.12),
        med('d', 'Fondo', 0.03, 0.3),
        sino('base', 'Con base y cabezal'),
        aca('color', 'Color'),
      ],
      medidas: alTecho,
      partes: p => [caja(-p.w / 2, p.w / 2, p.d, 0, p.h)],
      hacer(p, g) {
        const m = acab(p.color, 1), t = p.base ? 0.035 : 0, n = Math.max(2, Math.round((p.w - p.liston) / (p.liston + p.sep)) + 1), q = (p.w - p.liston) / (n - 1); // prettier-ignore
        if (t)
          for (const y of [0, p.h - t]) g.caja(-p.w / 2, p.w / 2, y, y + t, -p.d / 2, p.d / 2, { ...m, a: 0 }, 0.002);
        for (let i = 0; i < n; i++) g.caja(-p.w / 2 + i * q, -p.w / 2 + i * q + p.liston, t, p.h - t, -p.d / 2 + (t ? 0.004 : 0), p.d / 2 - (t ? 0.004 : 0), m, 0.002); // prettier-ignore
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
const ANGULO = 0.46; // lo que se abre cada hoja del biombo respecto a la recta
// ancho que ocupa cada paño de cortina recogido
const recogida = p => Math.min(p.w / 2, Math.max(0.14, p.w * (p.recoge === 'lados' ? 0.08 : 0.14)));
