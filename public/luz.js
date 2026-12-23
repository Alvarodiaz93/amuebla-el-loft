// Cómo se reparte la luz por el piso: lo que entra por las ventanas, el sol, las lámparas y todo lo que rebota.
// Las paredes, el suelo y el techo se dividen en parches de unos 60 cm. Primero se calcula cuánto se ven unos a otros
// (una sola vez) y después, para cada situación de luz, cuánto le llega a cada uno contando los rebotes.
// Aquí no se dibuja nada: motor.js recoge los resultados.

const azarDe = s => () => {
  let t = (s += 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
export { azarDe };
export const lum = c => c[0] * 0.3 + c[1] * 0.55 + c[2] * 0.15;
export const CIELO = [0.93, 0.97, 1.0]; // la luz de día sin hora, la que se ve si no se simula nada
const REBOTES = 4;

// parte de lo que emite un parche de área A que llega a otro punto. El cielo ilumina más desde arriba
export function fluz(p, n, q, m, A, ven) {
  const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]],
    r2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2] + 1e-5,
    r = Math.sqrt(r2),
    cr = (d[0] * n[0] + d[1] * n[1] + d[2] * n[2]) / r,
    ce = -(d[0] * m[0] + d[1] * m[1] + d[2] * m[2]) / r;
  if (cr <= 0 || ce <= 0) return 0;
  return ((A * cr * ce) / (Math.PI * r2 + A)) * (ven ? desdeArriba(d[1] / r) : 1);
}
const desdeArriba = y => {
  const t = Math.max(0, Math.min(1, (y + 0.25) / 0.7));
  return 0.55 + 0.65 * t * t * (3 - 2 * t);
};

// Una lámpara emite como «todo» (en todas direcciones), «cara» (hacia un lado) o «haz» (un cono, con «cos» de su borde).
// Intensidad en candelas por lumen
export const INTENSIDAD = {
  todo: () => 1 / (4 * Math.PI),
  cara: () => 1 / Math.PI,
  haz: f => 1 / (2 * Math.PI * (1 - (f.cos * 0.6 + 0.4))),
};
export function reparto(f, ce) {
  if (f.tipo === 'todo') return 1;
  if (f.tipo === 'cara') return Math.max(0, ce);
  const t = Math.max(0, Math.min(1, (ce - f.cos) / ((1 - f.cos) * 0.35)));
  return t * t * (3 - 2 * t);
}
// luz directa de una lámpara en un punto, en lux por lumen. «a» suaviza muy cerca de ella
export function deFoco(f, p, n, a = 0) {
  const d = [f.p[0] - p[0], f.p[1] - p[1], f.p[2] - p[2]],
    r2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2],
    r = Math.sqrt(r2) + 1e-6,
    cr = (d[0] * n[0] + d[1] * n[1] + d[2] * n[2]) / r;
  if (cr <= 0) return 0;
  const ce = -(d[0] * f.n[0] + d[1] * f.n[1] + d[2] * f.n[2]) / r;
  return (INTENSIDAD[f.tipo](f) * reparto(f, ce) * cr) / (r2 + (f.r || 0.03) ** 2 + a);
}

export class Luz {
  constructor(sup, ventanas, caja, n, ve = () => true) {
    Object.assign(this, { sup, caja, n, ve, ven: ventanas }); // ventana: esquina p, direcciones u y v, normal n, ancho w y alto h
    const N = sup.length;
    this.dir = ventanas.map(v =>
      Float32Array.from(sup, s => {
        let e = 0;
        for (let i = 0; i < 3; i++)
          for (let j = 0; j < 3; j++) {
            const q = this.en(v, (i + 0.5) / 3, (j + 0.5) / 3),
              f = fluz(s.p, s.n, q, v.n, (v.w * v.h) / 9, 1);
            if (f && ve(s.p, q)) e += f;
          }
        return e;
      }),
    );
    // de cada parche, los que ve y cuánto
    this.F = sup.map((s, i) => {
      const j = [],
        f = [];
      for (let k = 0; k < N; k++) {
        if (k === i) continue;
        const g = fluz(s.p, s.n, sup[k].p, sup[k].n, sup[k].a);
        if (g && ve(s.p, sup[k].p)) {
          j.push(k);
          f.push(g);
        }
      }
      return [Uint16Array.from(j), Float32Array.from(f)];
    });
    this.neutra = this.resolver(ventanas.map(() => CIELO));
    this.usa(this.neutra);
  }
  // el mismo piso con algo alto por medio. «deja» dice qué parte de la luz pasa entre dos puntos, de 0 a 1
  con(deja) {
    const o = Object.create(this),
      ve = (o.ve = (p, q) => (this.ve(p, q) ? deja(p, q) : 0)),
      { sup } = this;
    o.dir = this.dir.map((d, w) => {
      const v = this.ven[w],
        c = [0.2, 0.5, 0.8].flatMap(a => [0.25, 0.75].map(b => this.en(v, a, b)));
      return d.map((e, i) => e && (e * c.reduce((s, q) => s + ve(sup[i].p, q), 0)) / c.length);
    });
    o.F = this.F.map(([J, f], i) => [J, f.map((g, k) => g * ve(sup[i].p, sup[J[k]].p))]);
    return o;
  }
  // punto de una ventana, con a y b de 0 a 1
  en(v, a, b) {
    return [0, 1, 2].map(k => v.p[k] + v.u[k] * a * v.w + v.v[k] * b * v.h);
  }

  // Reparto completo de una situación: lo que emite cada ventana y la luz directa extra que recibe cada parche
  resolver(ven, extra = null) {
    const { sup, F, dir } = this,
      N = sup.length,
      Ed = new Float32Array(N * 3),
      E = new Float32Array(N * 3);
    ven.forEach((c, w) => {
      for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) Ed[i * 3 + k] += dir[w][i] * c[k];
    });
    if (extra) for (let i = 0; i < N * 3; i++) Ed[i] += extra[i];
    let B = Float32Array.from(Ed, (e, i) => e * sup[(i / 3) | 0].c[i % 3]);
    for (let it = 0; it < REBOTES; it++) {
      E.set(Ed);
      for (let i = 0; i < N; i++) {
        const [J, f] = F[i];
        let a = 0,
          b = 0,
          c = 0;
        for (let k = 0; k < J.length; k++) {
          const j = J[k] * 3,
            g = f[k];
          a += g * B[j];
          b += g * B[j + 1];
          c += g * B[j + 2];
        }
        E[i * 3] += a;
        E[i * 3 + 1] += b;
        E[i * 3 + 2] += c;
      }
      B = Float32Array.from(E, (e, i) => e * sup[(i / 3) | 0].c[i % 3]);
    }
    return { ven, B, E };
  }
  // a partir de aquí, las luces y las medias salen de este reparto
  usa(r) {
    const { sup } = this,
      de = i => [r.B[i * 3], r.B[i * 3 + 1], r.B[i * 3 + 2]];
    this.r = r;
    this.pot = sup.map((s, i) => lum(de(i)) * s.a);
    this.total = this.pot.reduce((a, b) => a + b, 0);
    let a = 0;
    this.acu = this.pot.map(p => (a += p));
    this.potV = r.ven.map((c, j) => lum(c) * this.ven[j].w * this.ven[j].h);
    this.totalV = this.potV.reduce((a, b) => a + b, 0);
    // luz media que devuelve cada lado, para los reflejos
    const cara = t => {
      const m = [0, 0, 0];
      let n = 0;
      sup.forEach((s, i) => {
        if (!t(s.n)) return;
        n++;
        for (let k = 0; k < 3; k++) m[k] += r.B[i * 3 + k];
      });
      return m.map(v => v / Math.max(1, n));
    };
    this.caras = [0, 1, 2].flatMap(e => [cara(n => n[e] > 0.5), cara(n => n[e] < -0.5)]);
    this.fuera = [0, 1, 2].map(k => r.ven.reduce((s, c) => s + c[k], 0) / Math.max(1, r.ven.length));
  }
  de(i) {
    return [this.r.B[i * 3], this.r.B[i * 3 + 1], this.r.B[i * 3 + 2]];
  }
  // luz que recibe el piso, como la nota el ojo: media de los logaritmos, para que una mancha de sol no lo decida todo
  media(r = this.r) {
    let s = 0,
      a = 0;
    this.sup.forEach((q, i) => {
      if (q.tipo === 'techo') return;
      s += q.a * Math.log(r.E[i * 3] * 0.3 + r.E[i * 3 + 1] * 0.55 + r.E[i * 3 + 2] * 0.15 + 1e-5);
      a += q.a;
    });
    return Math.exp(s / a);
  }

  // y de qué color la nota: media de cada canal, con luminancia 1
  tono(r = this.r) {
    const m = [0, 0, 0];
    this.sup.forEach((q, i) => {
      if (q.tipo !== 'techo') for (let k = 0; k < 3; k++) m[k] += q.a * Math.log(r.E[i * 3 + k] + 1e-5);
    });
    const a = this.sup.reduce((t, q) => t + (q.tipo === 'techo' ? 0 : q.a), 0),
      c = m.map(v => Math.exp(v / a));
    return c.map(v => v / lum(c));
  }

  // ---------- luz directa del sol y de las lámparas sobre los parches ----------
  // qué parte del sol llega a un punto a través de alguna ventana. hondo: grosor del muro
  veSol(p, dir, tapa, hondo = 0.16) {
    for (const v of this.ven) {
      const c = dir[0] * v.n[0] + dir[1] * v.n[1] + dir[2] * v.n[2];
      if (c > -0.02 || tapa([-v.n[0], -v.n[2]])) continue;
      const pasa = h => {
        const t = ((v.p[0] - p[0]) * v.n[0] + (v.p[1] - p[1]) * v.n[1] + (v.p[2] - p[2]) * v.n[2] - h) / c;
        if (t <= 0) return null;
        const q = [0, 1, 2].map(k => p[k] + dir[k] * t),
          a = (q[0] - v.p[0]) * v.u[0] + (q[1] - v.p[1]) * v.u[1] + (q[2] - v.p[2]) * v.u[2],
          b = (q[0] - v.p[0]) * v.v[0] + (q[1] - v.p[1]) * v.v[1] + (q[2] - v.p[2]) * v.v[2];
        return a > 0.04 && a < v.w - 0.04 && b > 0.04 && b < v.h - 0.04 ? q : null;
      };
      const q = pasa(0);
      if (q && pasa(hondo)) return +this.ve(p, q);
    }
    return 0;
  }
  // suma a «E» (lux por parche y color) lo que da el sol
  masSol(E, dir, rgb, tapa) {
    this.sup.forEach((s, i) => {
      const c = s.n[0] * dir[0] + s.n[1] * dir[1] + s.n[2] * dir[2];
      if (c <= 0) return;
      let n = 0;
      for (const a of [-0.36, -0.12, 0.12, 0.36])
        for (const b of [-0.36, -0.12, 0.12, 0.36])
          n += this.veSol(
            s.p.map((v, k) => v + s.u[k] * a * s.du + s.v[k] * b * s.dv + s.n[k] * 0.01),
            dir,
            tapa,
          );
      for (let k = 0; k < 3; k++) E[i * 3 + k] += (rgb[k] * c * n) / 16;
    });
    return E;
  }
  // y lo que dan las lámparas. Cada foco: p, n, tipo, lm, rgb. En un cuarto cerrado toda su luz acaba en algún sitio
  masFocos(E, focos) {
    for (const f of focos) {
      const e = this.sup.map(s => deFoco(f, s.p, s.n, s.a / Math.PI / 2) * this.ve(s.p, f.p)),
        llega = e.reduce((t, v, i) => t + v * this.sup[i].a, 0),
        k = f.lm * Math.max(0.6, Math.min(1.8, 1 / (llega || 1)));
      for (let i = 0; i < e.length; i++) for (let c = 0; c < 3; c++) E[i * 3 + c] += e[i] * k * f.rgb[c];
    }
    return E;
  }

  // ---------- luz en cualquier punto ----------
  // lux que recibe un punto por rebote y por las ventanas, sin contar el sol ni las lámparas directas
  difusa(p, n, r = this.r) {
    const e = [0, 0, 0];
    this.sup.forEach((s, i) => {
      const f = fluz(p, n, s.p, s.n, s.a);
      if (f && this.ve(p, s.p)) for (let k = 0; k < 3; k++) e[k] += f * r.B[i * 3 + k];
    });
    this.ven.forEach((v, w) => {
      for (let i = 0; i < 4; i++)
        for (let j = 0; j < 4; j++) {
          const q = this.en(v, (i + 0.5) / 4, (j + 0.5) / 4),
            f = fluz(p, n, q, v.n, (v.w * v.h) / 16, 1);
          if (f && this.ve(p, q)) for (let k = 0; k < 3; k++) e[k] += f * r.ven[w][k];
        }
    });
    return e;
  }

  // rejilla de puntos con la luz que llega en las seis direcciones de los ejes. Lo que depende solo de la forma del piso
  // se guarda la primera vez; cambiar de hora es multiplicar por lo que emite ahora cada parche
  _rejilla(dentro, niveles) {
    const [W, H, D] = this.caja,
      nx = Math.max(3, Math.round(W / 0.45)),
      nz = Math.max(3, Math.round(D / 0.45)),
      hecho = new Uint8Array(nx * nz),
      focos = this.sup.map(s => ({ p: s.p, n: s.n, a: s.a })),
      col = [];
    for (const w of this.ven)
      for (let i = 0; i < 4; i++)
        for (let j = 0; j < 4; j++)
          focos.push({ p: this.en(w, (i + 0.5) / 4, (j + 0.5) / 4), n: w.n, a: (w.w * w.h) / 16, cielo: true });
    for (let k = 0; k < nz; k++)
      for (let i = 0; i < nx; i++) {
        const x = ((i + 0.5) / nx) * W,
          z = ((k + 0.5) / nz) * D;
        if (!dentro(x, z)) continue;
        hecho[k * nx + i] = 1;
        const quien = [],
          m = [];
        focos.forEach((f, q) => {
          if (!this.ve([x, 1, z], f.p)) return;
          quien.push(q);
          for (let j = 0; j < niveles; j++) {
            const d = [f.p[0] - x, f.p[1] - ((j + 0.5) / niveles) * H, f.p[2] - z],
              r2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2] + 1e-5,
              r = Math.sqrt(r2),
              ce = -(d[0] * f.n[0] + d[1] * f.n[1] + d[2] * f.n[2]) / r;
            let g = ce <= 0 ? 0 : (f.a * ce) / (Math.PI * r2 + f.a) / r;
            if (f.cielo) g *= desdeArriba(d[1] / r);
            m.push(g * d[0], g * d[1], g * d[2]); // el signo dice de qué lado viene
          }
        });
        col.push([k * nx + i, Uint16Array.from(quien), Float32Array.from(m)]);
      }
    // los puntos de fuera copian a sus vecinos, para que no se cuele oscuridad por las paredes
    const copia = [];
    for (let vuelta = 0; vuelta < nx + nz && hecho.includes(0); vuelta++) {
      const nuevos = [];
      for (let k = 0; k < nz; k++)
        for (let i = 0; i < nx; i++) {
          if (hecho[k * nx + i]) continue;
          const l = [];
          for (let a = -1; a < 2; a++)
            for (let b = -1; b < 2; b++) {
              const x = i + a,
                z = k + b;
              if (x >= 0 && z >= 0 && x < nx && z < nz && hecho[z * nx + x]) l.push(z * nx + x);
            }
          if (l.length) nuevos.push([k * nx + i, l]);
        }
      for (const n of nuevos) hecho[n[0]] = 1;
      copia.push(...nuevos);
    }
    this.rej = { nx, nz, niveles, col, copia };
  }
  // devuelve { nx, nz, n, v }: v lleva RGBA por punto, primero los niveles y dentro de cada uno la planta
  volumen(dentro, niveles, r = this.r) {
    if (!this.rej) this._rejilla(dentro, niveles);
    const { nx, nz, col, copia } = this.rej,
      N = this.sup.length,
      capa = nx * nz,
      v = new Float32Array(capa * niveles * 6 * 4),
      c = new Float32Array((N + this.ven.length * 16) * 3);
    c.set(r.B);
    r.ven.forEach((q, w) => {
      for (let i = 0; i < 16; i++) c.set(q, (N + w * 16 + i) * 3);
    });
    for (const [punto, quien, m] of col) {
      let t = 0;
      for (let s = 0; s < quien.length; s++) {
        const q = quien[s] * 3,
          R = c[q],
          G = c[q + 1],
          B = c[q + 2];
        for (let j = 0; j < niveles; j++)
          for (let e = 0; e < 3; e++) {
            const g = m[t++];
            if (!g) continue;
            const a = g > 0 ? g : -g,
              o = (((g > 0 ? e * 2 : e * 2 + 1) * niveles + j) * capa + punto) * 4;
            v[o] += a * R;
            v[o + 1] += a * G;
            v[o + 2] += a * B;
          }
      }
    }
    for (const [punto, l] of copia)
      for (let q = 0; q < niveles * 6; q++)
        for (let e = 0; e < 3; e++) {
          let s = 0;
          for (const p of l) s += v[(q * capa + p) * 4 + e];
          v[(q * capa + punto) * 4 + e] = s / l.length;
        }
    return { nx, nz, n: niveles * 6, v };
  }

  // un lote de luces pequeñas repartidas entre las ventanas y lo que rebota, cada una según lo que emite
  lote(k) {
    const R = azarDe(k * 7919 + 17),
      P = [],
      N = [],
      C = [],
      parte = Math.min(0.375, (1.2 * this.totalV) / (this.totalV + this.total + 1e-9)),
      nv = this.totalV > 0 ? Math.round(this.n * parte) : 0,
      ns = this.n - nv;
    for (let i = 0; i < nv; i++) {
      let a = ((i + (k ? R() : 0.5)) / nv) * this.totalV,
        j = 0;
      while (j < this.ven.length - 1 && a > this.potV[j]) a -= this.potV[j++];
      const v = this.ven[j],
        q = this.en(v, Math.min(1, a / this.potV[j]), (i * 0.618 + (k ? R() : 0.5)) % 1);
      P.push(...q.map((x, e) => x + v.n[e] * 0.01), this.totalV / nv / lum(this.r.ven[j]));
      N.push(...v.n, 1);
      C.push(...this.r.ven[j]);
    }
    for (let i = 0; i < ns; i++) {
      const u = ((i + (k ? R() : 0.5)) / ns) * this.total;
      let j = this.acu.findIndex(a => a >= u);
      if (j < 0) j = this.sup.length - 1;
      const s = this.sup[j],
        a = (R() - 0.5) * s.du,
        b = (R() - 0.5) * s.dv,
        B = this.de(j);
      P.push(...[0, 1, 2].map(q => s.p[q] + s.u[q] * a + s.v[q] * b + s.n[q] * 0.01), this.total / ns / (lum(B) || 1));
      N.push(...s.n, 0);
      C.push(...B);
    }
    return { P, N, C };
  }
}
