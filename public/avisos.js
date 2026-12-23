// Comprobaciones de espacio: choques, puertas y cajones que no abren, ventanas tapadas y pasos estrechos.
import { LOFT, corta } from './piso.js';
import { TIPOS, partes, usos } from './muebles.js';
import { aMundo, poli, envuelve, acerca, cabe, coloca } from './sitio.js';

// cuánto se solapan dos polígonos convexos (0 si no se tocan)
function solape(A, B) {
  let m = 9e9;
  for (const P of [A, B])
    for (let i = 0; i < P.length; i++) {
      const [x0, z0] = P[i],
        [x1, z1] = P[(i + 1) % P.length];
      let nx = z1 - z0,
        nz = x0 - x1;
      const l = Math.hypot(nx, nz);
      if (l < 1e-9) continue;
      nx /= l;
      nz /= l;
      let a0 = 9e9,
        a1 = -9e9,
        b0 = 9e9,
        b1 = -9e9;
      for (const [x, z] of A) {
        const d = x * nx + z * nz;
        a0 = Math.min(a0, d);
        a1 = Math.max(a1, d);
      }
      for (const [x, z] of B) {
        const d = x * nx + z * nz;
        b0 = Math.min(b0, d);
        b1 = Math.max(b1, d);
      }
      const s = Math.min(a1, b1) - Math.max(a0, b0);
      if (s <= 0) return 0;
      m = Math.min(m, s);
    }
  return m;
}
const TOL = 0.015;
const ART = {
  armario: 'el armario',
  cama: 'la cama',
  sofa: 'el sofá',
  mesa: 'la mesa',
  silla: 'la silla',
  escritorio: 'el escritorio',
  estanteria: 'la estantería',
  comoda: 'la cómoda',
  zapatero: 'el zapatero',
  tv: 'el mueble de la tele',
  mesita: 'la mesita',
  alfombra: 'la alfombra',
  lampara: 'la lámpara de pie',
  lamparaTecho: 'la lámpara de techo',
  aplique: 'la lámpara de pared',
  planta: 'la planta',
  biombo: 'el biombo',
  cortina: 'la cortina',
  celosia: 'la celosía',
  tabique: 'el tabique',
  cristalera: 'la cristalera',
};
export const nombreDe = it => ART[it.tipo] || (it.p.nombre || 'el mueble').toLowerCase();
const May = s => s[0].toUpperCase() + s.slice(1);

export function comprobar(items, solo) {
  const av = [],
    P = items.map(it => ({
      it,
      r: partes(it.tipo, it.p).map(r => ({ ...r, p: poli(it, r) })),
      plano: TIPOS[it.tipo].suelo,
    })),
    W = LOFT.W,
    D = LOFT.D;
  const add = (nivel, txt, ...ids) => {
    if (!av.some(a => a.txt === txt && a.ids[0] === ids[0])) av.push({ nivel, txt, ids });
  };
  const cruza = (a, b) => Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 0.01;

  // muebles entre sí
  for (let i = 0; i < P.length; i++)
    for (let j = i + 1; j < P.length; j++) {
      if (P[i].plano || P[j].plano || (solo && P[i].it.id !== solo && P[j].it.id !== solo)) continue;
      // dos tabiques se pueden encontrar en esquina o en T
      const tope = TIPOS[P[i].it.tipo].muro && TIPOS[P[j].it.tipo].muro ? 0.25 : TOL;
      let m = 0,
        silla = 0,
        blando = 0;
      for (const a of P[i].r)
        for (const b of P[j].r)
          if (cruza(a, b)) {
            const s = solape(a.p, b.p);
            if (s > tope) {
              if (a.blando || b.blando) blando = Math.max(blando, s);
              else if (a.silla || b.silla) silla = Math.max(silla, s);
              else m = Math.max(m, s);
            }
          }
      const A = nombreDe(P[i].it),
        B = nombreDe(P[j].it),
        y = /^h?i/.test(B) ? 'e' : 'y';
      if (m)
        add(
          2,
          A === B ? `Dos muebles iguales se pisan (${A.replace(/^(el|la) /, '')})` : `${May(A)} ${y} ${B} se pisan`,
          P[i].it.id,
          P[j].it.id,
        );
      else if (silla) {
        const s = P[i].r.some(r => r.silla) ? [P[i], P[j]] : [P[j], P[i]];
        add(1, `Las sillas de ${nombreDe(s[0].it)} chocan con ${nombreDe(s[1].it)}`, P[i].it.id, P[j].it.id);
      } else if (blando > 0.1) add(1, `${May(A)} ${y} ${B} se cruzan`, P[i].it.id, P[j].it.id);
    }
  for (const q of P) {
    if (solo && q.it.id !== solo) continue;
    const A = nombreDe(q.it),
      id = q.it.id;
    const def = TIPOS[q.it.tipo],
      delTecho = def.muro || q.it.tipo === 'cortina';
    // elementos fijos. Lo que llega hasta el techo se recorta alrededor de vigas y techos bajos
    for (const f of LOFT.fijos) {
      if ((q.plano && f.leve) || (delTecho && f.y0 > 1.9)) continue;
      let s = 0;
      for (const r of q.r) if (cruza(r, f)) s = Math.max(s, solape(r.p, f.p));
      if (s > (f.leve ? 0.04 : TOL))
        add(f.leve ? 1 : 2, f.leve ? `${May(A)} tapa ${f.nombre}` : `${May(A)} choca con ${f.nombre}`, id);
    }
    if (q.r.some(r => r.p.some(([x, z]) => x < -TOL || z < -TOL || x > W + TOL || z > D + TOL)))
      add(2, `${May(A)} se sale por la pared`, id);
    if (Math.max(...q.r.map(r => r.y1)) > LOFT.H + 0.005)
      add(2, `${May(A)} no cabe de alto: el techo está a ${Math.round(LOFT.H * 100)} cm`, id);
    if (q.plano) continue;
    for (const l of LOFT.libres)
      if (q.r.some(r => !r.blando && r.y0 < 2 && r.y1 > 0.05 && solape(r.p, l.p) > 0.03))
        add(
          l.leve ? 1 : 2,
          l.leve ? `${May(A)} deja poco sitio delante de ${l.nombre}` : `${May(A)} tapa ${l.nombre}`,
          id,
        );
    if (q.it.tipo !== 'cortina')
      for (const v of LOFT.ventanas) {
        const choca = (zona, y) => q.r.some(r => !r.silla && r.y1 > y && r.y0 < v.y1 && solape(r.p, zona) > 0.05);
        if (
          !['escritorio', 'lampara', 'lamparaTecho', 'aplique', 'planta', 'silla'].includes(q.it.tipo) &&
          choca(v.delante, v.y0 + 0.35)
        )
          add(1, `${May(A)} tapa una ventana`, id);
        else if (v.barrido && choca(v.barrido, v.y0 + 0.02)) add(1, `${May(A)} no deja abrir del todo la ventana`, id);
        else continue;
        break;
      }
    // espacio para abrir y usar
    const Z = usos(q.it.tipo, q.it.p),
      faltan = [];
    for (const z of Z) {
      const lado =
          z.x0 >= q.it.p.w / 2 - 0.001
            ? 'x+'
            : z.x1 <= -q.it.p.w / 2 + 0.001
              ? 'x-'
              : z.z1 <= -q.it.p.d / 2 + 0.001
                ? 'z-'
                : 'z+',
        tot = lado[0] === 'x' ? z.x1 - z.x0 : z.z1 - z.z0;
      const libre = t => {
        const m = 0.02,
          r = { x0: z.x0 + m, x1: z.x1 - m, z0: z.z0 + m, z1: z.z1 - m };
        if (lado === 'z+') r.z1 = z.z0 + t;
        if (lado === 'z-') r.z0 = z.z1 - t;
        if (lado === 'x+') r.x1 = z.x0 + t;
        if (lado === 'x-') r.x0 = z.x1 - t;
        const p = poli(q.it, r);
        if (p.some(([x, y]) => x < 0 || y < 0 || x > W || y > D)) return false;
        if (LOFT.fijos.some(f => !f.leve && f.y0 < 1.5 && solape(p, f.p) > 0.005)) return false;
        return !P.some(
          o =>
            o !== q &&
            !o.plano &&
            o.r.some(b => !b.silla && !b.blando && b.y0 < (z.duro ? 2 : 1.2) && b.y1 > 0.12 && solape(p, b.p) > 0.005),
        );
      };
      if (libre(tot)) {
        faltan.push(0);
        continue;
      }
      let a = 0,
        b = tot;
      for (let k = 0; k < 6; k++) {
        const c = (a + b) / 2;
        if (libre(Math.max(0.03, c))) a = c;
        else b = c;
      }
      faltan.push(tot - a);
    }
    const alguno = Z.length && Z[0].grupo === 'alguno';
    if (alguno && faltan.some(f => f < 0.02)) continue;
    const peor = faltan.indexOf(Math.max(...faltan));
    if (faltan[peor] > 0.03) {
      const cm = Math.round(faltan[peor] * 100);
      add(1, `Faltan ${cm} cm para ${Z[peor].txt}`, id);
    }
  }

  if (solo) return { avisos: av, pasos: [] };
  // pasos: rejilla de 5 cm con la distancia al obstáculo más cercano
  const h = 0.05,
    nx = Math.round(W / h),
    nz = Math.round(D / h),
    oc = new Uint8Array(nx * nz);
  // lo más fino que una celda se engorda para que no se cuele entre dos
  const llenar = (p, fino) => {
    const g = fino ? h * 0.52 : 1e-6;
    let a = 9e9,
      b = 9e9,
      c = -9e9,
      d = -9e9;
    for (const [x, z] of p) {
      a = Math.min(a, x);
      b = Math.min(b, z);
      c = Math.max(c, x);
      d = Math.max(d, z);
    }
    for (let j = Math.max(0, Math.floor((b - g) / h)); j < Math.min(nz, Math.ceil((d + g) / h)); j++)
      for (let i = Math.max(0, Math.floor((a - g) / h)); i < Math.min(nx, Math.ceil((c + g) / h)); i++) {
        const x = (i + 0.5) * h,
          z = (j + 0.5) * h;
        let dentro = true;
        for (let k = 0; k < p.length; k++) {
          const [x0, z0] = p[k],
            [x1, z1] = p[(k + 1) % p.length];
          if ((x1 - x0) * (z - z0) - (z1 - z0) * (x - x0) < -g * (fino ? Math.hypot(x1 - x0, z1 - z0) : 1)) {
            dentro = false;
            break;
          }
        }
        if (dentro) oc[j * nx + i] = 1;
      }
  };
  for (const f of LOFT.fijos) if (f.y0 < 1.9) llenar(f.p);
  for (const q of P)
    if (!q.plano && !TIPOS[q.it.tipo].cuelga)
      for (const r of q.r)
        if (!r.blando && r.y0 < 1.9 && r.y1 > 0.12) llenar(r.p, Math.min(r.x1 - r.x0, r.z1 - r.z0) < 0.07);
  const dist = distancias(oc, nx, nz, h),
    cel = ([x, z]) => Math.floor(z / h) * nx + Math.floor(x / h),
    ini = cel(LOFT.entrada);
  const alcanza = r => {
    const v = new Uint8Array(nx * nz),
      c = [];
    if (dist[ini] >= r) {
      v[ini] = 1;
      c.push(ini);
    }
    while (c.length) {
      const k = c.pop(),
        i = k % nx,
        j = (k / nx) | 0;
      for (const [a, b] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const I = i + a,
          J = j + b;
        if (I < 0 || J < 0 || I >= nx || J >= nz) continue;
        const q = J * nx + I;
        if (!v[q] && dist[q] >= r) {
          v[q] = 1;
          c.push(q);
        }
      }
    }
    return v;
  };
  const llega = (v, d) => {
    for (let j = Math.floor(d.z0 / h); j * h < d.z1; j++)
      for (let i = Math.floor(d.x0 / h); i * h < d.x1; i++) if (v[j * nx + i]) return true;
    return false;
  };
  const pasos = LOFT.destinos.map(d => {
    let a = 0,
      b = 0.46;
    for (let k = 0; k < 7; k++) {
      const c = (a + b) / 2;
      if (llega(alcanza(c), d)) a = c;
      else b = c;
    }
    return { nombre: d.nombre, cm: a < 0.03 ? 0 : Math.round((a * 200) / 2) * 2 };
  });
  for (const p of pasos)
    if (!p.cm) add(2, `No se puede llegar hasta ${p.nombre}`);
    else if (p.cm < 60) add(1, `El paso hasta ${p.nombre} se queda en ${p.cm} cm. Lo cómodo son 70 o más`);
  const v = alcanza(0.23);
  for (const q of P) {
    if (!['cama', 'armario', 'sofa', 'escritorio'].includes(q.it.tipo)) continue;
    const a = envuelve(q.it, true);
    let ok = false;
    for (let j = Math.max(0, Math.floor((a[1] - 0.4) / h)); j < Math.min(nz, (a[3] + 0.4) / h) && !ok; j++)
      for (let i = Math.max(0, Math.floor((a[0] - 0.4) / h)); i < Math.min(nx, (a[2] + 0.4) / h); i++)
        if (v[j * nx + i]) {
          ok = true;
          break;
        }
    if (!ok) add(2, `No se puede llegar hasta ${nombreDe(q.it)}`, q.it.id);
  }
  av.sort((a, b) => b.nivel - a.nivel);
  return { avisos: av, pasos };
}
// distancia euclídea exacta al obstáculo o pared más cercano (Felzenszwalb)
function distancias(oc, nx, nz, h) {
  const INF = 1e8,
    nX = nx + 2,
    nZ = nz + 2,
    f = new Float64Array(nX * nZ);
  for (let j = 0; j < nZ; j++)
    for (let i = 0; i < nX; i++)
      f[j * nX + i] = i === 0 || j === 0 || i === nX - 1 || j === nZ - 1 || oc[(j - 1) * nx + i - 1] ? 0 : INF;
  const d1 = (g, n) => {
    const d = new Float64Array(n),
      v = new Int32Array(n),
      z = new Float64Array(n + 1);
    let k = 0;
    v[0] = 0;
    z[0] = -INF;
    z[1] = INF;
    for (let q = 1; q < n; q++) {
      let s = (g[q] + q * q - (g[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      while (s <= z[k]) {
        k--;
        s = (g[q] + q * q - (g[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      }
      k++;
      v[k] = q;
      z[k] = s;
      z[k + 1] = INF;
    }
    k = 0;
    for (let q = 0; q < n; q++) {
      while (z[k + 1] < q) k++;
      d[q] = (q - v[k]) ** 2 + g[v[k]];
    }
    return d;
  };
  const g = new Float64Array(nZ);
  for (let i = 0; i < nX; i++) {
    for (let j = 0; j < nZ; j++) g[j] = f[j * nX + i];
    const d = d1(g, nZ);
    for (let j = 0; j < nZ; j++) f[j * nX + i] = d[j];
  }
  const g2 = new Float64Array(nX);
  for (let j = 0; j < nZ; j++) {
    for (let i = 0; i < nX; i++) g2[i] = f[j * nX + i];
    const d = d1(g2, nX);
    for (let i = 0; i < nX; i++) f[j * nX + i] = d[i];
  }
  const o = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) o[j * nx + i] = Math.max(0, Math.sqrt(f[(j + 1) * nX + i + 1]) - 0.5) * h;
  return o;
}

// ---------- colocar ----------
// pega el mueble a paredes, elementos fijos y muebles vecinos. Devuelve la posición corregida y las guías usadas
export function ajustar(it, x, z, otros, iman = true) {
  const def = TIPOS[it.tipo],
    t = { ...it, x, z },
    suelo = def.suelo,
    guias = [],
    W = LOFT.W,
    D = LOFT.D;
  // las lámparas no se arriman a nada: las de techo se centran sobre lo que tengan debajo
  if (def.cuelga) {
    if (iman && def.cuelga === 'techo')
      for (const o of otros) {
        if (o.id === it.id || TIPOS[o.tipo].cuelga || TIPOS[o.tipo].separa) continue;
        const [x0, z0, x1, z1] = envuelve(o),
          [cx, cz] = [(x0 + x1) / 2, (z0 + z1) / 2];
        if (x < x0 - 0.1 || x > x1 + 0.1 || z < z0 - 0.1 || z > z1 + 0.1) continue;
        if (Math.abs(x - cx) < 0.09) x = cx;
        if (Math.abs(z - cz) < 0.09) z = cz;
      }
    return coloca(it, x, z) || { x: it.x, z: it.z };
  }
  const a = envuelve(t);
  if (iman) {
    const mejor = { x: [0.13, null], z: [0.13, null] },
      prueba = (eje, valor, tope, fuerte) => {
        const d = Math.abs(valor);
        if (d < Math.min(tope, mejor[eje][0])) mejor[eje] = [d - (fuerte ? 0.03 : 0), valor];
      };
    prueba('x', -a[0], 0.13, 1);
    prueba('x', W - a[2], 0.13, 1);
    prueba('z', -a[1], 0.13, 1);
    prueba('z', D - a[3], 0.13, 1);
    const pega = (r, tope) => {
      const vz = Math.min(a[3], r[3]) - Math.max(a[1], r[1]),
        vx = Math.min(a[2], r[2]) - Math.max(a[0], r[0]);
      if (vz > 0.02) {
        prueba('x', r[0] - a[2], tope);
        prueba('x', r[2] - a[0], tope);
      }
      if (vx > 0.02) {
        prueba('z', r[1] - a[3], tope);
        prueba('z', r[3] - a[1], tope);
      }
    };
    if (!suelo)
      for (const f of LOFT.fijos) if (!f.leve && f.recto && f.y0 < it.p.h) pega([f.x0, f.z0, f.x1, f.z1], 0.13);
    for (const o of otros) {
      if (o.id === it.id || !!TIPOS[o.tipo].suelo !== !!suelo) continue;
      const b = envuelve(o),
        dx = Math.max(b[0] - a[2], a[0] - b[2]),
        dz = Math.max(b[1] - a[3], a[1] - b[3]);
      if (dx > 0.7 || dz > 0.7) continue;
      pega(b, TIPOS[o.tipo].muro ? 0.13 : 0.07);
      if (dz > -0.02) {
        prueba('x', b[0] - a[0], 0.05);
        prueba('x', b[2] - a[2], 0.05);
        prueba('x', (b[0] + b[2] - a[0] - a[2]) / 2, 0.05);
      }
      if (dx > -0.02) {
        prueba('z', b[1] - a[1], 0.05);
        prueba('z', b[3] - a[3], 0.05);
        prueba('z', (b[1] + b[3] - a[1] - a[3]) / 2, 0.05);
      }
    }
    if (mejor.x[1] !== null) x += mejor.x[1];
    if (mejor.z[1] !== null) z += mejor.z[1];
  }
  // paredes oblicuas: también atraen
  if (iman)
    for (const w of LOFT.paredes)
      if (w.oblicua) {
        const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]),
          t = ((x - w.a[0]) * (w.b[0] - w.a[0]) + (z - w.a[1]) * (w.b[1] - w.a[1])) / L;
        if (t < 0 || t > L) continue;
        const d = Math.min(
          ...partes(it.tipo, it.p)
            .filter(r => !r.silla)
            .flatMap(r => poli({ ...it, x, z }, r))
            .map(q => (q[0] - w.a[0]) * w.n[0] + (q[1] - w.a[1]) * w.n[1]),
        );
        if (d > 0 && d < 0.13) {
          x -= w.n[0] * d;
          z -= w.n[1] * d;
        }
      }
  const q = acerca(it, x, z);
  return q ? { x: q[0], z: q[1] } : { x: it.x, z: it.z };
}
// las dos caras de un tabique puesto por el usuario, como si fueran paredes del piso
const carasDe = o =>
  [1, -1].map(s => {
    const a = aMundo(o, -o.p.w / 2, (s * o.p.d) / 2),
      b = aMundo(o, o.p.w / 2, (s * o.p.d) / 2),
      c = aMundo(o, 0, (s * o.p.d) / 2 + s);
    return { a, b, n: [c[0] - (a[0] + b[0]) / 2, c[1] - (a[1] + b[1]) / 2], giro: (o.giro + (s > 0 ? 0 : 180)) % 360 };
  });
// giro que deja la espalda del mueble contra la pared que tiene cerca
export function paredCerca(it, x, z, otros = [], max = 0.45) {
  const tabiques = otros.filter(o => o.id !== it.id && TIPOS[o.tipo].muro).flatMap(carasDe);
  let m = null;
  for (const p of [...LOFT.paredes, ...tabiques]) {
    const L = Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]),
      ux = (p.b[0] - p.a[0]) / L,
      uz = (p.b[1] - p.a[1]) / L,
      t = (x - p.a[0]) * ux + (z - p.a[1]) * uz,
      d = (x - p.a[0]) * p.n[0] + (z - p.a[1]) * p.n[1];
    if (t < 0.1 || t > L - 0.1 || d < -0.1) continue;
    const s = d - it.p.d / 2;
    if (s < max && (!m || s < m.s)) m = { s, giro: p.giro };
  }
  return m;
}

// largo y sitio que tendría un separador si fuera de lado a lado: hasta la pared, la columna o lo que haya alto por medio
export function entreParedes(it, otros) {
  const topes = [
      ...LOFT.fijos.filter(f => !f.leve && f.y0 < 1.9),
      ...otros
        .filter(o => o.id !== it.id)
        .flatMap(o => partes(o.tipo, o.p).filter(r => !r.blando && r.y1 > 1.2 && r.y0 < 1).map(r => ({ p: poli(o, r), y0: r.y0, y1: r.y1 }))), // prettier-ignore
    ],
    [ux, uz] = aMundo({ ...it, x: 0, z: 0 }, 1, 0),
    { min, max } = TIPOS[it.tipo].campos.find(c => c.k === 'w'),
    largo = s => {
      let m = 1e9;
      for (const lado of [-0.49, 0, 0.49])
        for (const y of [0.3, 1.1]) {
          const [x, z] = aMundo(it, 0, lado * it.p.d),
            d = [ux * s, 0, uz * s];
          if (Math.abs(d[0]) > 1e-6) m = Math.min(m, ((d[0] > 0 ? LOFT.W : 0) - x) / d[0]);
          if (Math.abs(d[2]) > 1e-6) m = Math.min(m, ((d[2] > 0 ? LOFT.D : 0) - z) / d[2]);
          for (const f of topes) m = Math.min(m, corta([x, y, z], d, f) ?? 1e9);
        }
      return m;
    },
    a = largo(-1),
    b = largo(1),
    w = Math.min(max, Math.floor((a + b) * 1000) / 1000);
  if (!(a >= 0 && b >= 0 && w >= min)) return null;
  const c = (b - a) / 2;
  return { w, x: +(it.x + ux * c).toFixed(3), z: +(it.z + uz * c).toFixed(3) };
}

// busca un sitio libre para un mueble nuevo; ve(m) dice qué parte de él se vería ahora en pantalla, de 0 a 1
export function hueco(it, otros, ve) {
  const libre = c => {
      const t = comprobar([...otros, c], c.id).avisos;
      return t.reduce((s, a) => s + (a.nivel === 2 ? 10 : 1), 0);
    },
    cand = [],
    def = TIPOS[it.tipo];
  const punt = (c, extra) => {
    c = { ...c, x: +c.x.toFixed(3), z: +c.z.toFixed(3) };
    if (cabe(c)) cand.push([extra + 3 * (1 - ve(c)), c]);
  };
  if (def.cuelga) {
    const lejos = (x, z) =>
        Math.min(9, ...otros.filter(o => TIPOS[o.tipo].luces).map(o => Math.hypot(o.x - x, o.z - z))),
      pone = (x, z, extra) => {
        const q = coloca(it, x, z);
        // repartidas: mejor lejos de las que ya hay
        if (q && Math.hypot(q.x - x, q.z - z) < 0.3) cand.push([extra + 3 * (1 - ve({ ...it, ...q })) + 1.5 * Math.max(0, 1.8 - lejos(q.x, q.z)), { ...it, ...q }]); // prettier-ignore
      };
    if (def.cuelga === 'techo') {
      for (const o of otros) if (['mesa', 'escritorio'].includes(o.tipo)) pone(o.x, o.z, -1);
      for (let x = 0.4; x < LOFT.W; x += 0.35)
        for (let z = 0.4; z < LOFT.D; z += 0.35) pone(x, z, Math.hypot(x - LOFT.centro[0], z - LOFT.centro[1]) * 0.12);
    } else
      for (const p of LOFT.paredes) {
        const L = Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]);
        for (let t = 0.3; t < L; t += 0.3)
          pone(p.a[0] + ((p.b[0] - p.a[0]) * t) / L, p.a[1] + ((p.b[1] - p.a[1]) * t) / L, Math.abs(t - L / 2) * 0.05);
      }
  } else if (def.pared && !(it.p.y > 0))
    for (const p of LOFT.paredes) {
      const L = Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]);
      for (let t = it.p.w / 2; t <= L - it.p.w / 2; t += 0.3) {
        const u = [(p.b[0] - p.a[0]) / L, (p.b[1] - p.a[1]) / L];
        punt(
          {
            ...it,
            x: p.a[0] + u[0] * t + (p.n[0] * it.p.d) / 2,
            z: p.a[1] + u[1] * t + (p.n[1] * it.p.d) / 2,
            giro: p.giro,
          },
          Math.abs(t - L / 2) * 0.05,
        );
      }
    }
  else if (def.separa)
    // lo que separa espacios sale de una pared, perpendicular a ella
    for (const p of LOFT.paredes) {
      const L = Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]),
        u = [(p.b[0] - p.a[0]) / L, (p.b[1] - p.a[1]) / L];
      for (let t = 0.5; t < L - 0.4; t += 0.25) {
        const x = p.a[0] + u[0] * t + (p.n[0] * it.p.w) / 2,
          z = p.a[1] + u[1] * t + (p.n[1] * it.p.w) / 2;
        punt({ ...it, x, z, giro: (p.giro + 90) % 180 }, Math.hypot(x - LOFT.centro[0], z - LOFT.centro[1]) * 0.12);
      }
    }
  else
    for (let x = 0.4; x < LOFT.W; x += 0.35)
      for (let z = 0.4; z < LOFT.D; z += 0.35)
        punt({ ...it, x, z, giro: 0 }, Math.hypot(x - LOFT.centro[0], z - LOFT.centro[1]) * 0.12);
  // si el plano propone sitios para este mueble, se prueban primero: el centro de su espalda y hacia dónde mira.
  // Para lo que separa espacios es el punto de la pared del que sale y hacia dónde va
  const lejos = def.separa || it.tipo === 'biombo';
  [].concat(LOFT.sitios[def.separa ? 'separador' : it.tipo] || []).forEach((s, i) => {
    const [ux, uz] = aMundo({ x: 0, z: 0, giro: s.giro }, lejos ? 1 : 0, lejos ? 0 : 1),
      l = (lejos ? it.p.w : it.p.d) / 2,
      c = { ...it, x: +(s.x + ux * l).toFixed(3), z: +(s.z + uz * l).toFixed(3), giro: s.giro };
    if (cabe(c)) cand.push([-9 + i + 10 * (1 - ve(c)), c]);
  });
  cand.sort((a, b) => a[0] - b[0]);
  let mejor = null;
  for (const [e, c] of cand.slice(0, 90)) {
    const s = libre(c);
    if (!s) return c;
    if (!mejor || s + e < mejor[0]) mejor = [s + e, c];
  }
  if (mejor) return mejor[1];
  const [x, z] = LOFT.centro;
  return { ...it, x, z, ...coloca(it, x, z) };
}
