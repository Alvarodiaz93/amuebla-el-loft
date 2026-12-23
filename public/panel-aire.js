// Panel «Aire»: qué se abre, qué tiempo hace fuera y cuánto tarda en renovarse el aire de cada zona con estos muebles.
import { HUECOS, EXTRACTORES, abiertoAlEmpezar } from './aire.js';
import { TIPOS } from './muebles.js';
import { tinte, FRESCO } from './estelas.js';

const VIENTOS = [[0, 'Sin viento'], [2, 'Brisa'], [5, 'Viento']], // prettier-ignore
  FUERA = [[5, 'Más fresco'], [0, 'Igual que dentro']], // prettier-ignore
  TOPE = 118; // de aquí en adelante, «no se renueva»
const rgb = c => `rgb(${c.map(v => Math.round(v * 255))})`;
const minutos = m => (m >= TOPE ? 'Casi no se renueva' : m > 90 ? 'Más de hora y media' : `${m < 10 ? Math.max(1, Math.round(m)) : Math.round(m / 5) * 5 || 10} min`); // prettier-ignore
const largo = m => Math.min(100, Math.max(4, (Math.log(m / 0.7) / Math.log(120 / 0.7)) * 100)).toFixed(1);

export const aireDeFabrica = () => ({ abierto: abiertoAlEmpezar(), extractores: [], viento: 2, frio: 5 });
export function sanearAire(a) {
  const d = aireDeFabrica(),
    ids = (l, de) => (Array.isArray(l) ? l.filter(i => de.some(h => h.id === i)) : null);
  if (!a || typeof a !== 'object') return d;
  return {
    abierto: ids(a.abierto, HUECOS) || d.abierto,
    extractores: ids(a.extractores, EXTRACTORES) || d.extractores,
    viento: VIENTOS.some(v => v[0] === a.viento) ? a.viento : d.viento,
    frio: FUERA.some(v => v[0] === a.frio) ? a.frio : d.frio,
  };
}

// ---------- quién hace las cuentas ----------
// un hilo aparte y, si el navegador no lo admite, a ratos en la propia página
function calculadora(alLlegar) {
  let hilo = null,
    id = 0,
    roto = typeof Worker === 'undefined';
  const aMano = async (n, muebles, op) => {
    const { ventila } = await import('./aire.js');
    let t = performance.now(),
      u = 0;
    for (const p of ventila(muebles, op)) {
      if (n !== id) return;
      const a = performance.now();
      if (p.fin || a - u > 500) {
        u = a;
        alLlegar({ ...p, campo: p.campo() });
      }
      if (a - t > 14) {
        await new Promise(r => setTimeout(r, 4));
        t = performance.now();
      }
    }
  };
  return {
    pide(muebles, op) {
      const n = ++id;
      if (!roto && !hilo)
        try {
          hilo = new Worker(new URL('./aire-hilo.js', import.meta.url), { type: 'module' });
          hilo.onmessage = e => e.data.id === id && alLlegar(e.data);
          hilo.onerror = () => {
            roto = true;
            hilo = null;
            aMano(id, ...ultimo);
          };
        } catch {
          roto = true;
        }
      const ultimo = [muebles, op];
      if (roto) aMano(n, muebles, op);
      else hilo.postMessage({ id: n, muebles, op });
    },
    para() {
      id++;
      hilo?.postMessage({ id, muebles: [], op: null });
    },
  };
}

// api: { motor, muebles(), pinta(), guarda(), cierra(), quita() }
export function panelAire(caja, api) {
  const $ = s => caja.querySelector(s);
  let e = null,
    espera = 0,
    encargo = '',
    vacio = false; // si lo que se está calculando es el loft vacío, para comparar
  const hechos = new Map();
  caja.innerHTML = `
    <div class="cab"><h2>Aire</h2><span></span><button class="ic" data-l="cierra" aria-label="Cerrar">
      <svg class="i" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18" /></svg></button></div>
    <div class="sube">
      <div class="ops" data-g="abre" role="group" aria-label="Qué está abierto o encendido"></div>
      <div class="medidas" aria-live="polite"></div>
      <p class="dice"></p>
      <div class="ops cuatro" data-g="viento" role="group" aria-label="Viento en la calle"></div>
      <div class="ops cuatro" data-g="frio" role="group" aria-label="Temperatura en la calle"></div>
      <div class="escala" aria-hidden="true"><i style="background:linear-gradient(90deg,${FRESCO.map(f => f[1]).join(',')})"></i><span>3 min</span><span>8</span><span>20</span><span>1 hora</span></div>
      <p class="nota">Los minutos son lo que tarda en cambiarse el 90 % del aire. Es un cálculo aproximado, bueno para comparar unas distribuciones con otras. «Más fresco» son 5 °C menos en la calle. En pantalla el aire va 3,5 veces más deprisa que de verdad.</p>
      <button class="btn" data-l="quita">Quitar el aire</button></div>`;
  const boton = (g, v, t, si) => `<button data-${g}="${v}" aria-pressed="${si}">${t}</button>`;
  function mandos() {
    $('[data-g=abre]').innerHTML =
      [...HUECOS].sort((a, b) => b.ventana - a.ventana || b.calle - a.calle).map(h => boton('hueco', h.id, h.nombre, e.abierto.includes(h.id))).join('') +
      EXTRACTORES.map(x => boton('extractor', x.id, x.nombre, e.extractores.includes(x.id))).join(''); // prettier-ignore
    $('[data-g=viento]').innerHTML = VIENTOS.map(([v, t]) => boton('viento', v, t, v === e.viento)).join('');
    $('[data-g=frio]').innerHTML = FUERA.map(([v, t]) => boton('frio', v, t, v === e.frio)).join('');
  }
  // solo cuenta lo que estorba al aire: mover una alfombra o una lámpara de techo no cambia nada
  const claveDe = muebles => JSON.stringify([e, muebles.map(m => [m.tipo, m.x, m.z, m.giro, m.p])]),
    estorban = () => api.muebles().filter(m => !TIPOS[m.tipo].suelo && !TIPOS[m.tipo].cuelga);
  function resultado(r, clave) {
    const v = hechos.get(claveDe([])),
      zonas = r?.zonas;
    caja.toggleAttribute('data-calcula', !zonas);
    if (!zonas) return ($('.cab span').textContent = 'Calculando');
    const peor = Math.max(...zonas.filter(z => !z.cuarto).map(z => z.min));
    $('.cab span').textContent = peor >= TOPE ? 'No llega a todo el loft' : `Todo el loft, en ${minutos(peor)}`;
    $('.medidas').innerHTML = zonas
      .map((z, i) => {
        const c = rgb(tinte(z.min)),
          a = v?.zonas[i].min;
        return `<div class="zona"><b>${z.nombre}</b><span>${minutos(z.min)}</span><div class="barra"><i style="width:${largo(z.min)}%;background:${c}"></i>${a ? `<u style="left:${largo(a)}%"></u>` : ''}</div></div>`;
      })
      .join('');
    $('.dice').textContent = consejo(zonas, v?.zonas);
  }
  function consejo(z, v) {
    const calle = HUECOS.filter(h => h.calle && e.abierto.includes(h.id));
    if (!calle.length) return 'Todo está cerrado: el aire no se renueva.';
    if (!e.viento && !e.frio) return 'Sin viento y con la misma temperatura fuera, el aire casi no se mueve.';
    if (!e.frio && calle.length === 1) return 'Con un solo hueco a la calle y la misma temperatura fuera, el aire entra muy despacio.'; // prettier-ignore
    if (!estorban().length) return 'Así corre el aire con el loft vacío.';
    if (!v) return '';
    const p = z
      .map((q, i) => ({ ...q, antes: v[i].min }))
      .filter(q => q.min > q.antes * 1.25 && q.min > q.antes + 1)
      .sort((a, b) => !!a.cuarto - !!b.cuarto || b.min / b.antes - a.min / a.antes)[0];
    return p
      ? `Con estos muebles el aire tarda más. Donde más se nota es en «${p.nombre}»: ${minutos(p.min).toLowerCase()} en vez de ${minutos(p.antes)}. La raya marca el loft vacío.`
      : 'Con estos muebles el aire corre casi igual que con el loft vacío, que es lo que marca la raya.';
  }
  const calc = calculadora(r => {
    if (!e || !encargo) return;
    if (r.fin) {
      if (hechos.size > 14) hechos.delete(hechos.keys().next().value);
      hechos.set(encargo, { campo: r.campo, min: r.min, zonas: r.zonas });
      const era = vacio;
      encargo = '';
      muestra();
      if (!era) comparar();
      return;
    }
    if (!vacio && r.campo) {
      api.motor.ponAire(r.campo, null);
      api.pinta();
    }
  });
  function muestra() {
    const clave = claveDe(estorban()),
      r = hechos.get(clave);
    resultado(r, clave);
    if (r) {
      api.motor.ponAire(r.campo, r.min);
      api.pinta();
    }
    return !!r;
  }
  // el mismo cálculo sin muebles, para saber cuánto estorban
  function comparar() {
    const k = claveDe([]);
    if (hechos.has(k)) return;
    encargo = k;
    vacio = true;
    calc.pide([], { ...e });
  }
  function aplica() {
    clearTimeout(espera);
    mandos();
    encargo = '';
    if (muestra()) return comparar();
    espera = setTimeout(() => {
      const m = estorban();
      encargo = claveDe(m);
      vacio = false;
      calc.pide(m, { ...e });
    }, 120);
  }
  caja.addEventListener('click', ev => {
    const d = ev.target.closest('button')?.dataset;
    if (!d || !e) return;
    if (d.l === 'cierra') return api.cierra();
    if (d.l === 'quita') return api.quita();
    const pon = (k, id) => (e[k] = e[k].includes(id) ? e[k].filter(i => i !== id) : [...e[k], id]);
    if (d.hueco) pon('abierto', d.hueco);
    else if (d.extractor) pon('extractores', d.extractor);
    else if (d.viento) e.viento = +d.viento;
    else if (d.frio) e.frio = +d.frio;
    else return;
    aplica();
    api.guarda();
  });
  return {
    pon(a) {
      e = a;
      if (e) return aplica();
      clearTimeout(espera);
      encargo = '';
      calc.para();
      api.motor.ponAire(null);
      api.pinta();
    },
    rehace() {
      if (e) aplica();
    },
  };
}
