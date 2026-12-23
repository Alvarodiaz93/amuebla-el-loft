// Los diseños (qué muebles hay y dónde): se limpian al llegar de fuera y se convierten en un enlace y al revés.
import { LOFT } from './piso.js';
import { TIPOS, completar } from './muebles.js';
import { coloca } from './sitio.js';

export const nuevoId = () => Math.random().toString(36).slice(2, 9);
export const cm = m => Math.round(m * 100);
export const tope = (v, a, b) => Math.max(a, Math.min(b, v));
export const num = (v, d) => (Number.isFinite(+v) ? +v : d);
const limpioId = v =>
  String(v || nuevoId())
    .replace(/[^\w-]/g, '')
    .slice(0, 40) || nuevoId();

// un mueble que venga fuera de los límites entra al sitio más cercano; si así no cabe, girado
function dentro(m) {
  for (const g of [0, 90]) {
    const giro = (m.giro + g) % 360,
      q = coloca({ ...m, giro });
    if (q) return { ...m, giro, ...q };
  }
  return m;
}
// Lo guardado en el navegador o recibido en un enlace puede venir roto o manipulado: solo pasa lo que se entiende.
export function sanear(d) {
  if (!d || !Array.isArray(d.muebles)) return null;
  const muebles = d.muebles
    .filter(m => m && TIPOS[m.tipo])
    .slice(0, 150)
    .map(m => {
      const def = completar(m.tipo),
        p = {};
      for (const [k, v] of Object.entries(m.p || {}))
        if (
          k in def &&
          typeof v === typeof def[k] &&
          (typeof v !== 'number' || Number.isFinite(v)) &&
          (typeof v !== 'string' || v.length < (k === 'sil' ? 260 : 60))
        )
          p[k] = v;
      return dentro({
        id: limpioId(m.id),
        tipo: m.tipo,
        x: tope(num(m.x, LOFT.centro[0]), 0, LOFT.W),
        z: tope(num(m.z, LOFT.centro[1]), 0, LOFT.D),
        giro: ((num(m.giro, 0) % 360) + 360) % 360,
        p: completar(m.tipo, p),
        ...(m.libre ? { libre: true } : {}),
      });
    });
  return { id: limpioId(d.id), nombre: String(d.nombre || 'Diseño').slice(0, 40), muebles };
}
// ejemplos.js guarda cada mueble como [tipo, x, z, giro, opciones]
export const deEjemplo = e =>
  sanear({
    nombre: e.nombre,
    muebles: e.muebles.map(([tipo, x, z, giro, p]) => ({ tipo, x, z, giro, p: completar(tipo, p) })),
  });

// ---------- enlaces: el diseño entero viaja dentro de la dirección, así que no hace falta servidor ----------
const aTexto = u =>
  btoa(String.fromCharCode(...u))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
const aBytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const pasar = async (u, Flujo) =>
  new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new Flujo('deflate-raw'))).arrayBuffer());

// de cada mueble solo se guarda lo que cambia respecto a uno recién añadido. La primera letra dice si va comprimido
export async function codificar(d) {
  const muebles = d.muebles.map(m => {
    const def = completar(m.tipo),
      p = {};
    for (const k in m.p) if (m.p[k] !== def[k]) p[k] = m.p[k];
    return [m.tipo, cm(m.x * 10) / 10, cm(m.z * 10) / 10, m.giro, p, m.libre ? 1 : 0];
  });
  const u = new TextEncoder().encode(JSON.stringify([1, d.nombre, muebles, LOFT.id]));
  try {
    return 'z' + aTexto(await pasar(u, CompressionStream));
  } catch {
    return 'j' + aTexto(u);
  }
}
export async function descodificar(s) {
  let u = aBytes(s.slice(1));
  if (s[0] === 'z') u = await pasar(u, DecompressionStream);
  const [version, nombre, muebles, piso] = JSON.parse(new TextDecoder().decode(u));
  if (version !== 1) throw new Error('versión desconocida');
  if (piso !== LOFT.id) throw new Error('otro piso');
  return sanear({
    nombre,
    muebles: muebles.map(([tipo, x, z, giro, p, libre]) => ({
      tipo,
      x: +(x / 100).toFixed(3),
      z: +(z / 100).toFixed(3),
      giro,
      p: { ...p },
      libre,
    })),
  });
}
