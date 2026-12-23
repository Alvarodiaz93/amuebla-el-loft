// Lámparas de pie, de techo y de pared. Mismo formato que muebles.js, que es quien las añade al catálogo.
// Además cada una dice de dónde sale su luz («luces»): posición y dirección en los ejes del mueble, forma del haz y lúmenes.
// «cuelga» indica dónde va sujeta: del techo o de una pared. Las que cuelgan del techo guardan en «h» lo que bajan.
import { K, T, RX, RZ, mul, lineal } from './malla.js';
import { color, lumi } from './cielo.js';

export const TONOS = {
  calida: ['Cálida', '#ffd59a', 2700],
  neutra: ['Neutra', '#fff0dc', 4000],
  fria: ['Fría', '#e6efff', 6200],
  ambar: ['Ámbar', '#ff9d3f'],
  rojo: ['Rojo', '#ff4438'],
  rosa: ['Rosa', '#ff70b2'],
  morado: ['Morado', '#9d62ff'],
  azul: ['Azul', '#3f7dff'],
  turquesa: ['Turquesa', '#26cfc0'],
  verde: ['Verde', '#52d65f'],
};
export const CUERPOS = {
  negro: ['Negro', '#1e1f21'],
  blanco: ['Blanco', '#efede8'],
  laton: ['Latón', '#b48a45', 1],
  acero: ['Acero', '#b9bcbe', 1],
  gris: ['Gris', '#8f9394'],
  salvia: ['Salvia', '#8d9c88'],
  petroleo: ['Petróleo', '#2f5560'],
  teja: ['Teja', '#b0593f'],
  mostaza: ['Mostaza', '#c8982f'],
  rosa: ['Rosa', '#d9a79c'],
};
const POTENCIAS = [
  ['400', 'Suave'],
  ['800', 'Normal'],
  ['1500', 'Fuerte'],
  ['3000', 'Muy fuerte'],
];
const VATIOS = { 400: 40, 800: 60, 1500: 100, 3000: 200 };

// luz de un tono en RGB lineal. Los blancos llevan luminancia 1; un color vivo da menos luz por lumen anunciado
export function luzDe(tono) {
  const t = TONOS[tono];
  if (t?.[2]) return color(t[2]);
  const c = lineal(t ? t[1] : /^#[0-9a-f]{6}$/i.test(tono) ? tono : '#ffd59a');
  return c.map(v => v / Math.max(0.35, lumi(c)));
}
// lo que brilla: la pantalla o el cristal, teñidos por la luz cuando está encendida
const brilla = (p, c, fuerza = 1) => {
  if (!p.on) return { c: c.map(v => v * 0.8), k: K.luz, g: 0 };
  const t = luzDe(p.tono),
    m = Math.max(...t);
  return { c: c.map((v, i) => v * (0.25 + 0.75 * Math.sqrt(t[i] / m))), k: K.luz, g: fuerza };
};
const OPALO = [0.92, 0.92, 0.9];
const ABAJO = [0, -1, 0],
  ARRIBA = [0, 1, 0];
const luces = (p, l) =>
  p.on ? l.map(f => ({ n: ABAJO, r: 0.05, tipo: 'todo', parte: 1, ...f })).map(f => ({ ...f, lm: +p.pot * f.parte, rgb: luzDe(p.tono) })) : []; // prettier-ignore

export function lamparas({ med, ops, num, sino, tel, acab, hexDe, TELAS, TECHO }) {
  const cuerpo = v => {
      const c = CUERPOS[v];
      return { c: lineal(hexDe(CUERPOS, v)), k: c?.[2] ? K.metal : K.laca, g: c?.[2] ? 0.8 : 0.35 };
    },
    BOMBILLA = [
      sino('on', 'Encendida'),
      { k: 'tono', t: 'aca', l: 'Color de la luz', tabla: TONOS, si: p => p.on },
      ops('pot', 'Potencia', POTENCIAS, p => p.on),
    ],
    LUZ = { on: true, tono: 'calida', pot: '800' },
    dato = p => p.on ? `Da unos ${p.pot} lúmenes, como una bombilla antigua de ${VATIOS[p.pot]} W` : 'Está apagada', // prettier-ignore
    COLOR = { k: 'color', t: 'aca', l: 'Color de la lámpara', tabla: CUERPOS },
    disco = (p, y0, y1) => [{ x0: -p.w / 2, x1: p.w / 2, z0: -p.d / 2, z1: p.d / 2, y0, y1 }];

  const lampara = {
    nombre: 'Lámpara de pie',
    def: { tipo: 'recta', h: 1.55, color: 'negro', pantalla: 'crudo', ...LUZ },
    campos: [
      ops('tipo', 'Tipo', [
        ['recta', 'Recta'],
        ['arco', 'De arco'],
        ['tripode', 'Trípode'],
      ]),
      med('h', 'Alto', 1.1, 2.2),
      ...BOMBILLA,
      COLOR,
      tel('pantalla', 'Pantalla', p => p.tipo !== 'arco'),
    ],
    dato,
    medidas: p =>
      p.tipo === 'arco' ? { w: 1.25, d: 0.36 } : p.tipo === 'tripode' ? { w: 0.52, d: 0.52 } : { w: 0.38, d: 0.38 },
    partes: p =>
      p.tipo === 'arco'
        ? [
            { x0: -p.w / 2, x1: -p.w / 2 + 0.32, z0: -0.16, z1: 0.16, y0: 0, y1: p.h * 0.8 },
            { x0: -p.w / 2, x1: p.w / 2, z0: -0.18, z1: 0.18, y0: p.h - 0.45, y1: p.h },
          ]
        : disco(p, 0, p.h),
    luces: p =>
      luces(p, [
        p.tipo === 'arco'
          ? { p: [p.w / 2 - 0.18, p.h - 0.26, 0], tipo: 'cara', r: 0.1 }
          : { p: [0, p.h - 0.15, 0], r: 0.09 },
      ]),
    hacer(p, g) {
      const m = cuerpo(p.color),
        h = p.h,
        pa = brilla(p, lineal(hexDe(TELAS, p.pantalla)));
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
          { c: lineal('#d9d6cf'), k: K.piedra, g: 0.5 },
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
        campana(g, p, m, f[0], f[1] - 0.24, 0.16, 0.19);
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
      g.esfera(0, h - 0.16, 0, 0.035, 0.045, 0.035, brilla(p, [1, 1, 1], 2), 10);
    },
  };

  // campana metálica con el borde a la altura y: por dentro, blanca
  function campana(g, p, m, x, y, r, alto) {
    const perfil = [
      [r, y],
      [r * 0.93, y + alto * 0.36],
      [r * 0.66, y + alto * 0.7],
      [r * 0.26, y + alto * 0.93],
      [0.016, y + alto],
    ];
    g.torno(x, 0, perfil, m, 36);
    g.torno(x, 0, perfil.map(([a, b]) => [Math.max(0, a - 0.004), b - 0.003]).reverse(), brilla(p, [0.95, 0.95, 0.93], 0.7), 36); // prettier-ignore
    g.esfera(x, y + alto * 0.42, 0, Math.min(0.045, r * 0.4), Math.min(0.055, r * 0.45), Math.min(0.045, r * 0.4), brilla(p, [1, 1, 1], 2), 12); // prettier-ignore
  }
  // cable y embellecedor del techo
  const cable = (g, p, y, x = 0, m = cuerpo('negro')) => {
    g.barra([x, y, 0], [x, p.h - 0.01, 0], 0.0035, m, 6);
    g.cil(x, p.h - 0.028, p.h, 0, 0.05, cuerpo(p.color), 0.05, 20);
  };
  const BARRA = p => p.modelo === 'lineal' || p.modelo === 'carril',
    PEGADA = p => p.modelo === 'plafon' || p.modelo === 'carril',
    pantalla = p => ({ campana: p.w * 0.62, globo: p.w, papel: p.w * 0.86, lineal: 0.07 })[p.modelo]; // lo que ocupa a lo alto sin el cable
  const lamparaTecho = {
    nombre: 'Lámpara de techo',
    cuelga: 'techo',
    def: { modelo: 'campana', w: 0.42, h: 0.95, focos: 3, color: 'negro', ...LUZ },
    campos: [
      ops('modelo', 'Modelo', [
        ['campana', 'Campana'],
        ['globo', 'Globo'],
        ['papel', 'De papel'],
        ['lineal', 'Alargada'],
        ['plafon', 'Plafón'],
        ['carril', 'Carril de focos'],
      ]),
      { ...med('w', 'Tamaño', 0.15, 2.4), entre: p => (BARRA(p) ? [0.5, 2.4] : [0.15, 0.9]) },
      { ...med('h', 'Cuánto baja del techo', 0.25, TECHO - 0.5), cae: true, si: p => !PEGADA(p) },
      num('focos', 'Focos', 1, 6, p => p.modelo === 'carril'),
      ...BOMBILLA,
      COLOR,
    ],
    dato,
    alCambiar(p, k) {
      if (k === 'modelo')
        Object.assign(
          p,
          {
            campana: { w: 0.42, h: 0.95 },
            globo: { w: 0.3, h: 0.95 },
            papel: { w: 0.6, h: 0.95 },
            lineal: { w: 1.2, h: 1.1 },
            plafon: { w: 0.45 },
            carril: { w: 1.4 },
          }[p.modelo],
        );
    },
    medidas: p => {
      const w = BARRA(p) ? Math.max(0.5, p.w) : Math.min(0.9, p.w);
      return {
        w,
        d: p.modelo === 'lineal' ? 0.07 : p.modelo === 'carril' ? 0.14 : w,
        h: p.modelo === 'plafon' ? 0.09 : p.modelo === 'carril' ? 0.17 : Math.max(p.h, pantalla({ ...p, w }) + 0.06),
      };
    },
    partes: p => disco(p, 0, PEGADA(p) ? p.h : pantalla(p) + 0.03),
    luces: p => {
      if (p.modelo === 'campana') return luces(p, [{ p: [0, 0.01, 0], tipo: 'cara', r: p.w * 0.3 }]);
      if (p.modelo === 'plafon') return luces(p, [{ p: [0, -0.01, 0], tipo: 'cara', r: p.w * 0.34 }]);
      if (p.modelo === 'lineal')
        return luces(p, [-1, 0, 1].map(i => ({ p: [i * p.w * 0.34, -0.005, 0], tipo: 'cara', r: p.w * 0.12, parte: 1 / 3 }))); // prettier-ignore
      if (p.modelo === 'carril')
        return luces(p, sitioFocos(p).map(([x, a]) => ({ p: [x, 0.035, Math.sin(a) * 0.05], n: [0, -Math.cos(a), Math.sin(a)], tipo: 'haz', cos: 0.77, r: 0.03, parte: 1 / p.focos }))); // prettier-ignore
      return luces(p, [{ p: [0, pantalla(p) / 2, 0], r: p.w * 0.3 }]);
    },
    hacer(p, g) {
      const { w, h, modelo } = p,
        m = cuerpo(p.color),
        s = pantalla(p);
      if (modelo === 'campana') {
        campana(g, p, m, 0, 0, w / 2, s);
        g.cil(0, s - 0.01, s + 0.03, 0, 0.017, cuerpo('laton'), 0.012, 14);
        cable(g, p, s + 0.03);
      } else if (modelo === 'globo') {
        g.esfera(0, s / 2, 0, w / 2, s / 2, w / 2, brilla(p, OPALO), 28);
        g.cil(0, s - 0.02, s + 0.035, 0, 0.036, m, 0.026, 20);
        cable(g, p, s + 0.03);
      } else if (modelo === 'papel') {
        const n = 26,
          q = [];
        for (let i = 0; i <= n; i++) {
          const a = Math.PI * (0.06 + (0.88 * i) / n) - Math.PI / 2;
          q.push([(w / 2) * Math.cos(a) * (i % 2 ? 0.978 : 1), s / 2 + (s / 2) * Math.sin(a)]);
        }
        g.torno(0, 0, q, brilla(p, [0.95, 0.93, 0.87], 0.8), 40);
        cable(g, p, s * 0.96, 0, cuerpo('blanco'));
      } else if (modelo === 'lineal') {
        g.caja(-w / 2, w / 2, 0.012, s, -0.034, 0.034, m, 0.006, 2);
        g.caja(-w / 2 + 0.01, w / 2 - 0.01, 0, 0.014, -0.026, 0.026, brilla(p, OPALO, 1.6), 0.004);
        for (const x of [-1, 1]) cable(g, p, s, x * w * 0.36);
      } else if (modelo === 'plafon') {
        g.torno(0, 0, [[0, 0], [w / 2 - 0.035, 0], [w / 2 - 0.012, 0.012], [w / 2 - 0.008, 0.03]], brilla(p, OPALO, 1.2), 40); // prettier-ignore
        g.torno(0, 0, [[w / 2 - 0.012, 0.02], [w / 2, 0.02], [w / 2, h], [0, h]], m, 40); // prettier-ignore
      } else {
        g.caja(-w / 2, w / 2, h - 0.028, h, -0.018, 0.018, m, 0.003);
        for (const [x, a] of sitioFocos(p)) {
          g.barra([x, h - 0.03, 0], [x, h - 0.075, 0], 0.007, m, 8);
          g.con(mul(T(x, h - 0.085, 0), RX(a)), () => {
            g.cil(0, -0.07, 0.03, 0, 0.032, m, 0.032, 20);
            g.cil(0, -0.0705, -0.0695, 0, 0.026, brilla(p, [1, 1, 1], 2), 0.026, 20);
          });
        }
      }
    },
  };
  // dónde va cada foco del carril y cuánto se inclina: uno hacia cada lado
  const sitioFocos = p =>
    Array.from({ length: p.focos }, (_, i) => [
      p.focos === 1 ? 0 : (i / (p.focos - 1) - 0.5) * (p.w - 0.16),
      (i % 2 ? 1 : -1) * (p.focos === 1 ? 0 : 0.42),
    ]);

  const aplique = {
    nombre: 'Lámpara de pared',
    cuelga: 'pared',
    def: { modelo: 'pantalla', w: 0.28, y: 1.55, color: 'laton', pantalla: 'crudo', ...LUZ, pot: '400' },
    campos: [
      ops('modelo', 'Modelo', [
        ['pantalla', 'Con pantalla'],
        ['globo', 'Globo'],
        ['cilindro', 'Arriba y abajo'],
        ['brazo', 'Con brazo'],
      ]),
      med('w', 'Tamaño', 0.08, 0.5),
      med('y', 'Altura desde el suelo', 0.1, TECHO - 0.12),
      ...BOMBILLA,
      COLOR,
      tel('pantalla', 'Pantalla', p => p.modelo === 'pantalla'),
    ],
    dato,
    alCambiar(p, k) {
      if (k === 'modelo') p.w = { pantalla: 0.28, globo: 0.16, cilindro: 0.09, brazo: 0.16 }[p.modelo];
    },
    medidas: p =>
      ({
        pantalla: { d: p.w * 0.55, h: p.w * 0.8 },
        globo: { d: p.w + 0.06, h: p.w + 0.07 },
        cilindro: { d: p.w + 0.03, h: Math.max(0.16, p.w * 2) },
        brazo: { d: p.w + 0.2, h: p.w * 0.6 + 0.13 },
      })[p.modelo],
    luces: p => {
      const { w, h, d } = p,
        z = -d / 2;
      if (p.modelo === 'pantalla') return luces(p, [{ p: [0, h / 2, z + d * 0.5], r: w * 0.25 }]);
      if (p.modelo === 'globo') return luces(p, [{ p: [0, w / 2, d / 2 - w / 2], r: w * 0.3 }]);
      if (p.modelo === 'cilindro')
        return luces(p, [
          { p: [0, h + 0.005, d / 2 - w / 2], n: ARRIBA, tipo: 'haz', cos: 0.72, r: w * 0.25, parte: 0.5 },
          { p: [0, -0.005, d / 2 - w / 2], tipo: 'haz', cos: 0.72, r: w * 0.25, parte: 0.5 },
        ]);
      return luces(p, [{ p: [0, 0.005, d / 2 - w / 2], tipo: 'cara', r: w * 0.3 }]);
    },
    hacer(p, g) {
      const { w, h, d } = p,
        m = cuerpo(p.color),
        z = -d / 2;
      if (p.modelo === 'pantalla') {
        // media pantalla pegada a la pared, abierta por arriba y por abajo
        const n = 18,
          mt = brilla(p, lineal(hexDe(TELAS, p.pantalla))),
          q = (i, y) => {
            const a = (Math.PI * i) / n,
              r = y > h / 2 ? 0.43 : 0.5;
            return [Math.cos(a) * w * r, y, z + 0.004 + Math.sin(a) * d * (r / 0.5) * 0.98];
          };
        for (let i = 0; i < n; i++) {
          const a = q(i, 0),
            b = q(i + 1, 0),
            nn = i => [Math.cos((Math.PI * i) / n), 0.1, Math.sin((Math.PI * i) / n)];
          g.cuad(a, q(i, h), q(i + 1, h), b, nn(i), nn(i), nn(i + 1), nn(i + 1), mt);
        }
        g.caja(-w * 0.18, w * 0.18, h * 0.2, h * 0.8, z, z + 0.015, m, 0.003);
        g.esfera(0, h / 2, z + d * 0.45, 0.028, 0.04, 0.028, brilla(p, [1, 1, 1], 2), 12);
      } else if (p.modelo === 'globo') {
        const c = d / 2 - w / 2;
        g.esfera(0, w / 2, c, w / 2, w / 2, w / 2, brilla(p, OPALO), 24);
        g.con(mul(T(0, w + 0.01, z), RX(Math.PI / 2)), () => g.cil(0, 0, 0.018, 0, 0.045, m, 0.045, 24));
        g.tubo([[0, w + 0.01, z + 0.01], [0, w + 0.03, z + 0.05], [0, w + 0.025, c], [0, w - 0.01, c]], 0.008, m, 10); // prettier-ignore
        g.cil(0, w - 0.02, w + 0.012, c, 0.026, m, 0.02, 18);
      } else if (p.modelo === 'cilindro') {
        const c = d / 2 - w / 2,
          b = brilla(p, [1, 1, 1], 2);
        g.cil(0, 0.004, h - 0.004, c, w / 2, m, w / 2, 28);
        g.cil(0, 0.0035, 0.0045, c, w * 0.4, b, w * 0.4, 24);
        g.cil(0, h - 0.0045, h - 0.0035, c, w * 0.4, b, w * 0.4, 24);
        g.caja(-0.02, 0.02, h * 0.35, h * 0.65, z, c, m, 0.002);
      } else {
        const c = d / 2 - w / 2,
          s = w * 0.6;
        g.con(mul(T(0, h - 0.06, z), RX(Math.PI / 2)), () => g.cil(0, 0, 0.016, 0, 0.05, m, 0.05, 24));
        g.barra([0, h - 0.06, z + 0.01], [0, h - 0.01, z + (c - z) * 0.45], 0.008, m, 10);
        g.barra([0, h - 0.01, z + (c - z) * 0.45], [0, s + 0.02, c], 0.008, m, 10);
        g.con(T(0, 0, c), () => campana(g, p, m, 0, 0, w / 2, s));
      }
    },
  };
  return { lampara, lamparaTecho, aplique };
}
