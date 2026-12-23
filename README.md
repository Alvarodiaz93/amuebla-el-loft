# Amuebla el loft

Una web para ver cómo quedaría un piso vacío antes de comprar nada. Se añaden muebles a medida, se arrastran para colocarlos y se ven en 3D, en plano y encima de fotos reales del piso.

Funciona en el móvil y en el ordenador, sin cuenta y sin servidor.

## Qué se puede hacer

- **Colocar muebles** arrastrándolos con el dedo o con el ratón. Se pegan solos a las paredes y se orientan hacia la sala.
- **Definir cada mueble**: medidas, puertas correderas o abatibles, cajones, colores, telas. No hay catálogo de tiendas, cada mueble se dibuja con las opciones elegidas.
- **Separar espacios** con paneles fijos sin obra, biombos, cortinas, cristaleras y tabiques. Los paneles y los biombos tienen varios diseños (listones rectos, girados o en doble fila, cuadrícula, cuerdas, tela) y cada uno dice cuánta luz y aire deja pasar y cuánto tapa la vista.
- **Verlo de tres formas**: maqueta 3D que se gira, plano con distancias y fotos del piso con los muebles puestos, con su perspectiva, su luz y su sombra.
- **Saber si cabe**: avisa de choques, puertas que no abren, ventanas tapadas y pasos estrechos.
- **Guardar varios diseños y compararlos** desde el mismo punto de vista.
- **Compartir un diseño por enlace**: el diseño entero viaja dentro de la dirección. Quien lo abre trabaja sobre su propia copia.

## Cómo está hecho

JavaScript sin framework ni paso de compilación, [three.js](https://threejs.org) y shaders propios.

- **La luz.** Al cargar se calcula cómo rebota la luz de las ventanas en suelo, techo y paredes. Con eso se reparten entre 16 y 24 luces pequeñas, cada una con su mapa de sombras. Mientras se mueve algo se usa un solo lote; al parar se van acumulando lotes distintos y las sombras quedan suaves.
- **Los pisos que no son una caja.** En los que tienen entrantes o mucho fondo, la luz del piso vacío se calcula al cargar en una rejilla de puntos, con seis direcciones en cada uno, y se guarda en una textura 3D.
- **Las fotos.** De unos pocos puntos marcados en cada foto (esquinas, ventanas) se calcula por mínimos cuadrados desde dónde se hizo y con qué focal. Los muebles se dibujan con esa misma cámara, la foto se oscurece donde quitan luz y lo que está delante los tapa.
- **Los muebles.** Cada tipo genera su geometría a partir de sus medidas y opciones, y declara el espacio que necesita para abrirse o usarse. Las cortinas y las puertas cerradas no cortan el paso, un tabique sí.
- **Las transparencias.** Visillos, vidrio y tabiques de la maqueta descartan en cada lote una parte distinta de sus píxeles. Al acumular los lotes el resultado es translúcido, sin ordenar nada por profundidad.
- **Los enlaces.** Solo se guarda lo que cambia respecto a un mueble recién añadido, comprimido y en base64. Un diseño de doce muebles ocupa unos 700 caracteres.

```
public/                 lo que se publica
  piso/                 EL PISO: medidas, fotos y ejemplos. Es lo único que cambia al cambiar de piso
  piso.js               convierte esas medidas en paredes, obstáculos y maqueta
  motor.js              imagen: luz, sombras, fotos y cámaras
  muebles.js            tipos de mueble, opciones y geometría
  separadores.js        panel fijo, biombo, cortina, cristalera y tabique, y cuánta luz pasa por cada diseño
  avisos.js             choques, pasos, imán a las paredes
  disenos.js            limpieza de datos y enlaces
  app.js                pantalla, gestos y diálogos
herramientas/           preparan las fotos, calculan sus cámaras y dibujan el catálogo
pruebas/                pruebas automáticas
```

## Poner otro piso

1. Escribe las medidas en `public/piso/plano.js`. Vale cualquier contorno, también en L o con paredes oblicuas. Cambia también su `id`: los diseños guardados y los enlaces van ligados a él.
   Admite ventanas (también las que se abren hacia dentro), puertas abatibles y correderas, cuartos cerrados, columnas, vigas y techos bajos, radiadores y cocinas rectas o en L. Con `sitios` se propone dónde aparece cada mueble nuevo, en orden de preferencia.
2. Deja las fotos en `originales/` (no se suben al repositorio) y ejecuta `npm install` y `npm run fotos`. Las endereza, las reduce y les quita los datos ocultos, incluida la ubicación.
3. Marca de seis a ocho puntos por foto en `herramientas/puntos.js` y ejecuta `npm run encajar`. Muestra el error en centímetros y crea `herramientas/salida/encaje.html`, con las líneas del plano sobre cada foto.
4. `npm test` comprueba que todo es coherente.

## Desarrollo

```bash
npm start                                # la web en local
npm test                                 # pruebas sin navegador
python3 pruebas/navegador.py --rapido    # pruebas en Chrome: arrastres, gestos, guardar y compartir
```

Al añadir o cambiar un tipo de mueble hay que volver a dibujar el catálogo con `python3 herramientas/catalogo.py`.

Cada cambio en `main` se publica solo en Vercel. No hay nada que compilar: se sirve la carpeta `public/`.

## Licencias de terceros

three.js, licencia MIT. Letra [Barlow](https://github.com/jpt/barlow), licencia SIL Open Font.
