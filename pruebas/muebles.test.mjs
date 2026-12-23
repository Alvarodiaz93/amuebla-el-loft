import test from 'node:test';
import assert from 'node:assert/strict';
import { TIPOS, ORDEN, completar, geometria, partes } from '../public/muebles.js';
import { nuevoId, sanear, codificar, descodificar } from '../public/disenos.js';

const medidas = t => TIPOS[t].campos.filter(c => c.t === 'cm');
test('todos los muebles salen bien con las medidas normales, las mínimas y las máximas', () => {
  for (const t of ORDEN)
    for (const caso of ['normal', 'min', 'max']) {
      const p = completar(t, caso === 'normal' ? {} : Object.fromEntries(medidas(t).map(c => [c.k, c[caso]]))),
        g = geometria(t, p, 3);
      assert.ok(g.position.length > 50, `${t} ${caso}: sin geometría`);
      for (const k in g) assert.ok(g[k].every(Number.isFinite), `${t} ${caso}: ${k} no válido`);
      assert.ok(
        partes(t, p).every(r => r.x1 > r.x0 && r.z1 > r.z0 && r.y1 > r.y0),
        `${t} ${caso}: caja vacía`,
      );
    }
});
test('un diseño sobrevive a convertirse en enlace y volver', async () => {
  const d = sanear({
    nombre: 'Prueba ñ «é»',
    muebles: ORDEN.map((tipo, i) => ({
      id: nuevoId(),
      tipo,
      x: 1 + i * 0.317,
      z: 1.234,
      giro: i * 15,
      p: completar(tipo, { w: undefined }),
      libre: i % 2,
    })),
  });
  const s = await codificar(d),
    v = await descodificar(s);
  assert.equal(v.nombre, d.nombre);
  assert.deepEqual(
    v.muebles.map(({ id, ...m }) => m),
    d.muebles.map(({ id, ...m }) => ({ ...m, x: +m.x.toFixed(3), z: +m.z.toFixed(3) })),
  );
  assert.match(s, /^[zj][\w-]+$/);
});
test('un enlace de otro piso o estropeado se rechaza', async () => {
  const u = 'j' + btoa(JSON.stringify([1, 'x', [], 'otro'])).replace(/=+$/, '');
  await assert.rejects(descodificar(u), /otro piso/);
  await assert.rejects(descodificar('zAAAA'));
  await assert.rejects(descodificar('j%%%'));
});
test('lo que llega de fuera se limpia', () => {
  const d = sanear({
    id: '<b>',
    nombre: 'n'.repeat(90),
    muebles: [
      { tipo: 'cama', x: 999, z: 'x', giro: -90, p: { w: 'mucho', color: 'c'.repeat(100), nada: 1 } },
      { tipo: 'cohete' },
      null,
    ],
  });
  assert.equal(d.nombre.length, 40);
  assert.equal(d.muebles.length, 1);
  assert.doesNotMatch(d.id, /[<>]/);
  assert.equal(d.muebles[0].giro, 270);
  assert.deepEqual(d.muebles[0].p, completar('cama'));
  assert.equal(sanear({}), null);
  assert.equal(sanear(null), null);
});
