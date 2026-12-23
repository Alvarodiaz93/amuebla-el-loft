import test from 'node:test';
import assert from 'node:assert/strict';
import { LOFT, superficies, seVen } from '../public/piso.js';
import { TIPOS, completar } from '../public/muebles.js';
import { Luz } from '../public/luz.js';
import { LUGAR, ESTACIONES, sol, horas } from '../public/cielo.js';
import { situacion, porZonas, focosDe } from '../public/luces.js';
import { hueco, ajustar } from '../public/avisos.js';
import { coloca, techoSobre, cabe } from '../public/sitio.js';

const L = new Luz(superficies(), LOFT.ventanas, [LOFT.W, LOFT.H, LOFT.D], 24, seVen),
  dia = { h: 12, est: 'primavera', nub: false, mira: LUGAR.mira, enf: LUGAR.enfrente },
  pon = (tipo, p, otros = []) =>
    hueco({ id: tipo + Math.random(), tipo, x: 0, z: 0, giro: 0, p: completar(tipo, p) }, otros, () => 1),
  suma = z => z.reduce((t, q) => t + q.natural, 0);

test('el sol está donde toca (latitud de Madrid)', () => {
  const alto = e => Math.max(...Array.from({ length: 97 }, (_, i) => sol(i / 4, e).alt));
  assert.ok(Math.abs(alto('invierno') - 26) < 1.5 && Math.abs(alto('verano') - 73) < 1.5);
  const [sale, pone] = horas('verano');
  assert.ok(Math.abs(sale - 6.75) < 0.3 && Math.abs(pone - 21.8) < 0.3, `${sale} ${pone}`);
});
test('entra más luz a mediodía que por la tarde, y nublado menos que con sol', () => {
  const n = e => suma(porZonas(L, situacion(L, { ...dia, ...e }, []), []));
  for (const est in ESTACIONES) assert.ok(n({ est }) > n({ est, h: horas(est)[1] - 0.5 }) * 1.5, est);
  assert.ok(n({}) > n({ nub: true }));
  assert.ok(n({ h: 1 }) < 10, 'de noche solo queda la calle');
});
test('una lámpara suma lo mismo a cualquier hora y el doble con el doble de potencia', () => {
  const m = pon('lamparaTecho', { pot: '400' }),
    con = (h, p) => {
      const l = [{ ...m, p: { ...m.p, ...p } }];
      return porZonas(L, situacion(L, { ...dia, h }, l), l).map(z => z.lamparas[0]);
    },
    [a, b, c] = [con(12), con(23), con(23, { pot: '800' })];
  a.forEach((v, i) => {
    assert.ok(Math.abs(v - b[i]) < 1e-3);
    assert.ok(Math.abs(c[i] - 2 * b[i]) < 1e-2);
  });
  assert.ok(Math.max(...a) > 5 && Math.max(...a) < 400, 'lux razonables: ' + a);
  assert.equal(situacion(L, dia, [{ ...m, p: { ...m.p, on: false } }]).focos.length, 0);
});
test('un tabique quita más luz que un panel de listones', () => {
  const s = situacion(L, dia, []),
    pared = tipo => {
      const m = pon(tipo, { w: 2 });
      return porZonas(L, s, [m]);
    },
    [nada, panel, muro] = [porZonas(L, s, []), pared('celosia'), pared('tabique')].map(suma);
  assert.ok(nada > panel && panel > muro, [nada, panel, muro].join(' > '));
});
test('las lámparas de techo cuelgan del techo y las de pared van en una pared libre', () => {
  const l = [];
  for (let i = 0; i < 4; i++) l.push(pon('lamparaTecho', {}, l), pon('aplique', {}, l));
  // y arrastradas a cualquier parte
  for (let i = 0; i < 60; i++) {
    const m = l[i % 8],
      x = ((i * 0.618) % 1) * (LOFT.W + 2) - 1,
      z = ((i * 0.381) % 1) * (LOFT.D + 2) - 1;
    l.push({ ...m, ...ajustar(m, x, z, []) });
  }
  for (const m of l) {
    assert.ok(cabe(m), `${m.tipo} en ${m.x}, ${m.z}`);
    const f = focosDe(m)[0];
    assert.ok(f && f.lm > 0 && Math.abs(Math.hypot(...f.n) - 1) < 1e-9);
    if (TIPOS[m.tipo].cuelga === 'techo') {
      assert.ok(Math.abs(m.p.y + m.p.h - techoSobre(m)) < 0.002, 'no llega al techo');
      continue;
    }
    const w = LOFT.paredes.find(p => {
      const L = Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]),
        t = ((m.x - p.a[0]) * (p.b[0] - p.a[0]) + (m.z - p.a[1]) * (p.b[1] - p.a[1])) / L,
        d = (m.x - p.a[0]) * p.n[0] + (m.z - p.a[1]) * p.n[1];
      return p.giro === m.giro && Math.abs(d - m.p.d / 2) < 0.002 && t > 0 && t < L && p.huecos.every(([a, b, y0, y1]) => t + m.p.w / 2 < a || t - m.p.w / 2 > b || y0 > m.p.y + m.p.h || y1 < m.p.y); // prettier-ignore
    });
    assert.ok(w, `aplique suelto en ${m.x}, ${m.z}`);
    assert.deepEqual({ x: m.x, z: m.z }, (({ x, z }) => ({ x, z }))(coloca(m)), 'se mueve solo');
  }
});
