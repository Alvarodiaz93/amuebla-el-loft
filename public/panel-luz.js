// Panel «Luz»: elige la hora, enciende y apaga lámparas y dice cuánta luz llega a cada zona y quién la pone.
import { LUGAR, ESTACIONES, estacionDe, sol, horas, texto } from './cielo.js';
import { situacion, porZonas, comoEsta, focosDe } from './luces.js';

const RUMBOS = [[0, 'Norte'], [45, 'Noreste'], [90, 'Este'], [135, 'Sureste'], [180, 'Sur'], [225, 'Suroeste'], [270, 'Oeste'], [315, 'Noroeste']]; // prettier-ignore
const ENFRENTE = [[5, 'Nada'], [25, 'Casas bajas'], [45, 'Edificios'], [62, 'Edificios muy cerca']]; // prettier-ignore
const hhmm = h => {
  const m = Math.round(h * 60) % 1440;
  return Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0');
};
const lux = v => (v < 10 ? Math.round(v) : v < 100 ? Math.round(v / 5) * 5 : v < 1000 ? Math.round(v / 10) * 10 : Math.round(v / 100) * 100); // prettier-ignore
const TINTES = ['#ff8a3d', '#c65bcf', '#2f9e8f', '#e0476b', '#6a6ff0', '#8a9a2b', '#b0713c', '#3f8fd6']; // cada lámpara, el suyo
// el cielo de todo el día, para el fondo del deslizador
const COLORES = [[-90, 20, 30, 48], [-8, 24, 38, 66], [-3, 122, 78, 110], [1, 240, 150, 84], [8, 250, 214, 150], [25, 150, 205, 245], [90, 178, 224, 255]]; // prettier-ignore
const color = alt => {
  const i = Math.max(
      1,
      COLORES.findIndex(c => c[0] >= alt),
    ),
    [a, b] = [COLORES[i - 1], COLORES[i]],
    t = (alt - a[0]) / (b[0] - a[0]);
  return `rgb(${[1, 2, 3].map(k => Math.round(a[k] + (b[k] - a[k]) * t))})`;
};
const dia = est =>
  `linear-gradient(90deg,${Array.from({ length: 49 }, (_, i) => color(sol(i / 2, est).alt)).join(',')})`;

// «de»: con qué orientación se guardó. Si la del plano ha cambiado desde entonces, manda la del plano
const DE = LUGAR.mira + '/' + LUGAR.enfrente;
export const deFabrica = () => ({ h: LUGAR.hora, est: estacionDe(new Date()), nub: false, mira: LUGAR.mira, enf: LUGAR.enfrente, de: DE }); // prettier-ignore
export function sanearLuz(l) {
  const d = deFabrica();
  if (!l || typeof l !== 'object') return d;
  return {
    h: l.h >= 0 && l.h <= 24 ? +l.h : d.h,
    est: ESTACIONES[l.est] ? l.est : d.est,
    nub: !!l.nub,
    mira: l.de === DE && RUMBOS.some(r => r[0] === l.mira) ? l.mira : d.mira,
    enf: l.de === DE && ENFRENTE.some(r => r[0] === l.enf) ? l.enf : d.enf,
    de: DE,
  };
}

// api: { motor, muebles(), nombre(m), encender(m), elegir(m), anadir(), pinta(vivo), guarda() }
export function panelLuz(caja, api) {
  const $ = s => caja.querySelector(s);
  let e = null, // lo elegido, o null si no se está simulando
    s = null,
    anda = 0;
  caja.innerHTML = `
    <div class="cab"><h2></h2><span></span><button class="chip" data-nub="1">Nublado</button><button class="ic" data-l="cierra" aria-label="Cerrar">
      <svg class="i" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18" /></svg></button></div>
    <div class="dia"><button class="ic" data-l="anda" aria-label="Ver pasar el día" title="Ver pasar el día">
      <svg class="i" viewBox="0 0 24 24"><path class="p" d="M8 5.500v13l10.500-6.500z" /><path class="q" d="M8 6v12M16 6v12" /></svg></button>
      <div><input type="range" min="0" max="24" step="0.25" aria-label="Hora"><p aria-hidden="true"><i>0</i><i>6</i><i>12</i><i>18</i><i>24</i></p></div></div>
    <div class="sube"><div class="ops cuatro" data-g="est" role="group" aria-label="Estación"></div>
      <div class="medidas"></div><div class="lamps"></div>
      <details><summary>Ventana y calle</summary>
        <div class="f"><span class="l">La ventana da al</span><div class="ops" data-g="mira" role="group" aria-label="La ventana da al"></div></div>
        <div class="f"><span class="l">Enfrente hay</span><div class="ops" data-g="enf" role="group" aria-label="Enfrente hay"></div></div>
      </details>
      <p class="nota"></p>
      <button class="btn" data-l="quita">Volver a la luz normal</button></div>`;
  const h = $('input[type=range]'),
    boton = (g, v, t, si) => `<button data-${g}="${v}" aria-pressed="${si}">${t}</button>`;

  function cabecera() {
    const [sale, pone] = horas(e.est);
    $('h2').textContent = hhmm(e.h);
    $('.cab span').textContent = texto(e);
    h.value = e.h;
    h.setAttribute('aria-valuetext', hhmm(e.h));
    h.style.setProperty('--dia', dia(e.est));
    $('[data-nub]').setAttribute('aria-pressed', e.nub);
    $('[data-g=est]').innerHTML = Object.entries(ESTACIONES).map(([k, [t]]) => boton('est', k, t, k === e.est)).join(''); // prettier-ignore
    $('[data-g=mira]').innerHTML = RUMBOS.map(([v, t]) => boton('mira', v, t, v === e.mira)).join('');
    $('[data-g=enf]').innerHTML = ENFRENTE.map(([v, t]) => boton('enf', v, t, v === e.enf)).join('');
    $('.nota').textContent = `En ${ESTACIONES[e.est][0].toLowerCase()} el sol sale a las ${hhmm(sale)} y se pone a las ${hhmm(pone)} (latitud de Madrid). Los lux son una estimación de la luz que hay sobre una mesa; la raya marca lo recomendable.`; // prettier-ignore
  }
  function cuentas() {
    if (!s) return;
    const z = porZonas(api.motor.luzLoft, s, api.muebles()),
      on = s.lamparas.map(l => l.on);
    $('.medidas').innerHTML = z
      .map(z => {
        const partes = [['#f4c430', z.natural], ...z.lamparas.map((v, i) => [TINTES[i % 8], on[i] ? v : 0])],
          t = partes.reduce((a, p) => a + p[1], 0),
          k = 50 / z.pide / Math.max(1, t / z.pide / 2);
        return `<div class="zona"><b>${z.nombre}</b><span>${lux(t)} lux · ${comoEsta(t, z.pide)}</span><div class="barra">${partes
          .filter(p => p[1] * k > 0.3)
          .map(([c, v]) => `<i style="width:${(v * k).toFixed(1)}%;background:${c}"></i>`)
          .join('')}<u style="left:${(z.pide * k).toFixed(1)}%"></u></div></div>`;
      })
      .join('');
    $('.lamps').innerHTML =
      s.lamparas
        .map(({ it }, i) => {
          const da = z
            .map(z => [z.lamparas[i], z.nombre])
            .filter(q => q[0] >= 4)
            .sort((a, b) => b[0] - a[0])
            .slice(0, 2);
          const n = da.length ? da.map(([v, t]) => `${t} +${lux(v)}`).join(', ') + ' lux' : 'Apenas llega a ninguna zona'; // prettier-ignore
          return `<div class="lampa"><i style="background:${TINTES[i % 8]}"></i><button data-ve="${it.id}"><b>${api.nombre(it)}</b><small>${n}</small></button><button class="sw" role="switch" data-on="${it.id}" aria-checked="${on[i]}" aria-label="${api.nombre(it)}"></button></div>`;
        })
        .join('') + `<button class="btn" data-l="mas">Añadir una lámpara</button>`;
  }
  // vivo: mientras se arrastra el deslizador; las cuentas también, que son lo que se está mirando
  function aplica(vivo) {
    s = e && situacion(api.motor.luzLoft, e, api.muebles());
    api.motor.ponLuz(s);
    if (!e) return api.pinta(false);
    cabecera();
    cuentas();
    api.pinta(vivo);
  }
  let espera = 0;
  const luego = () => {
    if (!espera)
      espera = requestAnimationFrame(() => {
        espera = 0;
        aplica(true);
      });
  };
  function para() {
    anda = 0;
    caja.toggleAttribute('data-anda', false);
  }
  function pasaDia() {
    if (anda) {
      para();
      return aplica(false);
    }
    const n = (anda = performance.now());
    caja.toggleAttribute('data-anda', true);
    let ant = n;
    const [sale, pone] = horas(e.est);
    if (e.h > pone + 1 || e.h < sale - 1) e.h = sale - 1;
    const paso = t => {
      if (anda !== n || !e) return;
      e.h += Math.min(0.1, (t - ant) / 1000) * 1.3;
      ant = t;
      const fin = e.h >= pone + 1.5;
      if (fin) {
        e.h = pone + 1.5;
        para();
      }
      aplica(!fin);
      if (fin) api.guarda();
      else requestAnimationFrame(paso);
    };
    requestAnimationFrame(paso);
  }
  h.oninput = () => {
    para();
    e.h = +h.value;
    luego();
  };
  h.onchange = () => {
    cancelAnimationFrame(espera);
    espera = 0;
    aplica(false);
    api.guarda();
  };
  caja.addEventListener('click', ev => {
    const b = ev.target.closest('button');
    if (!b || !e) return;
    const d = b.dataset,
      m = id => api.muebles().find(q => q.id === id);
    if (d.l === 'cierra') return api.cierra();
    if (d.l === 'anda') return pasaDia();
    if (d.l === 'mas') return api.anadir();
    if (d.on) return api.encender(m(d.on));
    if (d.ve) return api.elegir(m(d.ve));
    if (d.l === 'quita') {
      para();
      api.quita();
      return;
    }
    if (d.est) e.est = d.est;
    else if (d.nub) e.nub = !e.nub;
    else if (d.mira) e.mira = +d.mira;
    else if (d.enf) e.enf = +d.enf;
    else return;
    aplica(false);
    api.guarda();
  });
  return {
    // empieza a simular con esos ajustes, o deja de hacerlo con null
    pon(aj) {
      e = aj;
      para();
      aplica(false);
    },
    // han cambiado los muebles
    rehace() {
      if (e) aplica(false);
    },
    // se está arrastrando una lámpara
    lleva() {
      if (e) api.motor.ponFocos(api.muebles().flatMap(m => focosDe(m)));
    },
    // la misma hora con otros muebles, para comparar diseños
    con(muebles) {
      if (e) api.motor.ponLuz(situacion(api.motor.luzLoft, e, muebles));
    },
    para,
    get calle() {
      return s ? s.calle : null;
    },
  };
}
