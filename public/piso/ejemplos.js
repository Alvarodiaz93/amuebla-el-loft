// Distribuciones de ejemplo: [tipo, x, z, giro, opciones]. x, z: centro del mueble en metros.
// giro en grados, en el sentido de las agujas del reloj; con 0 el frente mira hacia abajo en el plano.
const NOCHE = { uso: 'noche', w: 0.42, d: 0.4, h: 0.5, cajones: 2, balda: false, lampara: true };
export const EJEMPLOS = [
  {
    id: 'b',
    nombre: 'Salón al fondo',
    muebles: [
      ['tv', 8.8, 1.6, 90, { w: 1.8, tele: '65', color: 'nogal', color2: 'negro' }],
      ['alfombra', 7.1, 1.6, 90, { w: 2.4, d: 1.9, motivo: 'rombos' }],
      ['mesita', 7.2, 1.6, 0, { forma: 'redonda', w: 0.8, d: 0.8, color: 'nogal' }],
      ['sofa', 5.55, 1.6, 270, { color: 'verde', cojin: 'arena', chaise: 'der', w: 2.4 }],
      [
        'mesa',
        3.6,
        2.2,
        0,
        {
          forma: 'redonda',
          w: 1.1,
          d: 1.1,
          patas: 'central',
          tablero: 'blanco',
          colorPatas: 'blanco',
          tipoSilla: 'tapizada',
          telaSilla: 'teja',
        },
      ],
      ['estanteria', 2.95, 0.175, 0, { w: 0.92, h: 2, d: 0.35, col: 2, fil: 5, color: 'roble' }],
      ['escritorio', 0.35, 1.0, 270, { w: 1.3, color: 'negro', tablero: 'nogal', cajonera: 'no', patas: 'u' }],
      ['planta', 8.6, 3.0, 0, { tipo: 'ficus', h: 1.7, maceta: 'antracita' }],
      ['cama', 7.7, 4.535, 180, { color: 'nogal', telaCab: 'antracita', ropa: 'blanco', cojines: 'verde' }],
      ['mesita', 8.72, 5.4, 180, { ...NOCHE, color: 'nogal' }],
      ['mesita', 6.68, 5.4, 180, { ...NOCHE, color: 'nogal' }],
      [
        'armario',
        5.67,
        5.29,
        180,
        { w: 1.28, puertas: 'abatibles', np: 2, color: 'salvia', cuerpo: 'roble', estilo: 'marco' },
      ],
    ],
  },
  {
    id: 'a',
    nombre: 'Cama al fondo',
    muebles: [
      ['tv', 0.2, 1.3, 270, { w: 1.7 }],
      ['alfombra', 2.15, 1.3, 90, { w: 2.2, d: 1.7 }],
      ['mesita', 2.15, 1.3, 90, {}],
      ['sofa', 3.95, 1.3, 90, {}],
      ['lampara', 2.95, 0.3, 0, {}],
      ['mesa', 4.2, 3.5, 0, { w: 1.6, d: 0.85 }],
      ['escritorio', 5.05, 0.36, 0, { w: 1.2, d: 0.6 }],
      ['estanteria', 6.0, 1.3, 90, { w: 1.12, col: 3 }],
      ['cama', 7.935, 1.62, 90, {}],
      ['mesita', 8.8, 0.52, 90, NOCHE],
      ['mesita', 8.8, 2.72, 90, NOCHE],
      ['armario', 7.9, 5.29, 180, { w: 2.2 }],
      ['comoda', 6.15, 5.36, 180, { w: 1.1 }],
      ['planta', 8.5, 3.85, 0, {}],
    ],
  },
];
