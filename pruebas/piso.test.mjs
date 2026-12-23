// Comprueba que la descripción del piso es coherente. Es lo primero que hay que pasar al cambiar de piso.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PLANO } from '../public/piso/plano.js';
import { FOTOS } from '../public/piso/fotos.js';
import { EJEMPLOS } from '../public/piso/ejemplos.js';
import { LOFT, PAREDES, dentroDe, enSala, geometriaFija, superficies } from '../public/piso.js';
import { deEjemplo } from '../public/disenos.js';
import { comprobar } from '../public/avisos.js';

const area = P =>
  P.reduce((s, [x, z], i) => {
    const [a, b] = P[(i + 1) % P.length];
    return s + (x * b - a * z) / 2;
  }, 0);

test('los contornos empiezan en 0,0 y van en el sentido de las agujas del reloj', () => {
  assert.equal(Math.min(...PLANO.contorno.map(p => p[0])), 0);
  assert.equal(Math.min(...PLANO.contorno.map(p => p[1])), 0);
  for (const P of [PLANO.contorno, ...(PLANO.cuartos || []).map(c => c.contorno)])
    assert.ok(area(P) > 0.5, `contorno del revés o vacío: ${JSON.stringify(P)}`);
});
test('ventanas y puertas caben en su pared y no se pisan', () => {
  const total = (PLANO.huecos || []).length + (PLANO.cuartos || []).flatMap(c => c.huecos || []).length,
    puestos = PAREDES.flatMap(w => w.huecos);
  assert.equal(puestos.length, total, 'hay huecos en paredes que no existen');
  for (const w of PAREDES) {
    const l = [...w.huecos].sort((a, b) => a.a - b.a);
    l.forEach((h, i) => {
      assert.ok(
        h.a >= 0 && h.b <= w.L + 1e-6 && h.b - h.a > 0.3,
        `${h.nombre || h.tipo} no cabe en ${w.id} (mide ${w.L.toFixed(2)} m)`,
      );
      assert.ok((h.y1 ?? h.alto) <= LOFT.H, `${h.nombre || h.tipo} es más alta que el techo`);
      if (i) assert.ok(h.a >= l[i - 1].b, `dos huecos se pisan en ${w.id}`);
    });
  }
});
test('los elementos fijos quedan dentro del piso y se puede entrar', () => {
  for (const f of LOFT.fijos)
    if (f.nombre !== 'la pared') {
      const x = (f.x0 + f.x1) / 2,
        z = (f.z0 + f.z1) / 2;
      assert.ok(dentroDe(PLANO.contorno, x, z), `${f.nombre} está fuera`);
      assert.ok(f.y1 <= LOFT.H + 1e-6 && f.y1 > f.y0, `altura rara en ${f.nombre}`);
    }
  assert.ok(enSala(...LOFT.entrada));
  for (const p of comprobar([]).pasos)
    assert.ok(p.cm >= 60, `con el piso vacío no se llega bien hasta ${p.nombre}: ${p.cm} cm`);
});
test('cada foto existe y está hecha desde dentro del piso', () => {
  for (const f of FOTOS) {
    assert.ok(fs.existsSync(new URL('../public/' + f.url, import.meta.url)), `falta ${f.url}`);
    const c = f.cam;
    assert.ok(enSala(c.x, c.z), `${f.nombre}: la cámara cae fuera (${c.x}, ${c.z})`);
    assert.ok(c.y > 0.8 && c.y < Math.min(2.3, LOFT.H), `${f.nombre}: altura rara, ${c.y} m`);
    assert.ok(c.f > 0.5 && c.f < 1.6, `${f.nombre}: focal rara, ${c.f}. ¿Está hecha a 0,5x o con zoom?`);
  }
});
test('los ejemplos no traen avisos', () => {
  for (const e of EJEMPLOS)
    assert.deepEqual(
      comprobar(deEjemplo(e).muebles).avisos.map(a => a.txt),
      [],
      e.nombre,
    );
});
test('la geometría y las superficies son válidas', () => {
  for (const [n, g] of Object.entries(geometriaFija()))
    for (const [k, v] of Object.entries(g.datos))
      assert.ok(v.every(Number.isFinite), `${n}: ${k} tiene valores no válidos`);
  const s = superficies();
  assert.ok(s.length > 60 && s.length < 1500);
  assert.ok(s.every(q => q.p.every(Number.isFinite) && q.a > 0));
});
