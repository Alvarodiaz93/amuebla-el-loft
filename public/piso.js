// Convierte la descripción de un piso (piso/plano.js) en lo que necesita la app: límites, obstáculos,
// paredes donde apoyar muebles, superficies que reflejan luz y la geometría de la maqueta.
// Aquí no hay medidas de ningún piso concreto. Sirve cualquier contorno, también en L o con paredes oblicuas.
import { Malla, K, ID, T, RY, mul, lineal } from './malla.js';
import { PLANO } from './piso/plano.js';

const MURO = 0.16,
  TABIQUE = 0.1, // grosores en la maqueta
  REMETE = 0.004; // para que el canto de un muro no coincida con la cara del siguiente
const cerca = (a, b) => Math.abs(a - b) < 1e-3;
const cuadro = (x0, x1, z0, z1) => [
  [x0, z0],
  [x1, z0],
  [x1, z1],
  [x0, z1],
];
const caja2 = p => ({
  x0: Math.min(...p.map(q => q[0])),
  x1: Math.max(...p.map(q => q[0])),
  z0: Math.min(...p.map(q => q[1])),
  z1: Math.max(...p.map(q => q[1])),
});
export const dentroDe = (P, x, z) => {
  let s = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const [a, b] = P[i],
      [c, d] = P[j];
    if (b > z !== d > z && x < ((c - a) * (z - b)) / (d - b) + a) s = !s;
  }
  return s;
};

// corta un polígono en franjas horizontales: piezas convexas de dentro y, hasta la caja W x D, de fuera
function trozos(P, W, D) {
  const zs = [...new Set([0, D, ...P.map(p => p[1])])].sort((a, b) => a - b),
    dentro = [],
    fuera = [];
  const mete = (lista, a0, a1, b0, b1, z0, z1) => {
    // borde de arriba (a0 a a1) y de abajo (b0 a b1)
    if (a1 - a0 < 1e-6 && b1 - b0 < 1e-6) return;
    const recta = cerca(a0, b0) && cerca(a1, b1),
      previa = lista.find(q => recta && q.recta && cerca(q.z1, z0) && cerca(q.a0, a0) && cerca(q.a1, a1));
    if (previa) previa.z1 = z1;
    else lista.push({ a0, a1, b0, b1, z0, z1, recta });
  };
  for (let i = 0; i < zs.length - 1; i++) {
    const z0 = zs[i],
      z1 = zs[i + 1],
      cortes = [];
    P.forEach((a, k) => {
      const b = P[(k + 1) % P.length];
      if (!((a[1] <= z0 && b[1] >= z1) || (b[1] <= z0 && a[1] >= z1))) return;
      const x = z => a[0] + ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]);
      cortes.push([x(z0), x(z1)]);
    });
    cortes.sort((a, b) => a[0] + a[1] - b[0] - b[1]);
    let ant = [0, 0];
    for (let k = 0; k < cortes.length; k += 2) {
      const [a, b] = [cortes[k], cortes[k + 1]];
      mete(fuera, ant[0], a[0], ant[1], a[1], z0, z1);
      mete(dentro, a[0], b[0], a[1], b[1], z0, z1);
      ant = b;
    }
    mete(fuera, ant[0], W, ant[1], W, z0, z1);
  }
  const p = q =>
    [
      [q.a0, q.z0],
      [q.a1, q.z0],
      [q.b1, q.z1],
      [q.b0, q.z1],
    ].filter((v, i, t) => {
      const w = t[(i + 1) % 4];
      return Math.hypot(v[0] - w[0], v[1] - w[1]) > 1e-6;
    });
  return { dentro: dentro.map(p), fuera: fuera.map(p) };
}

// ---------- paredes ----------
// Cada pared tiene su propio sistema: x' corre por ella, y sube y z' entra en la sala.
const { contorno: CON, alto: H } = PLANO,
  { x1: W, z1: D } = caja2(CON),
  CUARTOS = PLANO.cuartos || [],
  FIJOS = PLANO.fijos || [];
function pared(a, b, datos) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]),
    u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L],
    n = [-u[1], u[0]];
  return {
    a,
    b,
    L,
    u,
    n,
    giro: (Math.round(((Math.atan2(-n[0], n[1]) * 180) / Math.PI + 360) * 10) / 10) % 360,
    M: mul(T(a[0], 0, a[1]), RY(Math.atan2(-u[1], u[0]))),
    tapado: [],
    ...datos,
  };
}
const enPared = (w, t, d) => [w.a[0] + w.u[0] * t + w.n[0] * d, w.a[1] + w.u[1] * t + w.n[1] * d];
const zona = (w, a, b, d0, d1) => [enPared(w, a, d0), enPared(w, b, d0), enPared(w, b, d1), enPared(w, a, d1)];
const acabado = o => ({ material: 'pintura', ...PLANO.pared, ...o });

const exteriores = CON.map((a, i) => {
  const b = CON[(i + 1) % CON.length],
    p = CON[(i + CON.length - 1) % CON.length],
    q = CON[(i + 2) % CON.length];
  const esquina = (o, v, s) => {
    const c = (v[0] - o[0]) * (s[1] - v[1]) - (v[1] - o[1]) * (s[0] - v[0]),
      e = (v[0] - o[0]) * (s[0] - v[0]) + (v[1] - o[1]) * (s[1] - v[1]);
    return c > 0 ? MURO * Math.tan(Math.atan2(c, e) / 2) : -REMETE;
  }; // cuánto se alarga el muro por fuera para cerrar la esquina, o se retira si la esquina sale hacia la sala
  return pared(a, b, {
    id: 'muro' + i,
    grosor: MURO,
    punta: [esquina(p, a, b), esquina(a, b, q)],
    acabado: acabado(PLANO.paredes?.[i]),
    huecos: (PLANO.huecos || []).filter(h => h.en === i),
  });
});
const interiores = CUARTOS.flatMap((c, k) =>
  c.contorno.flatMap((b, i) => {
    const a = c.contorno[(i + 1) % c.contorno.length],
      L = Math.hypot(b[0] - a[0], b[1] - a[1]); // se recorre al revés para que mire a la sala
    if (c.sinPared?.includes(i)) return []; // dos cuartos pegados comparten tabique: lo pone solo uno
    for (const w of exteriores) {
      // si el cuarto apoya en un muro exterior, ahí no hay tabique
      const t = p => (p[0] - w.a[0]) * w.u[0] + (p[1] - w.a[1]) * w.u[1],
        d = p => (p[0] - w.a[0]) * w.n[0] + (p[1] - w.a[1]) * w.n[1];
      const t0 = Math.min(t(a), t(b)),
        t1 = Math.max(t(a), t(b));
      if (cerca(d(a), 0) && cerca(d(b), 0) && t0 > -0.01 && t1 < w.L + 0.01) {
        w.tapado.push([t0, t1]);
        return [];
      }
    }
    const huecos = (c.huecos || [])
      .filter(h => h.en === i)
      .map(h => ({ ...h, a: L - h.b, b: L - h.a, bisagra: h.bisagra === 'a' ? 'b' : 'a' }));
    return [
      pared(a, b, {
        id: `cuarto${k}-${i}`,
        grosor: TABIQUE,
        punta: [-REMETE, -REMETE],
        cuarto: k,
        acabado: acabado(c.paredes?.[i]),
        huecos,
      }),
    ];
  }),
);
export const PAREDES = [...exteriores, ...interiores];
const libreDe = (L, tapado) => {
  let t = [[0, L]];
  for (const [a, b] of tapado)
    t = t.flatMap(([c, d]) =>
      [
        [c, Math.min(d, a)],
        [Math.max(c, b), d],
      ].filter(([e, f]) => f - e > 0.02),
    );
  return t;
};

// ---------- lo que usan los avisos, el arrastre y las vistas ----------
const fijo = (nombre, p, y0, y1, mas) => ({
  nombre,
  p,
  y0,
  y1,
  ...caja2(p),
  recto: p.length === 4 && p.every(([x, z], i) => cerca(x, p[(i + 1) % 4][0]) || cerca(z, p[(i + 1) % 4][1])),
  ...mas,
});
const cocinas = FIJOS.filter(f => f.tipo === 'cocina').map(f => {
  let x = f.a;
  const modulos = f.modulos.map(m => ({
    ...m,
    x0: x,
    x1: (x += m.w),
    alta: m.tipo === 'nevera' || m.tipo === 'columna',
  }));
  return {
    nombre: 'la cocina',
    fondo: 0.6,
    encimera: 0.9,
    altos: [1.45, 2.15],
    fondoAltos: 0.35,
    ...f,
    b: x,
    modulos,
    w: PAREDES[f.en],
  };
});
// módulos seguidos que cumplen algo: [[desde, hasta], …]
const tramos = (c, si) =>
  c.modulos.reduce((l, m) => {
    if (si(m)) {
      const u = l.at(-1);
      if (u && cerca(u[1], m.x0)) u[1] = m.x1;
      else l.push([m.x0, m.x1]);
    }
    return l;
  }, []);
// las puertas «interior» unen dos cuartos entre sí: se dibujan, pero desde la sala no cuentan
const puertasDe = PAREDES.flatMap(w =>
  w.huecos.filter(h => h.tipo === 'puerta' && !h.interior).map(h => ({ ...h, w })),
);
const circulo = (x, z, r) =>
  Array.from({ length: 12 }, (_, i) => [x + r * Math.cos((i * Math.PI) / 6), z + r * Math.sin((i * Math.PI) / 6)]);

const planta = trozos(CON, W, D);
const fijos = [
  ...planta.fuera.map(p => fijo('la pared', p, 0, H)),
  ...CUARTOS.flatMap(c => trozos(c.contorno, W, D).dentro.map(p => fijo(c.nombre, p, 0, H, { cuarto: true }))),
  ...FIJOS.filter(f => f.tipo === 'columna').map(f =>
    fijo(f.nombre || 'la columna', f.radio ? circulo(f.x, f.z, f.radio) : cuadro(f.x0, f.x1, f.z0, f.z1), 0, H, {
      suelto: true,
    }),
  ),
  ...FIJOS.filter(f => f.tipo === 'viga').map(f =>
    fijo(f.nombre || 'la viga', cuadro(f.x0, f.x1, f.z0, f.z1), f.y0, f.y1 ?? H),
  ),
  ...FIJOS.filter(f => f.tipo === 'caja').map(f =>
    fijo(f.nombre || 'un elemento fijo', cuadro(f.x0, f.x1, f.z0, f.z1), f.y0 || 0, f.y1, { suelto: true }),
  ),
  ...FIJOS.filter(f => f.tipo === 'radiador').map(f =>
    fijo(f.nombre || 'un radiador', zona(PAREDES[f.en], f.a, f.b + 0.06, 0, f.fondo || 0.11), 0, f.y1 + 0.02, {
      leve: true,
    }),
  ),
  ...cocinas.flatMap(c => [
    ...tramos(c, m => !m.alta).map(([a, b]) => fijo(c.nombre, zona(c.w, a, b, 0, c.fondo + 0.02), 0, c.encimera)),
    ...tramos(c, m => m.alta).map(([a, b]) => fijo(c.nombre, zona(c.w, a, b, 0, c.fondo), 0, c.altos[1])),
    ...tramos(c, m => m.alto).map(([a, b]) => fijo(c.nombre, zona(c.w, a, b, 0, c.fondoAltos), ...c.altos)),
  ]),
];
const ventanas = PAREDES.flatMap(w =>
  w.huecos
    .filter(h => h.tipo === 'ventana')
    .map(h => {
      const [x, z] = enPared(w, h.a, 0);
      return {
        hojas: 2,
        filas: 1,
        ...h,
        p: [x, h.y0, z],
        u: [w.u[0], 0, w.u[1]],
        v: [0, 1, 0],
        n: [w.n[0], 0, w.n[1]],
        w: h.b - h.a,
        h: h.y1 - h.y0,
        delante: zona(w, h.a + 0.1, h.b - 0.1, 0, 0.3),
        // si se abre hacia dentro, lo que barren las hojas
        barrido: h.abre === 'dentro' ? zona(w, h.a + 0.05, h.b - 0.05, 0, (h.b - h.a) / (h.hojas || 2)) : null,
        balcon: h.y0 < 0.1,
        pared: w,
      };
    }),
);
// ¿el contorno es convexo? Entonces ninguna pared exterior tapa a otra
const convexo = CON.every((a, i) => {
  const b = CON[(i + 1) % CON.length],
    c = CON[(i + 2) % CON.length];
  return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) > -1e-9;
});
const entra = puertasDe.find(p => p.entrada) || puertasDe[0];

export const LOFT = {
  id: PLANO.id,
  nota: PLANO.nota || '',
  // tablas del suelo: ancho, largo y desfase de cada hilera respecto a la anterior (negativo: al azar)
  suelo: { sentido: 'x', tabla: [0.145, 1.9, -1], ...PLANO.suelo },
  vista: PLANO.vista,
  W,
  D,
  H,
  contorno: CON,
  convexo,
  sitios: PLANO.sitios || {},
  fijos,
  ventanas,
  muros: exteriores.map(({ a, b, n }) => ({ a, b, n })),
  // paredes en las que se puede apoyar un mueble, sin los tramos que quedan dentro de un cuarto
  paredes: PAREDES.flatMap(w =>
    libreDe(w.L, w.tapado).map(([t0, t1]) => ({
      a: enPared(w, t0, 0),
      b: enPared(w, t1, 0),
      n: w.n,
      giro: w.giro,
      oblicua: !cerca(w.n[0], 0) && !cerca(w.n[1], 0),
      // puertas y ventanas que tiene: desde, hasta, de qué altura a qué altura
      huecos: w.huecos.map(h => [h.a - t0, h.b - t0, h.y0 || 0, h.y1 ?? h.alto]),
    })),
  ),
  // zonas que deben quedar libres
  libres: [
    ...puertasDe.map(p =>
      p.abre === 'dentro'
        ? { nombre: p.nombre, p: zona(p.w, p.a, p.b, 0, p.b - p.a) }
        : { nombre: p.nombre, p: zona(p.w, p.a - 0.05, p.b + 0.05, 0, 0.6) },
    ),
    ...ventanas
      .filter(v => v.balcon)
      .map(v => ({ nombre: v.nombre || 'la puerta del balcón', p: zona(v.pared, v.a, v.b, 0, 0.6) })),
    ...cocinas.map(c => ({
      nombre: c.nombre,
      p: zona(c.w, c.a + 0.02, c.b - 0.05, c.fondo + 0.02, c.fondo + 0.75),
      leve: true,
    })),
  ],
  puertas: puertasDe.map(p => {
    if (p.abre === 'corredera')
      return { corredera: true, eje: enPared(p.w, p.a, -p.w.grosor / 2), cierre: enPared(p.w, p.b, -p.w.grosor / 2) };
    const r = p.b - p.a,
      eje = p.bisagra === 'b' ? p.b : p.a,
      d = p.abre === 'dentro' ? 0 : -p.w.grosor / 2;
    return {
      r,
      eje: enPared(p.w, eje, d),
      cierre: enPared(p.w, p.a + p.b - eje, d),
      abre: enPared(p.w, eje, p.abre === 'dentro' ? r : d - r),
    };
  }),
  entrada: entra ? enPared(entra.w, (entra.a + entra.b) / 2, 0.55) : [W / 2, D / 2],
  // sitios a los que hay que poder llegar andando
  destinos: [
    ...puertasDe
      .filter(p => p !== entra)
      .map(p => ({
        nombre: p.nombre.replace(/^la puerta (del|de la) /, (_, a) => (a === 'del' ? 'el ' : 'la ')),
        ...caja2(zona(p.w, p.a + 0.05, p.b - 0.05, 0.4, 0.7)),
      })),
    // una cocina en L son dos frentes, pero basta con llegar a uno
    ...cocinas
      .filter((c, i) => cocinas.findIndex(o => o.nombre === c.nombre) === i)
      .map(c => ({
        nombre: c.nombre,
        ...caja2(zona(c.w, c.a + 0.1, c.b - 0.3, c.fondo + 0.2, c.fondo + 0.6)),
      })),
  ],
  centro: (() => {
    let s = [0, 0, 0];
    for (let x = 0.1; x < W; x += 0.2)
      for (let z = 0.1; z < D; z += 0.2) if (enSala(x, z)) s = [s[0] + x, s[1] + z, s[2] + 1];
    return [s[0] / s[2], s[1] / s[2]];
  })(),
};
export function enSala(x, z) {
  return dentroDe(CON, x, z) && !CUARTOS.some(c => dentroDe(c.contorno, x, z));
}

// distancia a la que un rayo entra en un elemento fijo, o null si no lo toca
export function corta(o, d, f) {
  let a = 0,
    b = 1e9;
  const corte = (c, m) => {
    if (Math.abs(m) < 1e-9) return c >= 0;
    if (m > 0) a = Math.max(a, -c / m);
    else b = Math.min(b, -c / m);
    return a <= b;
  };
  if (!corte(o[1] - f.y0, d[1]) || !corte(f.y1 - o[1], -d[1])) return null;
  for (let i = 0; i < f.p.length; i++) {
    const [x0, z0] = f.p[i],
      [x1, z1] = f.p[(i + 1) % f.p.length],
      ex = x1 - x0,
      ez = z1 - z0;
    if (!corte(ex * (o[2] - z0) - ez * (o[0] - x0), ex * d[2] - ez * d[0])) return null;
  }
  return a;
}

// ---------- superficies que reflejan luz (para calcular la iluminación) ----------
const TAPAN = [...interiores, ...(convexo ? [] : exteriores)].map(w => [...w.a, ...w.b]);
// ¿se ven dos puntos sin una pared por medio?
export function seVen(p, q) {
  const x = p[0],
    z = p[2],
    dx = q[0] - x,
    dz = q[2] - z;
  for (const [a, b, c, d] of TAPAN) {
    const ex = c - a,
      ez = d - b,
      den = dx * ez - dz * ex;
    if (Math.abs(den) < 1e-9) continue;
    const t = ((a - x) * ez - (b - z) * ex) / den,
      s = ((a - x) * dz - (b - z) * dx) / den;
    if (t > 1e-3 && t < 0.999 && s > 0 && s < 1) return false;
  }
  return true;
}
export function superficies() {
  const r = [],
    P = 0.62,
    nu = Math.round(W / P),
    nv = Math.round(D / P),
    nh = Math.round(H / P),
    X = [1, 0, 0],
    Y = [0, 1, 0],
    Z = [0, 0, 1];
  for (let i = 0; i < nu; i++)
    for (let j = 0; j < nv; j++) {
      const x = ((i + 0.5) / nu) * W,
        z = ((j + 0.5) / nv) * D;
      if (!enSala(x, z)) continue;
      const m = { u: X, v: Z, du: W / nu, dv: D / nv, a: (W * D) / nu / nv };
      r.push(
        { p: [x, 0, z], n: Y, c: lineal(PLANO.suelo.color), tipo: 'suelo', ...m },
        { p: [x, H, z], n: [0, -1, 0], c: lineal(PLANO.techo.color), tipo: 'techo', ...m },
      );
    }
  for (const w of PAREDES)
    for (const [t0, t1] of libreDe(w.L, w.tapado)) {
      const L = t1 - t0,
        nl = Math.max(1, Math.round(L / P));
      for (let i = 0; i < nl; i++)
        for (let j = 0; j < nh; j++) {
          const t = t0 + ((i + 0.5) / nl) * L,
            y = ((j + 0.5) / nh) * H,
            h = w.huecos.find(h => t > h.a && t < h.b && y > (h.y0 || 0) && y < (h.y1 ?? h.alto));
          if (h?.tipo === 'ventana') continue;
          const [x, z] = enPared(w, t, 0);
          if (!enSala(...enPared(w, t, 0.08))) continue; // tabique entre dos cuartos cerrados
          r.push({
            p: [x, y, z],
            n: [w.n[0], 0, w.n[1]],
            u: [w.u[0], 0, w.u[1]],
            v: Y,
            du: L / nl,
            dv: H / nh,
            a: (L * H) / nl / nh,
            c: lineal(h ? h.color || '#e9e6df' : w.acabado.color),
            tipo: h
              ? 'puerta'
              : w.acabado.material === 'pintura' && w.acabado.color === PLANO.pared.color
                ? 'pared'
                : w.acabado.material,
          });
        }
    }
  return r;
}
// qué hay al fondo en cada dirección, para los reflejos: suelo, techo y la pared más larga de cada lado
export function caras() {
  const dir = n => {
    const w = PAREDES.filter(w => w.n[0] * n[0] + w.n[1] * n[1] > 0.7).sort((a, b) => b.L - a.L)[0];
    return w ? w.acabado : acabado();
  };
  return [
    dir([1, 0]),
    dir([-1, 0]),
    PLANO.suelo,
    { ...PLANO.techo, material: 'pintura' },
    dir([0, 1]),
    dir([0, -1]),
  ].map(m => ({ color: lineal(m.color), k: K[m.material] ?? K.pintura }));
}

// ---------- geometría ----------
// Por grupos: en la maqueta se ocultan los muros que quedan entre la cámara y la sala.
const mat = (color, k, g = 0) => ({ c: lineal(color), k, g });
const CORTE = mat('#17191c', K.plano),
  VANO = mat('#e4e2dc', K.pintura),
  ACERO = mat('#1d1e20', K.metal, 0.3),
  LOZA = mat('#f3f2ee', K.laca, 0.5),
  RODAPIE = mat('#efede8', K.laca, 0.1),
  INOX = mat('#b9bbbc', K.metal, 0.7),
  NEGRO = mat('#141516', K.laca, 0.8);
function llano(g, p, y, arriba, m) {
  // polígono convexo horizontal
  g.parte();
  for (let i = 1; i < p.length - 1; i++)
    for (const q of [p[0], p[i], p[i + 1]]) g.v(q[0], y, q[1], 0, arriba ? 1 : -1, 0, m);
}
export function geometriaFija() {
  const G = {},
    grupo = (n, o) => (G[n] ||= { g: new Malla(11), foto: true, planta: true, maqueta: true, ...o }).g;
  const suelo = mat(PLANO.suelo.color, K[PLANO.suelo.material] ?? K.parquet, 0.12),
    techo = mat(PLANO.techo.color, K.pintura);
  for (const p of planta.dentro) {
    llano(grupo('suelo'), p, 0, true, suelo);
    llano(grupo('techo', { planta: false, maqueta: false }), p, H, false, techo);
  }

  for (const w of PAREDES) {
    const lado = { normal: [w.n[0], 0, w.n[1]], punto: [w.a[0], 0, w.a[1]] },
      [e0, e1] = w.punta,
      L = w.L,
      gr = w.grosor;
    const m = {
      ...mat(w.acabado.color, K[w.acabado.material] ?? K.pintura),
      a: 1 + ((Math.atan2(w.n[0], w.n[1]) + 2 * Math.PI) % (2 * Math.PI)),
    }; // «a» lleva la orientación de la pared al shader
    const g = grupo(w.id, lado),
      marco = grupo(w.id + '-huecos', { ...lado, foto: false });
    if (w.cuarto === undefined)
      grupo('suelo').con(w.M, () => grupo('suelo').caja(-e0, L + e1, -0.12, -0.004, -gr, 0, CORTE, 0));
    g.con(w.M, () => {
      const trozo = (a, b, y0, y1, mt = m) => {
        if (b - a > 1e-4 && y1 - y0 > 1e-4) g.caja(a, b, y0, y1, -gr, 0, mt, 0);
      };
      let x = -e0;
      for (const h of [...w.huecos].sort((a, b) => a.a - b.a)) {
        trozo(x, h.a, 0, H);
        trozo(h.a, h.b, 0, h.y0 || 0);
        trozo(h.a, h.b, h.y1 ?? h.alto, H);
        x = h.b;
      }
      trozo(x, L + e1, 0, H);
      // corte de arriba: negro, y claro sobre puertas y ventanas, para que en el plano se vean los huecos
      let y = -e0;
      for (const h of [...w.huecos].sort((a, b) => a.a - b.a)) {
        trozo(y, h.a, H, H + 0.012, CORTE);
        trozo(h.a, h.b, H, H + 0.012, VANO);
        if (h.tipo === 'ventana')
          for (const d of [-gr, -gr / 2 - 0.012, -0.024])
            g.caja(h.a, h.b, H + 0.012, H + 0.016, d, d + 0.024, CORTE, 0);
        y = h.b;
      }
      trozo(y, L + e1, H, H + 0.012, CORTE);
      const cocina = cocinas.filter(c => c.w === w).map(c => [c.a, c.b]),
        puertas = w.huecos.filter(h => (h.y0 || 0) < 0.1).map(h => [h.a - 0.03, h.b + 0.03]);
      for (const [a, b] of libreDe(L, [...w.tapado, ...cocina, ...puertas]))
        g.caja(a, b, 0, 0.085, 0, 0.014, RODAPIE, 0.002);
      for (const h of w.huecos)
        if (h.tipo === 'puerta') {
          const hoja = mat(h.color || '#e9e6df', K.laca, 0.2),
            z = gr > 0.12 ? -0.1 : -0.07,
            tir = h.bisagra === 'b' ? h.a + 0.07 : h.b - 0.19;
          // la corredera se guarda dentro del tabique: queda el hueco abierto. La que en las fotos sale abierta
          // solo se dibuja en el plano y la maqueta
          if (h.abre !== 'corredera') {
            const q = h.enFotos === 'abierta' ? marco : g;
            q.con(q === g ? ID : w.M, () => {
              q.caja(h.a, h.b, 0, h.alto, z, z + 0.045, hoja, 0.003);
              q.caja(tir, tir + 0.12, 1.0, 1.025, z + 0.045, z + 0.08, INOX, 0.004);
            });
          }
          for (const [a, b, y0, y1] of [
            [h.a - 0.065, h.a, 0, h.alto + 0.065],
            [h.b, h.b + 0.065, 0, h.alto + 0.065],
            [h.a, h.b, h.alto, h.alto + 0.065],
          ])
            g.caja(a, b, y0, y1, 0, 0.014, RODAPIE, 0.003);
        } else if (h.y0 > 0.1)
          g.caja(h.a - 0.03, h.b + 0.03, h.y0 - 0.02, h.y0 + 0.008, -gr, 0.028, mat('#dedad2', K.laca, 0.3), 0.003); // alféizar
    });
    // carpintería de las ventanas: solo en plano y maqueta, en las fotos ya se ve la de verdad
    marco.con(w.M, () => {
      for (const h of w.huecos)
        if (h.tipo === 'ventana') {
          const c = mat(h.color || '#1d1e20', K.metal, 0.3),
            b = (a0, a1, y0, y1) => marco.caja(a0, a1, y0, y1, -0.13, -0.085, c, 0),
            { hojas = 2, filas = 1 } = h,
            f = 0.045;
          b(h.a, h.a + f, h.y0, h.y1);
          b(h.b - f, h.b, h.y0, h.y1);
          b(h.a, h.b, h.y0, h.y0 + f);
          b(h.a, h.b, h.y1 - f, h.y1);
          for (let k = 1; k < hojas; k++) {
            const x = h.a + ((h.b - h.a) * k) / hojas;
            b(x - 0.014, x + 0.014, h.y0, h.y1);
          }
          for (let k = 1; k < filas; k++) {
            const y = h.y0 + ((h.y1 - h.y0) * k) / filas;
            b(h.a, h.b, y - 0.013, y + 0.013);
          }
        }
    });
  }

  for (const f of FIJOS) {
    const m = mat(
      f.color || '#e6e3dc',
      K[f.material] ?? (f.tipo === 'caja' ? K.laca : K.hormigon),
      f.tipo === 'caja' ? 0.2 : 0,
    );
    if (f.tipo === 'columna') {
      const g = grupo('resto');
      if (f.radio) {
        g.cil(f.x, 0, H, f.z, f.radio, m, f.radio, 28);
        g.cil(f.x, H, H + 0.012, f.z, f.radio, CORTE, f.radio, 28);
      } else {
        g.caja(f.x0, f.x1, 0, H, f.z0, f.z1, m, 0.005);
        g.caja(f.x0, f.x1, H, H + 0.012, f.z0, f.z1, CORTE, 0);
      }
    }
    if (f.tipo === 'viga') grupo('techo').caja(f.x0, f.x1, f.y0, f.y1 ?? H, f.z0, f.z1, m, 0); // las vigas solo hacen falta con las fotos
    if (f.tipo === 'caja') grupo('resto').caja(f.x0, f.x1, f.y0 || 0, f.y1, f.z0, f.z1, m, 0.004);
    if (f.tipo === 'radiador') radiador(grupo('resto'), PAREDES[f.en], f);
  }
  for (const c of cocinas)
    cocina(
      grupo('resto'),
      grupo('altos-' + c.w.id, { planta: false, normal: [c.w.n[0], 0, c.w.n[1]], punto: [c.w.a[0], 0, c.w.a[1]] }),
      c,
    ); // los muebles altos tapan la encimera: fuera del plano
  for (const c of CUARTOS) {
    const g = grupo('cuartos', { foto: false });
    for (const p of trozos(c.contorno, W, D).dentro) llano(g, p, 0.004, true, mat(c.suelo || '#c9ccca', K.pintura));
    for (const s of c.dentro || [])
      g.con(mul(T(s.x, 0, s.z), RY((-(s.giro || 0) * Math.PI) / 180)), () => sanitario(g, s));
  }
  return Object.fromEntries(Object.entries(G).map(([k, { g, ...o }]) => [k, { ...o, datos: g.datos() }]));
}
function radiador(g, w, f) {
  const m = mat(f.color || '#eeece7', K.laca, 0.35),
    n = Math.round((f.b - f.a) / 0.0395);
  g.con(w.M, () => {
    g.caja(f.a, f.b, f.y0, f.y1, 0.045, 0.108, m, 0.004);
    for (let k = 0; k < n - 1; k++)
      g.caja(f.a + 0.03 + k * 0.0395, f.a + 0.052 + k * 0.0395, f.y0 + 0.025, f.y1 - 0.025, 0.106, 0.112, m, 0);
    g.barra([f.b + 0.04, 0, 0.075], [f.b + 0.04, f.y0 + 0.06, 0.075], 0.012, m, 8);
  });
}
// Módulos: puerta, cajones, horno, fregadero, lavadora, nevera, columna y ciego (el rincón de una cocina en L).
// Encima («alto»): true, un armario; 'micro', un armario con microondas; 'campana', una campana extractora.
function cocina(g, altos, c) {
  const F = c.fondo,
    E = c.encimera,
    [A0, A1] = c.altos,
    mu = mat(c.color || '#e6e3dc', K.laca, 0.2),
    en = mat(c.colorEncimera || '#4a4a49', K[c.materialEncimera] ?? K.piedra, 0.4),
    ti = mat(c.tirador || '#1d1e20', K.metal, 0.3),
    zo = mat(c.zocalo || '#2b2b2c', c.zocalo ? K.metal : K.laca, c.zocalo ? 0.4 : 0),
    acero = m => mat(m.color || '#b9bbbc', K.metal, 0.5);
  const hoja = (a, b, y0, y1, m = mu, z = F, h = g) =>
      h.caja(a + 0.002, b - 0.002, y0 + 0.002, y1 - 0.002, z - 0.02, z, m, 0.0015),
    tirador = (a, b, y0, y1) => c.tirador !== null && g.caja(a, b, y0, y1, F + 0.012, F + 0.028, ti, 0.003);
  g.con(c.w.M, () => {
    g.caja(c.a, c.b, 0, 0.1, 0, F - 0.06, zo, 0);
    for (const m of c.modulos) {
      const { x0: a, x1: b, tipo } = m,
        y = E - 0.064;
      if (tipo === 'nevera' && m.color) {
        // de libre instalación, con armario encima y costados
        const n = m.altura || 1.85,
          q = acero(m),
          e = m.costado || 0.018;
        for (const x of [a, b - e]) g.caja(x, x + e, 0, A1, 0, F, mu, 0.001);
        g.caja(a + e, b - e, n + 0.04, A1, 0, F - 0.021, mu, 0);
        hoja(a + e, b - e, n + 0.04, A1);
        g.caja(a + e + 0.006, b - e - 0.006, 0.02, n, 0.02, F - 0.05, q, 0.004);
        hoja(a + e + 0.004, b - e - 0.004, 0.04, n * 0.4, q, F - 0.02);
        hoja(a + e + 0.004, b - e - 0.004, n * 0.4 + 0.012, n, q, F - 0.02);
        continue;
      }
      g.caja(a, b, 0.1, m.alta ? A1 : E - 0.038, 0, F - 0.021, mu, 0);
      if (tipo === 'ciego') continue;
      if (m.alta) {
        hoja(a, b, 0.1, 0.763);
        hoja(a, b, 0.763, A1);
        for (const [p, q] of [
          [0.85, 1.15],
          [0.42, 0.7],
        ])
          tirador(a + 0.028, a + 0.045, p, q);
      } else if (tipo === 'horno') {
        hoja(a, b, 0.1, 0.237);
        hoja(a, b, 0.237, y - 0.116, NEGRO);
        hoja(a, b, y - 0.116, y, INOX);
        g.caja(a + 0.05, b - 0.05, y - 0.171, y - 0.156, F + 0.02, F + 0.04, INOX, 0.005);
        g.caja(a + 0.02, b - 0.02, E, E + 0.006, 0.05, 0.55, NEGRO, 0.002);
        for (const [px, pz, r] of [
          [0.17, 0.42, 0.075],
          [m.w - 0.17, 0.42, 0.095],
          [0.17, 0.18, 0.095],
          [m.w - 0.17, 0.18, 0.075],
        ])
          g.torno(
            a + px,
            pz,
            [
              [r, E + 0.0068],
              [r - 0.004, E + 0.0065],
            ],
            { c: [0.12, 0.12, 0.12], k: K.plano, g: 0 },
            32,
          );
      } else if (tipo === 'cajones') {
        const t = y - 0.1;
        for (const [p, q] of [
          [0, 0.355],
          [0.355, 0.71],
          [0.71, 1],
        ]) {
          hoja(a, b, 0.1 + t * p, 0.1 + t * q);
          tirador(a + m.w / 3, b - m.w / 3, 0.1 + t * q - 0.045, 0.1 + t * q - 0.033);
        }
      } else (hoja(a, b, 0.1, y, tipo === 'lavadora' ? LOZA : mu), tirador(b - 0.042, b - 0.03, 0.55, 0.78));
      if (tipo === 'fregadero') {
        const s = (a + b) / 2,
          k = Math.min(0.235, m.w / 2 - 0.02);
        g.caja(s - k, s + k, E, E + 0.003, 0.12, 0.5, INOX, 0.001);
        g.caja(s - k + 0.03, s + k - 0.03, E + 0.003, E + 0.0035, 0.15, 0.47, mat('#55585a', K.metal, 0.4), 0);
        g.barra([s, E, 0.08], [s, E + 0.3, 0.08], 0.012, c.tirador === null ? INOX : ti, 10);
        g.barra([s, E + 0.298, 0.075], [s, E + 0.298, 0.28], 0.011, c.tirador === null ? INOX : ti, 10);
      }
    }
    for (const [a, b] of tramos(c, m => !m.alta))
      g.caja(
        a - (a === c.a ? 0.015 : 0),
        b + (b === c.b && !c.rincon ? 0.015 : 0),
        E - 0.038,
        E,
        0,
        F + 0.02,
        en,
        0.002,
      );
  });
  altos.con(c.w.M, () => {
    for (const { x0: a, x1: b, tipo, alto } of c.modulos) {
      if (alto === 'campana') {
        const x = (a + b) / 2;
        altos.caja(a, b, A0 + 0.18, A0 + 0.225, 0, 0.48, INOX, 0.002);
        altos.caja(x - 0.13, x + 0.13, A0 + 0.225, A1, 0, 0.26, INOX, 0.002);
      } else if (alto) {
        const y = A0 + (alto === 'micro' ? 0.39 : 0);
        altos.caja(a, b, A0, A1, 0, c.fondoAltos - 0.021, mu, 0);
        hoja(a, b, y + (tipo === 'horno' ? 0.1 : 0), A1, mu, c.fondoAltos, altos);
        if (alto === 'micro') {
          hoja(a + 0.018, b - 0.018, A0, y, INOX, c.fondoAltos, altos);
          altos.caja(a + 0.08, b - 0.2, A0 + 0.08, y - 0.08, c.fondoAltos, c.fondoAltos + 0.004, NEGRO, 0);
        }
      }
    }
  });
}
function sanitario(g, s) {
  // de frente mira hacia +z
  if (s.tipo === 'ducha') {
    const x = s.w / 2,
      z = s.d / 2;
    g.caja(-x, x, 0, 0.05, -z, z, LOZA, 0.02, 2);
    g.caja(x, x + 0.015, 0.05, 1.95, -z, z, { c: [0.55, 0.62, 0.62], k: K.laca, g: 1 }, 0);
  }
  if (s.tipo === 'banera') {
    const x = s.w / 2,
      z = s.d / 2;
    g.caja(-x, x, 0, 0.56, -z, z, LOZA, 0.05, 3);
    g.caja(-x + 0.08, x - 0.08, 0.5605, 0.561, -z + 0.08, z - 0.08, mat('#cfd2d1', K.laca, 0.4), 0);
  }
  if (s.tipo === 'vater') {
    g.caja(-0.19, 0.19, 0.36, 0.8, -0.3, -0.14, LOZA, 0.02, 2);
    g.torno(
      0,
      0.08,
      [
        [0, 0],
        [0.13, 0],
        [0.12, 0.2],
        [0.18, 0.38],
        [0.18, 0.42],
        [0, 0.42],
      ],
      LOZA,
      28,
      1,
      1.35,
    );
  }
  if (s.tipo === 'lavabo') {
    const x = s.w / 2,
      z = s.d / 2;
    g.caja(-x + 0.02, x - 0.02, 0.45, 0.82, -z, z - 0.02, mat(s.color || '#b88d5c', K.madera, 0.1), 0.004);
    g.caja(-x, x, 0.82, 0.9, -z, z, LOZA, 0.015, 2);
    g.caja(-x + 0.14, x - 0.14, 0.9, 0.903, -z + 0.1, z - 0.08, mat('#c9cbca', K.laca, 0.5), 0.001);
  }
  if (s.tipo === 'caja')
    g.caja(-s.w / 2, s.w / 2, 0, s.h, -s.d / 2, s.d / 2, mat(s.color || '#e6e3dc', K.laca, 0.2), 0.004);
}
