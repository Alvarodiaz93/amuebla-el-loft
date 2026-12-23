// Qué deja pasar cada mueble. Para la luz y para el aire, un mueble es una lista de cajas, cada una con la parte
// que la atraviesa (0: nada, 1: todo): un armario es macizo, un panel de listones deja pasar aire y luz, un cristal solo luz.
import { TIPOS, partes } from './muebles.js';
import { calado, DE_HOJA } from './separadores.js';
import { PLANO } from './piso/plano.js';
import { poli } from './sitio.js';

const TECHO = PLANO.alto,
  NADA = { luz: 0, aire: 0 },
  // un panel calado: la parte baja ciega y el dibujo encima
  panel = (r, dis, bajo) => {
    const { luz, aire } = calado({ ...dis, h: TECHO, bajo: 0 }, TECHO),
      b = Math.min(bajo > 0.06 ? bajo : 0, r.y1);
    return [...(b ? [{ ...r, y1: b, ...NADA }] : []), { ...r, y0: b, luz, aire }];
  },
  fino = r => ({ ...r, z0: -0.02, z1: 0.02 }),
  // tablero con patas: por debajo pasa casi todo
  tablero = r => [
    { ...r, y0: r.y1 - 0.05, ...NADA },
    { ...r, y1: r.y1 - 0.05, luz: 0.85, aire: 0.85 },
  ];

function cajas(it) {
  const { tipo, p } = it,
    def = TIPOS[tipo];
  if (def.suelo || def.cuelga || tipo === 'lampara') return [];
  return partes(tipo, p).flatMap(r => {
    if (r.silla || tipo === 'silla') return [{ ...r, luz: 0.7, aire: 0.65 }];
    if (tipo === 'celosia') return panel(r, p, p.bajo);
    if (tipo === 'biombo') return panel(p.abierto ? fino(r) : r, DE_HOJA[p.panel], p.panel === 'madera' ? 0 : p.bajo);
    if (tipo === 'cortina') return [{ ...r, ...(p.tejido === 'visillo' ? { luz: 0.55, aire: 0.12 } : { luz: 0.04, aire: 0.03 }) }]; // prettier-ignore
    if (tipo === 'cristalera') {
      const z = r.y0 < 0.02 ? p.zocalo : 0;
      return [...(z > 0.02 ? [{ ...r, y1: z, ...NADA }] : []), { ...r, y0: Math.max(r.y0, z), luz: 0.82, aire: 0 }];
    }
    if (['mesa', 'escritorio', 'mesita'].includes(tipo) && r.y0 < 0.01) return tablero(r);
    if (tipo === 'planta') return [{ ...r, ...(r.y0 > 0.1 ? { luz: 0.5, aire: 0.6 } : NADA) }];
    return [{ ...r, ...NADA }];
  });
}
// las cajas de una lista de muebles, ya en el piso
export const filtros = muebles =>
  muebles.flatMap(it => cajas(it).map(({ luz, aire, y0, y1, ...r }) => ({ p: poli(it, r), y0, y1, luz, aire, de: it.id }))); // prettier-ignore
