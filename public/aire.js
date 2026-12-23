// Cómo corre el aire por el piso al ventilar. Se resuelve el movimiento del aire en una rejilla de unos 20 cm:
// lo empujan el viento, la diferencia de temperatura con la calle y los extractores, y lo frenan paredes y muebles.
// Es una estimación: sirve para comparar unas distribuciones con otras, no para dimensionar una instalación.
// No depende de la pantalla: lo usan aire-hilo.js y las pruebas.
import { LOFT, PAREDES, dentroDe } from './piso.js';
import { PLANO } from './piso/plano.js';
import { filtros } from './filtros.js';

const LADO = 0.17,
  CAPAS = 9,
  RENDIJA = 0.004, // lo que se cuela por una ventana o una puerta cerradas
  G = 9.81 / 295;
const { W, H, D } = LOFT;

// ---------- lo que se puede abrir o encender ----------
// Cada hueco con su nombre; los que dan a la calle llevan «calle»
const mayus = s => s[0].toUpperCase() + s.slice(1);
const sinLa = s => mayus(s.replace(/^(la|el) /, ''));
const nVent = LOFT.ventanas.length;
export const HUECOS = PAREDES.flatMap(w =>
  w.huecos
    .filter(h => !h.interior)
    .map(h => ({
      w,
      h,
      calle: w.cuarto === undefined,
      ventana: h.tipo === 'ventana',
      corredera: h.abre === 'corredera',
    })),
).map((q, i, l) => ({
  ...q,
  id: 'h' + i,
  nombre: q.ventana ? sinLa(q.h.nombre || 'Ventana') + (nVent > 1 && !q.h.nombre ? ' ' + (l.filter((o, k) => o.ventana && k <= i).length) : '') : sinLa(q.h.nombre), // prettier-ignore
}));
// extractores: los que diga el plano y las campanas de la cocina. Caudal en m³/h
const campanas = PLANO.fijos
  .filter(f => f.tipo === 'cocina')
  .flatMap(c => {
    let x = c.a;
    return c.modulos.flatMap(m => {
      const w = PAREDES[c.en],
        t = x + m.w / 2;
      x += m.w;
      return m.alto === 'campana'
        ? [{ nombre: 'Campana', caudal: 350, y: 1.5, x: w.a[0] + w.u[0] * t + w.n[0] * 0.3, z: w.a[1] + w.u[1] * t + w.n[1] * 0.3 }] // prettier-ignore
        : [];
    });
  });
export const EXTRACTORES = [...(PLANO.extractores || []), ...campanas].map((e, i) => ({ ...e, id: 'e' + i }));
// de partida, las ventanas abiertas y las puertas como estén en el plano: las correderas del baño, abiertas
export const abiertoAlEmpezar = () => HUECOS.filter(h => h.ventana || (!h.calle && h.corredera)).map(h => h.id);

// ---------- rejilla ----------
const cruce = (ax, az, bx, bz, w) => {
  // dónde corta el segmento a la línea de una pared: distancia a lo largo de ella, o null
  const da = (ax - w.a[0]) * w.n[0] + (az - w.a[1]) * w.n[1],
    db = (bx - w.a[0]) * w.n[0] + (bz - w.a[1]) * w.n[1];
  if (da > 0 === db > 0) return null;
  const f = da / (da - db),
    t = (ax + (bx - ax) * f - w.a[0]) * w.u[0] + (az + (bz - az) * f - w.a[1]) * w.u[1];
  return t > -1e-6 && t < w.L + 1e-6 ? t : null;
};
// lo que pierde el aire al pasar por un hueco que deja libre la parte f (Idelchik), respecto a su velocidad en el hueco
const perdida = f => (f > 0.98 ? 0 : (0.707 * (1 - f) ** 0.375 + 1 - f) ** 2);

export function rejilla(muebles, abierto) {
  const nx = Math.round(W / LADO),
    nz = Math.round(D / LADO),
    ny = CAPAS,
    dx = W / nx,
    dy = H / ny,
    dz = D / nz,
    N = nx * ny * nz,
    c = (i, j, k) => i + nx * (k + nz * j),
    dentro = new Uint8Array(N),
    si = new Set(abierto);
  for (let k = 0; k < nz; k++)
    for (let i = 0; i < nx; i++)
      if (dentroDe(LOFT.contorno, (i + 0.5) * dx, (k + 0.5) * dz)) for (let j = 0; j < ny; j++) dentro[c(i, j, k)] = 1;
  // caras: parte abierta, pérdida y, si da a la calle, por qué hueco. ax[i, j, k] separa las celdas i-1 e i
  const cara = n => ({ a: new Float32Array(n), z: new Float32Array(n), h: new Int8Array(n).fill(-1) }),
    X = cara((nx + 1) * nz * ny),
    Y = cara(nx * nz * (ny + 1)),
    Z = cara(nx * (nz + 1) * ny),
    fx = (i, j, k) => i + (nx + 1) * (k + nz * j),
    fy = (i, j, k) => i + nx * (k + nz * j),
    fz = (i, j, k) => i + nx * (k + (nz + 1) * j);
  // lo que estorba: lo fijo que no son paredes ni cuartos, y los muebles con lo que dejan pasar
  const cajas = [
    ...LOFT.fijos.filter(f => f.nombre !== 'la pared' && !f.cuarto && !f.leve).map(f => ({ p: f.p, y0: f.y0, y1: f.y1, aire: 0 })),
    ...filtros(muebles),
  ].map(f => ({ ...f, x0: Math.min(...f.p.map(q => q[0])), x1: Math.max(...f.p.map(q => q[0])), z0: Math.min(...f.p.map(q => q[1])), z1: Math.max(...f.p.map(q => q[1])) })); // prettier-ignore
  const toca = (f, ax, az, bx, bz) => {
    // ¿pasa el segmento por el polígono convexo de la caja?
    let t0 = 0,
      t1 = 1;
    for (let i = 0; i < f.p.length; i++) {
      const [x0, z0] = f.p[i],
        [x1, z1] = f.p[(i + 1) % f.p.length],
        ex = x1 - x0,
        ez = z1 - z0,
        a = ex * (az - z0) - ez * (ax - x0),
        b = ex * (bz - z0) - ez * (bx - x0);
      if (a < 0 && b < 0) return false;
      if (a < 0) t0 = Math.max(t0, a / (a - b));
      else if (b < 0) t1 = Math.min(t1, a / (a - b));
      if (t0 > t1) return false;
    }
    return true;
  };
  const S = 3; // muestras por lado de cada cara
  // horizontal: de una celda a la de al lado
  const lateral = (F, id, A, B, ax, az, bx, bz, ux, uz, j) => {
    if (!A && !B) return;
    let pasa = 0,
      hueco = -1,
      total = 0;
    for (let q = 0; q < S; q++) {
      const s = (q + 0.5) / S - 0.5,
        px = ux * s,
        pz = uz * s;
      // paredes que cruza
      const cr = [];
      for (const w of PAREDES) {
        const t = cruce(ax + px, az + pz, bx + px, bz + pz, w);
        if (t !== null) cr.push([w, t]);
      }
      const cj = cajas.filter(f => Math.max(ax, bx) + Math.abs(px) >= f.x0 && Math.min(ax, bx) - Math.abs(px) <= f.x1 && Math.max(az, bz) + Math.abs(pz) >= f.z0 && Math.min(az, bz) - Math.abs(pz) <= f.z1 && toca(f, ax + px, az + pz, bx + px, bz + pz)); // prettier-ignore
      for (let r = 0; r < S; r++) {
        const y = (j + (r + 0.5) / S) * dy;
        let f = 1,
          calle = A !== B && !cr.length ? 0 : 1; // sin pared por medio no se sale
        total++;
        for (const [w, t] of cr) {
          const h = HUECOS.findIndex(o => o.w === w && t > o.h.a && t < o.h.b && y > (o.h.y0 || 0) && y < (o.h.y1 ?? o.h.alto)); // prettier-ignore
          if (h < 0) {
            // las puertas entre dos cuartos cerrados se dan por abiertas
            if (!w.huecos.some(o => o.interior && t > o.a && t < o.b && y < o.alto)) f = 0;
          } else {
            f *= si.has(HUECOS[h].id) ? 0.9 : RENDIJA;
            if (HUECOS[h].calle) hueco = h;
          }
        }
        for (const b of cj) if (y > b.y0 && y < b.y1) f *= b.aire;
        pasa += f * calle;
      }
    }
    const f = pasa / total;
    if (A !== B && hueco < 0) return; // pared exterior
    F.a[id] = f;
    F.z[id] = perdida(f) + (A !== B ? 1.5 : 0);
    if (A !== B) F.h[id] = hueco;
  };
  const en = (i, j, k) => (i < 0 || k < 0 || i >= nx || k >= nz ? 0 : dentro[c(i, j, k)]);
  for (let j = 0; j < ny; j++) {
    for (let k = 0; k < nz; k++)
      for (let i = 0; i <= nx; i++)
        lateral(X, fx(i, j, k), en(i - 1, j, k), en(i, j, k), (i - 0.5) * dx, (k + 0.5) * dz, (i + 0.5) * dx, (k + 0.5) * dz, 0, dz, j); // prettier-ignore
    for (let k = 0; k <= nz; k++)
      for (let i = 0; i < nx; i++)
        lateral(Z, fz(i, j, k), en(i, j, k - 1), en(i, j, k), (i + 0.5) * dx, (k - 0.5) * dz, (i + 0.5) * dx, (k + 0.5) * dz, dx, 0, j); // prettier-ignore
  }
  // vertical: lo que tapan los muebles vistos desde arriba, entre el centro de una capa y el de la siguiente
  for (let k = 0; k < nz; k++)
    for (let i = 0; i < nx; i++) {
      if (!en(i, 0, k)) continue;
      const x = (i + 0.5) * dx,
        z = (k + 0.5) * dz,
        cj = cajas.filter(f => x + dx / 2 > f.x0 && x - dx / 2 < f.x1 && z + dz / 2 > f.z0 && z - dz / 2 < f.z1);
      for (let j = 1; j < ny; j++) {
        let s = 0;
        const y0 = (j - 0.5) * dy,
          y1 = (j + 0.5) * dy;
        for (let q = 0; q < 9; q++) {
          const px = x + (((q % 3) - 1) / 3) * dx,
            pz = z + ((((q / 3) | 0) - 1) / 3) * dz;
          let f = 1;
          for (const b of cj) if (b.y0 < y1 && b.y1 > y0 && dentroDe(b.p, px, pz)) f *= b.aire;
          s += f / 9;
        }
        Y.a[fy(i, j, k)] = s;
        Y.z[fy(i, j, k)] = perdida(s);
      }
    }
  return { nx, ny, nz, dx, dy, dz, N, dentro, X, Y, Z, c, fx, fy, fz };
}

// ---------- movimiento ----------
// Presión que hace el viento en cada hueco, como parte de la que haría de frente. Llega de lado a la fachada principal:
// así dos huecos de la misma fachada también notan diferencia
const principal = [...HUECOS].filter(h => h.calle).sort((a, b) => ancho(b) - ancho(a))[0];
function ancho(h) {
  return (h.ventana ? 100 : 0) + (h.h.b - h.h.a);
}
const VIENTO = principal ? [-0.7 * -principal.w.n[0] + 0.7 * principal.w.u[0], -0.7 * -principal.w.n[1] + 0.7 * principal.w.u[1]] : [1, 0]; // prettier-ignore
function empuje(h) {
  const n = [-h.w.n[0], -h.w.n[1]],
    c = -(VIENTO[0] * n[0] + VIENTO[1] * n[1]),
    t = (h.h.a + h.h.b) / 2,
    s = (h.w.a[0] + h.w.u[0] * t) * VIENTO[0] + (h.w.a[1] + h.w.u[1] * t) * VIENTO[1];
  return (c > 0 ? 0.6 * c : -0.3) - 0.05 * s;
}

export class Aire {
  // viento en m/s junto a la fachada; frio: grados que hace menos en la calle; extractores: ids encendidos
  constructor(muebles, { abierto, extractores = [], viento = 0, frio = 5 }) {
    const g = (this.g = rejilla(muebles, abierto)),
      { N, nx, ny, nz, dx, dy, dz, X, Y, Z } = g;
    this.frio = frio;
    this.viento = viento;
    this.u = new Float32Array(X.a.length);
    this.v = new Float32Array(Y.a.length);
    this.w = new Float32Array(Z.a.length);
    this.u2 = new Float32Array(X.a.length);
    this.v2 = new Float32Array(Y.a.length);
    this.w2 = new Float32Array(Z.a.length);
    this.t = new Float32Array(N).fill(frio); // grados por encima de la calle
    this.t2 = new Float32Array(N);
    this.p = new Float32Array(N);
    this.presion = HUECOS.map(h => (h.calle ? empuje(h) * 0.5 * viento * viento : 0));
    this.saca = new Float32Array(N); // caudal que se lleva cada celda, en m³/s
    for (const e of EXTRACTORES)
      if (extractores.includes(e.id)) {
        const i = Math.min(nx - 1, (e.x / dx) | 0),
          j = Math.min(ny - 1, (e.y / dy) | 0),
          k = Math.min(nz - 1, (e.z / dz) | 0);
        this.saca[g.c(i, j, k)] += e.caudal / 3600;
      }
    // coeficientes de la presión: cuánto deja pasar cada cara, dividido por la distancia
    const ax = X.a.map(a => a / (dx * dx)),
      ay = Y.a.map(a => a / (dy * dy)),
      az = Z.a.map(a => a / (dz * dz));
    Object.assign(this, { ax, ay, az });
    const diag = (this.diag = new Float32Array(N));
    for (let j = 0; j < ny; j++)
      for (let k = 0; k < nz; k++)
        for (let i = 0; i < nx; i++) {
          const q = g.c(i, j, k);
          if (g.dentro[q])
            diag[q] = ax[g.fx(i, j, k)] + ax[g.fx(i + 1, j, k)] + ay[g.fy(i, j, k)] + ay[g.fy(i, j + 1, k)] + az[g.fz(i, j, k)] + az[g.fz(i, j, k + 1)]; // prettier-ignore
        }
    this._conectado();
    // celdas pegadas a paredes, suelo o techo: dan calor al aire
    this.calor = new Float32Array(N);
    for (let j = 0; j < ny; j++)
      for (let k = 0; k < nz; k++)
        for (let i = 0; i < nx; i++) {
          const q = g.c(i, j, k);
          if (!this.vive[q]) continue;
          let s = 0;
          s += (1 - X.a[g.fx(i, j, k)] + 1 - X.a[g.fx(i + 1, j, k)]) / dx;
          s += (1 - Y.a[g.fy(i, j, k)] + 1 - Y.a[g.fy(i, j + 1, k)]) / dy;
          s += (1 - Z.a[g.fz(i, j, k)] + 1 - Z.a[g.fz(i, j, k + 1)]) / dz;
          this.calor[q] = (s * 6) / 1200; // 6 W/m²K entre 1200 J/m³K
        }
    this._mic();
    this._rachas();
  }
  // solo cuenta el aire que tiene salida a la calle por algún sitio; lo encerrado dentro de un armario, no
  _conectado() {
    const { g, ax, ay, az } = this,
      { N, nx, ny, nz } = g,
      v = (this.vive = new Uint8Array(N)),
      cola = [];
    const mete = q => {
      if (!v[q]) {
        v[q] = 1;
        cola.push(q);
      }
    };
    for (let j = 0; j < ny; j++)
      for (let k = 0; k < nz; k++)
        for (let i = 0; i < nx; i++) {
          const q = g.c(i, j, k);
          if (!g.dentro[q]) continue;
          if (g.X.h[g.fx(i, j, k)] >= 0 || g.X.h[g.fx(i + 1, j, k)] >= 0 || g.Z.h[g.fz(i, j, k)] >= 0 || g.Z.h[g.fz(i, j, k + 1)] >= 0) mete(q); // prettier-ignore
        }
    while (cola.length) {
      const q = cola.pop(),
        i = q % nx,
        k = ((q / nx) | 0) % nz,
        j = (q / (nx * nz)) | 0;
      if (i && ax[g.fx(i, j, k)] > 0 && g.dentro[q - 1]) mete(q - 1);
      if (i < nx - 1 && ax[g.fx(i + 1, j, k)] > 0 && g.dentro[q + 1]) mete(q + 1);
      if (k && az[g.fz(i, j, k)] > 0 && g.dentro[q - nx]) mete(q - nx);
      if (k < nz - 1 && az[g.fz(i, j, k + 1)] > 0 && g.dentro[q + nx]) mete(q + nx);
      if (j && ay[g.fy(i, j, k)] > 0) mete(q - nx * nz);
      if (j < ny - 1 && ay[g.fy(i, j + 1, k)] > 0) mete(q + nx * nz);
    }
    this.lista = Int32Array.from({ length: N }, (_, q) => q).filter(q => v[q]);
    // vecinos y sus coeficientes por celda viva, para no recalcular índices en cada vuelta
    const L = this.lista.length,
      pos = (this.pos = new Int32Array(N).fill(-1));
    this.lista.forEach((q, s) => (pos[q] = s));
    this.vec = new Int32Array(L * 6).fill(-1);
    this.co = new Float32Array(L * 6);
    this.carasDe = new Int32Array(L * 6);
    this.lista.forEach((q, s) => {
      const i = q % nx,
        k = ((q / nx) | 0) % nz,
        j = (q / (nx * nz)) | 0,
        f = [g.fx(i, j, k), g.fx(i + 1, j, k), g.fz(i, j, k), g.fz(i, j, k + 1), g.fy(i, j, k), g.fy(i, j + 1, k)],
        a = [ax[f[0]], ax[f[1]], az[f[2]], az[f[3]], ay[f[4]], ay[f[5]]],
        n = [i ? q - 1 : -1, i < nx - 1 ? q + 1 : -1, k ? q - nx : -1, k < nz - 1 ? q + nx : -1, j ? q - nx * nz : -1, j < ny - 1 ? q + nx * nz : -1]; // prettier-ignore
      for (let e = 0; e < 6; e++) {
        this.carasDe[s * 6 + e] = f[e];
        this.co[s * 6 + e] = a[e];
        if (n[e] >= 0 && v[n[e]]) this.vec[s * 6 + e] = pos[n[e]];
      }
    });
    // cuánto se comunica todo el aire con la calle
    this.salida = 0;
    for (let i = 0; i < L * 6; i++) if (this.vec[i] < 0) this.salida += this.co[i];
    this.b = new Float32Array(L);
    this.x = new Float32Array(L);
    this.r = new Float32Array(L);
    this.d = new Float32Array(L);
    this.q = new Float32Array(L);
    this.z = new Float32Array(L);
  }
  // El viento no llega constante: sus rachas revuelven el aire cerca de cada hueco abierto, y se nota menos cuanto más
  // adentro. Si fuera hace más fresco no se cuenta: el aire frío entra por abajo, el caliente sale por arriba y eso manda
  _rachas() {
    const { g, vec, carasDe, viento, frio } = this,
      L = this.lista.length,
      lejos = new Float32Array(L).fill(1e9),
      cola = [],
      u = 0.1 * viento,
      fuerza = frio ? 0 : 0.6 * u;
    this.revuelve = new Float32Array(L);
    if (!fuerza) return;
    for (let s = 0; s < L; s++)
      for (let e = 0; e < 4; e++) {
        const F = e < 2 ? g.X : g.Z,
          f = carasDe[s * 6 + e];
        if (F.h[f] < 0 || F.a[f] < 0.1 || !lejos[s]) continue;
        lejos[s] = 0;
        cola.push(s);
      }
    for (let i = 0; i < cola.length; i++) {
      const s = cola[i];
      for (let e = 0; e < 6; e++) {
        const n = vec[s * 6 + e];
        if (n < 0 || lejos[n] < 1e8 || this.co[s * 6 + e] <= 0) continue;
        lejos[n] = lejos[s] + (e < 2 ? g.dx : e < 4 ? g.dz : g.dy);
        cola.push(n);
      }
    }
    for (let s = 0; s < L; s++) this.revuelve[s] = fuerza * Math.exp(-lejos[s] / 1.6);
  }
  // precondicionador: Cholesky incompleto modificado
  _mic() {
    const { lista, vec, co, diag } = this,
      L = lista.length,
      e = (this.pre = new Float32Array(L));
    for (let s = 0; s < L; s++) {
      let d = diag[lista[s]];
      const d0 = d;
      for (const l of [0, 2, 4]) {
        const n = vec[s * 6 + l];
        if (n < 0) continue;
        const a = co[s * 6 + l],
          pn = e[n];
        let otros = 0;
        for (const m of [1, 3, 5]) if (m !== l + 1 && vec[n * 6 + m] >= 0) otros += co[n * 6 + m];
        d -= a * a * pn * pn + 0.97 * a * otros * pn * pn;
      }
      if (d < 0.25 * d0) d = d0;
      e[s] = 1 / Math.sqrt(d);
    }
  }
  _precond(r, z) {
    const { vec, co, pre, q } = this,
      L = r.length;
    for (let s = 0; s < L; s++) {
      let t = r[s];
      const o = s * 6;
      let n = vec[o];
      if (n >= 0) t += co[o] * pre[n] * q[n];
      n = vec[o + 2];
      if (n >= 0) t += co[o + 2] * pre[n] * q[n];
      n = vec[o + 4];
      if (n >= 0) t += co[o + 4] * pre[n] * q[n];
      q[s] = t * pre[s];
    }
    for (let s = L - 1; s >= 0; s--) {
      let t = q[s];
      const o = s * 6;
      let n = vec[o + 1];
      if (n >= 0) t += co[o + 1] * pre[s] * z[n];
      n = vec[o + 3];
      if (n >= 0) t += co[o + 3] * pre[s] * z[n];
      n = vec[o + 5];
      if (n >= 0) t += co[o + 5] * pre[s] * z[n];
      z[s] = t * pre[s];
    }
  }
  // resuelve la presión que hace que en cada celda entre lo mismo que sale
  _presion(dt, vueltas = 60, tol = 2e-3) {
    const { g, lista, vec, co, carasDe, diag, b, x, r, d, z, u, v, w } = this,
      { X, Y, Z, dx, dy, dz } = g,
      L = lista.length,
      V = dx * dy * dz;
    let bb = 0;
    for (let s = 0; s < L; s++) {
      const o = s * 6,
        q = lista[s],
        f0 = carasDe[o],
        f1 = carasDe[o + 1],
        f2 = carasDe[o + 2],
        f3 = carasDe[o + 3],
        f4 = carasDe[o + 4],
        f5 = carasDe[o + 5];
      let t = (X.a[f0] * u[f0] - X.a[f1] * u[f1]) / dx + (Z.a[f2] * w[f2] - Z.a[f3] * w[f3]) / dz + (Y.a[f4] * v[f4] - Y.a[f5] * v[f5]) / dy; // prettier-ignore
      t -= this.saca[q] / V;
      t /= dt;
      // la calle, a presión conocida
      if (X.h[f0] >= 0) t += co[o] * this.presion[X.h[f0]];
      if (X.h[f1] >= 0) t += co[o + 1] * this.presion[X.h[f1]];
      if (Z.h[f2] >= 0) t += co[o + 2] * this.presion[Z.h[f2]];
      if (Z.h[f3] >= 0) t += co[o + 3] * this.presion[Z.h[f3]];
      b[s] = t;
      bb += t * t;
    }
    const mult = (a, s) => {
      const o = s * 6;
      let t = diag[lista[s]] * a[s];
      for (let e = 0; e < 6; e++) {
        const n = vec[o + e];
        if (n >= 0) t -= co[o + e] * a[n];
      }
      return t;
    };
    let rr = 0;
    for (let s = 0; s < L; s++) {
      r[s] = b[s] - mult(x, s);
      rr += r[s] * r[s];
    }
    const meta = tol * tol * Math.max(bb, 1e-12);
    this._precond(r, z);
    let rz = 0;
    for (let s = 0; s < L; s++) {
      d[s] = z[s];
      rz += r[s] * z[s];
    }
    let it = 0;
    const Ad = (this.Ad ||= new Float32Array(L));
    for (; it < vueltas && rr > meta; it++) {
      let dd = 0;
      for (let s = 0; s < L; s++) dd += d[s] * (Ad[s] = mult(d, s));
      const a = rz / dd;
      rr = 0;
      for (let s = 0; s < L; s++) {
        x[s] += a * d[s];
        r[s] -= a * Ad[s];
        rr += r[s] * r[s];
      }
      this._precond(r, z);
      let n = 0;
      for (let s = 0; s < L; s++) n += r[s] * z[s];
      const be = n / rz;
      rz = n;
      for (let s = 0; s < L; s++) d[s] = z[s] + be * d[s];
    }
    this.its = it;
    // lo que falte por cuadrar en el total, repartido por igual: así entra justo lo que sale, aunque casi todo esté cerrado
    let falta = 0;
    for (let s = 0; s < L; s++) falta += r[s];
    const sube = this.salida ? falta / this.salida : 0,
      { p } = this;
    for (let s = 0; s < L; s++) p[lista[s]] = x[s] += sube;
  }

  // caras por las que pasa aire: índice, celda de cada lado (-1 si es la calle) y hueco
  _caras() {
    const { g, vive } = this,
      { nx, ny, nz } = g,
      haz = (F, id, m) => {
        const l = [];
        for (let j = 0; j < ny + (m === 'y'); j++)
          for (let k = 0; k < nz + (m === 'z'); k++)
            for (let i = 0; i < nx + (m === 'x'); i++) {
              const f = id(i, j, k);
              if (!(F.a[f] > 0)) continue;
              const A = m === 'x' ? (i ? g.c(i - 1, j, k) : -1) : m === 'z' ? (k ? g.c(i, j, k - 1) : -1) : j ? g.c(i, j - 1, k) : -1, // prettier-ignore
                B = (m === 'x' ? i < nx : m === 'z' ? k < nz : j < ny) ? g.c(i, j, k) : -1,
                a = A >= 0 && vive[A] ? A : -1,
                b = B >= 0 && vive[B] ? B : -1;
              if (F.h[f] >= 0 ? a < 0 && b < 0 : a < 0 || b < 0) continue;
              l.push(f, a, b, i, j, k);
            }
        return Int32Array.from(l);
      };
    this.cx = haz(g.X, g.fx, 'x');
    this.cy = haz(g.Y, g.fy, 'y');
    this.cz = haz(g.Z, g.fz, 'z');
  }
  // un paso de dt segundos
  paso(dt) {
    if (!this.cx) this._caras();
    const { g, u, v, w, u2, v2, w2, t, p, presion } = this,
      { nx, ny, nz, dx, dy, dz, X, Y, Z } = g,
      nX = nx + 1,
      nZ = nz + 1;
    // valor de una componente en cualquier punto. En unidades de rejilla y con su propio origen
    const lee = (F, mx, my, mz, x, y, z) => {
      x = x < 0 ? 0 : x > mx - 1.001 ? mx - 1.001 : x;
      y = y < 0 ? 0 : y > my - 1.001 ? my - 1.001 : y;
      z = z < 0 ? 0 : z > mz - 1.001 ? mz - 1.001 : z;
      const i = x | 0,
        j = y | 0,
        k = z | 0,
        a = x - i,
        b = y - j,
        c = z - k,
        q = i + mx * (k + mz * j),
        r = q + mx,
        s = q + mx * mz,
        o = s + mx;
      return (
        (1 - b) * ((1 - c) * ((1 - a) * F[q] + a * F[q + 1]) + c * ((1 - a) * F[r] + a * F[r + 1])) +
        b * ((1 - c) * ((1 - a) * F[s] + a * F[s + 1]) + c * ((1 - a) * F[o] + a * F[o + 1]))
      );
    };
    const frena = (q, z, d) => (z ? q / (1 + (dt * z * Math.abs(q)) / (2 * d)) : q);
    const { cx, cy, cz } = this;
    // lo que arrastra al aire de al lado es el caudal: por una rendija sale muy deprisa, pero muy poco
    const cu = (this.cu ||= new Float32Array(u.length)),
      cv = (this.cv ||= new Float32Array(v.length)),
      cw = (this.cw ||= new Float32Array(w.length));
    for (let i = 0; i < u.length; i++) cu[i] = u[i] * X.a[i];
    for (let i = 0; i < v.length; i++) cv[i] = v[i] * Y.a[i];
    for (let i = 0; i < w.length; i++) cw[i] = w[i] * Z.a[i];
    u2.fill(0);
    v2.fill(0);
    w2.fill(0);
    for (let n = 0; n < cx.length; n += 6) {
      const f = cx[n],
        i = cx[n + 3],
        j = cx[n + 4],
        k = cx[n + 5];
      let q = u[f];
      // el aire que entra de la calle viene quieto: lo acelera la presión. El resto trae la velocidad de donde venía
      if (X.a[f] > 0.1 && !(cx[n + 1] < 0 && q > 0) && !(cx[n + 2] < 0 && q < 0)) {
        const V = lee(cv, nx, ny + 1, nz, i - 0.5, j + 0.5, k),
          Q = lee(cw, nx, ny, nZ, i - 0.5, j, k + 0.5);
        q = lee(cu, nX, ny, nz, i - (dt * cu[f]) / dx, j - (dt * V) / dy, k - (dt * Q) / dz) / X.a[f];
      }
      u2[f] = frena(q, X.z[f], dx);
    }
    for (let n = 0; n < cz.length; n += 6) {
      const f = cz[n],
        i = cz[n + 3],
        j = cz[n + 4],
        k = cz[n + 5];
      let q = w[f];
      if (Z.a[f] > 0.1 && !(cz[n + 1] < 0 && q > 0) && !(cz[n + 2] < 0 && q < 0)) {
        const U = lee(cu, nX, ny, nz, i + 0.5, j, k - 0.5),
          V = lee(cv, nx, ny + 1, nz, i, j + 0.5, k - 0.5);
        q = lee(cw, nx, ny, nZ, i - (dt * U) / dx, j - (dt * V) / dy, k - (dt * cw[f]) / dz) / Z.a[f];
      }
      w2[f] = frena(q, Z.z[f], dz);
    }
    for (let n = 0; n < cy.length; n += 6) {
      const f = cy[n],
        i = cy[n + 3],
        j = cy[n + 4],
        k = cy[n + 5];
      let q = v[f];
      if (Y.a[f] > 0.1) {
        const U = lee(cu, nX, ny, nz, i + 0.5, j - 0.5, k),
          Q = lee(cw, nx, ny, nZ, i, j - 0.5, k + 0.5);
        q = lee(cv, nx, ny + 1, nz, i - (dt * U) / dx, j - (dt * cv[f]) / dy, k - (dt * Q) / dz) / Y.a[f];
      }
      // el aire caliente sube
      v2[f] = frena(q + (dt * G * (t[cy[n + 1]] + t[cy[n + 2]])) / 2, Y.z[f], dy);
    }
    [this.u, this.u2, this.v, this.v2, this.w, this.w2] = [u2, u, v2, v, w2, w];
    this._presion(dt);
    const aplica = (F, c, A, d) => {
      for (let n = 0; n < c.length; n += 6) {
        const f = c[n],
          a = c[n + 1],
          b = c[n + 2],
          o = F.h[f];
        A[f] += (dt / d) * ((a < 0 ? presion[o] : p[a]) - (b < 0 ? presion[o] : p[b]));
      }
    };
    aplica(X, cx, this.u, dx);
    aplica(Y, cy, this.v, dy);
    aplica(Z, cz, this.w, dz);
    this._templa(dt);
    this.s = (this.s || 0) + dt;
  }
  // caudales que entran en cada celda por sus seis caras, en renovaciones por segundo
  _entradas(u, v, w, D, rachas = 0) {
    const { g, lista, carasDe, vec, revuelve } = this,
      { X, Y, Z, dx, dy, dz } = g,
      e = (this.ent ||= new Float32Array(lista.length * 6));
    for (let s = 0; s < lista.length; s++) {
      const o = s * 6,
        c = carasDe,
        q = [
          X.a[c[o]] * u[c[o]] / dx, -X.a[c[o + 1]] * u[c[o + 1]] / dx,
          Z.a[c[o + 2]] * w[c[o + 2]] / dz, -Z.a[c[o + 3]] * w[c[o + 3]] / dz,
          Y.a[c[o + 4]] * v[c[o + 4]] / dy, -Y.a[c[o + 5]] * v[c[o + 5]] / dy,
        ]; // prettier-ignore
      for (let k = 0; k < 6; k++) {
        const a = this.co[o + k],
          calle = vec[o + k] < 0;
        // las rachas cambian aire en cada hueco a la calle aunque de media no entre ni salga (Warren)
        e[o + k] =
          Math.max(0, q[k]) +
          (!a
            ? 0
            : calle
              ? rachas * a * (k < 2 ? dx : k < 4 ? dz : dy)
              : (D + (rachas ? (revuelve[s] + revuelve[vec[o + k]]) / 2 : 0)) * a);
      }
    }
    return e;
  }
  // el aire se lleva y se trae calor, y las paredes lo devuelven
  _templa(dt) {
    const { lista, vec, t, calor, frio } = this,
      e = this._entradas(this.u, this.v, this.w, 0.003),
      y = (this.ty ||= new Float32Array(lista.length)),
      L = lista.length;
    for (let s = 0; s < L; s++) y[s] = t[lista[s]];
    const a = Float32Array.from(y);
    for (let vuelta = 0; vuelta < 3; vuelta++)
      for (let n = 0; n < L; n++) {
        const s = vuelta & 1 ? L - 1 - n : n,
          o = s * 6,
          h = calor[lista[s]];
        let num = a[s] + dt * h * frio,
          den = 1 + dt * h;
        for (let k = 0; k < 6; k++) {
          const f = dt * e[o + k];
          if (f <= 0) continue;
          den += f;
          const v = vec[o + k];
          if (v >= 0) num += f * y[v];
        }
        y[s] = num / den;
      }
    for (let s = 0; s < L; s++) t[lista[s]] = y[s];
  }
  // va guardando la media, que es con la que se cuenta cuánto tarda en renovarse
  promedia() {
    if (!this.mu) {
      [this.mu, this.mv, this.mw] = [this.u, this.v, this.w].map(a => new Float64Array(a.length));
      this.nm = 0;
    }
    this.nm++;
    for (const [m, a] of [[this.mu, this.u], [this.mv, this.v], [this.mw, this.w]]) for (let i = 0; i < a.length; i++) m[i] += a[i]; // prettier-ignore
  }
  medias() {
    const d = m => Float32Array.from(m, v => v / this.nm);
    return [d(this.mu), d(this.mv), d(this.mw)];
  }
  // celdas a las que se llega desde la calle por huecos abiertos de verdad. Si todo está cerrado, desde las rendijas de fuera
  _llega() {
    const { g, vec, carasDe } = this,
      L = this.lista.length,
      v = new Uint8Array(L),
      F = [g.X, g.X, g.Z, g.Z, g.Y, g.Y],
      cola = [];
    for (const minimo of [0.05, 0]) {
      for (let s = 0; s < L; s++)
        for (let k = 0; k < 4; k++) {
          const f = carasDe[s * 6 + k];
          if (F[k].h[f] >= 0 && F[k].a[f] > minimo && !v[s]) {
            v[s] = 1;
            cola.push(s);
          }
        }
      if (cola.length) break;
    }
    for (let i = 0; i < cola.length; i++)
      for (let k = 0; k < 6; k++) {
        const n = vec[cola[i] * 6 + k];
        if (n < 0 || v[n] || F[k].a[carasDe[cola[i] * 6 + k]] < 0.05) continue;
        v[n] = 1;
        cola.push(n);
      }
    return v;
  }
  // Minutos que tarda en cambiarse el 90 % del aire de cada celda. Se calcula la «edad» del aire, cuánto hace de media que
  // entró de la calle: en una habitación en la que se mezcla, el 90 % se cambia en 2,3 veces esa edad.
  // «mezcla»: lo que revuelve la turbulencia, en m²/s
  renueva([u, v, w], mezcla = 0.004, tope = 120) {
    const { lista, vec } = this,
      e = this._entradas(u, v, w, mezcla, 0.025 * this.viento),
      L = lista.length,
      di = new Float64Array(L),
      min = new Float32Array(this.g.N).fill(-1),
      nuevo = () => new Float64Array(L);
    // un cuarto con la puerta cerrada va aparte: por las rendijas no se renueva
    const llega = this._llega();
    for (let s = 0; s < L; s++)
      for (let k = 0; k < 6; k++) {
        const o = s * 6 + k,
          n = vec[o];
        if (!llega[s] || (n >= 0 && !llega[n])) e[o] = 0;
        di[s] += e[o];
      }
    for (let s = 0; s < L; s++) di[s] += llega[s] ? 1e-6 : 1; // para que lo que no se renueva no sea infinito
    const mult = (x, y) => {
      for (let s = 0; s < L; s++) {
        let t = di[s] * x[s];
        const o = s * 6;
        for (let k = 0; k < 6; k++) {
          const n = vec[o + k];
          if (n >= 0) t -= e[o + k] * x[n];
        }
        y[s] = t;
      }
    };
    // una pasada hacia delante y otra hacia atrás
    const pre = (r, y) => {
      for (let s = 0; s < L; s++) {
        let t = r[s];
        const o = s * 6;
        for (let k = 0; k < 6; k += 2) {
          const n = vec[o + k];
          if (n >= 0) t += e[o + k] * y[n];
        }
        y[s] = t / di[s];
      }
      for (let s = L - 1; s >= 0; s--) {
        let t = 0;
        const o = s * 6;
        for (let k = 1; k < 6; k += 2) {
          const n = vec[o + k];
          if (n >= 0) t += e[o + k] * y[n];
        }
        y[s] += t / di[s];
      }
    };
    const por = (a, b) => {
      let t = 0;
      for (let s = 0; s < L; s++) t += a[s] * b[s];
      return t;
    };
    // BiCGStab
    const x = nuevo(), r = Float64Array.from(llega), r0 = Float64Array.from(llega), p = nuevo(), q = nuevo(), y = nuevo(), z = nuevo(), t = nuevo(); // prettier-ignore
    let ro = 1,
      al = 1,
      om = 1;
    for (let it = 0; it < 400; it++) {
      const r1 = por(r0, r),
        be = (r1 / ro) * (al / om);
      if (!Number.isFinite(be) || Math.abs(r1) < 1e-30) break;
      ro = r1;
      for (let s = 0; s < L; s++) p[s] = r[s] + be * (p[s] - om * q[s]);
      pre(p, y);
      mult(y, q);
      al = ro / por(r0, q);
      for (let s = 0; s < L; s++) r[s] -= al * q[s];
      pre(r, z);
      mult(z, t);
      om = por(t, r) / por(t, t);
      for (let s = 0; s < L; s++) {
        x[s] += al * y[s] + om * z[s];
        r[s] -= om * t[s];
      }
      this.itr = it;
      if (por(r, r) < 1e-10 * L) break;
    }
    for (let s = 0; s < L; s++) min[lista[s]] = llega[s] ? Math.min(tope, Math.max(0.1, (2.303 * x[s]) / 60)) : tope;
    return min;
  }
  // para dibujarlo: la velocidad en el centro de cada celda y por qué lados está cerrada (un bit por lado: x, z e y)
  campo([u, v, w] = [this.u, this.v, this.w]) {
    const { g, lista, carasDe: c } = this,
      { nx, ny, nz, dx, dy, dz, X, Y, Z } = g,
      vel = new Float32Array(g.N * 3),
      muro = new Uint8Array(g.N).fill(63);
    for (let s = 0; s < lista.length; s++) {
      const o = s * 6,
        q = lista[s],
        a = [X.a[c[o]], X.a[c[o + 1]], Z.a[c[o + 2]], Z.a[c[o + 3]], Y.a[c[o + 4]], Y.a[c[o + 5]]];
      vel[q * 3] = (a[0] * u[c[o]] + a[1] * u[c[o + 1]]) / 2;
      vel[q * 3 + 1] = (a[4] * v[c[o + 4]] + a[5] * v[c[o + 5]]) / 2;
      vel[q * 3 + 2] = (a[2] * w[c[o + 2]] + a[3] * w[c[o + 3]]) / 2;
      muro[q] = a.reduce((m, f, i) => m | (f < 0.03 ? 1 << i : 0), 0);
    }
    return { nx, ny, nz, dx, dy, dz, vel, muro };
  }
  // caudal que entra de la calle, en m³/h
  caudal(u = this.u, w = this.w) {
    const { X, Z, dx, dy, dz } = this.g;
    let s = 0;
    for (const [F, c, A, S] of [
      [X, this.cx, u, dy * dz],
      [Z, this.cz, w, dy * dx],
    ])
      // prettier-ignore
      for (let n = 0; n < c.length; n += 6) {
        const f = c[n];
        if (c[n + 1] < 0) s += Math.max(0, A[f]) * F.a[f] * S;
        if (c[n + 2] < 0) s += Math.max(0, -A[f]) * F.a[f] * S;
      }
    return s * 3600;
  }
}

// ---------- de principio a fin ----------
const cuartos = (PLANO.cuartos || []).map(c => ({ nombre: sinLa(c.nombre), p: c.contorno }));
export const ZONAS_AIRE = [
  ...(PLANO.zonas || [{ nombre: 'El loft', x0: 0, x1: W, z0: 0, z1: D }]).map(({ nombre, x0, x1, z0, z1 }) => ({ nombre, p: [[x0, z0], [x1, z0], [x1, z1], [x0, z1]] })), // prettier-ignore
  ...cuartos.map(c => ({ ...c, cuarto: true })),
];
// media de los minutos en cada zona, de los pies a la cabeza
function porZonas(s, min) {
  const { g, vive } = s;
  return ZONAS_AIRE.map(({ nombre, p, cuarto }) => {
    let t = 0,
      n = 0;
    for (let k = 0; k < g.nz; k++)
      for (let i = 0; i < g.nx; i++) {
        const x = (i + 0.5) * g.dx,
          z = (k + 0.5) * g.dz;
        if (!dentroDe(p, x, z) || (!cuarto && cuartos.some(c => dentroDe(c.p, x, z)))) continue;
        for (let j = 0; (j + 0.5) * g.dy < 1.8; j++) {
          const q = g.c(i, j, k);
          if (!vive[q]) continue;
          t += min[q];
          n++;
        }
      }
    return { nombre, cuarto, min: n ? t / n : Infinity };
  });
}
// Simula por tramos: cada «yield» devuelve cómo va, para poder dibujarlo y seguir con otra cosa
export function* ventila(muebles, op) {
  const s = new Aire(muebles, op),
    dt = 0.22,
    ARRANCA = 50,
    MIDE = 70;
  let n = 0;
  while (n * dt < ARRANCA + MIDE) {
    s.paso(dt);
    if (++n * dt > ARRANCA) s.promedia();
    if (n % 6 === 0) yield { va: (n * dt) / (ARRANCA + MIDE), campo: () => s.campo() };
  }
  const m = s.medias(),
    min = s.renueva(m);
  yield { va: 1, fin: true, campo: () => s.campo(m), min, zonas: porZonas(s, min), caudal: s.caudal(m[0], m[2]) };
}
