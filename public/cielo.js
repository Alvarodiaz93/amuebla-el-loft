// El sol y el cielo a una hora dada: dónde está el sol, cuánta luz llega a cada ventana y de qué color.
// Todo en lux. Son las fórmulas de siempre para un cielo despejado o cubierto, con lo que tapa el edificio de enfrente.
import { PLANO } from './piso/plano.js';

const G = Math.PI / 180,
  sen = g => Math.sin(g * G),
  cos = g => Math.cos(g * G),
  tope = (v, a, b) => Math.max(a, Math.min(b, v)),
  mezcla = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// lat, lon: sitio. mira: hacia dónde dan las ventanas (0 norte, 90 este, 180 sur, 270 oeste).
// enfrente: hasta qué ángulo tapa el cielo lo que hay al otro lado de la calle. hora: con la que se empieza
export const LUGAR = { lat: 40.4, lon: -3.7, mira: 180, enfrente: 25, hora: 12, ...PLANO.lugar };
export const ESTACIONES = {
  invierno: ['Invierno', 355, 1],
  primavera: ['Primavera', 80, 1],
  verano: ['Verano', 172, 2],
  otono: ['Otoño', 265, 2],
}; // nombre, día del año y diferencia horaria con Greenwich
export const estacionDe = fecha => {
  const d = Math.floor((fecha - new Date(fecha.getFullYear(), 0, 0)) / 864e5);
  return d < 35 || d >= 310 ? 'invierno' : d < 126 ? 'primavera' : d < 218 ? 'verano' : 'otono';
};

// altura y rumbo del sol (grados; rumbo desde el norte hacia el este)
export function sol(hora, estacion, { lat, lon } = LUGAR) {
  const [, dia, huso] = ESTACIONES[estacion],
    B = (360 / 365) * (dia - 81),
    decl = 23.45 * sen(B),
    ecu = 9.87 * sen(2 * B) - 7.53 * cos(B) - 1.5 * sen(B), // ecuación del tiempo, en minutos
    H = 15 * (hora - huso + lon / 15 + ecu / 60 - 12),
    s = sen(lat) * sen(decl) + cos(lat) * cos(decl) * cos(H),
    alt = Math.asin(tope(s, -1, 1)) / G,
    az = Math.atan2(sen(H), cos(H) * sen(lat) - Math.tan(decl * G) * cos(lat)) / G + 180;
  return { alt, az: (az + 360) % 360 };
}
// horas a las que sale y se pone
export function horas(estacion, lugar = LUGAR) {
  const r = [];
  let a = sol(0, estacion, lugar).alt;
  for (let h = 0.05; h <= 24; h += 0.05) {
    const b = sol(h, estacion, lugar).alt;
    if (a < -0.8 !== b < -0.8) r.push(h);
    a = b;
  }
  return r;
}

// color de una luz según su temperatura, en RGB lineal y con luminancia 1
export function color(K) {
  const t = 1000 / tope(K, 1700, 20000);
  // lugar de Planck (Kim y otros, 2002)
  const x = K < 4000 ? -0.2661239 * t ** 3 - 0.2343589 * t ** 2 + 0.8776956 * t + 0.17991 : -3.0258469 * t ** 3 + 2.1070379 * t ** 2 + 0.2226347 * t + 0.24039; // prettier-ignore
  const y = K < 2222 ? -1.1063814 * x ** 3 - 1.3481102 * x ** 2 + 2.18555832 * x - 0.20219683 : K < 4000 ? -0.9549476 * x ** 3 - 1.37418593 * x ** 2 + 2.09137015 * x - 0.16748867 : 3.081758 * x ** 3 - 5.8733867 * x ** 2 + 3.75112997 * x - 0.37001483; // prettier-ignore
  const X = x / y,
    Z = (1 - x - y) / y;
  return [3.2406 * X - 1.5372 - 0.4986 * Z, -0.9689 * X + 1.8758 + 0.0415 * Z, 0.0557 * X - 0.204 + 1.057 * Z].map(v =>
    Math.max(0.002, v),
  );
}
export const lumi = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

// luz del cielo sobre el suelo de la calle con el sol bajo el horizonte: [altura del sol, lux]
const CREPUSCULO = [
  [0, 620],
  [-1, 270],
  [-2, 105],
  [-3, 36],
  [-4, 12],
  [-5, 4.5],
  [-6, 2],
  [-8, 0.4],
  [-12, 0.02],
];
function crepusculo(a) {
  for (let i = 1; i < CREPUSCULO.length; i++) {
    const [a0, e0] = CREPUSCULO[i - 1],
      [a1, e1] = CREPUSCULO[i];
    if (a >= a1) return Math.exp(Math.log(e0) + ((Math.log(e1) - Math.log(e0)) * (a - a0)) / (a1 - a0));
  }
  return 0.01;
}
const FAROLAS = 6; // lux en la fachada, de noche

// e: { h, est, nub, mira, enf }. ventanas: las del piso, con su normal hacia dentro
// Devuelve la luz que deja pasar cada ventana (lux por color) y el sol, si entra
export function cielo(e, ventanas, lugar = LUGAR) {
  const { alt, az } = sol(e.h, e.est, lugar),
    s = Math.max(0, sen(alt)),
    nub = e.nub,
    difusa = alt > 0 ? (nub ? 620 + 21000 * s : 620 + 15500 * Math.sqrt(s)) : crepusculo(alt) * (nub ? 0.6 : 1),
    directa = alt > 0 && !nub ? 127500 * Math.exp(-0.21 / Math.max(0.02, s + 0.02)) : 0,
    calle = difusa + directa * s + FAROLAS,
    // el cielo despejado es azulado; con el sol bajo, más; el nublado, casi blanco
    cCielo = color(nub ? 6600 : alt > 0 ? tope(9500 - 90 * alt, 7200, 9500) : 11000),
    cSol = color(tope(1900 + 3700 * (1 - Math.exp(-Math.max(0, alt) / 11)), 1900, 5700)),
    cFarola = color(3000),
    th = e.enf,
    // hacia dónde está el sol en el plano: x a la derecha, z hacia abajo. La ventana más grande es la que «mira»
    n = [...ventanas].sort((a, b) => b.w * b.h - a.w * a.h)[0]?.n || [0, 0, -1],
    r = az - e.mira + Math.atan2(-n[0], n[2]) / G,
    dir = [cos(alt) * sen(r), sen(alt), -cos(alt) * cos(r)];
  // si llega muy de lado, lo paran el grueso del muro, las rejas y las fachadas vecinas, y el cristal lo refleja
  const deFrente = tope((-(dir[0] * n[0] + dir[2] * n[2]) / Math.max(0.05, cos(alt)) - 0.1) / 0.3, 0, 1),
    roza = deFrente * deFrente * (3 - 2 * deFrente);
  const ven = ventanas.map(v => {
    // «fuera» es la normal de la fachada, hacia la calle
    const fuera = [-v.n[0], -v.n[2]],
      c = alt > -6 ? (dir[0] * fuera[0] + dir[2] * fuera[1]) / Math.max(0.05, cos(alt)) : 0, // 1: el sol da de frente
      visible = 1 - sen(th),
      delCielo = difusa * 0.5 * visible * (nub ? 1 : 1 + 0.55 * c),
      // lo que devuelven la calle y la fachada de enfrente, que se ilumina cuando el sol da en ella
      suelo = 0.1 * (difusa + directa * s * 0.6),
      enfrente = 0.5 * sen(th) * 0.45 * (difusa * 0.5 + directa * cos(alt) * Math.max(0, -c)),
      T = 0.72; // vidrio doble con algo de polvo
    return [0, 1, 2].map(
      k => T * (delCielo * cCielo[k] + suelo * (cCielo[k] * 0.5 + cSol[k] * 0.5) + enfrente * (cSol[k] * 0.6 + cCielo[k] * 0.4) + FAROLAS * cFarola[k]), // prettier-ignore
    );
  });
  return {
    alt,
    az,
    dir,
    ven,
    calle,
    // el sol entra si está por encima de lo que tapa el edificio de enfrente. Esa altura baja al mirar de lado
    sol: directa > 300 && roza > 0 ? cSol.map(v => v * directa * 0.72 * roza) : null,
    tapa: fuera => {
      const c = (dir[0] * fuera[0] + dir[2] * fuera[1]) / Math.max(0.02, cos(alt));
      return c <= 0.02 || Math.tan(alt * G) < Math.tan(th * G) * c;
    },
    // color del ambiente ahí fuera, para el fondo y para lo que se ve por la ventana en las fotos
    tinte: alt > 8 ? [1, 1, 1] : mezcla(alt > 0 ? [1, 0.75, 0.64] : [0.5, 0.66, 1], [1, 1, 1], tope(alt / 8, 0, 1)),
  };
}
export function texto(e, lugar = LUGAR) {
  const { alt } = sol(e.h, e.est, lugar);
  if (alt > 10) return e.nub ? 'De día, nublado' : 'De día, con sol';
  if (alt > 0) return e.nub ? 'Sol bajo, nublado' : 'Sol bajo';
  if (alt > -6) return e.h < 12 ? 'Amaneciendo' : 'Anocheciendo';
  return 'De noche';
}
