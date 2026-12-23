// El límite es el límite: se ponga donde se ponga el dedo, ningún mueble atraviesa una pared, el techo ni la cocina.
// Se prueba con el piso que haya puesto y con el piso en L.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const raiz = path.resolve(import.meta.dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'limites-'));
fs.cpSync(path.join(raiz, 'public'), path.join(tmp, 'public'), { recursive: true });
fs.rmSync(path.join(tmp, 'public/piso'), { recursive: true });
fs.cpSync(path.join(raiz, 'pruebas/piso-en-l'), path.join(tmp, 'public/piso'), { recursive: true });
fs.writeFileSync(path.join(tmp, 'package.json'), '{"type":"module"}');
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

let s = 5;
const azar = (a, b) => {
  s = (s * 16807) % 2147483647;
  return a + ((b - a) * s) / 2147483647;
};
for (const [nombre, pub] of [
  ['el piso puesto', path.join(raiz, 'public')],
  ['el piso en L', path.join(tmp, 'public')],
]) {
  const trae = f => import(pathToFileURL(path.join(pub, f))),
    { LOFT, enSala } = await trae('piso.js'),
    { TIPOS, ORDEN, completar, partes, rango } = await trae('muebles.js'),
    { acerca, cabe, poli, aLocal, aMundo } = await trae('sitio.js'),
    { comprobar, ajustar } = await trae('avisos.js'),
    { sanear, codificar, descodificar } = await trae('disenos.js');
  const mueble = (tipo, x, z, giro = 0, p = {}) => ({ id: 'm', tipo, x, z, giro, p: completar(tipo, p) }),
    // esquinas y puntos de los lados, un pelín hacia dentro para no discutir por el redondeo
    puntos = m =>
      partes(m.tipo, m.p).flatMap(r =>
        poli(m, r).flatMap(([x, z], i, P) => {
          const [a, b] = P[(i + 1) % 4],
            cx = (P[0][0] + P[2][0]) / 2,
            cz = (P[0][1] + P[2][1]) / 2;
          return [0, 0.25, 0.5, 0.75].map(t => {
            const X = x + (a - x) * t,
              Z = z + (b - z) * t,
              L = Math.hypot(cx - X, cz - Z) || 1;
            return [X + ((cx - X) / L) * 0.004, Z + ((cz - Z) / L) * 0.004];
          });
        }),
      );

  test(`${nombre}: nada se sale, se suelte donde se suelte`, () => {
    let probados = 0;
    for (const tipo of ORDEN)
      for (let i = 0; i < 220; i++) {
        const m = mueble(tipo, 0, 0, i % 3 ? Math.round(azar(0, 4)) * 90 : Math.round(azar(0, 24)) * 15),
          x = azar(-2, LOFT.W + 2),
          z = azar(-2, LOFT.D + 2),
          q = acerca(m, x, z);
        if (!q) continue;
        [m.x, m.z] = q;
        probados++;
        assert.ok(cabe(m), `${tipo} en ${q}`);
        for (const [a, b] of puntos(m)) assert.ok(enSala(a, b), `${tipo} giro ${m.giro} en ${q}: sale por ${a}, ${b}`);
        const malo = comprobar([m]).avisos.find(a => /choca con|se sale|no cabe de alto/.test(a.txt));
        assert.ok(!malo, `${tipo}: ${malo?.txt}`);
      }
    assert.ok(probados > ORDEN.length * 50, `${probados} probados`);
  });
  test(`${nombre}: donde ya cabe, no se mueve`, () => {
    for (const tipo of ORDEN) {
      const m = mueble(tipo, 0, 0),
        q = acerca(m, ...LOFT.centro);
      assert.deepEqual(acerca(m, ...q), q, tipo);
    }
  });
  test(`${nombre}: arrastrar contra una pared deja el mueble pegado a ella y resbala`, () => {
    const w = [...LOFT.paredes].sort((a, b) => Math.hypot(b.b[0] - b.a[0], b.b[1] - b.a[1]) - Math.hypot(a.b[0] - a.a[0], a.b[1] - a.a[1]))[0]; // prettier-ignore
    for (const t of [0.4, 0.5, 0.6]) {
      const x = w.a[0] + (w.b[0] - w.a[0]) * t,
        z = w.a[1] + (w.b[1] - w.a[1]) * t,
        m = mueble('silla', x + w.n[0], z + w.n[1], w.giro),
        q = ajustar(m, x - w.n[0] * 0.5, z - w.n[1] * 0.5, []),
        d = (q.x - w.a[0]) * w.n[0] + (q.z - w.a[1]) * w.n[1];
      assert.ok(Math.abs(d - m.p.d / 2) < 0.01, `queda a ${d}`);
    }
  });
  test(`${nombre}: hasta el techo se puede y no avisa; más alto, no`, () => {
    for (const tipo of ['armario', 'estanteria', 'zapatero', 'otro']) {
      const c = TIPOS[tipo].campos.find(c => c.k === 'h');
      assert.equal(rango(c, completar(tipo))[1], LOFT.H, tipo);
      assert.equal(completar(tipo, { h: 9 }).h, LOFT.H);
      const m = mueble(tipo, 0, 0, 0, { h: LOFT.H, w: 0.6 });
      [m.x, m.z] = acerca(m, ...LOFT.centro);
      assert.ok(!comprobar([m]).avisos.some(a => /alto|techo|choca/.test(a.txt)), tipo);
    }
  });
  test(`${nombre}: lo guardado fuera de los límites entra al abrirlo`, async () => {
    const d = sanear({ nombre: 'x', muebles: [{ tipo: 'armario', x: 0, z: 0, p: { h: 2.9 } }, { tipo: 'sofa', x: 99, z: 99 }] }); // prettier-ignore
    for (const m of d.muebles) assert.ok(cabe(m), m.tipo);
    const e = await descodificar(await codificar(d));
    assert.deepEqual(e.muebles.map(m => [m.x, m.z]), d.muebles.map(m => [m.x, m.z])); // prettier-ignore
  });
  test(`${nombre}: cada silla guarda su sitio respecto a la mesa`, async () => {
    const T = TIPOS.mesa,
      m = mueble('mesa', ...LOFT.centro, 90),
      l = T.sillas(m.p).map(q => [...q]);
    l[1] = [0.2, 1.1, Math.PI / 4];
    m.p = T.conSillas(m.p, l);
    const q = T.sillas(m.p)[1],
      [X, Z] = aMundo(m, q[0], q[1]);
    assert.ok(Math.abs(q[0] - 0.2) < 0.006 && Math.abs(q[1] - 1.1) < 0.006);
    assert.ok(aLocal(m, X, Z).every((v, i) => Math.abs(v - q[i]) < 1e-9));
    // más sillas: las que había no se mueven. Una mesa más larga: siguen a la misma distancia del borde
    const mas = { ...m.p, sillas: 5 };
    T.alCambiar(mas, 'sillas', m.p);
    assert.equal(T.sillas(mas).length, 5);
    assert.deepEqual(T.sillas(mas).slice(0, 4), T.sillas(m.p));
    const larga = { ...m.p, d: 1.2 };
    T.alCambiar(larga, 'd', m.p);
    assert.ok(Math.abs(T.sillas(larga)[1][1] - 1.25) < 0.006);
    const d = await descodificar(await codificar({ nombre: 'x', muebles: [m] }));
    assert.equal(d.muebles[0].p.sil, m.p.sil);
  });
}
