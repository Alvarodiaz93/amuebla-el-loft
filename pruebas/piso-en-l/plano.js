// Piso de pruebas: en L, con una pared oblicua, balcón, columna redonda, techo bajo y la cocina en otra pared.
// Sirve para comprobar que la app no depende de ningún piso concreto.
export const PLANO = {
  id: 'en-l',
  alto: 2.55,
  contorno: [
    [0, 0],
    [6.5, 0],
    [6.5, 3.2],
    [10, 3.2],
    [10, 6.6],
    [8.6, 8],
    [0, 8],
  ],
  suelo: { material: 'parquet', color: '#8d6f4e' },
  techo: { color: '#f2f0ec' },
  pared: { color: '#efeeea' },
  paredes: { 5: { material: 'hormigon', color: '#a7a39c' } },
  huecos: [
    { tipo: 'ventana', en: 3, a: 0.6, b: 2.8, y0: 0.9, y1: 2.3 },
    { tipo: 'ventana', en: 4, a: 0.4, b: 1.5, y0: 0.9, y1: 2.3, hojas: 1 },
    { tipo: 'ventana', nombre: 'la puerta del balcón', en: 5, a: 4.2, b: 6, y0: 0, y1: 2.2 },
    {
      tipo: 'puerta',
      nombre: 'la puerta de entrada',
      entrada: true,
      en: 6,
      a: 3.1,
      b: 4,
      alto: 2.05,
      bisagra: 'b',
      abre: 'dentro',
      color: '#6b4a32',
    },
  ],
  cuartos: [
    {
      nombre: 'el baño',
      contorno: [
        [0, 0],
        [2.4, 0],
        [2.4, 2],
        [0, 2],
      ],
      huecos: [
        {
          tipo: 'puerta',
          nombre: 'la puerta del baño',
          en: 1,
          a: 0.6,
          b: 1.35,
          alto: 2.05,
          bisagra: 'a',
          abre: 'fuera',
        },
      ],
      dentro: [
        { tipo: 'banera', x: 0.38, z: 1, w: 0.7, d: 1.7 },
        { tipo: 'vater', x: 1.3, z: 0.42, giro: 0 },
      ],
    },
  ],
  fijos: [
    { tipo: 'columna', x: 5.2, z: 4.6, radio: 0.18 },
    { tipo: 'radiador', en: 3, a: 0.8, b: 2.4, y0: 0.1, y1: 0.6 },
    { tipo: 'caja', nombre: 'el armario empotrado', x0: 6.5, x1: 7.4, z0: 3.2, z1: 3.8, y1: 2.55 },
    {
      tipo: 'cocina',
      en: 0,
      a: 2.4,
      modulos: [
        { w: 0.6, tipo: 'nevera' },
        { w: 0.6, tipo: 'cajones', alto: true },
        { w: 0.6, tipo: 'horno', alto: true },
        { w: 0.8, tipo: 'fregadero', alto: true },
        { w: 0.6, tipo: 'lavadora' },
      ],
    },
  ],
};
