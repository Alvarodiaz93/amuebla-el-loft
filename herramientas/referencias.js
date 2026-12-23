// Puntos y líneas del plano que se pueden reconocer en una foto. Los nombres salen de piso/plano.js:
//   esquina 1 suelo | techo            vértice 1 del contorno
//   ventana 0 izq | der  abajo | arriba    vistas desde dentro
//   puerta 0 izq | der  suelo | arriba     (la numeración sigue el orden de las paredes)
//   cuarto 0 esquina 1 suelo | techo   esquinas del baño
//   columna 0 esquina 2 suelo | techo  y también viga 0 esquina 2 abajo | arriba
import { LOFT, PAREDES } from '../public/piso.js';
import { PLANO } from '../public/piso/plano.js';

const H = LOFT.H,
  redondea = p => p.map(v => +v.toFixed(4)),
  en = (w, t, y) => redondea([w.a[0] + w.u[0] * t, y, w.a[1] + w.u[1] * t]);

export function puntos() {
  const r = {};
  let v = 0,
    p = 0;
  LOFT.contorno.forEach(([x, z], i) => {
    r[`esquina ${i} suelo`] = [x, 0, z];
    r[`esquina ${i} techo`] = [x, H, z];
  });
  for (const w of PAREDES)
    for (const h of w.huecos) {
      const [n, y0, y1, bajo] =
        h.tipo === 'ventana' ? [`ventana ${v++}`, h.y0, h.y1, 'abajo'] : [`puerta ${p++}`, 0, h.alto, 'suelo'];
      for (const [l, t] of [
        ['izq', h.a],
        ['der', h.b],
      ]) {
        r[`${n} ${l} ${bajo}`] = en(w, t, y0);
        r[`${n} ${l} arriba`] = en(w, t, y1);
      }
    }
  (PLANO.cuartos || []).forEach((c, k) =>
    c.contorno.forEach(([x, z], i) => {
      r[`cuarto ${k} esquina ${i} suelo`] = [x, 0, z];
      r[`cuarto ${k} esquina ${i} techo`] = [x, H, z];
    }),
  );
  const cajas = t =>
    (PLANO.fijos || [])
      .filter(f => f.tipo === t && f.x0 !== undefined)
      .map(f => [
        f,
        [
          [f.x0, f.z0],
          [f.x1, f.z0],
          [f.x1, f.z1],
          [f.x0, f.z1],
        ],
      ]);
  cajas('columna').forEach(([, e], k) =>
    e.forEach(([x, z], i) => {
      r[`columna ${k} esquina ${i} suelo`] = [x, 0, z];
      r[`columna ${k} esquina ${i} techo`] = [x, H, z];
    }),
  );
  cajas('viga').forEach(([f, e], k) =>
    e.forEach(([x, z], i) => {
      r[`viga ${k} esquina ${i} abajo`] = [x, f.y0, z];
      r[`viga ${k} esquina ${i} arriba`] = [x, f.y1 ?? H, z];
    }),
  );
  cajas('caja').forEach(([f, e], k) =>
    e.forEach(([x, z], i) => {
      r[`caja ${k} esquina ${i} abajo`] = [x, f.y0 || 0, z];
      r[`caja ${k} esquina ${i} arriba`] = [x, f.y1, z];
    }),
  );
  return r;
}

// líneas del piso para dibujarlas encima de cada foto y ver a simple vista si encajan
export function lineas() {
  const r = [],
    marco = (w, a, b, y0, y1) => {
      const q = [en(w, a, y0), en(w, b, y0), en(w, b, y1), en(w, a, y1)];
      q.forEach((p, i) => r.push([p, q[(i + 1) % 4]]));
    };
  for (const w of PAREDES) {
    marco(w, 0, w.L, 0, H);
    for (const h of w.huecos) marco(w, h.a, h.b, h.y0 || 0, h.y1 ?? h.alto);
  }
  for (const f of LOFT.fijos)
    if (f.suelto || f.nombre === 'la viga' || f.nombre === 'la cocina')
      f.p.forEach(([x, z], i) => {
        const [X, Z] = f.p[(i + 1) % f.p.length];
        r.push(
          [
            [x, f.y0, z],
            [X, f.y0, Z],
          ],
          [
            [x, f.y1, z],
            [X, f.y1, Z],
          ],
          [
            [x, f.y0, z],
            [x, f.y1, z],
          ],
        );
      });
  return r;
}
