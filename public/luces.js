// Qué luz hay en el piso a una hora y con unas lámparas: cuánta entra por las ventanas, cuánta pone cada lámpara
// y cuánta llega a cada zona. Junta el cielo (cielo.js), el reparto por rebotes (luz.js) y los muebles.
import { LOFT, seVen, enSala, corta } from './piso.js';
import { TIPOS } from './muebles.js';
import { PLANO } from './piso/plano.js';
import { aMundo } from './sitio.js';
import { filtros } from './filtros.js';
import { cielo, lumi } from './cielo.js';
import { deFoco, fluz } from './luz.js';

// luces de una lámpara ya en el piso. Con «encendida», como si lo estuviera
export function focosDe(it, encendida) {
  const l = TIPOS[it.tipo].luces?.(encendida ? { ...it.p, on: true } : it.p) || [];
  return l.map(f => {
    const [x, z] = aMundo(it, f.p[0], f.p[2]),
      [a, b] = aMundo({ x: 0, z: 0, giro: it.giro }, f.n[0], f.n[2]);
    return { ...f, p: [x, f.p[1] + (it.p.y || 0), z], n: [a, f.n[1], b] };
  });
}
export const esLampara = it => !!focosDe(it, true).length;

// ---------- reparto ----------
// Cada lámpara se resuelve por separado y se guarda: al cambiar la hora solo cambia lo que entra por la ventana
const hechas = new Map();
function deLampara(L, focos, clave = '') {
  const k = clave + JSON.stringify(focos);
  let r = hechas.get(k);
  if (!r) {
    const nada = L.ven.map(() => [0, 0, 0]);
    r = L.resolver(nada, L.masFocos(new Float32Array(L.sup.length * 3), focos));
    if (hechas.size > 60) hechas.clear();
    hechas.set(k, r);
  }
  return r;
}
const deVentana = (L, c) =>
  L.resolver(c.ven, c.sol ? L.masSol(new Float32Array(L.sup.length * 3), c.dir, c.sol, c.tapa) : null);
// e: { h, est, nub, mira, enf }. Devuelve lo que necesitan el motor y las cuentas por zonas
export function situacion(L, e, muebles) {
  const c = cielo(e, L.ven),
    natural = deVentana(L, c),
    lamparas = muebles.filter(esLampara).map(it => ({ it, focos: focosDe(it, true), on: !!it.p.on })),
    r = { ven: c.ven, B: natural.B.slice(), E: natural.E.slice() };
  for (const l of lamparas)
    if (l.on) {
      const q = deLampara(L, l.focos);
      for (const k of ['B', 'E']) {
        const de = q[k],
          a = r[k];
        for (let i = 0; i < a.length; i++) a[i] += de[i];
      }
    }
  return { ...c, lamparas, r, focos: lamparas.flatMap(l => (l.on ? l.focos : [])) };
}

// ---------- cuánta llega a cada zona ----------
// parte de la luz que queda después de atravesar los muebles que hay entre dos puntos
function pasa(F, p, q) {
  const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
  let t = 1;
  for (const f of F) {
    const a = corta(p, d, f);
    // un punto pegado a un mueble o dentro de él no cuenta como tapado
    if (a !== null && a > 1e-4 && a < 0.98) {
      t *= f.luz;
      if (t < 0.01) return 0;
    }
  }
  return t;
}
export const ZONAS = PLANO.zonas || [{ nombre: 'El loft', pide: 150, x0: 0, x1: LOFT.W, z0: 0, z1: LOFT.D }];
const PUNTOS = ZONAS.map(z => {
  const y = z.alto || 0.8,
    l = [];
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4; j++) {
      const x = z.x0 + ((i + 0.5) / 4) * (z.x1 - z.x0),
        q = z.z0 + ((j + 0.5) / 4) * (z.z1 - z.z0);
      if (enSala(x, q) && !LOFT.fijos.some(f => f.y0 < y && f.y1 > y && corta([x, y, q], [0, 1, 0], { ...f, y0: 0, y1: 9 }) === 0)) l.push([x, y, q]); // prettier-ignore
    }
  return l;
});
// El piso con lo que hay alto (armarios, separadores), que cambia hasta la luz que rebota, y lo que recibe cada punto
// de medida de cada parche del piso y de cada ventana. Solo se rehace al mover muebles
let medida = null;
function medidaDe(L0, muebles) {
  const F = filtros(muebles).filter(f => f.y1 > 0.85),
    clave = JSON.stringify(F);
  if (medida?.clave === clave) return medida;
  const altos = F.filter(f => f.y1 > 1.4),
    L = altos.length ? L0.con((p, q) => pasa(altos, p, q)) : L0,
    fuentes = [
      ...L.sup.map(s => [s.p, s.n, s.a, 0]),
      ...L.ven.flatMap(v => Array.from({ length: 16 }, (_, i) => [L.en(v, ((i % 4) + 0.5) / 4, ((i >> 2) + 0.5) / 4), v.n, (v.w * v.h) / 16, 1])), // prettier-ignore
    ],
    pesos = PUNTOS.map(P =>
      P.map(p =>
        Float32Array.from(fuentes, ([q, m, a, ven]) => {
          const f = fluz(p, [0, 1, 0], q, m, a, ven);
          return f && seVen(p, q) ? f * pasa(F, p, q) : 0;
        }),
      ),
    );
  return (medida = { clave, F, L, pesos });
}
// Lux medios sobre una mesa en cada zona: los de la ventana y los que pone o pondría cada lámpara. El sol que da de lleno
// en un punto se cuenta aparte, que si no lo tapa todo
export function porZonas(L0, s, muebles) {
  const { L, F, pesos, clave } = medidaDe(L0, muebles),
    N = L.sup.length,
    natural = deVentana(L, s),
    lamparas = s.lamparas.map(l => ({ focos: l.focos, r: deLampara(L, l.focos, clave) })),
    rebote = (w, B) => {
      let e = 0;
      for (let i = 0; i < N; i++) if (w[i]) e += w[i] * lumi([B[i * 3], B[i * 3 + 1], B[i * 3 + 2]]);
      return e;
    };
  return ZONAS.map((z, k) => {
    const P = PUNTOS[k],
      media = f => P.reduce((t, p, i) => t + f(p, pesos[k][i]), 0) / (P.length || 1);
    return {
      ...z,
      natural: media((p, w) => {
        let e = rebote(w, natural.B);
        s.ven.forEach((c, v) => {
          for (let i = 0; i < 16; i++) e += w[N + v * 16 + i] * lumi(c);
        });
        return e;
      }),
      sol: !!s.sol && P.some(p => L0.veSol(p, s.dir, s.tapa) && pasa(F, p, p.map((v, i) => v + s.dir[i] * 14)) > 0.3), // prettier-ignore
      lamparas: lamparas.map(l =>
        media((p, w) =>
          l.focos.reduce(
            (e, f) => (seVen(p, f.p) ? e + deFoco(f, p, [0, 1, 0]) * f.lm * lumi(f.rgb) * pasa(F, p, f.p) : e),
            rebote(w, l.r.B),
          ),
        ),
      ),
    };
  });
}
export const comoEsta = (lux, pide) =>
  lux < pide * 0.12 ? 'A oscuras' : lux < pide * 0.55 ? 'Falta luz' : lux < pide * 0.9 ? 'Algo justa' : lux < pide * 4 ? 'Bien' : 'De sobra'; // prettier-ignore
