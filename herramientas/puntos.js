// Puntos marcados a ojo en cada foto: [nombre, x, y], con x, y en píxeles de la foto ya preparada.
// Los nombres salen del plano; «node herramientas/encajar.mjs --puntos» da la lista. También vale poner
// las coordenadas reales [x, altura, z] en metros en lugar de un nombre.
// Con seis u ocho puntos bien repartidos por foto sobra, mejor si no están todos en la misma pared.
export const PUNTOS = [
  {
    id: 'entrada',
    nombre: 'Entrada',
    puntos: [
      ['esquina 1 suelo', 446, 700.2],
      ['esquina 2 suelo', 1201.7, 698],
      ['esquina 1 techo', 437.8, 289.8],
      ['esquina 2 techo', 1218.2, 304.6],
      ['columna 0 esquina 1 suelo', 1044, 829.3],
      ['columna 0 esquina 0 suelo', 1063.2, 848.3],
      ['columna 0 esquina 3 suelo', 1129.4, 847.5],
      ['ventana 2 izq arriba', 298, 289.8],
      ['ventana 2 der arriba', 395.1, 334.8],
    ],
  },
  {
    id: 'ladrillo',
    nombre: 'Ladrillo',
    puntos: [
      ['esquina 0 suelo', 879, 671],
      ['esquina 0 techo', 878.6, 297.7],
      ['columna 0 esquina 2 suelo', 391.5, 1085.3],
      ['columna 0 esquina 1 suelo', 510.1, 1067.1],
      ['ventana 1 izq arriba', 1148.5, 289.1],
      ['ventana 1 der arriba', 1425, 220],
      ['ventana 0 izq arriba', 920, 346.5],
      ['ventana 0 der arriba', 1045, 315.2],
      ['viga 0 esquina 0 abajo', 1464.1, 155.5],
      ['viga 0 esquina 1 abajo', 1533.2, 135.1],
    ],
  },
  {
    id: 'ventanas',
    nombre: 'Ventana',
    puntos: [
      ['columna 0 esquina 2 suelo', 549, 868.5],
      ['columna 0 esquina 1 suelo', 603.4, 884.9],
      ['columna 0 esquina 0 suelo', 659.4, 863.6],
      ['cuarto 0 esquina 1 suelo', 995, 725.1],
      ['cuarto 0 esquina 1 techo', 1006.6, 221],
      ['cuarto 0 esquina 0 suelo', 1136.5, 671.1],
      ['cuarto 0 esquina 0 techo', 1152, 271.9],
      ['viga 0 esquina 2 abajo', 258, 212.5],
      ['viga 0 esquina 3 abajo', 314.8, 222.5],
    ],
  },
  {
    id: 'rincon',
    nombre: 'Rincón',
    puntos: [
      ['esquina 1 techo', 67.8, 268.3],
      ['columna 0 esquina 1 suelo', 848.3, 795.5],
      ['columna 0 esquina 0 suelo', 879.3, 809.3],
      ['columna 0 esquina 3 suelo', 929.6, 802.3],
      ['cuarto 0 esquina 1 suelo', 1481.3, 1067.1],
      ['viga 0 esquina 3 abajo', 1212, 286.4],
      ['viga 0 esquina 2 abajo', 1175.1, 293],
      [[5.015, 0.9, 4.98], 1160.8, 613.4],
    ],
  },
];
