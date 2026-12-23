// Catálogo de muebles paramétricos.
// Cada tipo declara: nombre, medidas y opciones por defecto (def), campos del editor (campos),
// geometría (hacer), volúmenes para choques (partes) y espacio que necesita para usarse (uso).
// Ejes locales: x ancho, y altura, z fondo. El frente mira a +z y el origen está en el suelo, en el centro.
import { Malla, K, T, S, RX, RY, RZ, mul, lineal } from './malla.js';
import { separadores } from './separadores.js';
import { PLANO } from './piso/plano.js';

const TECHO = PLANO.alto;

// ---------- acabados ----------
export const ACABADOS = {
  blanco: ['Blanco', '#efede8'],
  cachemir: ['Cachemir', '#cdc2b1'],
  gris: ['Gris', '#a4a6a6'],
  antracita: ['Antracita', '#43474a'],
  negro: ['Negro', '#222325'],
  robleclaro: ['Roble claro', '#d3b78f', 1],
  roble: ['Roble', '#b88d5c', 1],
  nogal: ['Nogal', '#74492f', 1],
  salvia: ['Salvia', '#8d9c88'],
  petroleo: ['Petróleo', '#2f5560'],
  teja: ['Teja', '#b0593f'],
  mostaza: ['Mostaza', '#c8982f'],
};
export const TELAS = {
  crudo: ['Crudo', '#dcd4c6'],
  gris: ['Gris claro', '#aeb0b0'],
  antracita: ['Antracita', '#4b4f53'],
  negro: ['Negro', '#27292b'],
  arena: ['Arena', '#c0a988'],
  verde: ['Verde', '#4d6a57'],
  azul: ['Azul', '#3c5a7a'],
  teja: ['Teja', '#b4644a'],
  mostaza: ['Mostaza', '#c9982f'],
  rosa: ['Rosa', '#d0a197'],
  burdeos: ['Burdeos', '#6e2f38'],
  blanco: ['Blanco', '#efece6'],
};
const hexDe = (tab, v) => (v && v[0] === '#' ? v : (tab[v] || Object.values(tab)[0])[1]);
const osc = (m, f) => ({ ...m, c: m.c.map(v => v * f) });
const acab = (v, a = 0) => {
  const w = ACABADOS[v];
  return { c: lineal(hexDe(ACABADOS, v)), k: w && w[2] ? K.madera : K.laca, g: w && w[2] ? 0.16 : 0.24, a };
};
const tela = v => ({ c: lineal(hexDe(TELAS, v)), k: K.tela, g: 0 });
const metal = v => ({
  c: lineal({ negro: '#1e1f21', acero: '#b9bcbe', laton: '#b48a45', blanco: '#e9e8e4' }[v] || '#1e1f21'),
  k: K.metal,
  g: v === 'negro' || v === 'blanco' ? 0.35 : 0.8,
});
const liso = (h, g = 0.1, k = K.laca) => ({ c: lineal(h), k, g });
const NEGRO = metal('negro'),
  LATON = metal('laton'),
  ACERO = metal('acero');
const LIBROS = [
  '#d9d2c4',
  '#8c3b32',
  '#2f4b5e',
  '#c7a24a',
  '#3e3f42',
  '#a7b0a2',
  '#ebe6da',
  '#6d4c3b',
  '#b7694e',
  '#51695c',
  '#cbbfae',
  '#22333f',
];
const ROPA = [
  '#e6e2da',
  '#2f3a4a',
  '#8b8f93',
  '#1f2124',
  '#b9a88e',
  '#5c6b5a',
  '#8a4b3f',
  '#c9ced2',
  '#46566b',
  '#d8cdbd',
  '#6b5a4e',
];

// ---------- piezas comunes ----------
function tirador(g, tipo, x, y, z, vert = true, largo = 0.16) {
  if (tipo === 'pomo') {
    g.con(mul(T(x, y, z), RX(Math.PI / 2)), () => {
      g.torno(
        0,
        0,
        [
          [0.005, 0],
          [0.005, 0.012],
          [0.013, 0.017],
          [0.015, 0.023],
          [0.011, 0.028],
          [0, 0.029],
        ],
        LATON,
        14,
      );
    });
  }
  if (tipo === 'barra') {
    const l = largo / 2,
      e = 0.0055;
    if (vert) {
      g.caja(x - e, x + e, y - l, y + l, z + 0.022, z + 0.033, NEGRO, 0.003);
      for (const s of [-1, 1])
        g.caja(x - e, x + e, y + s * (l - 0.012) - e, y + s * (l - 0.012) + e, z, z + 0.024, NEGRO, 0);
    } else {
      g.caja(x - l, x + l, y - e, y + e, z + 0.022, z + 0.033, NEGRO, 0.003);
      for (const s of [-1, 1])
        g.caja(x + s * (l - 0.012) - e, x + s * (l - 0.012) + e, y - e, y + e, z, z + 0.024, NEGRO, 0);
    }
  }
}
// frente de puerta o cajón: hoja lisa o enmarcada; z es la cara trasera
function frente(g, x0, x1, y0, y1, z, estilo, mt, e = 0.019) {
  const j = 0.0015;
  x0 += j;
  x1 -= j;
  y0 += j;
  y1 -= j;
  const a = Math.min(0.065, (x1 - x0) * 0.22, (y1 - y0) * 0.28);
  if (estilo !== 'marco' || a < 0.025) return g.caja(x0, x1, y0, y1, z, z + e, mt, 0.002);
  g.caja(x0 + a - 0.004, x1 - a + 0.004, y0 + a - 0.004, y1 - a + 0.004, z, z + e - 0.009, mt, 0);
  const h = { ...mt, a: 0 };
  g.caja(x0, x0 + a, y0, y1, z, z + e, mt, 0.002);
  g.caja(x1 - a, x1, y0, y1, z, z + e, mt, 0.002);
  g.caja(x0 + a, x1 - a, y0, y0 + a, z, z + e, h, 0.002);
  g.caja(x0 + a, x1 - a, y1 - a, y1, z, z + e, h, 0.002);
}
function patas4(g, x0, x1, z0, z1, h, mt, r = 0.014, meter = 0.05, r1 = r * 0.7, abre = 0) {
  for (const [x, sx] of [
    [x0 + meter, -1],
    [x1 - meter, 1],
  ])
    for (const [z, sz] of [
      [z0 + meter, -1],
      [z1 - meter, 1],
    ])
      g.barra([x, h, z], [x + sx * abre, 0, z + sz * abre], r, mt, 10, r1);
}
function libros(g, x0, x1, y0, alto, z0, z1) {
  let x = x0 + 0.004;
  const fin = x1 - 0.004;
  while (x < fin - 0.012) {
    const e = Math.min(g.entre(0.014, 0.042), fin - x),
      h = Math.min(alto * g.entre(0.66, 0.93), g.entre(0.19, 0.31)),
      p = Math.min(z1 - z0 - 0.02, g.entre(0.13, 0.2));
    g.caja(x, x + e - 0.0012, y0, y0 + h, z1 - 0.012 - p, z1 - g.entre(0.012, 0.024), liso(g.uno(LIBROS), 0.12), 0);
    x += e;
    if (g.azar() < 0.05) x += g.entre(0.02, 0.08);
  }
}
function planta(g, tipo, h, y0 = 0, esc = 1) {
  const v = () => {
    const a = g.entre(0.75, 1.2);
    return { c: [0.045 * a, 0.135 * a, 0.042 * a], k: K.hoja, g: 0.25 };
  };
  if (tipo === 'sansevieria')
    for (let i = 0; i < 15; i++) {
      const a = i * 2.4,
        r = 0.05 * esc * Math.sqrt(i / 15) * 1.7;
      g.con(mul(T(Math.cos(a) * r, y0, Math.sin(a) * r), mul(RY(-a + Math.PI / 2), RX(0.12 + 0.12 * g.azar()))), () =>
        g.hoja(h * g.entre(0.62, 1), 0.055 * esc, 0.25, v()),
      );
    }
  else if (tipo === 'monstera')
    for (let i = 0; i < 13; i++) {
      const a = i * 2.39996,
        inc = 0.18 + 0.85 * (i / 13),
        L = h * (0.92 - (0.38 * i) / 13),
        d = [Math.cos(a) * Math.sin(inc), Math.cos(inc), Math.sin(a) * Math.sin(inc)];
      const p = [0, 0.33, 0.66, 1].map(t => [
        d[0] * L * t * (0.5 + 0.5 * t),
        y0 + d[1] * L * t * 1.02,
        d[2] * L * t * (0.5 + 0.5 * t),
      ]);
      g.tubo(p, 0.0055 * esc, liso('#4f7040', 0.2), 6, 0.003 * esc);
      g.con(mul(T(...p[3]), mul(RY(-a + Math.PI / 2), RX(1.25 + 0.35 * g.azar()))), () =>
        g.hoja(0.3 * esc * g.entre(0.8, 1.15), 0.27 * esc * g.entre(0.85, 1.1), 0.9, v(), 1),
      );
    }
  else {
    const t = h * 0.52;
    g.tubo(
      [
        [0, y0, 0],
        [0.012, y0 + t * 0.5, 0.01],
        [-0.008, y0 + t, 0],
      ],
      0.014 * esc,
      liso('#6d5843', 0.05),
      8,
      0.009 * esc,
    );
    for (let i = 0; i < 230; i++) {
      const a = i * 2.39996,
        u = 1 - (2 * (i + 0.5)) / 230,
        r = Math.sqrt(1 - u * u) * g.entre(0.55, 1),
        R = h * 0.27;
      g.con(
        mul(
          T(Math.cos(a) * r * R, y0 + t + h * 0.21 + u * h * 0.27, Math.sin(a) * r * R),
          mul(RY(-a + Math.PI / 2), RX(g.entre(0.7, 1.9))),
        ),
        () => g.hoja(h * 0.085 * g.entre(0.8, 1.2), h * 0.042, 0.6, v()),
      );
    }
  }
}
// silla suelta, con el asiento centrado en el origen y mirando a +z
export function silla(g, estilo, mA, mT, h = 0.45) {
  if (estilo === 'oficina') {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * 2 * Math.PI + 0.3,
        x = Math.cos(a) * 0.3,
        z = Math.sin(a) * 0.3;
      g.barra([0, 0.1, 0], [x, 0.065, z], 0.02, NEGRO, 8, 0.013);
      g.esfera(x, 0.028, z, 0.028, 0.028, 0.02, NEGRO, 10);
    }
    g.cil(0, 0.08, h - 0.05, 0, 0.026, ACERO);
    g.caja(-0.24, 0.24, h - 0.055, h + 0.025, -0.23, 0.24, mT, 0.035, 3);
    g.con(mul(T(0, h + 0.02, -0.21), RX(-0.13)), () => {
      g.caja(-0.215, 0.215, 0.1, 0.56, -0.03, 0.025, mT, 0.03, 3);
      g.caja(-0.03, 0.03, -0.06, 0.4, -0.05, -0.025, NEGRO, 0.008);
    });
    for (const s of [-1, 1]) {
      g.tubo(
        [
          [s * 0.2, h - 0.04, 0],
          [s * 0.275, h - 0.02, 0],
          [s * 0.28, h + 0.19, -0.01],
        ],
        0.012,
        NEGRO,
        8,
      );
      g.caja(s * 0.28 - 0.035, s * 0.28 + 0.035, h + 0.19, h + 0.215, -0.13, 0.11, NEGRO, 0.011, 2);
    }
  } else if (estilo === 'taburete') {
    g.torno(
      0,
      0,
      [
        [0, h - 0.03],
        [0.165, h - 0.03],
        [0.175, h - 0.02],
        [0.175, h - 0.008],
        [0.165, h],
        [0, h - 0.004],
      ],
      mA,
      28,
    );
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2;
      g.barra(
        [Math.cos(a) * 0.11, h - 0.03, Math.sin(a) * 0.11],
        [Math.cos(a) * 0.19, 0, Math.sin(a) * 0.19],
        0.014,
        mA,
        10,
        0.011,
      );
    }
    const y = h * 0.42,
      R = 0.155;
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2,
        b = a + Math.PI / 2;
      g.barra([Math.cos(a) * R, y, Math.sin(a) * R], [Math.cos(b) * R, y, Math.sin(b) * R], 0.008, mA, 8);
    }
  } else if (estilo === 'tapizada') {
    g.caja(-0.23, 0.23, h - 0.055, h + 0.025, -0.21, 0.235, mT, 0.035, 3);
    g.con(mul(T(0, h - 0.02, -0.2), RX(-0.16)), () => g.caja(-0.215, 0.215, 0.02, 0.43, -0.03, 0.03, mT, 0.03, 3));
    for (const sx of [-1, 1]) {
      g.barra([sx * 0.17, h - 0.04, 0.17], [sx * 0.215, 0, 0.215], 0.011, NEGRO, 8, 0.008);
      g.barra([sx * 0.17, h - 0.04, -0.16], [sx * 0.215, 0, -0.225], 0.011, NEGRO, 8, 0.008);
    }
  } else {
    g.caja(-0.215, 0.215, h - 0.028, h, -0.2, 0.215, { ...mA, a: 2 }, 0.012, 2);
    for (const sx of [-1, 1]) {
      g.barra([sx * 0.165, h - 0.02, 0.165], [sx * 0.2, 0, 0.2], 0.016, mA, 10, 0.011);
      g.tubo(
        [
          [sx * 0.2, 0, -0.225],
          [sx * 0.175, h - 0.02, -0.18],
          [sx * 0.17, h + 0.36, -0.245],
        ],
        0.013,
        mA,
        10,
        0.011,
      );
    }
    const arc = (y, z, r) =>
      g.tubo(
        [-1, -0.5, 0, 0.5, 1].map(t => [t * 0.17, y, z - 0.035 * (1 - t * t)]),
        r,
        mA,
        10,
      );
    arc(h + 0.35, -0.243, 0.02);
    arc(h + 0.24, -0.225, 0.012);
    arc(h + 0.14, -0.208, 0.012);
    for (const sx of [-1, 1]) g.barra([sx * 0.186, h * 0.45, 0.18], [sx * 0.188, h * 0.45, -0.2], 0.008, mA, 8);
  }
}
const mSilla = p => [acab(p.colorSilla || 'roble', 1), tela(p.telaSilla || 'antracita')];
// ---------- sillas de una mesa o de un escritorio ----------
// Cada una es [x, z, ángulo] respecto al centro de la mesa. Mientras nadie las toca se reparten solas; en cuanto se mueve
// una, «sil» guarda el sitio de todas: x y z en centímetros y giro en grados, «53,-58,180;…»
const aSil = l => l.map(([x, z, a]) => [x * 100, z * 100, (((-a * 180) / Math.PI) % 360) + 360].map(v => Math.round(v)).map((v, i) => (i > 1 ? v % 360 : v)).join(',')).join(';'); // prettier-ignore
const deSil = s =>
  s
    .split(';')
    .map(q => q.split(',').map(Number))
    .filter(q => q.length === 3 && q.every(Number.isFinite))
    .slice(0, 10)
    .map(([x, z, g]) => [Math.max(-5, Math.min(5, x / 100)), Math.max(-5, Math.min(5, z / 100)), (-g * Math.PI) / 180]);
export const gradosDe = a => ((Math.round((-a * 180) / Math.PI) % 360) + 360) % 360;
const pieza = ([x, z, a], n, w, d, h) => ({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, y0: 0, y1: h, silla: 1, n, g: gradosDe(a) }); // prettier-ignore
// una silla arrimada a una mesa de w x d: no se mete en el tablero y, si está cerca, la mira
export function arrimada([x, z, a], { w, d, forma }) {
  const M = 0.08, // lo que se puede meter debajo
    A = Math.max(0.05, w / 2 - M),
    B = Math.max(0.05, d / 2 - M);
  if (forma && forma !== 'rectangular') {
    const k = Math.hypot(x / A, z / B);
    if (k < 1) [x, z] = k < 1e-3 ? [0, B] : [x / k, z / k];
    return [x, z, Math.hypot(x / (w / 2 + 0.6), z / (d / 2 + 0.6)) < 1 ? Math.atan2(-x, -z) : a];
  }
  const dx = Math.abs(x) - A,
    dz = Math.abs(z) - B,
    lado = dx > dz; // por qué lado queda
  if (dx < 0 && dz < 0) {
    if (lado) x = Math.sign(x || 1) * A;
    else z = Math.sign(z || 1) * B;
  }
  if (Math.max(dx, dz) < 0.65) a = lado ? (x > 0 ? -Math.PI / 2 : Math.PI / 2) : z > 0 ? Math.PI : 0;
  return [x, z, a];
}
// posiciones de sillas alrededor de una mesa: [x, z, giro]
function sitios(p) {
  if (p.sil) return deSil(p.sil);
  const n = p.sillas | 0,
    r = [];
  if (!n) return r;
  if (p.forma === 'redonda') {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 2 * Math.PI + Math.PI / 2,
        R = p.w / 2 + 0.13;
      r.push([Math.cos(a) * R, Math.sin(a) * R, Math.atan2(-Math.cos(a), -Math.sin(a))]);
    }
    return r;
  }
  const cab = n > 2 && n % 2 ? 1 : p.w / Math.max(1, Math.floor(n / 2)) < 0.55 ? 2 : 0,
    lados = n - cab,
    a = Math.ceil(lados / 2),
    b = lados - a;
  const fila = (m, z, g) => {
    for (let i = 0; i < m; i++) r.push([((i + 0.5) / m) * p.w - p.w / 2, z, g]);
  };
  fila(a, p.d / 2 + 0.13, Math.PI);
  fila(b, -p.d / 2 - 0.13, 0);
  if (cab) r.push([-p.w / 2 - 0.13, 0, Math.PI / 2]);
  if (cab > 1) r.push([p.w / 2 + 0.13, 0, -Math.PI / 2]);
  return r;
}

function sitioEscritorio(p) {
  if (!p.silla) return [];
  if (p.sil) return deSil(p.sil).slice(0, 1);
  return [[{ izq: 0.12, der: -0.12 }[p.cajonera] || 0, p.d / 2 + 0.12, Math.PI - 0.22]];
}

// ---------- campos reutilizados ----------
const med = (k, l, min, max) => ({ k, t: 'cm', l, min, max });
const ops = (k, l, o, si) => ({ k, t: 'op', l, o, si });
const num = (k, l, min, max, si) => ({ k, t: 'n', l, min, max, si });
const sino = (k, l, si) => ({ k, t: 'si', l, si });
const aca = (k, l, si) => ({ k, t: 'aca', l, si });
const tel = (k, l, si) => ({ k, t: 'tela', l, si });
const TIR = [
  ['pomo', 'Pomo'],
  ['barra', 'Barra'],
  ['sin', 'Sin tirador'],
];
const FRE = [
  ['liso', 'Liso'],
  ['marco', 'Con marco'],
];
const bloque = p => [{ x0: -p.w / 2, x1: p.w / 2, z0: -p.d / 2, z1: p.d / 2, y0: 0, y1: p.h }];
const delante = (p, f, txt, extra = {}) => ({ x0: -p.w / 2, x1: p.w / 2, z0: p.d / 2, z1: p.d / 2 + f, txt, ...extra });

export const TIPOS = {
  // ------------------------------------------------------------------ ARMARIO
  armario: {
    nombre: 'Armario',
    pared: 1,
    def: {
      w: 2,
      h: 2.2,
      d: 0.62,
      puertas: 'correderas',
      np: 2,
      tirador: 'pomo',
      estilo: 'liso',
      espejo: 'no',
      colgar: 'doble',
      cajones: 3,
      baldas: 4,
      cuerpo: 'blanco',
      color: 'blanco',
      abierto: false,
    },
    campos: [
      med('w', 'Ancho', 0.5, 4),
      med('h', 'Alto', 1.2, TECHO),
      med('d', 'Fondo', 0.35, 0.8),
      ops('puertas', 'Puertas', [
        ['correderas', 'Correderas'],
        ['abatibles', 'Abatibles'],
        ['sin', 'Sin puertas'],
      ]),
      num('np', 'Número de puertas', 1, 8, p => p.puertas !== 'sin'),
      ops('tirador', 'Tirador', TIR, p => p.puertas === 'abatibles'),
      ops('estilo', 'Frente', FRE, p => p.puertas !== 'sin'),
      ops(
        'espejo',
        'Espejo',
        [
          ['no', 'No'],
          ['una', 'En una puerta'],
          ['todas', 'En todas'],
        ],
        p => p.puertas !== 'sin',
      ),
      ops('colgar', 'Para colgar', [
        ['doble', 'Camisas y pantalones'],
        ['camisas', 'Solo camisas'],
        ['abrigos', 'Abrigos y vestidos'],
        ['no', 'Nada'],
      ]),
      num('cajones', 'Cajones', 0, 8),
      num('baldas', 'Baldas', 0, 12),
      aca('cuerpo', 'Color del interior'),
      aca('color', 'Color de las puertas', p => p.puertas !== 'sin'),
      sino('abierto', 'Puertas abiertas', p => p.puertas !== 'sin'),
    ],
    uso: p =>
      p.puertas === 'abatibles'
        ? [delante(p, p.w / p.np, 'abrir las puertas', { duro: 1 })]
        : [delante(p, 0.5, 'usar el armario')],
    hacer(p, g, ab) {
      const { w, h, d } = p,
        t = 0.02,
        zo = 0.07,
        cu = acab(p.cuerpo, 1),
        cuH = { ...cu, a: 0 },
        fr = acab(p.color, 1),
        ESP = { c: [0.8, 0.82, 0.82], k: K.espejo, g: 1 };
      const x0 = -w / 2,
        x1 = w / 2,
        z0 = -d / 2,
        cor = p.puertas === 'correderas',
        sin = p.puertas === 'sin',
        zc = d / 2 - (sin ? 0 : cor ? 0.056 : 0.021),
        zl = cor ? d / 2 : zc;
      g.caja(x0, x0 + t, 0, h, z0, zl, cu);
      g.caja(x1 - t, x1, 0, h, z0, zl, cu);
      g.caja(x0 + t, x1 - t, h - t, h, z0, zl, cuH);
      g.caja(x0 + t, x1 - t, zo, zo + t, z0, zl, cuH);
      g.caja(x0 + t, x1 - t, 0, zo, z0 + 0.02, zl - 0.03, osc(cu, 0.8), 0);
      g.caja(x0 + t, x1 - t, zo + t, h - t, z0, z0 + 0.008, cu, 0);
      const nm = Math.max(1, Math.round(w / 0.85)),
        wm = (w - t) / nm,
        y0 = zo + t,
        y1 = h - t,
        zi = z0 + 0.01,
        zf = zc - 0.02;
      for (let i = 1; i < nm; i++) g.caja(x0 + i * wm, x0 + i * wm + t, y0, y1, zi, zf, cu);
      const nh = p.colgar === 'no' ? 0 : nm === 1 ? 1 : Math.ceil(nm / 2),
        ng = nm - nh;
      const balda = (a, b, y) => g.caja(a, b, y - 0.018, y, zi, zf - 0.01, cuH);
      const ropa = (a, b, yb, largo) => {
        g.barra([a, yb, (zi + zf) / 2], [b, yb, (zi + zf) / 2], 0.012, ACERO, 10);
        const n = Math.max(2, Math.floor((b - a - 0.1) / 0.058));
        let x = a + 0.05;
        for (let i = 0; i < n; i++) {
          const L = largo * g.entre(0.86, 1),
            e = g.entre(0.022, 0.04),
            wz = Math.min(0.23, (zf - zi) / 2 - 0.03) * g.entre(0.88, 1),
            m = tela(g.uno(ROPA)),
            zm = (zi + zf) / 2;
          g.con(mul(T(x + e / 2, yb - 0.05, zm), RY(g.entre(-0.07, 0.07))), () => {
            g.caja(-e / 2, e / 2, -L, -0.05, -wz, wz, m, 0.01);
            g.caja(-e / 2, e / 2, -0.1, 0.0, -wz * 0.55, wz * 0.55, m, 0.01);
            g.barra([0, 0, 0], [0, 0.055, 0], 0.0025, ACERO, 5);
          });
          x += (b - a - 0.1) / n;
        }
      };
      const cajon = (a, b, ya, yb, k) => {
        const s = ab && k === 0 ? 0.0 : 0;
        frente(g, a, b, ya, yb, zf - 0.03 + s, 'liso', cuH);
        tirador(g, 'barra', (a + b) / 2, yb - 0.045, zf - 0.011 + s, false, 0.12);
      };
      const guardar = (a, b, nc, nb, ya, yb) => {
        const hc = nc ? Math.min(0.21, ((yb - ya) * 0.62) / nc) : 0;
        for (let i = 0; i < nc; i++) cajon(a, b, ya + i * hc, ya + (i + 1) * hc, i);
        const yc = ya + nc * hc;
        if (nc) balda(a, b, yc + 0.018);
        const base = nc ? yc + 0.018 : ya,
          hu = (yb - base) / (nb + 1);
        for (let i = 0; i <= nb; i++) {
          const y = base + i * hu;
          if (i) balda(a, b, y);
          let x = a + 0.05;
          while (x < b - 0.2 && hu > 0.14) {
            if (g.azar() < 0.72) {
              const n = (1 + g.azar() * Math.min(5, hu / 0.055)) | 0;
              for (let k = 0; k < n; k++)
                g.caja(
                  x,
                  x + 0.27,
                  y + k * 0.042,
                  y + (k + 1) * 0.042 - 0.003,
                  zi + 0.06,
                  zf - 0.05,
                  tela(g.uno(ROPA)),
                  0.014,
                  2,
                );
            }
            x += 0.33;
          }
        }
      };
      for (let i = 0; i < nm && (sin || ab); i++) {
        // con las puertas cerradas el interior no se ve
        const a = x0 + i * wm + t,
          b = x0 + (i + 1) * wm;
        if (i < nh) {
          let ya = y0;
          if (nm === 1 && p.cajones) {
            const hc = Math.min(0.2, 0.75 / p.cajones);
            for (let k = 0; k < p.cajones; k++) cajon(a, b, ya + k * hc, ya + (k + 1) * hc, k);
            ya += p.cajones * hc + 0.02;
            balda(a, b, ya);
          }
          let yt = y1;
          if (y1 - ya > 1.75 || (nm === 1 && p.baldas)) {
            yt = y1 - 0.3;
            balda(a, b, yt);
            g.caja(a + 0.06, Math.min(b - 0.05, a + 0.46), yt, yt + 0.2, zi + 0.05, zf - 0.05, tela('arena'), 0.012);
          }
          const L = yt - ya - 0.1;
          if (p.colgar === 'doble' && L > 1.5) {
            ropa(a, b, yt - 0.05, L * 0.44);
            ropa(a, b, ya + (yt - ya) * 0.5 - 0.03, L * 0.4);
          } else ropa(a, b, yt - 0.05, Math.min(L - 0.05, p.colgar === 'abrigos' ? 1.35 : 0.9));
        } else {
          const k = i - nh,
            rep = n => Math.floor(n / ng) + (k < n % ng ? 1 : 0);
          guardar(a, b, rep(p.cajones), rep(p.baldas), y0, y1);
        }
      }
      if (sin) return;
      const n = p.np,
        y2 = cor ? zo + t + 0.004 : zo * 0.55,
        y3 = cor ? h - t - 0.004 : h;
      for (let i = 0; i < n; i++) {
        const esp = p.espejo === 'todas' || (p.espejo === 'una' && i === (n > 2 ? 1 : n - 1));
        if (cor) {
          const wp = (w - 2 * t) / n,
            s = 0.018,
            det = i % 2,
            a = x0 + t + i * wp - (i ? s : 0),
            b = x0 + t + (i + 1) * wp + (i < n - 1 ? s : 0),
            z = d / 2 - (det ? 0.05 : 0.024),
            dx = ab * (det ? -(wp - 0.05) : n % 2 && i === n - 1 && n > 1 ? -(wp - 0.05) * 0 : 0);
          g.con(T(dx, 0, 0), () => {
            frente(g, a, b, y2, y3, z, esp ? 'liso' : p.estilo, fr, 0.02);
            if (esp) g.caja(a + 0.03, b - 0.03, y2 + 0.03, y3 - 0.03, z + 0.018, z + 0.0215, ESP, 0.001);
            for (const x of [a + 0.016, b - 0.016])
              if (
                (x < 0 && i) ||
                (x > 0 && i < n - 1) ||
                n === 1 ||
                (x === a + 0.016 && !i) ||
                (x === b - 0.016 && i === n - 1)
              )
                g.caja(x - 0.008, x + 0.008, h * 0.42, h * 0.42 + 0.28, z + 0.017, z + 0.0225, NEGRO, 0.003);
          });
        } else {
          const wp = w / n,
            izq = n === 1 ? 1 : i % 2 === 0,
            a = x0 + i * wp,
            xb = izq ? a : a + wp,
            z = d / 2 - 0.02;
          g.con(mul(T(xb, 0, z), RY((izq ? -1 : 1) * ab * 1.65)), () => {
            const u0 = izq ? 0 : -wp,
              u1 = izq ? wp : 0;
            frente(g, u0, u1, y2, y3, 0, esp ? 'liso' : p.estilo, fr);
            if (esp) g.caja(u0 + 0.03, u1 - 0.03, y2 + 0.03, y3 - 0.03, 0.017, 0.0205, ESP, 0.001);
            tirador(
              g,
              p.tirador,
              izq ? u1 - 0.035 : u0 + 0.035,
              Math.min(1.05, h * 0.5),
              esp ? 0.0205 : 0.019,
              true,
              0.22,
            );
          });
        }
      }
    },
  },

  // ------------------------------------------------------------------ CAMA
  cama: {
    nombre: 'Cama',
    pared: 1,
    def: {
      col: '150',
      largo: '200',
      cabecero: 'alto',
      tapizado: true,
      base: 'patas',
      color: 'roble',
      telaCab: 'arena',
      ropa: 'crudo',
      cojines: 'teja',
    },
    campos: [
      ops('col', 'Ancho del colchón', [
        ['90', '90'],
        ['105', '105'],
        ['135', '135'],
        ['150', '150'],
        ['160', '160'],
        ['180', '180'],
      ]),
      ops('largo', 'Largo', [
        ['190', '190'],
        ['200', '200'],
      ]),
      ops('cabecero', 'Cabecero', [
        ['sin', 'Sin'],
        ['bajo', 'Bajo'],
        ['alto', 'Alto'],
      ]),
      sino('tapizado', 'Cabecero tapizado', p => p.cabecero !== 'sin'),
      ops('base', 'Debajo', [
        ['patas', 'Patas'],
        ['cajones', 'Cajones'],
        ['canape', 'Canapé'],
      ]),
      aca('color', 'Color de la estructura'),
      tel('telaCab', 'Tela del cabecero', p => p.cabecero !== 'sin' && p.tapizado),
      tel('ropa', 'Funda nórdica'),
      tel('cojines', 'Cojines'),
    ],
    medidas: p => ({
      w: p.col / 100 + 0.08,
      d: p.largo / 100 + 0.05 + (p.cabecero === 'sin' ? 0.02 : 0.08),
      h: p.cabecero === 'alto' ? 1.15 : p.cabecero === 'bajo' ? 0.85 : 0.6,
    }),
    partes: p => {
      const hc = p.cabecero === 'sin' ? 0.02 : 0.08;
      return [
        { x0: -p.w / 2, x1: p.w / 2, z0: -p.d / 2, z1: -p.d / 2 + hc, y0: 0, y1: p.h },
        { x0: -p.w / 2, x1: p.w / 2, z0: -p.d / 2 + hc, z1: p.d / 2, y0: 0, y1: 0.58 },
      ];
    },
    uso: p => {
      const a = p.base === 'cajones' ? 0.6 : 0.5,
        l = s => ({
          x0: s > 0 ? p.w / 2 : -p.w / 2 - a,
          x1: s > 0 ? p.w / 2 + a : -p.w / 2,
          z0: -p.d / 2 + 0.75,
          z1: p.d / 2,
          txt: p.base === 'cajones' ? 'abrir los cajones de la cama' : 'entrar en la cama',
          grupo: +p.col < 135 || (p.base === 'patas' && +p.col < 135) ? 'alguno' : '',
        });
      return [l(-1), l(1)];
    },
    hacer(p, g) {
      const mw = p.col / 100,
        ml = p.largo / 100,
        { w, d, h } = p,
        es = acab(p.color, 0),
        esZ = { ...es, a: 2 },
        hc = p.cabecero === 'sin' ? 0.02 : 0.08,
        z0 = -d / 2 + hc,
        z1 = d / 2,
        x0 = -w / 2,
        x1 = w / 2,
        yb = 0.3;
      if (p.base === 'patas') {
        g.caja(x0, x0 + 0.03, 0.17, yb + 0.02, z0, z1, esZ, 0.006);
        g.caja(x1 - 0.03, x1, 0.17, yb + 0.02, z0, z1, esZ, 0.006);
        g.caja(x0 + 0.03, x1 - 0.03, 0.17, yb + 0.02, z1 - 0.03, z1, es, 0.006);
        g.caja(x0 + 0.03, x1 - 0.03, 0.22, yb, z0, z1 - 0.03, liso('#cfc8bb'), 0);
        patas4(g, x0, x1, z0 - hc * 0.4, z1, 0.18, acab(p.color, 1), 0.026, 0.07, 0.017);
      } else {
        g.caja(x0 + 0.03, x1 - 0.03, 0, 0.05, z0, z1 - 0.03, osc(es, 0.35), 0);
        g.caja(x0, x1, 0.045, yb + 0.02, z0, z1, p.base === 'canape' ? tela(p.telaCab) : esZ, 0.008);
        if (p.base === 'cajones')
          for (const s of [-1, 1])
            for (let i = 0; i < 2; i++)
              g.con(mul(T((s * w) / 2, 0, z0 + ml * (0.3 + 0.42 * i)), RY((s * Math.PI) / 2)), () => {
                const a = ml * 0.2;
                frente(g, -a, a, 0.07, yb - 0.01, -0.012, 'liso', es);
                tirador(g, 'barra', 0, yb - 0.06, 0.007, false, 0.18);
              });
      }
      if (p.cabecero !== 'sin') {
        if (p.tapizado) {
          const n = Math.round(w / 0.24),
            a = w / n,
            tc = tela(p.telaCab);
          g.caja(x0, x1, 0.04, h - 0.02, -d / 2, -d / 2 + 0.03, tc, 0.01);
          for (let i = 0; i < n; i++)
            g.caja(x0 + i * a + 0.001, x0 + (i + 1) * a - 0.001, 0.25, h, -d / 2 + 0.01, -d / 2 + hc, tc, 0.03, 3);
        } else {
          g.caja(x0, x1, 0.2, h, -d / 2, -d / 2 + 0.045, es, 0.008, 2);
          for (const s of [-1, 1])
            g.caja(
              s * (w / 2 - 0.03) - 0.03,
              s * (w / 2 - 0.03) + 0.03,
              0,
              h,
              -d / 2,
              -d / 2 + 0.05,
              acab(p.color, 1),
              0.008,
            );
        }
      }
      const bl = { c: lineal('#ece9e3'), k: K.tela, g: 0 },
        rn = tela(p.ropa),
        zc = z0 + 0.01,
        zp = zc + ml;
      g.caja(-mw / 2, mw / 2, yb, yb + 0.23, zc, zp, bl, 0.05, 3);
      // funda nórdica: cae por los lados, con pliegue arriba
      const ze = zc + 0.62;
      g.caja(-mw / 2 - 0.035, mw / 2 + 0.035, yb + 0.02, yb + 0.285, ze, zp + 0.03, rn, 0.07, 4);
      g.caja(-mw / 2 - 0.042, mw / 2 + 0.042, yb + 0.06, yb + 0.302, ze - 0.05, ze + 0.27, osc(rn, 1.12), 0.06, 4);
      const na = mw < 1.2 ? 1 : 2,
        an = Math.min(0.72, (mw - 0.06) / na);
      for (let i = 0; i < na; i++) {
        const x = (i - (na - 1) / 2) * (an + 0.03);
        g.con(mul(T(x, yb + 0.37, zc + 0.17), RX(-0.95)), () => g.cojin(an, 0.44, 0.19, bl));
        g.con(mul(T(x + 0.01, yb + 0.36, zc + 0.31), RX(-0.8)), () => g.cojin(an * 0.94, 0.42, 0.18, osc(rn, 1.02)));
      }
      const cj = tela(p.cojines);
      if (na > 1) {
        g.con(mul(T(-0.17, yb + 0.42, zc + 0.5), mul(RY(0.1), RX(-0.5))), () => g.cojin(0.45, 0.45, 0.17, cj));
        g.con(mul(T(0.24, yb + 0.38, zc + 0.55), mul(RY(-0.12), RX(-0.55))), () =>
          g.cojin(0.5, 0.32, 0.14, osc(cj, 0.72)),
        );
      } else g.con(mul(T(0.05, yb + 0.4, zc + 0.48), mul(RY(0.1), RX(-0.5))), () => g.cojin(0.45, 0.4, 0.16, cj));
    },
  },

  // ------------------------------------------------------------------ SOFÁ
  sofa: {
    nombre: 'Sofá',
    pared: 1,
    def: {
      w: 2.2,
      h: 0.82,
      d: 0.92,
      plazas: 3,
      chaise: 'no',
      lc: 1.55,
      brazos: 'anchos',
      patas: 'altas',
      cojines: 2,
      color: 'gris',
      cojin: 'mostaza',
      cama: false,
      abierto: false,
    },
    campos: [
      num('plazas', 'Plazas', 1, 5),
      med('w', 'Ancho', 0.7, 4),
      med('d', 'Fondo', 0.75, 1.15),
      med('h', 'Alto', 0.65, 1.05),
      ops(
        'chaise',
        'Chaise longue',
        [
          ['no', 'No'],
          ['izq', 'Izquierda'],
          ['der', 'Derecha'],
        ],
        p => p.plazas > 1,
      ),
      med2('lc', 'Largo de la chaise', 1.2, 2.2, p => p.plazas > 1 && p.chaise !== 'no'),
      ops('brazos', 'Brazos', [
        ['anchos', 'Anchos'],
        ['finos', 'Finos'],
        ['sin', 'Sin brazos'],
      ]),
      ops('patas', 'Patas', [
        ['altas', 'Altas'],
        ['bajas', 'Bajas'],
      ]),
      num('cojines', 'Cojines', 0, 5),
      tel('color', 'Tela'),
      tel('cojin', 'Color de los cojines', p => p.cojines > 0),
      sino('cama', 'Sofá cama'),
      sino('abierto', 'Cama abierta', p => p.cama),
    ],
    alCambiar: (p, k) => {
      if (k === 'plazas') {
        p.w = [0, 0.95, 1.65, 2.2, 2.8, 3.4][p.plazas];
        if (p.plazas < 2) p.chaise = 'no';
      }
      if (k === 'cama' && !p.cama) p.abierto = false;
    },
    partes: p => {
      const r = bloque(p);
      r[0].y1 = p.h;
      const aw = brazo(p),
        s = p.chaise === 'izq' ? -1 : 1;
      if (p.chaise !== 'no') {
        const m = (p.w - 2 * aw) / p.plazas + aw,
          a = s < 0 ? -p.w / 2 : p.w / 2 - m;
        r.push({ x0: a, x1: a + m, z0: p.d / 2, z1: -p.d / 2 + p.lc, y0: 0, y1: 0.46 });
      }
      if (p.cama && p.abierto)
        r.push({ x0: -p.w / 2 + aw, x1: p.w / 2 - aw, z0: p.d / 2, z1: p.d / 2 + 1.3, y0: 0, y1: 0.45 });
      return r;
    },
    uso: p =>
      p.cama && !p.abierto
        ? [{ x0: -p.w / 2, x1: p.w / 2, z0: p.d / 2, z1: p.d / 2 + 1.3, txt: 'abrir la cama del sofá' }]
        : [delante(p, 0.3, 'sentarse en el sofá')],
    hacer(p, g) {
      const { w, h, d } = p,
        tc = tela(p.color),
        aw = brazo(p),
        yp = p.patas === 'altas' ? 0.14 : 0.04,
        x0 = -w / 2,
        x1 = w / 2,
        z0 = -d / 2,
        z1 = d / 2,
        n = p.plazas,
        wm = (w - 2 * aw) / n,
        ys = 0.43,
        yb = ys - 0.16,
        ch = p.chaise === 'izq' ? 0 : p.chaise === 'der' ? n - 1 : -1;
      const ext = p.cama && p.abierto;
      if (p.patas === 'altas') patas4(g, x0, x1, z0, z1, yp + 0.02, acab('nogal', 1), 0.02, 0.09, 0.012, 0.015);
      else g.caja(x0 + 0.04, x1 - 0.04, 0, 0.05, z0 + 0.04, z1 - 0.04, NEGRO, 0);
      g.caja(x0 + aw * 0.5, x1 - aw * 0.5, yp, yb, z0 + 0.02, z1 - 0.02, tc, 0.02, 2);
      g.caja(x0 + aw * 0.4, x1 - aw * 0.4, yp, h - 0.1, z0, z0 + 0.17, tc, 0.05, 3);
      if (aw)
        for (const s of [-1, 1]) {
          const a = s < 0 ? x0 : x1 - aw;
          g.caja(
            a,
            a + aw,
            yp,
            p.brazos === 'anchos' ? 0.6 : 0.57,
            z0 + 0.005,
            z1,
            tc,
            p.brazos === 'anchos' ? 0.055 : 0.035,
            3,
          );
        }
      for (let i = 0; i < n; i++) {
        const a = x0 + aw + i * wm,
          zf = i === ch ? z0 + p.lc : z1 + 0.012;
        if (i === ch) {
          const xa = i ? a : a - aw * 0.0,
            xb = a + wm;
          g.caja(xa, xb, yp, yb, z1 - 0.1, z0 + p.lc - 0.012, tc, 0.03, 2);
          if (p.patas === 'altas')
            for (const x of [xa + 0.07, xb - 0.07])
              g.barra([x, yp + 0.02, z0 + p.lc - 0.09], [x, 0, z0 + p.lc - 0.08], 0.02, acab('nogal', 1), 10, 0.012);
        }
        if (!ext) g.caja(a + 0.002, a + wm - 0.002, yb, ys + 0.02, z0 + 0.15, zf, tc, 0.05, 4);
        g.con(mul(T(a + wm / 2, ys + 0.01, z0 + 0.255), RX(-0.2)), () => {
          const hh = h - ys + 0.03;
          g.caja(-wm / 2 + 0.004, wm / 2 - 0.004, 0, hh, -0.085, 0.085, tc, 0.07, 4);
        });
      }
      if (ext) {
        g.caja(
          x0 + aw + 0.02,
          x1 - aw - 0.02,
          yb - 0.02,
          ys,
          z0 + 0.3,
          z1 + 1.28,
          { c: lineal('#ebe7df'), k: K.tela, g: 0 },
          0.05,
          3,
        );
        for (const x of [x0 + aw + 0.1, x1 - aw - 0.1]) g.barra([x, yb, z1 + 1.18], [x, 0, z1 + 1.18], 0.014, NEGRO);
      }
      const cj = tela(p.cojin);
      for (let i = 0; i < p.cojines; i++) {
        const s = i % 2 ? 1 : -1,
          k = i >> 1,
          x = s * (w / 2 - aw - 0.24 - k * 0.34);
        if (p.cojines === 5 && i === 4) {
          g.con(mul(T(0, ys + 0.2, z0 + 0.42), RX(-0.3)), () => g.cojin(0.42, 0.42, 0.16, cj));
          continue;
        }
        g.con(
          mul(T(x, ys + 0.215, z0 + 0.41 + k * 0.05), mul(RY(-s * (0.28 - k * 0.1)), mul(RX(-0.3), RZ(s * 0.05)))),
          () => g.cojin(0.44 - k * 0.04, 0.44 - k * 0.04, 0.17, k ? osc(cj, 0.7) : cj),
        );
      }
    },
  },

  // ------------------------------------------------------------------ MESA
  mesa: {
    nombre: 'Mesa',
    def: {
      w: 1.6,
      d: 0.9,
      h: 0.75,
      forma: 'rectangular',
      patas: 'cuatro',
      tablero: 'roble',
      colorPatas: 'negro',
      sillas: 4,
      sil: '',
      tipoSilla: 'madera',
      colorSilla: 'negro',
      telaSilla: 'antracita',
    },
    campos: [
      ops('forma', 'Forma', [
        ['rectangular', 'Rectangular'],
        ['redonda', 'Redonda'],
        ['ovalada', 'Ovalada'],
      ]),
      med('w', 'Largo', 0.5, 3),
      med2('d', 'Ancho', 0.5, 1.4, p => p.forma !== 'redonda'),
      med('h', 'Alto', 0.4, 1.1),
      ops('patas', 'Patas', [
        ['cuatro', 'Cuatro patas'],
        ['central', 'Pie central'],
        ['caballete', 'Caballetes'],
        ['u', 'Marco metálico'],
      ]),
      aca('tablero', 'Color del tablero'),
      aca('colorPatas', 'Color de las patas'),
      num('sillas', 'Sillas', 0, 10),
      ops(
        'tipoSilla',
        'Tipo de silla',
        [
          ['madera', 'Madera'],
          ['tapizada', 'Tapizada'],
          ['taburete', 'Taburete'],
        ],
        p => p.sillas > 0,
      ),
      aca('colorSilla', 'Color de las sillas', p => p.sillas > 0 && p.tipoSilla !== 'tapizada'),
      tel('telaSilla', 'Tela de las sillas', p => p.sillas > 0 && p.tipoSilla === 'tapizada'),
    ],
    alCambiar: (p, k, a) => {
      if (k === 'forma' && p.forma === 'redonda') p.w = Math.min(p.w, 1.3);
      if (p.forma === 'redonda') p.d = p.w;
      else if (k === 'forma') {
        p.w = Math.max(p.w, 1.4);
        p.d = Math.min(p.d, 0.9);
      }
      if (!p.sil) return;
      const l = deSil(p.sil);
      if (k === 'sillas') {
        // la nueva va al primer sitio que esté libre; al quitar, sale la última
        const auto = sitios({ ...p, sil: '' });
        while (l.length < p.sillas)
          l.push(
            auto.find(([x, z]) => !l.some(([a, b]) => Math.hypot(a - x, b - z) < 0.4)) || [0, p.d / 2 + 0.6, Math.PI],
          );
        l.length = p.sillas;
      } else {
        // si la mesa crece, cada silla sigue a la misma distancia del borde
        const lleva = (v, a, b) => (Math.abs(v) >= a / 2 ? Math.sign(v) * (Math.abs(v) - a / 2 + b / 2) : (v * b) / a);
        for (const q of l) [q[0], q[1]] = [lleva(q[0], a.w, p.w), lleva(q[1], a.d, p.d)];
      }
      p.sil = aSil(l);
    },
    sillas: sitios,
    conSillas: (p, l) => ({ ...p, sillas: l.length, sil: aSil(l) }),
    estiloSilla: p => p.tipoSilla,
    partes: p => [
      ...bloque(p),
      ...sitios(p).map((q, n) => pieza(q, n, 0.44, 0.44, p.tipoSilla === 'taburete' ? 0.46 : 0.82)),
    ],
    uso: p => {
      const s = sitios(p),
        hay = l => s.some(([x, z]) => Math.abs(x) < p.w / 2 && z * l > p.d / 2 - 0.1 && z * l < p.d / 2 + 0.5);
      return [1, -1].filter(hay).map(l => ({
        x0: -p.w / 2,
        x1: p.w / 2,
        z0: l > 0 ? p.d / 2 : -p.d / 2 - 0.65,
        z1: l > 0 ? p.d / 2 + 0.65 : -p.d / 2,
        txt: 'apartar las sillas',
      }));
    },
    hacer(p, g) {
      const { w, h, d } = p,
        tb = acab(p.tablero, 0),
        pt = acab(p.colorPatas, 1),
        pm = p.colorPatas === 'negro' ? NEGRO : pt,
        e = 0.032,
        yt = h - e,
        red = p.forma !== 'rectangular';
      if (red)
        g.torno(
          0,
          0,
          [
            [0, yt],
            [w / 2 - 0.02, yt],
            [w / 2 - 0.002, yt + 0.012],
            [w / 2, yt + 0.02],
            [w / 2 - 0.004, h - 0.002],
            [w / 2 - 0.01, h],
            [0, h],
          ],
          tb,
          56,
          1,
          d / w,
        );
      else g.caja(-w / 2, w / 2, yt, h, -d / 2, d / 2, tb, 0.006, 2);
      const k = red ? 0.7 : 1,
        a = (w / 2) * k,
        b = (d / 2) * k;
      if (p.patas === 'central') {
        const r = Math.min(w, d);
        g.torno(
          0,
          0,
          [
            [0, 0],
            [r * 0.27, 0],
            [r * 0.27, 0.012],
            [r * 0.24, 0.022],
            [0.05, 0.05],
            [0.038, 0.1],
            [0.036, yt - 0.09],
            [0.06, yt - 0.03],
            [0.13, yt],
            [0, yt],
          ],
          pm,
          36,
          w > d * 1.3 ? 1.5 : 1,
          1,
        );
      } else if (p.patas === 'caballete')
        for (const s of [-1, 1]) {
          const x = s * a * 0.62;
          for (const q of [-1, 1])
            for (const u of [-1, 1])
              g.barra([x + u * 0.03, yt, q * b * 0.6], [x + u * 0.17, 0, q * b * 0.8], 0.016, pt, 8, 0.013);
          g.caja(x - 0.04, x + 0.04, yt - 0.045, yt, -b * 0.75, b * 0.75, { ...pt, a: 2 }, 0.004);
          for (const u of [-1, 1])
            g.barra([x + u * 0.115, yt * 0.38, -b * 0.73], [x + u * 0.115, yt * 0.38, b * 0.73], 0.011, pt, 8);
        }
      else if (p.patas === 'u')
        for (const s of [-1, 1]) {
          const x = s * (a - 0.14),
            q = b - 0.08,
            f = 0.028;
          g.caja(x - f, x + f, 0, yt, -q, -q + 0.022, pm, 0.002);
          g.caja(x - f, x + f, 0, yt, q - 0.022, q, pm, 0.002);
          g.caja(x - f, x + f, 0, 0.022, -q, q, pm, 0.002);
          g.caja(x - f, x + f, yt - 0.02, yt, -q, q, pm, 0.002);
        }
      else {
        patas4(g, -a, a, -b, b, yt, pt, 0.028, 0.07, 0.018, 0.03);
        if (!red) {
          for (const s of [-1, 1]) {
            g.caja(
              -a + 0.09,
              a - 0.09,
              yt - 0.07,
              yt,
              s * (b - 0.08) - 0.01,
              s * (b - 0.08) + 0.01,
              { ...pt, a: 0 },
              0.002,
            );
            g.caja(
              s * (a - 0.08) - 0.01,
              s * (a - 0.08) + 0.01,
              yt - 0.07,
              yt,
              -b + 0.09,
              b - 0.09,
              { ...pt, a: 2 },
              0.002,
            );
          }
        }
      }
      const [mA, mT] = mSilla(p);
      for (const [x, z, r] of sitios(p))
        g.con(mul(T(x, 0, z), RY(r + (p.sil ? 0 : g.entre(-0.06, 0.06)))), () =>
          silla(g, p.tipoSilla, mA, mT, Math.min(0.46, h * 0.62)),
        );
    },
  },

  // ------------------------------------------------------------------ SILLA
  silla: {
    nombre: 'Silla',
    def: { tipo: 'tapizada', hs: 0.46, color: 'roble', tela: 'verde' },
    campos: [
      ops('tipo', 'Tipo', [
        ['madera', 'Madera'],
        ['tapizada', 'Tapizada'],
        ['oficina', 'Oficina'],
        ['taburete', 'Taburete'],
      ]),
      med('hs', 'Altura del asiento', 0.4, 0.8),
      aca('color', 'Color', p => p.tipo === 'madera' || p.tipo === 'taburete'),
      tel('tela', 'Tela', p => p.tipo === 'tapizada' || p.tipo === 'oficina'),
    ],
    medidas: p =>
      p.tipo === 'oficina'
        ? { w: 0.64, d: 0.64, h: p.hs + 0.58 }
        : p.tipo === 'taburete'
          ? { w: 0.4, d: 0.4, h: p.hs }
          : { w: 0.46, d: 0.5, h: p.hs + 0.4 },
    hacer: (p, g) => silla(g, p.tipo, acab(p.color, 1), tela(p.tela), p.hs),
  },

  // ------------------------------------------------------------------ ESCRITORIO
  escritorio: {
    nombre: 'Escritorio',
    pared: 1,
    def: {
      w: 1.4,
      d: 0.65,
      h: 0.74,
      patas: 'cuatro',
      cajonera: 'der',
      cajones: 3,
      tablero: 'robleclaro',
      color: 'blanco',
      silla: true,
      sil: '',
      pantalla: true,
    },
    campos: [
      med('w', 'Ancho', 0.7, 2.4),
      med('d', 'Fondo', 0.4, 0.95),
      med('h', 'Alto', 0.65, 1.2),
      ops('patas', 'Patas', [
        ['cuatro', 'Rectas'],
        ['caballete', 'Caballetes'],
        ['u', 'Marco metálico'],
      ]),
      ops('cajonera', 'Cajonera', [
        ['no', 'No'],
        ['izq', 'Izquierda'],
        ['der', 'Derecha'],
        ['ambas', 'Ambas'],
      ]),
      num('cajones', 'Cajones', 1, 5, p => p.cajonera !== 'no'),
      aca('tablero', 'Color del tablero'),
      aca('color', 'Color de patas y cajones'),
      sino('silla', 'Con silla'),
      sino('pantalla', 'Con pantalla'),
    ],
    partes: p => [
      ...bloque(p),
      ...(p.pantalla
        ? [{ x0: -0.31, x1: 0.31, z0: -p.d / 2 + 0.05, z1: -p.d / 2 + 0.25, y0: p.h, y1: p.h + 0.5 }]
        : []),
      ...sitioEscritorio(p).map((q, n) => pieza(q, n, 0.56, 0.5, 1)),
    ],
    sillas: sitioEscritorio,
    conSillas: (p, l) => ({ ...p, silla: !!l.length, sil: aSil(l) }),
    estiloSilla: () => 'oficina',
    alCambiar: (p, k) => {
      if (k === 'silla') p.sil = '';
    },
    uso: p => [delante(p, 0.75, 'sentarse al escritorio')],
    hacer(p, g) {
      const { w, h, d } = p,
        tb = acab(p.tablero, 0),
        pt = acab(p.color, 1),
        e = 0.026,
        yt = h - e;
      g.caja(-w / 2, w / 2, yt, h, -d / 2, d / 2, tb, 0.004, 2);
      const caj = s => {
        const a = s < 0 ? -w / 2 + 0.03 : w / 2 - 0.43,
          b = a + 0.4;
        g.caja(a, b, 0.05, yt, -d / 2 + 0.03, d / 2 - 0.045, pt, 0.003);
        g.caja(a + 0.02, b - 0.02, 0, 0.05, -d / 2 + 0.05, d / 2 - 0.08, osc(pt, 0.5), 0);
        const hc = (yt - 0.06) / p.cajones;
        for (let i = 0; i < p.cajones; i++) {
          frente(g, a, b, 0.055 + i * hc, 0.055 + (i + 1) * hc, d / 2 - 0.045, 'liso', { ...pt, a: 0 });
          tirador(g, 'barra', (a + b) / 2, 0.055 + (i + 1) * hc - 0.05, d / 2 - 0.026, false, 0.14);
        }
      };
      const iz = p.cajonera === 'izq' || p.cajonera === 'ambas',
        de = p.cajonera === 'der' || p.cajonera === 'ambas';
      if (iz) caj(-1);
      if (de) caj(1);
      const mt = p.color === 'negro' ? NEGRO : pt;
      for (const [s, hay] of [
        [-1, iz],
        [1, de],
      ]) {
        if (hay) continue;
        const x = s * (w / 2 - 0.06);
        if (p.patas === 'u') {
          const q = d / 2 - 0.05,
            f = 0.022;
          g.caja(x - f, x + f, 0, yt, -q, -q + 0.02, mt, 0.002);
          g.caja(x - f, x + f, 0, yt, q - 0.02, q, mt, 0.002);
          g.caja(x - f, x + f, 0, 0.02, -q, q, mt, 0.002);
        } else if (p.patas === 'caballete') {
          const c = s * (w / 2 - 0.24);
          for (const q of [-1, 1])
            for (const u of [-1, 1])
              g.barra([c + u * 0.03, yt, q * d * 0.33], [c + u * 0.17, 0, q * d * 0.4], 0.015, pt, 8, 0.012);
          g.caja(c - 0.035, c + 0.035, yt - 0.04, yt, -d * 0.4, d * 0.4, { ...pt, a: 2 }, 0.003);
          for (const u of [-1, 1])
            g.barra([c + u * 0.11, h * 0.38, -d * 0.37], [c + u * 0.11, h * 0.38, d * 0.37], 0.01, pt, 8);
        } else
          for (const q of [-1, 1])
            g.barra([x, yt, q * (d / 2 - 0.06)], [x + s * 0.015, 0, q * (d / 2 - 0.045)], 0.022, mt, 12, 0.014);
      }
      if (p.pantalla) {
        const z = -d / 2 + 0.17;
        g.caja(-0.12, 0.12, h, h + 0.008, z - 0.08, z + 0.09, ACERO, 0.003);
        g.caja(-0.025, 0.025, h, h + 0.2, z - 0.04, z - 0.025, ACERO, 0.004);
        g.caja(-0.31, 0.31, h + 0.11, h + 0.475, z - 0.02, z + 0.002, NEGRO, 0.006, 2);
        g.caja(
          -0.302,
          0.302,
          h + 0.12,
          h + 0.467,
          z + 0.001,
          z + 0.0035,
          { c: [0.012, 0.013, 0.015], k: K.pantalla, g: 1 },
          0,
        );
        g.caja(-0.21, 0.21, h, h + 0.014, z + 0.2, z + 0.32, liso('#d9d9d6', 0.3), 0.005);
        g.caja(0.27, 0.33, h, h + 0.026, z + 0.21, z + 0.31, liso('#d9d9d6', 0.3), 0.014, 2);
      }
      for (const [x, z, r] of sitioEscritorio(p))
        g.con(mul(T(x, 0, z), RY(r)), () => silla(g, 'oficina', NEGRO, tela('antracita'), 0.46));
    },
  },

  // ------------------------------------------------------------------ ESTANTERÍA
  estanteria: {
    nombre: 'Estantería',
    pared: 1,
    def: {
      w: 1.47,
      h: 1.47,
      d: 0.35,
      col: 4,
      fil: 4,
      y: 0,
      trasera: false,
      cont: 'mixto',
      puertas: false,
      color: 'blanco',
    },
    campos: [
      med('w', 'Ancho', 0.25, 4),
      med('h', 'Alto', 0.15, TECHO),
      med('d', 'Fondo', 0.15, 0.6),
      num('col', 'Columnas', 1, 10),
      num('fil', 'Filas', 1, 9),
      med('y', 'Altura desde el suelo', 0, 2.2),
      sino('trasera', 'Con fondo'),
      sino('puertas', 'Puertas abajo', p => p.fil > 1),
      ops('cont', 'Contenido', [
        ['mixto', 'Un poco de todo'],
        ['libros', 'Libros'],
        ['vacia', 'Vacía'],
      ]),
      aca('color', 'Color'),
    ],
    uso: p => (p.y > 0.6 ? [] : [delante(p, p.puertas ? 0.45 : 0.35, 'usar la estantería')]),
    hacer(p, g) {
      const { w, h, d } = p,
        m = acab(p.color, 1),
        mh = { ...m, a: 0 },
        ex = w > 0.6 ? 0.034 : 0.02,
        t = 0.018,
        x0 = -w / 2 + ex,
        y0 = p.y > 0.01 ? ex * 0.7 : ex,
        wi = (w - 2 * ex - t * (p.col - 1)) / p.col,
        hi = (h - ex - y0 - t * (p.fil - 1)) / p.fil,
        z0 = -d / 2,
        z1 = d / 2;
      g.caja(-w / 2, -w / 2 + ex, 0, h, z0, z1, m);
      g.caja(w / 2 - ex, w / 2, 0, h, z0, z1, m);
      g.caja(-w / 2 + ex, w / 2 - ex, 0, y0, z0, z1, mh);
      g.caja(-w / 2 + ex, w / 2 - ex, h - ex, h, z0, z1, mh);
      if (p.trasera) g.caja(-w / 2 + ex, w / 2 - ex, y0, h - ex, z0, z0 + 0.006, m, 0);
      for (let c = 1; c < p.col; c++) {
        const x = x0 + c * wi + (c - 1) * t;
        g.caja(x, x + t, y0, h - ex, z0, z1 - 0.002, m, 0.0015);
      }
      for (let f = 1; f < p.fil; f++)
        for (let c = 0; c < p.col; c++) {
          const x = x0 + c * (wi + t),
            y = y0 + f * hi + (f - 1) * t;
          g.caja(x, x + wi, y, y + t, z0, z1 - 0.002, mh, 0.0015);
        }
      for (let f = 0; f < p.fil; f++)
        for (let c = 0; c < p.col; c++) {
          const a = x0 + c * (wi + t),
            b = a + wi,
            y = y0 + f * (hi + t);
          if (p.puertas && f === 0) {
            frente(g, a, b, y, y + hi, z1 - 0.021, 'liso', m);
            tirador(g, 'pomo', c % 2 ? a + 0.03 : b - 0.03, y + hi - 0.05, z1 - 0.002);
            continue;
          }
          if (p.cont === 'vacia' || hi < 0.09) continue;
          const u = g.azar(),
            zc = z1 - 0.02;
          if (p.cont === 'libros' || u < 0.42)
            libros(g, a, p.cont === 'libros' || g.azar() < 0.4 ? b : a + wi * g.entre(0.45, 0.8), y, hi, z0, zc);
          else if (u < 0.58 && hi > 0.2 && wi > 0.2) {
            g.caja(
              a + 0.012,
              b - 0.012,
              y,
              y + hi * 0.82,
              z0 + 0.02,
              z1 - 0.015,
              tela(g.uno(['arena', 'antracita', 'crudo'])),
              0.012,
              2,
            );
            g.caja(
              (a + b) / 2 - 0.04,
              (a + b) / 2 + 0.04,
              y + hi * 0.6,
              y + hi * 0.66,
              z1 - 0.0155,
              z1 - 0.012,
              LATON,
              0.002,
            );
          } else if (u < 0.72) {
            const H = Math.min(hi * 0.72, 0.24),
              r = Math.min(wi * 0.24, H * 0.36),
              cl = liso(g.uno(['#e4ded2', '#b7694e', '#39505c', '#8b9584']), 0.45),
              x = (a + b) / 2 + g.entre(-0.03, 0.03);
            g.torno(
              x,
              zc - d * 0.42,
              [
                [0, y],
                [r * 0.6, y],
                [r, y + H * 0.35],
                [r * 0.86, y + H * 0.62],
                [r * 0.36, y + H * 0.82],
                [r * 0.46, y + H],
                [r * 0.38, y + H],
                [r * 0.3, y + H * 0.83],
              ],
              cl,
              20,
            );
          } else if (u < 0.82 && hi > 0.22)
            g.con(T((a + b) / 2, 0, zc - d * 0.42), () => {
              g.cil(0, y, y + 0.09, 0, 0.05, liso('#e6e1d7', 0.3), 0.06);
              planta(g, 'sansevieria', Math.min(0.2, hi - 0.1), y + 0.08, 0.6);
            });
          else if (u < 0.92) {
            let yy = y;
            for (let i = 0; i < 3; i++) {
              const e = g.entre(0.02, 0.035);
              g.caja(
                a + 0.03 + i * 0.006,
                a + 0.03 + Math.min(wi - 0.05, 0.25) - i * 0.01,
                yy,
                yy + e,
                zc - Math.min(d - 0.05, 0.19),
                zc - 0.01,
                liso(g.uno(LIBROS), 0.12),
                0.001,
              );
              yy += e;
            }
          }
        }
    },
  },

  // ------------------------------------------------------------------ CÓMODA
  comoda: {
    nombre: 'Cómoda',
    pared: 1,
    def: {
      w: 1.2,
      h: 0.85,
      d: 0.48,
      fil: 3,
      col: 2,
      tirador: 'pomo',
      estilo: 'liso',
      patas: 'altas',
      cuerpo: 'roble',
      color: 'blanco',
      abierto: false,
    },
    campos: [
      med('w', 'Ancho', 0.35, 2.4),
      med('h', 'Alto', 0.4, 1.4),
      med('d', 'Fondo', 0.3, 0.65),
      num('fil', 'Filas de cajones', 1, 7),
      num('col', 'Cajones por fila', 1, 4),
      ops('tirador', 'Tirador', TIR),
      ops('estilo', 'Frente', FRE),
      ops('patas', 'Patas', [
        ['altas', 'Altas'],
        ['bajas', 'Bajas'],
        ['no', 'Sin patas'],
      ]),
      aca('cuerpo', 'Color del cuerpo'),
      aca('color', 'Color de los cajones'),
      sino('abierto', 'Un cajón abierto'),
    ],
    uso: p => [delante(p, 0.45, 'abrir los cajones', { duro: 1 })],
    hacer(p, g, ab) {
      const { w, h, d } = p,
        cu = acab(p.cuerpo, 1),
        fr = acab(p.color, 0),
        yp = p.patas === 'altas' ? 0.15 : p.patas === 'bajas' ? 0.06 : 0;
      if (yp > 0.1) patas4(g, -w / 2, w / 2, -d / 2, d / 2, yp + 0.01, cu, 0.02, 0.06, 0.012, 0.015);
      else if (yp) g.caja(-w / 2 + 0.02, w / 2 - 0.02, 0, yp, -d / 2 + 0.02, d / 2 - 0.05, osc(cu, 0.5), 0);
      const t = 0.02,
        zf = d / 2 - 0.02;
      g.caja(-w / 2, -w / 2 + t, yp, h - t, -d / 2, d / 2, cu);
      g.caja(w / 2 - t, w / 2, yp, h - t, -d / 2, d / 2, cu);
      g.caja(-w / 2, w / 2, h - t, h, -d / 2, d / 2, { ...cu, a: 0 }, 0.004, 2);
      g.caja(-w / 2 + t, w / 2 - t, yp, yp + t, -d / 2, d / 2, { ...cu, a: 0 });
      g.caja(-w / 2 + t, w / 2 - t, yp + t, h - t, -d / 2, zf - 0.004, osc(cu, 0.55), 0);
      const y0 = yp + t,
        hc = (h - t - y0) / p.fil,
        wc = (w - 2 * t) / p.col;
      for (let f = 0; f < p.fil; f++)
        for (let c = 0; c < p.col; c++) {
          const a = -w / 2 + t + c * wc,
            s = ab && f === p.fil - 1 && c === 0 ? d * 0.6 * ab : 0;
          g.con(T(0, 0, s), () => {
            frente(g, a, a + wc, y0 + f * hc, y0 + (f + 1) * hc, zf, p.estilo, fr);
            const y = y0 + (f + 0.5) * hc;
            if (p.tirador === 'pomo' && wc > 0.5) {
              tirador(g, 'pomo', a + wc * 0.25, y, zf + 0.019);
              tirador(g, 'pomo', a + wc * 0.75, y, zf + 0.019);
            } else tirador(g, p.tirador, a + wc / 2, y, zf + 0.019, false, Math.min(0.2, wc * 0.4));
            if (s) {
              g.caja(
                a + 0.02,
                a + 0.034,
                y0 + f * hc + 0.02,
                y0 + (f + 1) * hc - 0.05,
                zf - d + 0.08,
                zf,
                liso('#d9d3c7'),
                0,
              );
              g.caja(
                a + wc - 0.034,
                a + wc - 0.02,
                y0 + f * hc + 0.02,
                y0 + (f + 1) * hc - 0.05,
                zf - d + 0.08,
                zf,
                liso('#d9d3c7'),
                0,
              );
              g.caja(
                a + 0.034,
                a + wc - 0.034,
                y0 + f * hc + 0.03,
                y0 + (f + 1) * hc - 0.09,
                zf - d + 0.09,
                zf,
                tela(g.uno(ROPA)),
                0.02,
                2,
              );
            }
          });
        }
    },
  },

  // ------------------------------------------------------------------ MUEBLE DE TV
  tv: {
    nombre: 'Mueble de TV',
    pared: 1,
    def: {
      w: 1.6,
      h: 0.45,
      d: 0.4,
      mod: 3,
      frente: 'cajones',
      y: 0,
      patas: 'altas',
      tirador: 'sin',
      color: 'robleclaro',
      color2: 'blanco',
      tele: '55',
      enPared: false,
    },
    campos: [
      med('w', 'Ancho', 0.8, 3.4),
      med('h', 'Alto', 0.2, 0.8),
      med('d', 'Fondo', 0.25, 0.55),
      num('mod', 'Módulos', 1, 6),
      ops('frente', 'Módulos con', [
        ['cajones', 'Cajones'],
        ['puertas', 'Puertas'],
        ['abierto', 'Hueco abierto'],
        ['mezcla', 'Mezcla'],
      ]),
      ops('patas', 'Apoyo', [
        ['altas', 'Patas'],
        ['suelo', 'Al suelo'],
        ['colgado', 'Colgado'],
      ]),
      ops('tirador', 'Tirador', TIR, p => p.frente !== 'abierto'),
      ops('tele', 'Televisor', [
        ['no', 'Sin tele'],
        ['43', '43″'],
        ['50', '50″'],
        ['55', '55″'],
        ['65', '65″'],
        ['75', '75″'],
      ]),
      sino('enPared', 'Tele colgada en la pared', p => p.tele !== 'no'),
      aca('color', 'Color del mueble'),
      aca('color2', 'Color de los frentes', p => p.frente !== 'abierto'),
    ],
    partes: p => {
      const r = bloque(p);
      if (p.patas === 'colgado') r[0].y0 = 0.2;
      if (p.tele !== 'no') {
        const a = p.tele * 0.0254 * 0.8716,
          b = p.tele * 0.0254 * 0.4903,
          y = p.enPared ? Math.max(p.h + 0.25, 1.1 - b / 2) : p.h + 0.06;
        r.push({ x0: -a / 2, x1: a / 2, z0: -p.d / 2, z1: -p.d / 2 + (p.enPared ? 0.08 : 0.28), y0: y, y1: y + b });
      }
      return r;
    },
    uso: p => (p.frente === 'abierto' ? [] : [delante(p, 0.4, 'abrir el mueble de la tele')]),
    hacer(p, g) {
      const { w, h, d } = p,
        m = acab(p.color, 0),
        fr = acab(p.color2, 0),
        yp = p.patas === 'altas' ? 0.15 : p.patas === 'colgado' ? 0.2 : 0.0,
        t = 0.02,
        H = Math.max(h, yp + 0.12);
      if (p.patas === 'altas')
        patas4(
          g,
          -w / 2,
          w / 2,
          -d / 2,
          d / 2,
          yp + 0.01,
          p.color === 'blanco' ? acab('roble', 1) : NEGRO,
          0.016,
          0.07,
          0.011,
          0.012,
        );
      g.caja(-w / 2, w / 2, H - t, H, -d / 2, d / 2, m, 0.003);
      g.caja(-w / 2, w / 2, yp, yp + t, -d / 2, d / 2, m, 0.003);
      for (const s of [-1, 1])
        g.caja(s < 0 ? -w / 2 : w / 2 - t, s < 0 ? -w / 2 + t : w / 2, yp + t, H - t, -d / 2, d / 2, { ...m, a: 1 });
      g.caja(-w / 2 + t, w / 2 - t, yp + t, H - t, -d / 2, -d / 2 + 0.006, m, 0);
      const wm = (w - 2 * t) / p.mod;
      for (let i = 0; i < p.mod; i++) {
        const a = -w / 2 + t + i * wm,
          b = a + wm,
          ti = p.frente === 'mezcla' ? ['cajones', 'abierto', 'puertas'][i % 3] : p.frente;
        if (i) g.caja(a - 0.009, a + 0.009, yp + t, H - t, -d / 2, d / 2 - 0.022, m, 0);
        if (ti === 'abierto') {
          if (i % 2 === 0) {
            g.caja(a + 0.05, b - 0.08, yp + t, yp + t + 0.055, -d / 2 + 0.05, d / 2 - 0.06, NEGRO, 0.004);
          } else libros(g, a + 0.02, a + wm * 0.6, yp + t, H - yp - 2 * t, -d / 2, d / 2 - 0.03);
          continue;
        }
        const filas = ti === 'cajones' && H - yp > 0.34 ? 2 : 1,
          hc = (H - yp - 2 * t) / filas;
        for (let f = 0; f < filas; f++) {
          const ya = yp + t + f * hc;
          frente(g, a, b, ya, ya + hc, d / 2 - 0.021, 'liso', fr);
          tirador(
            g,
            p.tirador,
            ti === 'puertas' ? (i % 2 ? a + 0.04 : b - 0.04) : (a + b) / 2,
            ya + hc * (ti === 'puertas' ? 0.6 : 0.5),
            d / 2 - 0.002,
            ti === 'puertas',
            0.12,
          );
        }
      }
      if (p.tele !== 'no') {
        const a = (p.tele * 0.0254 * 0.8716) / 2,
          b = p.tele * 0.0254 * 0.4903,
          y = p.enPared ? Math.max(H + 0.25, 1.1 - b / 2) : H + 0.06,
          z = p.enPared ? -d / 2 + 0.03 : -d / 2 + 0.15;
        if (!p.enPared)
          for (const s of [-1, 1]) {
            g.caja(s * a * 0.6 - 0.012, s * a * 0.6 + 0.012, H, H + 0.012, z - 0.11, z + 0.13, NEGRO, 0.004);
            g.caja(s * a * 0.6 - 0.012, s * a * 0.6 + 0.012, H, y + 0.05, z - 0.01, z + 0.012, NEGRO, 0.004);
          }
        g.caja(-a, a, y, y + b, z - 0.022, z + 0.016, NEGRO, 0.005, 2);
        g.caja(
          -a + 0.007,
          a - 0.007,
          y + 0.012,
          y + b - 0.007,
          z + 0.0155,
          z + 0.0175,
          { c: [0.01, 0.011, 0.013], k: K.pantalla, g: 1 },
          0,
        );
      }
    },
  },

  // ------------------------------------------------------------------ MESITA
  mesita: {
    nombre: 'Mesita',
    def: {
      uso: 'centro',
      w: 0.9,
      d: 0.55,
      h: 0.4,
      forma: 'rectangular',
      cajones: 0,
      balda: true,
      color: 'roble',
      colorPatas: 'negro',
      lampara: false,
    },
    campos: [
      ops('uso', 'Para', [
        ['centro', 'Centro'],
        ['noche', 'Noche'],
        ['auxiliar', 'Auxiliar'],
      ]),
      ops('forma', 'Forma', [
        ['rectangular', 'Rectangular'],
        ['redonda', 'Redonda'],
      ]),
      med('w', 'Ancho', 0.25, 1.6),
      med2('d', 'Fondo', 0.25, 1.1, p => p.forma !== 'redonda'),
      med('h', 'Alto', 0.2, 0.8),
      num('cajones', 'Cajones', 0, 3, p => p.forma !== 'redonda'),
      sino('balda', 'Balda debajo', p => !p.cajones || p.forma === 'redonda'),
      aca('color', 'Color'),
      aca('colorPatas', 'Color de las patas'),
      sino('lampara', 'Con lámpara'),
    ],
    alCambiar: (p, k) => {
      if (k === 'uso')
        Object.assign(
          p,
          {
            centro: { w: 0.9, d: 0.55, h: 0.4, cajones: 0, balda: true, lampara: false },
            noche: { w: 0.45, d: 0.4, h: 0.52, cajones: 2, balda: false, lampara: true, forma: 'rectangular' },
            auxiliar: { w: 0.45, d: 0.45, h: 0.5, cajones: 0, balda: false, lampara: false, forma: 'redonda' },
          }[p.uso],
        );
      if (p.forma === 'redonda') {
        p.d = p.w;
        p.cajones = 0;
      }
    },
    partes: p => {
      const r = bloque(p);
      if (p.lampara) r.push({ x0: -0.13, x1: 0.13, z0: -0.13, z1: 0.13, y0: p.h, y1: p.h + 0.42 });
      return r;
    },
    hacer(p, g) {
      const { w, h, d } = p,
        m = acab(p.color, 0),
        pt = p.colorPatas === 'negro' ? NEGRO : acab(p.colorPatas, 1),
        e = 0.024,
        red = p.forma === 'redonda';
      if (red) {
        const disco = y =>
          g.torno(
            0,
            0,
            [
              [0, y - e],
              [w / 2 - 0.006, y - e],
              [w / 2, y - e + 0.006],
              [w / 2, y - 0.004],
              [w / 2 - 0.005, y],
              [0, y],
            ],
            m,
            48,
          );
        disco(h);
        if (p.balda) disco(h * 0.38);
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * 2 * Math.PI + 0.5,
            R = (w / 2) * 0.72;
          g.barra(
            [Math.cos(a) * R, h - e, Math.sin(a) * R],
            [Math.cos(a) * R * 1.12, 0, Math.sin(a) * R * 1.12],
            0.013,
            pt,
            10,
            0.009,
          );
        }
      } else {
        g.caja(-w / 2, w / 2, h - e, h, -d / 2, d / 2, m, 0.004, 2);
        if (p.cajones) {
          const yp = Math.min(0.16, h * 0.32),
            y0 = yp,
            hc = (h - e - y0) / p.cajones;
          g.caja(-w / 2, -w / 2 + 0.018, yp, h - e, -d / 2, d / 2, { ...m, a: 1 });
          g.caja(w / 2 - 0.018, w / 2, yp, h - e, -d / 2, d / 2, { ...m, a: 1 });
          g.caja(-w / 2 + 0.018, w / 2 - 0.018, yp, h - e, -d / 2, d / 2 - 0.025, osc(m, 0.6), 0);
          for (let i = 0; i < p.cajones; i++) {
            frente(g, -w / 2 + 0.018, w / 2 - 0.018, y0 + i * hc, y0 + (i + 1) * hc, d / 2 - 0.022, 'liso', m);
            tirador(g, 'pomo', 0, y0 + (i + 0.5) * hc, d / 2 - 0.003);
          }
          patas4(g, -w / 2, w / 2, -d / 2, d / 2, yp + 0.005, pt, 0.014, 0.045, 0.01, 0.01);
        } else {
          patas4(g, -w / 2, w / 2, -d / 2, d / 2, h - e, pt, 0.014, 0.045, 0.011, 0.008);
          if (p.balda)
            g.caja(-w / 2 + 0.035, w / 2 - 0.035, h * 0.36, h * 0.36 + 0.016, -d / 2 + 0.035, d / 2 - 0.035, m, 0.003);
        }
      }
      if (p.lampara) {
        g.torno(
          0,
          0,
          [
            [0, h],
            [0.055, h],
            [0.075, h + 0.05],
            [0.06, h + 0.13],
            [0.018, h + 0.17],
            [0.014, h + 0.21],
            [0, h + 0.21],
          ],
          liso('#c9c1b3', 0.4),
          24,
        );
        g.torno(
          0,
          0,
          [
            [0.125, h + 0.2],
            [0.095, h + 0.4],
          ],
          { c: lineal('#f6ead2'), k: K.luz, g: 0 },
          28,
        );
      } else if (p.uso === 'centro') {
        g.caja(-w * 0.28, -w * 0.28 + 0.22, h, h + 0.022, -0.09, 0.07, liso('#2f4b5e', 0.2), 0.002);
        g.caja(-w * 0.28 + 0.01, -w * 0.28 + 0.2, h + 0.022, h + 0.045, -0.08, 0.065, liso('#e6e0d3', 0.2), 0.002);
        g.torno(
          w * 0.2,
          0.02,
          [
            [0, h],
            [0.035, h],
            [0.07, h + 0.035],
            [0.078, h + 0.06],
            [0.072, h + 0.06],
            [0.05, h + 0.025],
            [0, h + 0.012],
          ],
          liso('#b7694e', 0.4),
          24,
        );
      }
    },
  },

  // ------------------------------------------------------------------ ALFOMBRA
  alfombra: {
    nombre: 'Alfombra',
    suelo: 1,
    def: { w: 2.4, d: 1.7, forma: 'rectangular', motivo: 'marco', color: 'crudo', color2: 'antracita' },
    campos: [
      ops('forma', 'Forma', [
        ['rectangular', 'Rectangular'],
        ['redonda', 'Redonda'],
      ]),
      med('w', 'Largo', 0.5, 4),
      med2('d', 'Ancho', 0.4, 3.5, p => p.forma !== 'redonda'),
      ops('motivo', 'Dibujo', [
        ['lisa', 'Lisa'],
        ['marco', 'Marco'],
        ['rayas', 'Rayas'],
        ['rombos', 'Rombos'],
      ]),
      tel('color', 'Color'),
      tel('color2', 'Color del dibujo', p => p.motivo !== 'lisa'),
    ],
    alCambiar: p => {
      if (p.forma === 'redonda') p.d = p.w;
    },
    medidas: () => ({ h: 0.015 }),
    hacer(p, g) {
      const { w, d } = p,
        e = 0.012,
        m = { ...tela(p.color), k: K.pelo },
        n = { ...tela(p.color2), k: K.pelo },
        y = e + 0.0015;
      if (p.forma === 'redonda') {
        g.torno(
          0,
          0,
          [
            [0, 0],
            [w / 2, 0],
            [w / 2, e - 0.003],
            [w / 2 - 0.004, e],
            [0, e],
          ],
          m,
          64,
        );
        if (p.motivo !== 'lisa')
          for (const [a, b] of p.motivo === 'marco'
            ? [[0.9, 0.94]]
            : [
                [0.9, 0.95],
                [0.66, 0.71],
                [0.42, 0.47],
                [0.18, 0.23],
              ])
            g.torno(
              0,
              0,
              [
                [(w / 2) * a, e],
                [(w / 2) * a, y],
                [(w / 2) * b, y],
                [(w / 2) * b, e],
              ].reverse(),
              n,
              64,
            );
        return;
      }
      g.caja(-w / 2, w / 2, 0, e, -d / 2, d / 2, m, 0.004);
      const q = (a, b, c, f) => g.caja(a, b, e - 0.002, y, c, f, n, 0);
      if (p.motivo === 'marco')
        for (const [i, t] of [
          [0.09, 0.03],
          [0.15, 0.01],
        ]) {
          q(-w / 2 + i, w / 2 - i, -d / 2 + i, -d / 2 + i + t);
          q(-w / 2 + i, w / 2 - i, d / 2 - i - t, d / 2 - i);
          q(-w / 2 + i, -w / 2 + i + t, -d / 2 + i + t, d / 2 - i - t);
          q(w / 2 - i - t, w / 2 - i, -d / 2 + i + t, d / 2 - i - t);
        }
      if (p.motivo === 'rayas') {
        const k = Math.round(w / 0.24),
          s = w / k;
        for (let i = 0; i < k; i++) q(-w / 2 + (i + 0.3) * s, -w / 2 + (i + 0.7) * s, -d / 2 + 0.01, d / 2 - 0.01);
      }
      if (p.motivo === 'rombos') {
        const s = 0.42,
          t = 0.012;
        const nx = Math.round(w / s),
          nz = Math.max(1, Math.round(d / s)),
          sx = w / nx,
          sz = d / nz;
        for (let i = 0; i < nx; i++)
          for (let j = 0; j < nz; j++) {
            const cx = -w / 2 + (i + 0.5) * sx,
              cz = -d / 2 + (j + 0.5) * sz,
              L = Math.hypot(sx, sz) / 2,
              a = Math.atan2(sz, sx);
            for (const [u, v, r] of [
              [-1, -1, a],
              [1, 1, a],
              [1, -1, -a],
              [-1, 1, -a],
            ])
              g.con(mul(T(cx + (u * sx) / 4, 0, cz + (v * sz) / 4), RY(r)), () =>
                g.caja(-L / 2, L / 2, e - 0.002, y, -t / 2, t / 2, n, 0),
              );
          }
      }
    },
  },

  // ------------------------------------------------------------------ LÁMPARA DE PIE
  lampara: {
    nombre: 'Lámpara de pie',
    def: { tipo: 'recta', h: 1.55, color: 'negro', pantalla: 'crudo' },
    campos: [
      ops('tipo', 'Tipo', [
        ['recta', 'Recta'],
        ['arco', 'De arco'],
        ['tripode', 'Trípode'],
      ]),
      med('h', 'Alto', 1.1, 2.2),
      ops('color', 'Metal', [
        ['negro', 'Negro'],
        ['laton', 'Latón'],
        ['blanco', 'Blanco'],
      ]),
      tel('pantalla', 'Pantalla'),
    ],
    medidas: p =>
      p.tipo === 'arco' ? { w: 1.25, d: 0.36 } : p.tipo === 'tripode' ? { w: 0.52, d: 0.52 } : { w: 0.38, d: 0.38 },
    partes: p =>
      p.tipo === 'arco'
        ? [
            { x0: -p.w / 2, x1: -p.w / 2 + 0.32, z0: -0.16, z1: 0.16, y0: 0, y1: p.h * 0.8 },
            { x0: -p.w / 2, x1: p.w / 2, z0: -0.18, z1: 0.18, y0: p.h - 0.45, y1: p.h },
          ]
        : bloque(p),
    hacer(p, g) {
      const m = metal(p.color),
        h = p.h,
        pa = { c: lineal(hexDe(TELAS, p.pantalla)), k: K.luz, g: 0 };
      if (p.tipo === 'arco') {
        const x = -p.w / 2 + 0.16;
        g.torno(
          x,
          0,
          [
            [0, 0],
            [0.155, 0],
            [0.16, 0.01],
            [0.16, 0.035],
            [0.15, 0.045],
            [0, 0.045],
          ],
          liso('#d9d6cf', 0.5, K.piedra),
          32,
        );
        const q = [];
        for (let i = 0; i <= 18; i++) {
          const t = i / 18;
          q.push(
            t < 0.35
              ? [x, 0.04 + ((h - 0.6) * t) / 0.35, 0]
              : [
                  x + ((p.w - 0.34) * (1 - Math.cos(((t - 0.35) / 0.65) * Math.PI))) / 2,
                  h - 0.56 + (0.55 * Math.sin(((t - 0.35) / 0.65) * Math.PI * 0.62)) / Math.sin(Math.PI / 2),
                  0,
                ],
          );
        }
        g.tubo(q, 0.011, m, 10);
        const f = q[q.length - 1];
        g.barra(f, [f[0], f[1] - 0.05, 0], 0.006, m, 8);
        g.torno(
          f[0],
          0,
          [
            [0.16, f[1] - 0.24],
            [0.15, f[1] - 0.16],
            [0.09, f[1] - 0.08],
            [0.02, f[1] - 0.05],
          ],
          m,
          32,
        );
        g.esfera(f[0], f[1] - 0.19, 0, 0.05, 0.05, 0.05, { c: [1, 0.86, 0.6], k: K.luz, g: 0 });
        return;
      }
      if (p.tipo === 'tripode')
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * 2 * Math.PI + 0.5;
          g.barra(
            [Math.cos(a) * 0.025, h - 0.28, Math.sin(a) * 0.025],
            [Math.cos(a) * 0.24, 0, Math.sin(a) * 0.24],
            0.014,
            p.color === 'negro' ? acab('roble', 1) : m,
            10,
            0.01,
          );
        }
      else {
        g.torno(
          0,
          0,
          [
            [0, 0],
            [0.135, 0],
            [0.14, 0.008],
            [0.135, 0.018],
            [0.012, 0.024],
            [0.01, h - 0.25],
            [0, h - 0.25],
          ],
          m,
          32,
        );
      }
      const R = p.tipo === 'tripode' ? 0.22 : 0.185;
      g.torno(
        0,
        0,
        [
          [R, h - 0.29],
          [R * 0.84, h],
        ],
        pa,
        36,
      );
      g.cil(0, h - 0.27, h - 0.2, 0, 0.018, m);
      g.esfera(0, h - 0.16, 0, 0.035, 0.045, 0.035, { c: [1, 0.9, 0.7], k: K.luz, g: 0 }, 10);
    },
  },

  // ------------------------------------------------------------------ PLANTA
  planta: {
    nombre: 'Planta',
    def: { tipo: 'monstera', h: 1.1, maceta: 'blanco' },
    campos: [
      ops('tipo', 'Tipo', [
        ['monstera', 'Monstera'],
        ['ficus', 'Ficus'],
        ['sansevieria', 'Sansevieria'],
      ]),
      med('h', 'Alto', 0.3, 2.2),
      aca('maceta', 'Maceta'),
    ],
    medidas: p => {
      const a = p.tipo === 'monstera' ? p.h * 0.72 : p.tipo === 'ficus' ? p.h * 0.5 : Math.max(0.24, p.h * 0.36);
      return { w: a, d: a };
    },
    partes: p => {
      const r = Math.max(0.12, Math.min(0.2, p.h * 0.16));
      return [
        { x0: -r, x1: r, z0: -r, z1: r, y0: 0, y1: r * 1.9 },
        { x0: -p.w * 0.36, x1: p.w * 0.36, z0: -p.d * 0.36, z1: p.d * 0.36, y0: r * 1.9, y1: p.h },
      ];
    },
    hacer(p, g) {
      const r = Math.max(0.12, Math.min(0.2, p.h * 0.16)),
        H = r * 1.9,
        m = { ...acab(p.maceta), g: 0.4 };
      g.torno(
        0,
        0,
        [
          [0, 0],
          [r * 0.74, 0],
          [r * 0.8, 0.01],
          [r, H - 0.012],
          [r, H],
          [r * 0.9, H],
          [r * 0.88, H - 0.03],
        ],
        m,
        32,
      );
      g.torno(
        0,
        0,
        [
          [r * 0.9, H - 0.03],
          [0, H - 0.025],
        ].reverse(),
        liso('#3b2c22', 0),
        24,
      );
      planta(g, p.tipo, p.h - H, H - 0.03, Math.min(1.3, p.h / 1.1));
    },
  },

  // ------------------------------------------------------------------ ZAPATERO
  zapatero: {
    nombre: 'Zapatero',
    pared: 1,
    def: {
      tipo: 'abatible',
      w: 0.8,
      h: 1.2,
      d: 0.24,
      filas: 3,
      y: 0,
      apoyo: 'zocalo',
      color: 'blanco',
      tablero: 'roble',
      cojin: 'antracita',
      tirador: 'pomo',
      abierto: false,
    },
    campos: [
      ops('tipo', 'Tipo', [
        ['abatible', 'Con trampones'],
        ['baldas', 'Baldas a la vista'],
        ['banco', 'Banco con baldas'],
      ]),
      med('w', 'Ancho', 0.4, 2.4),
      med('h', 'Alto', 0.35, TECHO),
      med('d', 'Fondo', 0.17, 0.45),
      num('filas', 'Alturas', 1, 8),
      ops('apoyo', 'Apoyo', [['zocalo', 'Zócalo'], ['patas', 'Patas'], ['colgado', 'Colgado']], p => p.tipo !== 'banco'), // prettier-ignore
      { ...med('y', 'Altura desde el suelo', 0.05, 1.5), si: p => p.apoyo === 'colgado' && p.tipo !== 'banco' },
      ops('tirador', 'Tirador', TIR, p => p.tipo === 'abatible'),
      aca('color', 'Color'),
      aca('tablero', 'Color de la tapa'),
      tel('cojin', 'Cojín', p => p.tipo === 'banco'),
      sino('abierto', 'Abierto', p => p.tipo === 'abatible'),
    ],
    alCambiar: (p, k) => {
      if (k === 'tipo')
        Object.assign(p, { abatible: { w: 0.8, h: 1.2, d: 0.24, filas: 3 }, baldas: { w: 0.8, h: 1, d: 0.32, filas: 4 }, banco: { w: 1, h: 0.5, d: 0.36, filas: 2 } }[p.tipo]); // prettier-ignore
      if (k === 'tipo' || k === 'apoyo') p.y = p.apoyo === 'colgado' && p.tipo !== 'banco' ? 0.2 : 0;
    },
    dato: p => `Caben unos ${pares(p)} pares`,
    uso: p => [delante(p, p.tipo === 'abatible' ? 0.5 : 0.45, p.tipo === 'banco' ? 'sentarse a calzarse' : 'abrir el zapatero')], // prettier-ignore
    hacer(p, g, ab) {
      const { w, h, d, filas: n } = p,
        m = acab(p.color, 1),
        mH = { ...m, a: 0 },
        ta = acab(p.tablero, 0),
        x = w / 2,
        z = d / 2,
        e = 0.018,
        banco = p.tipo === 'banco',
        patas = !banco && p.apoyo === 'patas',
        b0 = patas ? 0.12 : !banco && p.apoyo === 'colgado' ? 0 : 0.05, // dónde empieza el cuerpo
        t1 = h - (banco ? 0.065 : 0.022),
        hu = (t1 - b0 - e) / n;
      if (patas) patas4(g, -x, x, -z, z, b0, metal('negro'), 0.012, 0.04, 0.008, 0.008);
      else if (b0) g.caja(-x + 0.01, x - 0.01, 0, b0, -z + 0.01, z - 0.03, osc(m, 0.7), 0);
      for (const s of [-1, 1]) g.caja(s * x, s * (x - e), b0, t1, -z, z - (banco ? 0 : 0.002), m, 0.002);
      g.caja(-x + e, x - e, b0, b0 + e, -z, z - 0.004, mH, 0.001);
      g.caja(-x + e, x - e, b0, t1, -z, -z + 0.008, m, 0);
      if (banco) {
        g.caja(-x, x, t1, t1 + 0.02, -z, z, ta, 0.003);
        g.caja(-x + 0.004, x - 0.004, t1 + 0.018, h, -z + 0.004, z - 0.004, tela(p.cojin), 0.022, 3);
      } else g.caja(-x - 0.004, x + 0.004, t1, h, -z, z + 0.004, ta, 0.003);
      if (p.tipo !== 'abatible') {
        for (let i = 0; i < n; i++) {
          const y = b0 + e + i * hu;
          if (i) g.caja(-x + e, x - e, y - e, y, -z + 0.008, z - 0.006, mH, 0.001);
          zapatos(g, -x + e + 0.03, x - e - 0.03, y, hu - e, -z + 0.02, z - 0.02);
        }
        return;
      }
      // trampones: cada hoja gira por abajo y lleva el fondo con ella
      const col = w > 1.15 ? 2 : 1,
        wc = (w - 2 * e) / col;
      for (let c = 1; c < col; c++)
        g.caja(-x + e + c * wc - e / 2, -x + e + c * wc + e / 2, b0, t1, -z, z - 0.02, m, 0);
      for (let i = 0; i < n; i++)
        for (let c = 0; c < col; c++) {
          const x0 = -x + e + c * wc - (c ? 0 : e - 0.002),
            x1 = -x + e + (c + 1) * wc + (c < col - 1 ? 0 : e - 0.002),
            y = b0 + 0.004 + i * hu;
          g.con(mul(T(0, y, z - 0.018), RX(ab * 0.62)), () => {
            frente(g, x0, x1, 0, hu + (i === n - 1 ? e - 0.006 : 0), 0, 'liso', mH, 0.018);
            tirador(g, p.tirador, (x0 + x1) / 2, hu - 0.05, 0.018, false, 0.16);
            if (!ab) return;
            g.caja(x0 + 0.03, x1 - 0.03, 0.01, 0.018, -Math.min(d - 0.05, 0.16), 0, mH, 0);
            zapatos(g, x0 + 0.05, x1 - 0.05, 0.018, hu * 0.7, -Math.min(d - 0.05, 0.16), -0.012);
          });
        }
    },
  },

  // ------------------------------------------------------------------ CAJA LIBRE
  otro: {
    nombre: 'Otro mueble',
    def: { nombre: 'Otro mueble', w: 0.6, d: 0.6, h: 0.85, y: 0, color: 'gris' },
    campos: [
      { k: 'nombre', t: 'txt', l: 'Nombre' },
      med('w', 'Ancho', 0.05, 5),
      med('h', 'Alto', 0.02, TECHO),
      med('d', 'Fondo', 0.05, 4),
      med('y', 'Altura desde el suelo', 0, 2.6),
      aca('color', 'Color'),
    ],
    hacer: (p, g) => g.caja(-p.w / 2, p.w / 2, 0, p.h, -p.d / 2, p.d / 2, acab(p.color, 0), 0.008, 2),
  },
};
function med2(k, l, min, max, si) {
  return { ...med(k, l, min, max), si };
}
// cuántos pares entran, a ojo: uno cada 22 cm de ancho en cada altura, y dos si un trampón tiene fondo para ello
const pares = p =>
  Math.max(1, Math.floor((p.w - 0.06) / 0.22)) * (p.tipo === 'abatible' && p.d >= 0.28 ? 2 : 1) * p.filas;
const ZAPATOS = ['#e9e6df', '#2a2b2e', '#6b4630', '#8c8f93', '#2f4b5e', '#b0593f', '#d8cdbd', '#3e4a3c'];
// una fila de pares, con las puntas hacia fuera
function zapatos(g, x0, x1, y, alto, z0, z1) {
  if (alto < 0.07) return;
  const L = Math.min(0.27, z1 - z0),
    n = Math.max(1, Math.floor((x1 - x0) / 0.21)),
    paso = (x1 - x0) / n;
  for (let i = 0; i < n; i++) {
    if (g.azar() < 0.12) continue;
    const c = liso(g.uno(ZAPATOS), 0.25),
      suela = liso(g.uno(['#efece6', '#1f2022', '#c9b79c']), 0.1),
      xc = x0 + paso * (i + 0.5),
      a = Math.min(alto - 0.02, g.entre(0.075, 0.11));
    for (const s of [-1, 1])
      g.con(mul(T(xc + s * 0.048, y, z1 - L), RY(g.entre(-0.05, 0.05))), () => {
        g.caja(-0.041, 0.041, 0, 0.018, 0, L, suela, 0.016, 2);
        g.caja(-0.038, 0.038, 0.014, a, 0.006, L * 0.5, c, 0.022, 2);
        g.caja(-0.038, 0.038, 0.014, a * 0.62, L * 0.4, L - 0.006, c, 0.024, 3);
      });
  }
}
function brazo(p) {
  return p.brazos === 'anchos' ? 0.2 : p.brazos === 'finos' ? 0.09 : 0;
}

Object.assign(TIPOS, separadores({ med, ops, num, sino, aca, tel, acab, tela, metal, TECHO }));

// el catálogo, por apartados. El orden es también el de los dibujos de catalogo.webp
export const GRUPOS = [
  ['Muebles', ['armario', 'cama', 'sofa', 'mesa', 'silla', 'escritorio', 'estanteria', 'comoda', 'zapatero', 'tv', 'mesita', 'alfombra', 'lampara', 'planta', 'otro']], // prettier-ignore
  ['Para separar espacios', ['celosia', 'biombo', 'cortina', 'cristalera', 'tabique']],
];
export const ORDEN = GRUPOS.flatMap(([, l]) => l);

// completa los parámetros de un mueble con sus valores por defecto y sus medidas derivadas
export function completar(tipo, p = {}) {
  const t = TIPOS[tipo],
    q = { h: 0.5, w: 0.5, d: 0.5, y: 0, ...t.def, ...p };
  // hasta el techo y ni un centímetro más
  q.h = Math.min(q.h, TECHO);
  q.y = Math.max(0, Math.min(q.y, TECHO - q.h));
  if (t.medidas) Object.assign(q, t.medidas(q));
  return q;
}
// entre qué valores se puede mover una medida: lo que admite el mueble y, a lo alto, lo que deja el techo
export const rango = (c, p) => [
  c.min,
  c.k === 'h' ? Math.min(c.max, TECHO - (p.y || 0)) : c.k === 'y' ? Math.min(c.max, TECHO - p.h) : c.max,
];
export function partes(tipo, p) {
  return (TIPOS[tipo].partes || bloque)(p).map(r => ({ ...r, y0: r.y0 + (p.y || 0), y1: r.y1 + (p.y || 0) }));
}
export function usos(tipo, p) {
  const u = TIPOS[tipo].uso;
  return u ? u(p) : [];
}
export function geometria(tipo, p, semilla, abierto = p.abierto ? 1 : 0) {
  const g = new Malla(semilla);
  TIPOS[tipo].hacer(p, g, abierto);
  return g.datos();
}
