// La app no puede depender del piso que haya puesto: aquí se monta entera sobre uno en L con una pared oblicua.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const raiz = path.resolve(import.meta.dirname, '..'),
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'piso-')),
  pub = path.join(tmp, 'public');
fs.cpSync(path.join(raiz, 'public'), pub, { recursive: true });
fs.rmSync(path.join(pub, 'piso'), { recursive: true });
fs.cpSync(path.join(raiz, 'pruebas/piso-en-l'), path.join(pub, 'piso'), { recursive: true });
fs.writeFileSync(path.join(tmp, 'package.json'), '{"type":"module"}');
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
const trae = f => import(pathToFileURL(path.join(pub, f))),
  { LOFT, enSala, seVen, corta } = await trae('piso.js'),
  { comprobar, ajustar, hueco, paredCerca } = await trae('avisos.js'),
  { envuelve } = await trae('sitio.js'),
  { TIPOS, ORDEN, completar } = await trae('muebles.js');
const mueble = (tipo, x, z, giro = 0, p = {}) => ({
    id: tipo + Math.random(),
    tipo,
    x,
    z,
    giro,
    p: completar(tipo, p),
  }),
  dice = (l, re) =>
    assert.ok(
      comprobar(l).avisos.some(a => re.test(a.txt)),
      `falta el aviso ${re}: ${JSON.stringify(comprobar(l).avisos.map(a => a.txt))}`,
    );

test('la L deja fuera el hueco y respeta el baño', () => {
  assert.ok(enSala(3, 4) && enSala(8, 4));
  assert.ok(!enSala(8, 1), 'la muesca de la L');
  assert.ok(!enSala(1, 1), 'el baño');
  assert.ok(!enSala(9.8, 7.8), 'la esquina cortada');
});
test('la luz no atraviesa las paredes', () => {
  assert.ok(seVen([1, 1, 5], [9, 1, 5]));
  assert.ok(!seVen([5, 1, 1], [9, 1, 4]));
  assert.ok(!seVen([3, 1, 1], [1, 1, 3]), 'por el baño');
});
test('un rayo choca con la columna redonda', () => {
  const c = LOFT.fijos.find(f => f.nombre === 'la columna'),
    t = corta([0, 1, 4.6], [1, 0, 0], c);
  assert.ok(Math.abs(t - 5.02) < 0.01, String(t));
  assert.equal(corta([0, 1, 5.2], [1, 0, 0], c), null);
});
test('avisa de choques con paredes y columna, y nada pasa del techo', () => {
  dice([mueble('mesa', 7, 2.6)], /choca con la pared/);
  dice([mueble('mesa', 5.2, 4.6)], /choca con la columna/);
  assert.equal(mueble('armario', 8, 3.7, 0, { h: 9 }).p.h, LOFT.H);
});
test('en la pared oblicua el mueble se gira, se pega y no la atraviesa', () => {
  const m = mueble('comoda', 9, 7),
    w = LOFT.paredes.find(w => w.oblicua),
    g = paredCerca(m, 9, 7);
  assert.equal(g.giro, 135);
  m.giro = g.giro;
  Object.assign(m, ajustar(m, 9.1, 7.1, []));
  const fondo = (m.x - w.a[0]) * w.n[0] + (m.z - w.a[1]) * w.n[1];
  assert.ok(Math.abs(fondo - m.p.d / 2) < 0.005, `queda a ${fondo}`);
  assert.deepEqual(comprobar([m]).avisos, []);
});
test('cada mueble nuevo encuentra un sitio libre', () => {
  const l = [];
  for (const t of ORDEN) {
    const m = mueble(t, 0, 0);
    Object.assign(
      m,
      hueco(m, l, () => true),
    );
    const graves = comprobar([...l, m], m.id).avisos.filter(a => a.nivel === 2);
    assert.deepEqual(
      graves.map(a => a.txt),
      [],
      TIPOS[t].nombre,
    );
    const [a, b, c, d] = envuelve(m);
    assert.ok(a > -0.02 && b > -0.02 && c < LOFT.W + 0.02 && d < LOFT.D + 0.02);
    l.push(m);
  }
});
