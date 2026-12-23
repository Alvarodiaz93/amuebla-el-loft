// Hace las cuentas del aire en un hilo aparte, para que la página no se atasque.
import { ventila } from './aire.js';

let actual = 0;
const respira = () => new Promise(r => setTimeout(r));
onmessage = async e => {
  const { id, muebles, op } = e.data;
  actual = id;
  if (!op) return; // solo era para parar
  let t = performance.now(),
    ultimo = 0;
  for (const p of ventila(muebles, op)) {
    const ahora = performance.now();
    if (p.fin || ahora - ultimo > 260) {
      ultimo = ahora;
      postMessage({ id, fin: !!p.fin, campo: p.campo(), min: p.min, zonas: p.zonas });
    }
    if (ahora - t > 40) {
      await respira(); // por si ha llegado otro encargo
      if (actual !== id) return;
      t = performance.now();
    }
  }
};
