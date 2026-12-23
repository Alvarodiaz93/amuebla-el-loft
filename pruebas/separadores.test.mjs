// Lo que separa espacios: qué corta el paso, qué no, y cómo se llevan los muebles con un tabique puesto por el usuario.
// Se prueba sobre el piso en L para que no dependa del que haya puesto.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const raiz = path.resolve(import.meta.dirname, '..'),
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'separa-')),
  pub = path.join(tmp, 'public');
fs.cpSync(path.join(raiz, 'public'), pub, { recursive: true });
fs.rmSync(path.join(pub, 'piso'), { recursive: true });
fs.cpSync(path.join(raiz, 'pruebas/piso-en-l'), path.join(pub, 'piso'), { recursive: true });
fs.writeFileSync(path.join(tmp, 'package.json'), '{"type":"module"}');
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
const trae = f => import(pathToFileURL(path.join(pub, f))),
  { LOFT } = await trae('piso.js'),
  { comprobar, ajustar, paredCerca, entreParedes, hueco } = await trae('avisos.js'),
  { envuelve } = await trae('sitio.js'),
  { GRUPOS, ORDEN, TIPOS, completar, partes, geometria } = await trae('muebles.js'),
  { calado } = await trae('separadores.js');
let n = 0;
const mueble = (tipo, x, z, giro = 0, p = {}) => ({ id: tipo + n++, tipo, x, z, giro, p: completar(tipo, p) }),
  avisos = l => comprobar(l).avisos.map(a => a.txt);

// el salón de la L es x de 6,5 a 10 y z de 3,2 a 8: una línea en x = 6,6 lo cierra de pared a pared
const cama = () => mueble('cama', 8.4, 5, 0, { w: 1.4 }),
  cierre = (tipo, p) => mueble(tipo, 6.9, (3.8 + LOFT.D) / 2, 90, { w: LOFT.D - 3.8, ...p });

test('cada tipo está en un grupo del catálogo y solo en uno', () => {
  assert.deepEqual([...GRUPOS.flatMap(g => g[1])].sort(), Object.keys(TIPOS).sort());
  assert.deepEqual(
    ORDEN,
    GRUPOS.flatMap(g => g[1]),
  );
});
test('un tabique sin paso encierra lo que hay detrás', () => {
  assert.deepEqual(avisos([cama()]), []);
  for (const t of ['tabique', 'cristalera', 'celosia'])
    assert.ok(
      avisos([cama(), cierre(t)]).some(a => /No se puede llegar hasta la cama/.test(a)),
      t,
    );
});
test('con hueco, puerta o cortina se puede pasar', () => {
  for (const paso of ['hueco', 'corredera', 'abatible'])
    for (const abierto of [false, true])
      for (const t of ['tabique', 'cristalera'])
        assert.deepEqual(avisos([cama(), cierre(t, { paso, abierto, hw: 0.9, hx: 2.6 })]), [], `${t} ${paso}`);
  for (const abierto of [false, true]) assert.deepEqual(avisos([cama(), cierre('cortina', { abierto })]), []);
});
test('un mueble que atraviesa una cortina o un tabique avisa, cada uno a su manera', () => {
  const sofa = mueble('sofa', 6.9, 5.8);
  assert.ok(avisos([sofa, cierre('cortina')]).some(a => /se cruzan/.test(a)));
  assert.ok(avisos([sofa, cierre('tabique')]).some(a => /se pisan/.test(a)));
});
test('dos tabiques se pueden encontrar en esquina', () => {
  const a = mueble('tabique', 5, 6, 0, { w: 2 }),
    b = mueble('tabique', 6, 7, 90, { w: 2 });
  assert.deepEqual(avisos([a, b]), []);
});
test('los muebles dan la espalda a un tabique y se pegan a él por las dos caras', () => {
  const muro = mueble('tabique', 5, 6, 0, { w: 3 });
  for (const [z, giro] of [
    [6.4, 0],
    [5.6, 180],
  ]) {
    const m = mueble('comoda', 5, z, 90),
      w = paredCerca(m, 5, z, [muro]);
    assert.equal(w?.giro, giro);
    m.giro = w.giro;
    Object.assign(m, ajustar(m, 5, z, [muro]));
    const hueco = Math.abs(m.z - 6) - m.p.d / 2 - muro.p.d / 2;
    assert.ok(Math.abs(hueco) < 0.005, `queda a ${hueco}`);
  }
});
test('el paso nunca se sale del tabique', () => {
  for (const [w, hw, hx] of [
    [2, 0.8, 7],
    [0.6, 2.4, 0],
    [9, 1, 3],
  ])
    for (const r of partes('tabique', completar('tabique', { w, hw, hx, paso: 'corredera' })))
      assert.ok(r.x0 >= -w / 2 - 1e-9 && r.x1 <= w / 2 + 1e-9 && r.x1 > r.x0, JSON.stringify(r));
});
test('«de pared a pared» llega justo hasta lo que haya a cada lado', () => {
  const mide = (tipo, x, z, giro, otros = [], p) => entreParedes(mueble(tipo, x, z, giro, p), otros);
  // en x = 6,9 va del armario empotrado (z = 3,8) a la fachada (z = 8)
  let e = mide('tabique', 6.9, 5, 90);
  assert.ok(Math.abs(e.w - 4.2) < 0.002 && Math.abs(e.z - 5.9) < 0.002 && e.x === 6.9, JSON.stringify(e));
  // contra la pared oblicua manda la esquina que toca antes
  e = mide('cortina', 9.3, 5, 90);
  assert.ok(e.w > 3.9 && e.w < 4.12, JSON.stringify(e));
  assert.deepEqual(avisos([{ ...mueble('cortina', e.x, e.z, 90), p: completar('cortina', { w: e.w }) }]), []);
  // otro tabique lo corta; una alfombra o una cama, no
  const muro = mueble('tabique', 5, 6, 90, { w: 4 });
  e = mide('celosia', 3, 6, 0, [muro, mueble('cama', 2, 6)]);
  assert.ok(Math.abs(e.w - 4.95) < 0.002, JSON.stringify(e));
  // dentro de una columna no hay nada que ajustar
  assert.equal(mide('tabique', 5.2, 4.6, 0), null);
});
test('un separador nuevo nace pegado a una pared y perpendicular a ella', () => {
  for (const t of ORDEN.filter(t => TIPOS[t].separa)) {
    const m = mueble(t, 0, 0);
    Object.assign(m, hueco(m, [], () => true)); // prettier-ignore
    const [a, b, c, d] = envuelve(m),
      largo = m.giro % 180 ? [b, LOFT.D - d] : [a, LOFT.W - c];
    assert.ok(
      Math.min(...largo.map(Math.abs)) < 0.01 ||
        LOFT.fijos.some(f => [f.x0 - c, a - f.x1, f.z0 - d, b - f.z1].some(q => Math.abs(q) < 0.01)),
      `${t}: ${JSON.stringify([a, b, c, d])}`,
    );
    assert.deepEqual(avisos([m]), [], t);
  }
});
test('cada diseño del panel fijo y del biombo se dibuja y declara lo que deja pasar', () => {
  const T = LOFT.H,
    panel = p => {
      const q = completar('celosia', p);
      TIPOS.celosia.alCambiar(q, 'dis');
      return completar('celosia', { ...q, ...p });
    };
  for (const [t, k] of [
    ['celosia', 'dis'],
    ['biombo', 'panel'],
  ])
    for (const [v] of TIPOS[t].campos.find(c => c.k === k).o) {
      const p = t === 'celosia' ? panel({ dis: v }) : completar(t, { panel: v });
      assert.ok(geometria(t, p, 3).position.length > 900, `${t} ${v}`);
      assert.match(TIPOS[t].dato(p), /Deja pasar cerca del \d+ % de la luz/);
    }
  for (const dis of ['listones', 'girados', 'doble', 'horizontal', 'cuadricula', 'cuerdas']) {
    const c = calado(panel({ dis }), T);
    for (const v of Object.values(c)) assert.ok(v >= 0 && v <= 1, `${dis}: ${JSON.stringify(c)}`);
    assert.ok(c.luz > 0.1 && c.aire > 0.3, `${dis} deja pasar luz y aire: ${JSON.stringify(c)}`);
  }
  // más hueco, más luz; con la parte baja ciega, menos; y girados o en doble fila tapan más la vista que rectos
  const recto = calado(panel({ dis: 'listones' }), T);
  assert.ok(calado(panel({ dis: 'listones', sep: 0.12 }), T).luz > recto.luz);
  assert.ok(calado(panel({ dis: 'listones', bajo: 1 }), T).luz < recto.luz);
  assert.ok(calado(panel({ dis: 'girados' }), T).tapa > recto.tapa + 0.2);
  assert.equal(calado(panel({ dis: 'doble' }), T).tapa, 1);
  // la parte ciega cuenta entera en lo que tapa, y el lado hacia el que miran los listones no cambia las cifras
  assert.ok(Math.abs(calado(panel({ dis: 'listones', bajo: T / 2 }), T).tapa - (1 + recto.tapa) / 2) < 1e-9);
  const lados = ['izq', 'der'].map(ladoL => calado(panel({ dis: 'girados', ladoL }), T));
  for (const k of ['luz', 'aire', 'tapa']) assert.ok(Math.abs(lados[0][k] - lados[1][k]) < 1e-9, k);
});
test('un panel de dos centímetros también corta el paso', () => {
  for (const x of [6.9, 6.913, 6.925, 6.95])
    assert.ok(
      avisos([cama(), { ...cierre('celosia', { d: 0.02 }), x }]).some(a => /No se puede llegar/.test(a)),
      String(x),
    );
});
