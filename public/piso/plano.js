// EL PISO. Esta carpeta es lo único que cambia al pasar de un piso a otro:
//   plano.js     medidas, huecos y elementos fijos (este archivo)
//   fotos.js     las fotos y desde dónde se hizo cada una (lo escribe herramientas/encajar.mjs)
//   ejemplos.js  diseños de muestra, opcional
//   *.jpg        las fotos, preparadas con herramientas/fotos.mjs
//
// Todo en metros y visto desde arriba: x hacia la derecha, z hacia abajo, y es la altura.
// Los contornos se escriben en el sentido de las agujas del reloj y por la cara interior de los muros.
// La pared 0 va del punto 0 al 1, la pared 1 del 1 al 2, etc. Lo que va en una pared («en») se coloca
// con «a» y «b»: distancia desde el principio de esa pared hasta donde empieza y donde acaba.

const VENTANA = { tipo: 'ventana', en: 0, y0: 0.55, y1: 2.45, hojas: 3, filas: 4 };

export const PLANO = {
  id: 'inventado', // los diseños guardados y los enlaces van ligados a este nombre: cámbialo al cambiar de piso
  nota: 'Loft inventado, con fotos generadas', // texto bajo las fotos; se puede dejar vacío
  alto: 2.9,
  contorno: [
    [0, 0],
    [9, 0],
    [9, 5.6],
    [0, 5.6],
  ],

  // extractores que se pueden encender al simular el aire, con su caudal en m³/h. Las campanas de cocina van aparte
  extractores: [{ nombre: 'Extractor del baño', caudal: 90, x: 1.6, y: 2.5, z: 4.9 }],
  // zonas en las que se mide la luz y el aire. «pide»: los lux que suele hacer falta tener sobre la mesa
  zonas: [
    { nombre: 'Entrada', pide: 100, x0: 0, x1: 3, z0: 0, z1: 3.5 },
    { nombre: 'Centro', pide: 150, x0: 3, x1: 6, z0: 0, z1: 4.4 },
    { nombre: 'Fondo', pide: 100, x0: 6, x1: 9, z0: 0, z1: 5.6 },
    { nombre: 'Cocina', pide: 300, x0: 2.4, x1: 5, z0: 4.4, z1: 5.6, alto: 0.95 },
  ],
  lugar: { lat: 40.4, lon: -3.7, mira: 180, enfrente: 25 }, // hacia dónde dan las ventanas (180: sur) y qué ángulo tapa lo de enfrente

  suelo: { material: 'parquet', color: '#bda787' },
  techo: { color: '#efede9' },
  pared: { color: '#eceae5' },
  paredes: { 1: { material: 'ladrillo', color: '#99614c' } }, // las que no son como las demás

  huecos: [
    { ...VENTANA, a: 0.75, b: 2.45 },
    { ...VENTANA, a: 3.45, b: 5.15 },
    { ...VENTANA, a: 6.15, b: 7.85 },
    {
      tipo: 'puerta',
      nombre: 'la puerta de entrada',
      entrada: true,
      en: 3,
      a: 2.5,
      b: 3.4,
      alto: 2.08,
      bisagra: 'a',
      abre: 'dentro',
      color: '#34383b',
    },
  ],

  // cuartos cerrados: no se amueblan
  cuartos: [
    {
      nombre: 'el baño',
      suelo: '#c9ccca',
      contorno: [
        [0, 3.55],
        [2.3, 3.55],
        [2.3, 5.6],
        [0, 5.6],
      ],
      huecos: [
        {
          tipo: 'puerta',
          nombre: 'la puerta del baño',
          en: 0,
          a: 1.15,
          b: 1.95,
          alto: 2.05,
          bisagra: 'b',
          abre: 'fuera',
          color: '#e9e6df',
        },
      ],
      dentro: [
        { tipo: 'ducha', x: 0.47, z: 5.13, w: 0.9, d: 0.9 },
        { tipo: 'vater', x: 1.45, z: 5.28, giro: 180 },
        { tipo: 'lavabo', x: 1.95, z: 4.35, w: 0.74, d: 0.5, giro: 90 },
      ],
    },
  ],

  fijos: [
    { tipo: 'columna', x0: 5.3, x1: 5.6, z0: 3.45, z1: 3.75, color: '#a19d96' },
    { tipo: 'viga', x0: 5.31, x1: 5.59, z0: 0, z1: 5.6, y0: 2.64, color: '#a19d96' },
    { tipo: 'radiador', en: 0, a: 1.0, b: 2.2, y0: 0.1, y1: 0.48 },
    { tipo: 'radiador', en: 0, a: 6.4, b: 7.6, y0: 0.1, y1: 0.48 },
    {
      tipo: 'cocina',
      en: 2,
      a: 4.0,
      fondo: 0.6,
      encimera: 0.9,
      altos: [1.45, 2.15],
      fondoAltos: 0.35,
      color: '#dcd9d1',
      colorEncimera: '#4a4a49',
      tirador: '#1d1e20',
      // módulos desde «a»; los que llevan «alto» tienen mueble encima
      modulos: [
        { w: 0.3, tipo: 'puerta', alto: true },
        { w: 0.6, tipo: 'fregadero', alto: true },
        { w: 0.6, tipo: 'cajones', alto: true },
        { w: 0.6, tipo: 'horno', alto: true },
        { w: 0.6, tipo: 'nevera' },
      ],
    },
  ],
};
