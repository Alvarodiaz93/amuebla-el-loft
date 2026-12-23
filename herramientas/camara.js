// Encaje de una foto con el plano: a partir de puntos marcados (sus coordenadas reales y dónde caen en la foto)
// calcula dónde estaba el móvil, hacia dónde apuntaba y su focal. Mínimos cuadrados (Levenberg-Marquardt)
// desde muchas posiciones iniciales, sin necesidad de saber nada de la cámara.

const rot = (ya, pi, ro) => {
  const cy = Math.cos(ya),
    sy = Math.sin(ya),
    cx = Math.cos(pi),
    sx = Math.sin(pi),
    cz = Math.cos(ro),
    sz = Math.sin(ro); // R = Ry · Rx · Rz
  return [
    cy * cz + sy * sx * sz,
    -cy * sz + sy * sx * cz,
    sy * cx,
    cx * sz,
    cx * cz,
    -sx,
    -sy * cz + cy * sx * sz,
    sy * sz + cy * sx * cz,
    cy * cx,
  ];
};
// q = [x, y, z, yaw, pitch, roll, ln f]; f en anchos de imagen. Devuelve [u, v, profundidad], con u, v entre 0 y 1 desde arriba a la izquierda
export function proyecta(q, P, asp, R = rot(q[3], q[4], q[5])) {
  const a = P[0] - q[0],
    b = P[1] - q[1],
    c = P[2] - q[2],
    X = R[0] * a + R[3] * b + R[6] * c,
    Y = R[1] * a + R[4] * b + R[7] * c,
    Z = -(R[2] * a + R[5] * b + R[8] * c),
    f = Math.exp(q[6]),
    z = Math.max(Z, 0.05);
  return [0.5 + (f * X) / z, 0.5 - (f * asp * Y) / z, Z];
}
const PX = 1600; // los errores se miden como si la foto tuviera 1600 px de ancho

export function resolver(puntos, asp, sala) {
  const n = puntos.length,
    m = 2 * n + 3,
    focal = Math.log(0.75 * Math.max(1, 1 / asp)); // la de un móvil a 1x
  const residuos = q => {
    const R = rot(q[3], q[4], q[5]),
      r = new Float64Array(m);
    puntos.forEach((p, i) => {
      const [u, v, z] = proyecta(q, p.P, asp, R),
        mal = z < 0.05 ? 400 * (0.05 - z) + 300 : 0;
      r[2 * i] = (u - p.uv[0]) * PX + mal;
      r[2 * i + 1] = ((v - p.uv[1]) * PX) / asp + mal;
    });
    // pistas suaves: un móvil a la altura de los ojos, casi recto y con focal normal. Solo pesan si hay pocos puntos
    r[2 * n] = (q[1] - 1.5) * 2;
    r[2 * n + 1] = q[5] * 20;
    r[2 * n + 2] = (q[6] - focal) * 6;
    return r;
  };
  const coste = r => {
    let s = 0;
    for (const v of r) s += v * v;
    return s;
  };
  const ajustar = (q, vueltas) => {
    let r = residuos(q),
      c = coste(r),
      la = 1e-2;
    for (let it = 0; it < vueltas; it++) {
      const J = [];
      for (let k = 0; k < 7; k++) {
        const h = 1e-5,
          a = q.slice();
        a[k] += h;
        const s = residuos(a);
        J.push(s.map((v, i) => (v - r[i]) / h));
      }
      const A = [],
        g = [];
      for (let i = 0; i < 7; i++) {
        A.push([]);
        let s = 0;
        for (let t = 0; t < m; t++) s += J[i][t] * r[t];
        g.push(-s);
        for (let j = 0; j < 7; j++) {
          let a = 0;
          for (let t = 0; t < m; t++) a += J[i][t] * J[j][t];
          A[i].push(a);
        }
      }
      let ok = false;
      for (let e = 0; e < 8 && !ok; e++) {
        const d = gauss(
          A.map((f, i) => f.map((v, j) => (i === j ? v * (1 + la) + 1e-9 : v))),
          g.slice(),
        );
        const q2 = q.map((v, i) => v + d[i]),
          r2 = residuos(q2),
          c2 = coste(r2);
        if (c2 < c) {
          const mej = (c - c2) / c;
          q = q2;
          r = r2;
          c = c2;
          la = Math.max(1e-8, la * 0.3);
          ok = true;
          if (mej < 1e-9) return [q, c];
        } else la *= 6;
      }
      if (!ok) break;
    }
    return [q, c];
  };
  const cen = [0, 1, 2].map(k => puntos.reduce((s, p) => s + p.P[k], 0) / n),
    cand = [];
  for (let i = 0; i < 6; i++)
    for (let j = 0; j < 4; j++) {
      const x = ((i + 0.5) / 6) * sala[0],
        z = ((j + 0.5) / 4) * sala[1];
      cand.push(ajustar([x, 1.5, z, Math.atan2(-(cen[0] - x), -(cen[2] - z)), -0.1, 0, focal], 7));
    }
  cand.sort((a, b) => a[1] - b[1]);
  const [q] = cand
    .slice(0, 4)
    .map(([q]) => ajustar(q, 40))
    .sort((a, b) => a[1] - b[1])[0];
  const f = Math.exp(q[6]),
    det = puntos.map(p => {
      const [u, v, z] = proyecta(q, p.P, asp),
        px = Math.hypot((u - p.uv[0]) * PX, ((v - p.uv[1]) * PX) / asp);
      return { px, cm: (px / PX / f) * z * 100, uv: [u, v] };
    });
  return {
    cam: { x: q[0], y: q[1], z: q[2], yaw: q[3], pitch: q[4], roll: q[5], f },
    px: Math.sqrt(det.reduce((s, d) => s + d.px ** 2, 0) / n),
    cm: det.reduce((s, d) => s + d.cm, 0) / n,
    det,
  };
}
function gauss(A, b) {
  const n = b.length;
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let k = i + 1; k < n; k++) if (Math.abs(A[k][i]) > Math.abs(A[p][i])) p = k;
    [A[i], A[p]] = [A[p], A[i]];
    [b[i], b[p]] = [b[p], b[i]];
    for (let k = i + 1; k < n; k++) {
      const f = A[k][i] / A[i][i];
      for (let j = i; j < n; j++) A[k][j] -= f * A[i][j];
      b[k] -= f * b[i];
    }
  }
  for (let i = n - 1; i >= 0; i--) {
    for (let j = i + 1; j < n; j++) b[i] -= A[i][j] * b[j];
    b[i] /= A[i][i];
  }
  return b;
}
