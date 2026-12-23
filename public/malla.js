// Constructor de geometría: cajas redondeadas, cilindros, cojines, tubos…
// Todo se acumula en triángulos sueltos con color y tipo de material por vértice,
// así cada mueble es una sola malla y las sombras salen baratas.

export const ID = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
export const mul = (a, b) => {
  const o = new Array(12);
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 4; c++) {
      o[r * 4 + c] = a[r * 4] * b[c] + a[r * 4 + 1] * b[4 + c] + a[r * 4 + 2] * b[8 + c] + (c === 3 ? a[r * 4 + 3] : 0);
    }
  }
  return o;
};
export const T = (x, y, z) => [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z];
export const S = (x, y, z) => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0];
export const RY = a => {
  const c = Math.cos(a),
    s = Math.sin(a);
  return [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0];
};
export const RX = a => {
  const c = Math.cos(a),
    s = Math.sin(a);
  return [1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0];
};
export const RZ = a => {
  const c = Math.cos(a),
    s = Math.sin(a);
  return [c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0];
};

const lin1 = v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
export const lineal = hex => {
  const n = parseInt(hex.slice(1), 16);
  return [lin1((n >> 16) / 255), lin1(((n >> 8) & 255) / 255), lin1((n & 255) / 255)];
};

// tipos de material que entiende el shader
export const K = {
  laca: 0,
  madera: 1,
  tela: 2,
  metal: 3,
  espejo: 4,
  pantalla: 5,
  luz: 6,
  hoja: 7,
  pelo: 8,
  piedra: 9,
  parquet: 10,
  ladrillo: 11,
  pintura: 12,
  hormigon: 13,
  plano: 14,
  cortina: 15,
  visillo: 16,
  vidrio: 17,
  marmol: 18,
};

export class Malla {
  constructor(semilla = 1) {
    this.p = [];
    this.n = [];
    this.q = [];
    this.c = [];
    this.m = [];
    this.M = ID;
    this.pila = [];
    this.sem = (semilla * 0.6180339) % 1;
    this.rs = (semilla * 7919) >>> 0 || 1;
  }
  azar() {
    // mulberry32
    let t = (this.rs += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  entre(a, b) {
    return a + (b - a) * this.azar();
  }
  uno(l) {
    return l[(this.azar() * l.length) | 0];
  }
  con(M, f) {
    this.pila.push(this.M);
    this.M = mul(this.M, M);
    f();
    this.M = this.pila.pop();
  }
  parte() {
    this.sem = (this.sem + 0.6180339) % 1;
  }

  v(x, y, z, nx, ny, nz, mt) {
    const M = this.M;
    this.p.push(
      M[0] * x + M[1] * y + M[2] * z + M[3],
      M[4] * x + M[5] * y + M[6] * z + M[7],
      M[8] * x + M[9] * y + M[10] * z + M[11],
    );
    let a = M[0] * nx + M[1] * ny + M[2] * nz,
      b = M[4] * nx + M[5] * ny + M[6] * nz,
      c = M[8] * nx + M[9] * ny + M[10] * nz;
    const l = Math.hypot(a, b, c) || 1;
    this.n.push(a / l, b / l, c / l);
    this.q.push(x, y, z);
    this.c.push(mt.c[0], mt.c[1], mt.c[2]);
    this.m.push(mt.k, mt.g ?? 0.2, mt.a ?? 0, this.sem);
  }
  cuad(A, B, C, D, nA, nB, nC, nD, mt) {
    // A-B-C-D en sentido antihorario visto desde fuera
    this.v(...A, ...nA, mt);
    this.v(...B, ...nB, mt);
    this.v(...C, ...nC, mt);
    this.v(...A, ...nA, mt);
    this.v(...C, ...nC, mt);
    this.v(...D, ...nD, mt);
  }

  // caja con cantos redondeados: r radio, s segmentos (r = 0: caja simple)
  caja(x0, x1, y0, y1, z0, z1, mt, r = 0.003, s = 1) {
    this.parte();
    const c = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2],
      h = [Math.abs(x1 - x0) / 2, Math.abs(y1 - y0) / 2, Math.abs(z1 - z0) / 2];
    if (Math.min(...h) <= 0) return;
    r = Math.min(r, h[0], h[1], h[2]);
    const ej = h.map(H => {
      if (!r) return [-H, H];
      const l = [];
      for (let j = 0; j <= s; j++) l.push(-(H - r) - r * Math.tan(((Math.PI / 4) * (s - j)) / s));
      for (let j = 0; j <= s; j++) l.push(H - r + r * Math.tan(((Math.PI / 4) * j) / s));
      return l;
    });
    const pt = (a, b, d, ax, sg) => {
      const e = [];
      e[ax] = sg * h[ax];
      e[(ax + 1) % 3] = a;
      e[(ax + 2) % 3] = b;
      let n = [0, 0, 0];
      n[ax] = sg;
      if (r) {
        const i = e.map((v, k) => Math.max(-(h[k] - r), Math.min(h[k] - r, v)));
        const o = e.map((v, k) => v - i[k]);
        const l = Math.hypot(...o) || 1;
        n = o.map(v => v / l);
        for (let k = 0; k < 3; k++) e[k] = i[k] + n[k] * r;
      }
      return [[e[0] + c[0], e[1] + c[1], e[2] + c[2]], n];
    };
    for (let ax = 0; ax < 3; ax++)
      for (const sg of [-1, 1]) {
        const U = ej[(ax + 1) % 3],
          V = ej[(ax + 2) % 3];
        for (let i = 0; i < U.length - 1; i++)
          for (let j = 0; j < V.length - 1; j++) {
            if (U[i + 1] - U[i] < 1e-6 || V[j + 1] - V[j] < 1e-6) continue;
            const a = pt(U[i], V[j], 0, ax, sg),
              b = pt(U[i + 1], V[j], 0, ax, sg),
              k = pt(U[i + 1], V[j + 1], 0, ax, sg),
              d = pt(U[i], V[j + 1], 0, ax, sg);
            if (sg > 0) this.cuad(a[0], b[0], k[0], d[0], a[1], b[1], k[1], d[1], mt);
            else this.cuad(a[0], d[0], k[0], b[0], a[1], d[1], k[1], b[1], mt);
          }
      }
  }

  // sólido de revolución: perfil [[radio, altura], …] de abajo arriba; ex, ez lo aplastan (mesas ovaladas)
  torno(cx, cz, perfil, mt, seg = 24, ex = 1, ez = 1) {
    this.parte();
    const P = perfil,
      N = [];
    for (let i = 0; i < P.length - 1; i++) {
      const dr = P[i + 1][0] - P[i][0],
        dy = P[i + 1][1] - P[i][1],
        l = Math.hypot(dr, dy) || 1;
      N.push([dy / l, -dr / l]);
    }
    for (let k = 0; k < seg; k++) {
      const a = (k / seg) * 2 * Math.PI,
        b = ((k + 1) / seg) * 2 * Math.PI,
        ca = Math.cos(a),
        sa = Math.sin(a),
        cb = Math.cos(b),
        sb = Math.sin(b);
      for (let i = 0; i < P.length - 1; i++) {
        const [r0, y0] = P[i],
          [r1, y1] = P[i + 1],
          [nr, ny] = N[i];
        const A = [cx + r0 * ca * ex, y0, cz + r0 * sa * ez],
          B = [cx + r0 * cb * ex, y0, cz + r0 * sb * ez],
          C = [cx + r1 * cb * ex, y1, cz + r1 * sb * ez],
          D = [cx + r1 * ca * ex, y1, cz + r1 * sa * ez];
        const na = [(nr * ca) / ex, ny, (nr * sa) / ez],
          nb = [(nr * cb) / ex, ny, (nr * sb) / ez];
        if (r0 > 1e-6) {
          this.v(...A, ...na, mt);
          this.v(...C, ...nb, mt);
          this.v(...B, ...nb, mt);
        }
        if (r1 > 1e-6) {
          this.v(...A, ...na, mt);
          this.v(...D, ...na, mt);
          this.v(...C, ...nb, mt);
        }
      }
    }
  }
  cil(cx, y0, y1, cz, r0, mt, r1 = r0, seg = 16) {
    this.torno(
      cx,
      cz,
      [
        [0, y0],
        [r0, y0],
        [r1, y1],
        [0, y1],
      ],
      mt,
      seg,
    );
  }
  esfera(cx, cy, cz, rx, ry, rz, mt, seg = 14) {
    const p = [];
    for (let i = 0; i <= seg / 2; i++) {
      const a = -Math.PI / 2 + (Math.PI * i) / (seg / 2);
      p.push([Math.cos(a), Math.sin(a)]);
    }
    p[0][0] = p[p.length - 1][0] = 0;
    this.con(mul(T(cx, cy, cz), S(rx, ry, rz)), () => this.torno(0, 0, p, mt, seg));
  }

  // tubo que pasa por una lista de puntos; r puede variar de principio a fin
  tubo(pts, r, mt, seg = 10, rf = r) {
    this.parte();
    const an = [];
    let up = [0, 0, 1];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)],
        b = pts[Math.min(pts.length - 1, i + 1)];
      let d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const l = Math.hypot(...d) || 1;
      d = d.map(v => v / l);
      if (Math.abs(d[0] * up[0] + d[1] * up[1] + d[2] * up[2]) > 0.95)
        up = Math.abs(d[2]) > 0.9 ? [0, 1, 0] : [0, 0, 1];
      let u = [d[1] * up[2] - d[2] * up[1], d[2] * up[0] - d[0] * up[2], d[0] * up[1] - d[1] * up[0]];
      const lu = Math.hypot(...u) || 1;
      u = u.map(v => v / lu);
      const w = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
      up = w.map(v => -v);
      const R = r + ((rf - r) * i) / (pts.length - 1),
        an1 = [];
      for (let k = 0; k <= seg; k++) {
        const t = (k / seg) * 2 * Math.PI,
          c = Math.cos(t),
          s = Math.sin(t),
          n = [u[0] * c + w[0] * s, u[1] * c + w[1] * s, u[2] * c + w[2] * s];
        an1.push([[pts[i][0] + n[0] * R, pts[i][1] + n[1] * R, pts[i][2] + n[2] * R], n]);
      }
      an.push(an1);
    }
    for (let i = 0; i < an.length - 1; i++)
      for (let k = 0; k < seg; k++) {
        const a = an[i][k],
          b = an[i][k + 1],
          c = an[i + 1][k + 1],
          d = an[i + 1][k];
        this.cuad(a[0], b[0], c[0], d[0], a[1], b[1], c[1], d[1], mt);
      }
  }
  barra(a, b, r, mt, seg = 10, rf = r) {
    this.tubo([a, b], r, mt, seg, rf);
  }

  // cojín mullido centrado en el origen: ancho w (x), alto h (y), grosor t (z)
  cojin(w, h, t, mt, e = 0.35, n = 9) {
    this.parte();
    const f = (u, v) => {
      const a = Math.max(0, 1 - u ** 4),
        b = Math.max(0, 1 - v ** 4);
      return (a * b) ** e;
    };
    const P = (u, v, s) => {
      const k = 1 - 0.05 * (1 - Math.abs(u)) * Math.abs(v) ** 3,
        k2 = 1 - 0.05 * (1 - Math.abs(v)) * Math.abs(u) ** 3;
      return [((u * w) / 2) * k2, ((v * h) / 2) * k, (s * f(u, v) * t) / 2];
    };
    const N = (u, v, s) => {
      const d = 0.04,
        a = P(Math.min(1, u + d), v, s),
        b = P(Math.max(-1, u - d), v, s),
        c = P(u, Math.min(1, v + d), s),
        g = P(u, Math.max(-1, v - d), s);
      const A = [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
        B = [c[0] - g[0], c[1] - g[1], c[2] - g[2]];
      const x = [A[1] * B[2] - A[2] * B[1], A[2] * B[0] - A[0] * B[2], A[0] * B[1] - A[1] * B[0]];
      return x.map(q => q * s);
    };
    const g = i => Math.sin((Math.PI / 2) * (-1 + (2 * i) / n));
    for (const s of [1, -1])
      for (let i = 0; i < n; i++)
        for (let j = 0; j < n; j++) {
          const u0 = g(i),
            u1 = g(i + 1),
            v0 = g(j),
            v1 = g(j + 1);
          const A = [P(u0, v0, s), N(u0, v0, s)],
            B = [P(u1, v0, s), N(u1, v0, s)],
            C = [P(u1, v1, s), N(u1, v1, s)],
            D = [P(u0, v1, s), N(u0, v1, s)];
          if (s > 0) this.cuad(A[0], B[0], C[0], D[0], A[1], B[1], C[1], D[1], mt);
          else this.cuad(A[0], D[0], C[0], B[0], A[1], D[1], C[1], B[1], mt);
        }
  }

  // hoja de planta: base en el origen, crece hacia +y y se curva hacia +z
  hoja(l, w, curva, mt, corazon = 0) {
    this.parte();
    const n = 6,
      an = t =>
        (w / 2) *
        Math.sin(Math.PI * Math.min(1, t * (1 - corazon * 0.35) + corazon * 0.35) ** (corazon ? 1.2 : 0.8)) *
        (t > 0.999 ? 0 : 1);
    const eje = t => [0, (l * Math.sin(t * curva)) / curva, (l * (1 - Math.cos(t * curva))) / curva];
    for (let i = 0; i < n; i++)
      for (const s of [-1, 1]) {
        const t0 = i / n,
          t1 = (i + 1) / n,
          a = eje(t0),
          b = eje(t1),
          w0 = an(t0),
          w1 = an(t1),
          al = 0.18;
        const A = a,
          B = [s * w0, a[1], a[2] + al * w0],
          C = [s * w1, b[1], b[2] + al * w1],
          D = b;
        const nn = t => [-s * al, Math.sin(t * curva), -Math.cos(t * curva)].map(v => -v);
        if (s > 0) this.cuad(A, B, C, D, nn(t0), nn(t0), nn(t1), nn(t1), mt);
        else this.cuad(A, D, C, B, nn(t0), nn(t1), nn(t1), nn(t0), mt);
      }
  }

  datos() {
    return {
      position: new Float32Array(this.p),
      normal: new Float32Array(this.n),
      aLocal: new Float32Array(this.q),
      aColor: new Float32Array(this.c),
      aMat: new Float32Array(this.m),
    };
  }
}
