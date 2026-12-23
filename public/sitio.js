// Dónde puede estar un mueble. El límite son las paredes, los techos bajos y lo que está fijo (cocina, columnas):
// nada se sale ni lo atraviesa. Para cada elemento fijo se calcula la zona en la que no puede caer el centro del
// mueble, que es ese elemento engordado con la forma del mueble. El sitio válido más cercano a un punto es el propio
// punto o está en el borde de esas zonas.
import { LOFT } from './piso.js';
import { TIPOS, partes } from './muebles.js';

// ---------- del sistema del mueble al del piso y al revés ----------
const rad = g => (-g * Math.PI) / 180;
export const aMundo = (it, x, z) => {
  const t = rad(it.giro),
    c = Math.cos(t),
    s = Math.sin(t);
  return [it.x + x * c + z * s, it.z - x * s + z * c];
};
export const aLocal = (it, X, Z) => {
  const t = rad(it.giro),
    c = Math.cos(t),
    s = Math.sin(t),
    a = X - it.x,
    b = Z - it.z;
  return [a * c - b * s, a * s + b * c];
};
// las cuatro esquinas de una pieza. Una silla puede estar girada respecto a su mesa («g», en grados)
export const poli = (it, r) => {
  const cx = (r.x0 + r.x1) / 2,
    cz = (r.z0 + r.z1) / 2;
  return [
    [r.x0, r.z0],
    [r.x1, r.z0],
    [r.x1, r.z1],
    [r.x0, r.z1],
  ].map(([x, z]) => aMundo(it, ...(r.g ? aMundo({ x: cx, z: cz, giro: r.g }, x - cx, z - cz) : [x, z])));
};
// caja que envuelve un mueble ya girado (sin contar sillas)
export function envuelve(it, conSillas) {
  let a = [9e9, 9e9, -9e9, -9e9];
  for (const r of partes(it.tipo, it.p))
    if (conSillas || !r.silla)
      for (const [x, z] of poli(it, r))
        a = [Math.min(a[0], x), Math.min(a[1], z), Math.max(a[2], x), Math.max(a[3], z)];
  return a;
}

// ---------- límites ----------
const EPS = 0.0015; // lo que se pierde al redondear a milímetros no cuenta
const area = P =>
  P.reduce((s, [x, z], i) => {
    const [a, b] = P[(i + 1) % P.length];
    return s + x * b - a * z;
  }, 0);
// polígono recorrido siempre en el mismo sentido y empezando por el mismo extremo
function ordenado(P) {
  const Q = area(P) < 0 ? [...P].reverse() : P;
  let k = 0;
  Q.forEach(([x, z], i) => {
    if (z < Q[k][1] - 1e-9 || (Math.abs(z - Q[k][1]) < 1e-9 && x < Q[k][0])) k = i;
  });
  return [...Q.slice(k), ...Q.slice(0, k)];
}
// suma de Minkowski de dos polígonos convexos
function suma(A, B) {
  const P = ordenado(A),
    Q = ordenado(B),
    n = P.length,
    m = Q.length,
    r = [];
  let i = 0,
    j = 0;
  while (i < n || j < m) {
    const a = P[i % n],
      b = Q[j % m],
      a2 = P[(i + 1) % n],
      b2 = Q[(j + 1) % m],
      c = (a2[0] - a[0]) * (b2[1] - b[1]) - (a2[1] - a[1]) * (b2[0] - b[0]),
      va = i < n && (j >= m || c >= -1e-12),
      vb = j < m && (i >= n || c <= 1e-12);
    r.push([a[0] + b[0], a[1] + b[1]]);
    if (va) i++;
    if (vb) j++;
  }
  return r;
}
// un veto guarda sus lados como rectas: [nx, nz, c], positivo hacia dentro
function veto(p) {
  const l = [];
  p.forEach(([ax, az], i) => {
    const [bx, bz] = p[(i + 1) % p.length],
      L = Math.hypot(bx - ax, bz - az);
    if (L < 1e-6) return;
    const nx = -(bz - az) / L,
      nz = (bx - ax) / L;
    l.push([nx, nz, nx * ax + nz * az, ax, az, bx, bz]);
  });
  return l;
}
const dentro = (l, x, z) => {
  for (const q of l) if (q[0] * x + q[1] * z - q[2] <= EPS) return false;
  return true;
};
const guardados = new Map();
function vetos(it) {
  const clave = it.tipo + '|' + it.giro + '|' + JSON.stringify(it.p);
  let v = guardados.get(clave);
  if (v) return v;
  const def = TIPOS[it.tipo],
    o = { ...it, x: 0, z: 0 },
    // lo que llega al techo o cuelga de él se adapta a vigas y techos bajos
    delTecho = def.muro || def.cuelga === 'techo' || it.tipo === 'cortina',
    l = [];
  let a = [9e9, 9e9, -9e9, -9e9];
  for (const r of partes(it.tipo, it.p)) {
    const q = poli(o, r),
      menos = q.map(([x, z]) => [-x, -z]);
    for (const [x, z] of q) a = [Math.min(a[0], x), Math.min(a[1], z), Math.max(a[2], x), Math.max(a[3], z)];
    for (const f of LOFT.fijos)
      if (!f.leve && !(delTecho && f.y0 > 1.9) && Math.min(r.y1, f.y1) - Math.max(r.y0, f.y0) > 0.01)
        l.push(veto(suma(f.p, menos)));
  }
  v = { l, caja: [-a[0], -a[1], LOFT.W - a[2], LOFT.D - a[3]] };
  if (guardados.size > 60) guardados.clear();
  guardados.set(clave, v);
  return v;
}
const vale = (v, x, z) =>
  x >= v.caja[0] - EPS &&
  z >= v.caja[1] - EPS &&
  x <= v.caja[2] + EPS &&
  z <= v.caja[3] + EPS &&
  !v.l.some(l => dentro(l, x, z));
const MM = [0, 1, -1, 2, -2]
  .flatMap(i => [0, 1, -1, 2, -2].map(j => [i, j]))
  .sort((a, b) => a[0] ** 2 + a[1] ** 2 - b[0] ** 2 - b[1] ** 2);
export const cabe = (it, x = it.x, z = it.z) => vale(vetos(it), x, z);

// el sitio válido más cercano a (x, z) con el giro que tiene, o null si no cabe en ninguna parte
export function acerca(it, x, z) {
  const v = vetos(it),
    // a milímetros enteros; si al redondear se mete en un veto, el milímetro de al lado
    red = q => {
      if (!q) return null;
      const [a, b] = q.map(k => Math.round(k * 1000)),
        d = MM.find(([i, j]) => vale(v, (a + i) / 1000, (b + j) / 1000)) || MM[0];
      return [(a + d[0]) / 1000, (b + d[1]) / 1000];
    };
  if (vale(v, x, z)) return red([x, z]);
  const [x0, z0, x1, z1] = v.caja;
  if (x0 > x1 + EPS || z0 > z1 + EPS) return null;
  let d2 = 1e18,
    mejor = null;
  const prueba = (a, b) => {
    const d = (a - x) ** 2 + (b - z) ** 2;
    if (d < d2 - 1e-12 && vale(v, a, b)) {
      d2 = d;
      mejor = [a, b];
    }
  };
  // cada lado, con su punto más cercano
  const lados = [
    [x0, z0, x1, z0],
    [x1, z0, x1, z1],
    [x1, z1, x0, z1],
    [x0, z1, x0, z0],
    ...v.l.flatMap(l => l.map(q => q.slice(3))),
  ].map(([ax, az, bx, bz]) => {
    const ux = bx - ax,
      uz = bz - az,
      L = ux * ux + uz * uz,
      t = L ? Math.max(0, Math.min(1, ((x - ax) * ux + (z - az) * uz) / L)) : 0,
      px = ax + ux * t,
      pz = az + uz * t;
    return { ax, az, ux, uz, px, pz, d: (px - x) ** 2 + (pz - z) ** 2 };
  });
  lados.sort((a, b) => a.d - b.d);
  for (const l of lados) {
    if (l.d >= d2) break;
    prueba(l.px, l.pz);
  }
  // y las esquinas que forman dos lados
  const C = lados.filter(l => l.d < d2).slice(0, 260);
  for (let i = 0; i < C.length; i++)
    for (let j = i + 1; j < C.length; j++) {
      const a = C[i],
        b = C[j],
        den = a.ux * b.uz - a.uz * b.ux;
      if (b.d >= d2) break;
      if (Math.abs(den) < 1e-12) continue;
      const t = ((b.ax - a.ax) * b.uz - (b.az - a.az) * b.ux) / den,
        s = ((b.ax - a.ax) * a.uz - (b.az - a.az) * a.ux) / den;
      if (t > -1e-9 && t < 1 + 1e-9 && s > -1e-9 && s < 1 + 1e-9) prueba(a.ax + a.ux * t, a.az + a.uz * t);
    }
  return red(mejor);
}
// en una pared, lo que se cuelga de ella: el tramo libre más cercano a (x, z), sin tapar puertas ni ventanas
function aPared(it, x, z) {
  const { w, d, h, y } = it.p,
    cand = [];
  for (const p of LOFT.paredes) {
    const L = Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]),
      u = [(p.b[0] - p.a[0]) / L, (p.b[1] - p.a[1]) / L],
      t0 = (x - p.a[0]) * u[0] + (z - p.a[1]) * u[1],
      s = (x - p.a[0]) * p.n[0] + (z - p.a[1]) * p.n[1],
      m = w / 2 + 0.01;
    if (s < -0.6 || L < 2 * m) continue;
    let libres = [[0, L]];
    for (const [a, b, y0, y1] of p.huecos)
      if (y0 < y + h && y1 > y) libres = libres.flatMap(([c, e]) => [[c, Math.min(e, a)], [Math.max(c, b), e]]); // prettier-ignore
    for (const [a, b] of libres) {
      if (b - a < 2 * m) continue;
      const t = Math.max(a + m, Math.min(b - m, t0));
      cand.push([Math.hypot(t - t0, s), t, a + m, b - m, p, u]);
    }
  }
  cand.sort((a, b) => a[0] - b[0]);
  for (const [, t, a, b, p, u] of cand) {
    const en = t => ({
      giro: p.giro,
      x: +(p.a[0] + u[0] * t + (p.n[0] * d) / 2).toFixed(3),
      z: +(p.a[1] + u[1] * t + (p.n[1] * d) / 2).toFixed(3),
    });
    // si ahí estorba algo fijo (un mueble alto de cocina), el hueco de al lado
    for (let k = 0; k < 40; k++)
      for (const q of k ? [t + k * 0.05, t - k * 0.05] : [t]) {
        if (q < a || q > b) continue;
        const e = en(q);
        if (cabe({ ...it, ...e })) return e;
      }
  }
  return null;
}
// el sitio válido más cercano, según de qué vaya sujeto. Lo que cuelga del techo sube o baja con el que tenga encima
export function coloca(it, x = it.x, z = it.z) {
  const { cuelga } = TIPOS[it.tipo];
  if (cuelga === 'pared') return aPared(it, x, z);
  const q = acerca(it, x, z);
  if (!q) return null;
  const e = { x: q[0], z: q[1] };
  if (cuelga === 'techo') e.p = { ...it.p, y: Math.max(0, +(techoSobre({ ...it, ...e }) - it.p.h).toFixed(3)) };
  return e;
}
// altura del techo sobre la planta de un mueble: la del techo más bajo que tenga encima
export function techoSobre(it) {
  const a = envuelve({ ...it, p: { ...it.p, y: 0 } }),
    m = 0.01;
  let h = LOFT.H;
  for (const f of LOFT.fijos)
    if (f.y0 > 1.9 && f.x0 < a[2] - m && f.x1 > a[0] + m && f.z0 < a[3] - m && f.z1 > a[1] + m) h = Math.min(h, f.y0);
  return h;
}
