// Calcula desde dónde se hizo cada foto a partir de los puntos marcados en puntos.js y escribe public/piso/fotos.js.
//   node herramientas/encajar.mjs            calcula, enseña el error y guarda
//   node herramientas/encajar.mjs --puntos   lista los puntos del plano que se pueden marcar
// También deja herramientas/salida/encaje.html: cada foto con las líneas del plano encima, para comprobarlo a ojo.
import fs from 'node:fs';
import { resolver, proyecta } from './camara.js';
import { puntos, lineas } from './referencias.js';
import { PUNTOS } from './puntos.js';
import { LOFT } from '../public/piso.js';

const REF = puntos();
if (process.argv.includes('--puntos')) {
  for (const [n, p] of Object.entries(REF)) console.log(n.padEnd(30), p.join(', '));
  process.exit();
}
const carpeta = new URL('../public/piso/', import.meta.url),
  salida = new URL('./salida/', import.meta.url);

// ancho y alto de un JPEG, leídos de su cabecera
function tamano(f) {
  const b = fs.readFileSync(f);
  for (let i = 2; i < b.length;) {
    if (b[i] !== 0xff) {
      i++;
      continue;
    }
    const m = b[i + 1];
    if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m))
      return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
    i += 2 + b.readUInt16BE(i + 2);
  }
  throw new Error('No es un JPEG: ' + f.pathname);
}
const js = [],
  html = [];
for (const F of PUNTOS) {
  const [w, h] = tamano(new URL(F.id + '.jpg', carpeta)),
    marcados = F.puntos.map(([n, x, y]) => {
      const P = Array.isArray(n) ? n : REF[n];
      if (!P) throw new Error(`«${n}» no existe en el plano. Mira la lista con --puntos`);
      return { n: Array.isArray(n) ? n.join(', ') : n, P, uv: [x / w, y / h] };
    });
  const s = resolver(marcados, w / h, [LOFT.W, LOFT.D]),
    c = s.cam,
    q = [c.x, c.y, c.z, c.yaw, c.pitch, c.roll, Math.log(c.f)],
    peor = s.det.map((d, i) => [d.cm, marcados[i].n]).sort((a, b) => b[0] - a[0])[0];
  console.log(
    `${F.nombre.padEnd(12)} error medio ${s.cm.toFixed(1)} cm, el peor ${peor[0].toFixed(1)} cm (${peor[1]}). Hecha desde x ${c.x.toFixed(2)}, z ${c.z.toFixed(2)}, a ${c.y.toFixed(2)} m de altura`,
  );
  if (s.cm > 5) console.log('   Demasiado: revisa ese punto o la medida del plano');
  js.push(
    `  { id: '${F.id}', nombre: '${F.nombre}', url: 'piso/${F.id}.jpg', cam: { ${Object.entries(c)
      .map(([k, v]) => `${k}: ${+v.toFixed(5)}`)
      .join(', ')} } },`,
  );
  const L = lineas().flatMap(([A, B]) => {
    // se recorta lo que queda detrás de la cámara
    const a = proyecta(q, A, w / h),
      b = proyecta(q, B, w / h);
    if (a[2] < 0.1 && b[2] < 0.1) return [];
    const corta = (P, Q, zp, zq) => {
        const t = (0.1 - zp) / (zq - zp);
        return proyecta(
          q,
          P.map((v, i) => v + (Q[i] - v) * t),
          w / h,
        );
      },
      x = a[2] < 0.1 ? corta(A, B, a[2], b[2]) : a,
      y = b[2] < 0.1 ? corta(B, A, b[2], a[2]) : b;
    return [[x[0] * w, x[1] * h, y[0] * w, y[1] * h].map(v => v.toFixed(1))];
  });
  html.push(
    `<h2>${F.nombre}: ${s.cm.toFixed(1)} cm de error medio</h2><svg viewBox="0 0 ${w} ${h}"><image href="../../public/piso/${F.id}.jpg" width="${w}" height="${h}"/><g stroke="#00a2ff" stroke-width="${w / 700}">${L.map(l => `<path d="M${l[0]} ${l[1]}L${l[2]} ${l[3]}"/>`).join('')}</g><g fill="none" stroke="#ff2d00" stroke-width="${w / 500}">${marcados.map(p => `<circle cx="${p.uv[0] * w}" cy="${p.uv[1] * h}" r="${w / 130}"/>`).join('')}</g></svg>`,
  );
}
fs.writeFileSync(
  new URL('fotos.js', carpeta),
  `// Las fotos y desde dónde se hizo cada una. Lo escribe herramientas/encajar.mjs a partir de herramientas/puntos.js\nexport const FOTOS = [\n${js.join('\n')}\n];\n`,
);
fs.mkdirSync(salida, { recursive: true });
fs.writeFileSync(
  new URL('encaje.html', salida),
  `<!doctype html><meta charset="utf-8"><title>Encaje de las fotos</title><style>body{font:16px system-ui;margin:20px;max-width:1200px}svg{width:100%;overflow:hidden}</style>${html.join('')}`,
);
