import test from 'node:test';
import assert from 'node:assert/strict';
import { TIPOS, completar } from '../public/muebles.js';
import { Aire, ventila, rejilla, HUECOS, EXTRACTORES, ZONAS_AIRE, abiertoAlEmpezar } from '../public/aire.js';
import { hueco, entreParedes } from '../public/avisos.js';

const ventanas = HUECOS.filter(h => h.ventana).map(h => h.id),
  base = { abierto: ventanas, extractores: [], viento: 0, frio: 5 },
  hasta = (m, op) => {
    let u;
    for (const p of ventila(m, op)) u = p;
    return u;
  },
  peor = r => Math.max(...r.zonas.filter(z => !z.cuarto).map(z => z.min));
let vacio;

test('la rejilla abre a la calle la superficie de las ventanas', () => {
  const g = rejilla([], ventanas),
    area = HUECOS.filter(h => h.ventana).reduce((s, { h }) => s + (h.b - h.a) * (h.y1 - h.y0) * 0.9, 0);
  let a = 0;
  for (const [F, S] of [[g.X, g.dy * g.dz], [g.Z, g.dy * g.dx]]) F.h.forEach((h, i) => h >= 0 && ventanas.includes(HUECOS[h].id) && (a += F.a[i] * S)); // prettier-ignore
  assert.ok(Math.abs(a - area) < area * 0.12, `${a} m² en vez de ${area}`);
});
test('lo que entra es lo que sale, y el caudal es el que dan las fórmulas de ventilación por una ventana', () => {
  const s = new Aire([], base);
  for (let i = 0; i < 160; i++) s.paso(0.22);
  let neto = 0;
  const { g, u, w } = s;
  for (const [F, c, A, S] of [
    [g.X, s.cx, u, g.dy * g.dz],
    [g.Z, s.cz, w, g.dy * g.dx],
  ])
    // prettier-ignore
    for (let n = 0; n < c.length; n += 6) {
      const q = A[c[n]] * F.a[c[n]] * S;
      if (c[n + 1] < 0) neto += q;
      if (c[n + 2] < 0) neto -= q;
    }
  assert.ok(Math.abs(neto * 3600) < s.caudal() * 0.02, `sobran ${neto * 3600} m³/h de ${s.caudal()}`);
  // intercambio por diferencia de temperatura en una ventana: Cd/3 · A · √(g·h·ΔT/T)
  const teoria = HUECOS.filter(h => h.ventana).reduce((t, { h }) => t + ((0.6 / 3) * 0.9 * (h.b - h.a) * (h.y1 - h.y0) * Math.sqrt((9.81 * (h.y1 - h.y0) * 5) / 293)) * 3600, 0); // prettier-ignore
  assert.ok(s.caudal() > teoria * 0.6 && s.caudal() < teoria * 1.6, `${s.caudal()} frente a ${teoria}`);
});
test('con todo cerrado no se renueva, y un extractor saca lo que dice', () => {
  assert.ok(peor(hasta([], { ...base, abierto: [] })) > 100);
  if (!EXTRACTORES.length) return;
  const e = EXTRACTORES[0],
    s = new Aire([], { ...base, abierto: abiertoAlEmpezar().filter(i => !ventanas.includes(i)), extractores: [e.id], frio: 0 }); // prettier-ignore
  for (let i = 0; i < 60; i++) s.paso(0.22);
  assert.ok(Math.abs(s.caudal() - e.caudal) < e.caudal * 0.1, `${s.caudal()} en vez de ${e.caudal}`);
});
test('un tabique frena el aire más que un panel de listones', () => {
  vacio = hasta([], base);
  const de = tipo => {
    const m = hueco({ id: 'x', tipo, x: 0, z: 0, giro: 0, p: completar(tipo, { w: 2 }) }, [], () => 1),
      e = entreParedes(m, []);
    return hasta([{ ...m, ...e, p: completar(tipo, { ...m.p, w: e.w }) }], base);
  };
  const [panel, muro] = [de('celosia'), de('tabique')].map(peor);
  assert.ok(muro > panel * 1.15 && muro > peor(vacio) * 1.15, `muro ${muro}, panel ${panel}, vacío ${peor(vacio)}`);
});
test('más viento o más huecos no lo empeoran, y cada zona tiene su tiempo', () => {
  assert.equal(vacio.zonas.length, ZONAS_AIRE.length);
  assert.ok(vacio.zonas.every(z => z.min > 0.2));
  const calle = HUECOS.filter(h => h.calle).map(h => h.id);
  assert.ok(peor(hasta([], { ...base, abierto: calle })) < peor(vacio) * 1.1);
  for (const abierto of [ventanas, calle]) assert.ok(peor(hasta([], { ...base, abierto, viento: 5 })) < peor(vacio) * 1.3); // prettier-ignore
});
test('todos los muebles se pueden poner en la rejilla', () => {
  for (const tipo in TIPOS) {
    const g = rejilla([{ id: 'x', tipo, x: 3, z: 3, giro: 33, p: completar(tipo) }], ventanas);
    for (const F of [g.X, g.Y, g.Z]) assert.ok(F.a.every(v => v >= 0 && v <= 1) && F.z.every(Number.isFinite), tipo);
  }
});
