// Prepara las fotos del piso para la web: las endereza, las reduce y les quita los datos ocultos
// (fecha, modelo de móvil y ubicación GPS). Las originales se quedan en originales/, que no se sube al repositorio.
//   npm run fotos                 prepara todo lo que haya en originales/
//   npm run fotos -- otra/carpeta
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const raiz = path.resolve(import.meta.dirname, '..'),
  origen = path.resolve(process.argv[2] || path.join(raiz, 'originales')),
  destino = path.join(raiz, 'public/piso'),
  LADO = 1600;
if (!fs.existsSync(origen)) {
  console.log(`Pon las fotos en ${origen}`);
  process.exit(1);
}
const nombre = f =>
  path
    .parse(f)
    .name.normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
for (const f of fs
  .readdirSync(origen)
  .filter(f => /\.(jpe?g|png|webp|tiff?|heic|avif)$/i.test(f))
  .sort()) {
  try {
    // lados múltiplos de 16 y JPEG sencillo: lo más seguro para la gráfica de un móvil. Lo que sobra se recorta por abajo y por la derecha
    const a = path.join(destino, nombre(f) + '.jpg'),
      { data, info } = await sharp(path.join(origen, f))
        .rotate()
        .resize({ width: LADO, height: LADO, fit: 'inside', withoutEnlargement: true })
        .png({ compressionLevel: 1 })
        .toBuffer({ resolveWithObject: true }),
      i = await sharp(data)
        .extract({ left: 0, top: 0, width: info.width & ~15, height: info.height & ~15 })
        .jpeg({ quality: 84, progressive: false, optimiseCoding: true })
        .toFile(a);
    const m = await sharp(a).metadata();
    if (m.exif || m.iptc || m.xmp) throw new Error('quedan datos ocultos');
    console.log(
      `${f} → public/piso/${nombre(f)}.jpg, ${i.width} x ${i.height}, ${Math.round(i.size / 1024)} KB, sin datos ocultos`,
    );
  } catch (e) {
    console.log(
      `${f}: no se ha podido preparar (${/heif|heic/i.test(e.message) ? 'es HEIC; guárdala como JPG' : e.message})`,
    );
    process.exitCode = 1;
  }
}
