# Diseño del sitio de documentación

Especificación para construir el sitio. La estructura sigue la de un sitio
de documentación de referencia: de ahí salen la distribución, las medidas y
el estilo editorial. Los textos, el logo, las imágenes y los contenidos son
de Olibia.

**Lo visual sale del design system de Olibia** (`@biaenergy/ui`): colores,
tipografía, botones, sombras y el chat de Oli. El DS es privado, así que el
sitio no lo importa: copia sus valores, con el nombre del token al lado en
`app/globals.css`. Si el DS cambia un valor, se cambia aquí también.

Medidas de la estructura tomadas el 3 de diciembre de 2026 a 1440 x 900. El
paso al design system de Olibia y las secciones, del 4 de diciembre de 2026.

## Armazón

```text
┌──────────── 280 ───────────┬──────────────────────────────────────────────┐
│ ◐ │ Docs               (⌕) │ Sección / Página        (☼) [Copiar ▾] (CTA) │ 64
├────────────────────────────┼──────────────────────────────────────────────┤
│ Grupo                      │        ┌──── 650 ────┐   76   ┌─── 250 ───┐   │
│  ▪ Página                  │   92   │ H1          │        │ En esta    │   │
│  ▪ Página activa           │        │ Resumen     │        │ página     │   │
│    ├ Subpágina             │        │ Imagen      │        │            │   │
│    └ Subpágina             │        │ H2 ...      │        │            │   │
│ Grupo                      │        └─────────────┘        └────────────┘   │
│  ▪ Página                  │                                              │
├────────────────────────────┤                                              │
│ ▪ Documentación            │                                              │
│ ▪ Developers          │                                  ( ◡ Oli )   │
│ ▪ Aprende  ▪ Soporte       │                                              │
└────────────────────────────┴──────────────────────────────────────────────┘
```

### Barra lateral

- Fija a la izquierda, 280 px de ancho, todo el alto, borde derecho de 1 px.
- **Cabecera** de 64 px con borde inferior: isotipo de 20 px a 24 px del
  borde, una línea vertical fina, la palabra «Docs» (18 px, peso medio) y, a
  la derecha, un botón redondo de 32 px con borde y una lupa (abre la
  búsqueda).
- **Zona con scroll.** Grupos separados por unos 28 px.
  - Rótulo del grupo: 13 px, color terciario, a 22 px del borde.
  - Ítem: fila de 33 px; ícono de 16 px a 22 px del borde; texto a 50 px,
    Inter 14 / 20 (`paragraph-sm` del DS), color secundario.
  - Ítem activo: texto primario y más peso, ícono relleno.
  - Subpáginas: solo se ven bajo el ítem activo, alineadas a 50 px, con
    líneas de árbol (una vertical a 30 px y un codo por fila).
  - Un degradado tapa el final de la lista sobre el pie.
- **Pie** fijo abajo, con borde superior: las secciones y soporte, con ícono
  (fila de 36 px, ícono a 25 px, texto a 53 px, Inter 14 / 20). La sección abierta va
  en primario con el ícono relleno.

### Secciones

El pie cambia de sección y el menú de arriba sigue a la sección elegida
(`spaces` en `lib/site.ts`).

| Sección | Dirección | Menú de arriba | Contenido |
| --- | --- | --- | --- |
| Documentación | `/docs/{área}` | Sus cuatro áreas, con ícono; la abierta va marcada | Cómo se usa Olibia día a día, por área: General, CRM, Servicio al cliente y Analytics. Todavía vacías |
| Developers | `/` y todas las páginas de hoy | El de «Organización del menú» | Todo lo que está escrito |
| Aprende | `/learn` | Su nombre y «Esta sección llega pronto» | Cursos y videos cortos. Todavía vacía |
| Changelog | `/changelog` | Una fila por entrega: el punto de su producto, el título y la fecha | Lo nuevo en Olibia, producto por producto |
| Ahora | `/now` | Su nombre y una línea | Lanzamientos, notas del equipo y lo último del changelog |
| Pedir ayuda | `NEXT_PUBLIC_SUPPORT_URL` (por defecto, los issues del repo) | No tiene | Un enlace, no una sección |

Developers se queda en la raíz para no cambiar ninguna dirección que ya
circule.

**El pie se puede minimizar** (pedido del 5 dic 2026). La primera fila del
pie abre o minimiza la lista de secciones. Abierta dice «Secciones» en
terciario, con una flecha hacia abajo. Minimizada, esa misma fila muestra la
sección en la que se está (su ícono lleno y su nombre, en primario) y la
flecha apunta hacia arriba: siempre se ve dónde se está. La lista se cierra
hacia abajo en 220 ms y el pie queda en 56 px. El estado se recuerda en el
navegador (`lib/sections.ts`) y un script del `<head>` lo pone en `<html>`
(`data-sections`) antes de pintar, para que la barra no salte al cargar.

**El menú baja animado** (pedido del 5 dic 2026). Al elegir una sección en el
pie, el menú de arriba entra desde arriba: cada fila cae 14 px y aparece, una
tras otra (220 ms por fila, 45 ms entre filas; después de la décima entran
juntas). Solo pasa al cambiar de sección durante la visita: en la primera
carga el menú aparece quieto, y moverse dentro de una sección no lo repite.
Con movimiento reducido no hay animación. El pie no se mueve nunca: antes
Documentación se desplegaba ahí mismo y empujaba las filas hacia arriba.

Documentación es la única sección con áreas: en el pie lleva una flecha a la
derecha y abre la primera área (`/docs` lleva a General). Sus áreas son el
menú de arriba, así que ahí mismo se ve en cuál se está, y las migas dicen
«Documentación / CRM».

Una sección vacía muestra en el contenido un estado vacío limpio, sin Oli
(pedido del 4 dic 2026): el ícono de la sección en una caja de 44 px con borde
y el degradado de los íconos del contenido, el título en Season Mix de 24 px,
una línea en terciario y un solo botón secundario, «Ir a Developers».

### Barra superior del contenido

- 64 px, borde inferior, pegada arriba.
- Izquierda, a 24 px de la barra lateral: migas «Sección / Página» en 15 px;
  la sección en terciario, la barra en terciario y la página en primario. En
  la portada de una sección dice solo su nombre («Developers»).
- Antes de las migas van siempre dos flechas de 28 px, atrás y adelante, sin
  borde y en terciario, en todas las páginas: recorren el historial de la
  pestaña dentro del sitio y se apagan cuando no hay a dónde ir. En una
  página abierta por un enlace directo, «Atrás» sube a la portada de su
  sección. En un artículo de «Ahora», la miga «Ahora» es un enlace a la
  portada.
- **Cambiar de página no anima el desplazamiento.** `<html>` lleva
  `data-scroll-behavior="smooth"`: el desplazamiento suave queda para las
  anclas de una misma página y, al navegar, la página nueva abre arriba de
  una vez. Sin esa marca, Next anima el salto y la página nueva puede quedar
  a media altura.
- Derecha: botón redondo de 32 px con borde para cambiar el tema; botón
  partido «Copiar página» (píldora con borde, ícono y texto de 14 px, y un
  segmento con flecha que abre: copiar como Markdown, ver como Markdown,
  abrir en Claude); y la llamada a la acción, el botón primario del DS: 32 px,
  esquinas de 10 px, fondo `primary-base` (negro en claro, blanco en oscuro),
  14 px y peso 500.
- En la portada no aparece «Copiar página».

### Contenido

- La columna empieza a 92 px de la barra lateral y mide 650 px.
- El título queda a 48 px de la barra superior.
- A la derecha, tras 76 px, el índice «En esta página»: 250 px, pegado a
  109 px del borde superior.
- La portada usa todo el ancho (976 px = 650 + 76 + 250), sin índice.

## Tipografía

**Season Mix solo para el primer título de cada página** (el de la portada,
el H1 de cada página y el de una sección vacía) y para el saludo de Oli. Todos
los demás títulos van en Inter, también los de 20 px o más: es una excepción
a la regla R21 del DS, pedida para este sitio (4 dic 2026). Monoespaciada para
código y atajos.

**Prueba (4 dic 2026): los títulos en Inter van a peso 590, como en la
referencia** (Inter Variable, 20 / 27, 590, -0.24 px). El DS
limita Inter a 500 (R21); el resto del texto sigue en 400 y 500. Si la prueba
convence, se propone cambiar la regla en el DS.

Season Mix es una fuente con licencia comercial y la del repo del DS es de
prueba: este repo, que es público, no la incluye. `scripts/sync-fonts.mjs` la
copia desde el repo del DS cuando está en la máquina (antes de `dev` y de
`build`); sin él, los títulos salen en Inter. **Antes de desplegar el sitio
hace falta la licencia web de Season Mix**, o los títulos quedan en Inter.

| Pieza | Fuente | Tamaño / interlínea | Peso | Espaciado | Color |
| --- | --- | --- | --- | --- | --- |
| Título de la portada | Season Mix (title-h3) | 40 / 48 | 500 | -0.01 em | primario |
| Título de página (H1) | Season Mix (title-h4) | 32 / 40 | 500 | -0.005 em | primario |
| H2 | Inter | 24 / 32 | 590 (prueba) | -0.012 em | primario |
| H3 | Inter | 20 / 27 | 590 (prueba) | -0.012 em | primario |
| H4 | Inter | 15 / 24 | 590 (prueba) | -0.165 px | primario |
| H2 de la portada | Inter | 20 / 27 | 590 (prueba) | -0.012 em | primario |
| Menú de la izquierda y pie (paragraph-sm) | Inter | 14 / 20 | 400; activo, 500 | -0.02 em | secundario; activo, primario |
| Título de tarjeta | Inter | 15 / 24 | 500 | -0.165 px | primario |
| Cuerpo y resumen | 15 / 24 | 400 | -0.165 px | secundario |
| Resumen de la portada | 15 / 24 | 400 | -0.165 px | terciario |
| Índice de la página | 13 / 19.5 | 400 | normal | terciario; activo, primario |
| Código en línea | 13.125 | 400 | normal | primario |

## Color

Claro por defecto, como Olibia, con botón para pasar a oscuro. El tema se
recuerda. Los valores son los del DS; entre paréntesis, su token. El oscuro es
más negro que el del DS (pedido del 4 dic 2026): el fondo es el `#0A0A0A` que
el DS usa en sus compuestos en oscuro, y cada superficie sube un escalón.

| Token del sitio | Claro | Oscuro |
| --- | --- | --- |
| Fondo | `#FFFFFF` (bg-white-0) | `#0A0A0A`, más negro que el bg-white-0 del DS (`#171717`) |
| Superficie (tarjetas, notas, marco de imagen) | `#FAFAFA` (bg-weak-50) | `#111111` |
| Fondo de código | `#F5F5F5` (neutral-100) | `#171717` (bg-white-0) |
| Borde | `#EBECEF` (stroke-soft-200) | `#222222` |
| Texto primario | `#171717` (text-strong-950) | `#FFFFFF` (text-strong-950) |
| Texto secundario (cuerpo) | `#333333` (neutral-700) | `#D1D1D1` (neutral-300) |
| Texto terciario | `#5C5C5C` (text-sub-600) | `#A3A3A3` (text-sub-600) |
| Texto suave (pistas) | `#A3A3A3` (text-soft-400) | `#7B7B7B` (text-soft-400) |
| Llamada a la acción | fondo `#171717`, texto blanco (primary-base) | fondo blanco, texto `#0A0A0A` |
| Acento | `#647DEF`, el azul de marca: solo en el foco y la selección | igual |
| Métodos de la API | GET `#1FC16B`, POST `#3579D8`, PUT y PATCH `#FA7319`, DELETE `#FB3748` (estados del DS) | igual |

El cuerpo de la prosa va en `neutral-700` y no en `text-sub-600` para que el
terciario (menú, resúmenes, índice) siga pasando el contraste AA sobre blanco.

## Piezas del contenido

- **Resumen.** Una sola frase bajo el título, a 24 px.
- **Imagen o video de portada.** A 32 px del resumen, 650 px de ancho,
  esquinas de 12 px. La captura va dentro de un marco con un aire de unos
  29 px, y en ese aire se ve el degradado principal de Olibia (celeste y
  bruma arriba; morado, rojo coral y rosa abajo), el mismo de la paleta core
  del DS. Va en dos capas (`public/backdrops/`, de `npm run gen:backdrops`):
  el color, que se amplía sin perder nada, y un grano que se repite a su
  tamaño real para verse nítido en cualquier pantalla. Hay un color por tema:
  en oscuro, el mismo cielo de noche (la bruma baja a azul profundo y los
  colores quedan como brillos). `data-spot` (de 0 a 3) mueve el encuadre para
  que dos marcos seguidos no se vean iguales. Desaparece con colores forzados.
- **Íconos del contenido.** Los de las tarjetas (portada y páginas) y el del
  estado vacío se rellenan con el degradado de Olibia en miniatura: un fondo
  celeste y, encima, sus manchas (coral y durazno abajo a la izquierda, rosa
  a la derecha y un toque índigo). No es un degradado en línea: a 20 px un
  degradado de celeste a coral se lee morado, y lo que se busca es que se
  vean el celeste arriba y los cálidos abajo. En claro `#2f95d8`, `#e8553f`,
  `#e0508f`, `#5a48c8`, `#f08a4b`; en oscuro `#aed8f5`, `#f0624f`, `#e878b6`,
  `#8a7cf5`, `#ffb37a`. Se define una vez (`IconTintDefs` en
  `components/icons.tsx`) y también pinta los dibujos de «Ahora». Donde hace
  falta una línea (lo leído en la línea de tiempo del changelog, el borde de
  las frases destacadas) va `--tint-stops`: celeste, rosa y coral. Los del
  menú y los de la interfaz (flechas, copiar, el más de las preguntas) siguen
  neutros.
- **H2.** 72 px arriba (la referencia usa 56; se separó más para que cada
  sección se lea como un bloque); el párrafo que sigue, a 12 px.
- **H3.** 40 px arriba, pegado a su sección; el párrafo que sigue, a 6 px.
- **Párrafos.** 16 px entre sí.
- **Listas.** Sangría de 24 px, filas de 32 px. En las numeradas, el número
  en secundario.
- **Enlaces.** Subrayados, en primario. Sin color de acento.
- **Nombres de la interfaz.** En peso 500 y primario. Las rutas de
  menú con `>`: **Configuración > Developers**.
- **Atajos de teclado.** Una cajita con borde de 1 px, esquinas de 4 px,
  monoespaciada de 13 px. Las combinaciones, una cajita por tecla.
- **Código en línea.** Como en la referencia (medida el 5 dic 2026: fondo
  `#1c1c1f` con borde `#34343a` sobre `#08090a`): borde de 1 px, un fondo un
  escalón sobre la página, esquinas de 4 px, 1 px por 3 px de relleno y el
  texto en primario. Claro: fondo `#f5f5f5`, borde `#e5e5e5`. Oscuro: fondo
  `#1c1c1c`, borde `#333333`. Dentro de una nota va sobre el fondo de la
  página. Si se parte en dos líneas, cada pedazo lleva su borde.
- **Bloque de código.** Fondo de superficie, borde de 1 px, esquinas de
  8 px, pestaña con el lenguaje o el nombre del archivo y botón de copiar.
- **Nota.** Caja con fondo de superficie, borde de 1 px, esquinas de 8 px y
  16 px de relleno. Sin ícono ni color: el texto arranca directo. Puede
  llevar listas.
- **Tabla.** Encabezado en terciario de 13 px, filas con borde inferior,
  sin fondo.
- **Preguntas frecuentes.** Al final de la página, cada pregunta se
  despliega.
- **Anterior y siguiente.** Al pie, dos tarjetas con 16 px de relleno.
- **Rejillas que sobresalen.** Las tarjetas y «Anterior / Siguiente»
  sobresalen 17 px a cada lado solo donde queda aire (de 732 a 1303 px y
  desde 1338 px); en la referencia de la API, nunca. Así ninguna tarjeta queda
  a menos de 24 px del borde.
- **Índice de la página.** Un riel vertical de 1 px a la izquierda; una
  barrita de 2 px en primario marca la sección activa. Los H3 van con 12 px
  de sangría. Filas con 4 px de relleno vertical.

## Changelog

Página propia (`app/changelog`, `components/changelog`), con el contenido en
`lib/changelog.ts`. Es una columna de entradas con fecha, título, imagen y
texto; la línea de tiempo y los filtros
por producto son de Olibia. **Las cuatro entradas de hoy son de ejemplo.**

- **Título** de 40 px en Season Mix y una línea de resumen, como la portada.
- **Filtros por producto.** Un botón por producto (CRM, Analytics, Servicio
  al cliente, Developers, Oli) más «Todo»: 30 px de alto, radio 8, borde de
  1 px, el punto de color del producto y cuántas entregas tiene. Encendido:
  fondo de hover, borde más fuerte y texto primario. Elegir uno esconde las
  entradas de los demás y queda en la dirección (`?producto=crm`).
- **Un color por producto** (`--product-*`, uno por tema). Una entrega de dos
  productos lleva los dos, mitad y mitad. El color nunca va solo: siempre lo
  acompaña el nombre del producto.
- **Línea de tiempo.** Se queda pegada bajo la barra superior mientras se
  lee. De arriba abajo:
  - un rótulo con los puntos, el título y la fecha de la entrada que se está
    leyendo, que se desliza hasta ella;
  - la línea, con un punto de 10 px por entrega (el botón mide 28 px). El
    activo crece y lleva un halo de su color. Lo ya leído, de la entrega más
    nueva hasta la activa, va con el degradado de Olibia;
  - una regla con una marca por día, más alta en los lunes y en el inicio de
    cada mes. Las marcas cercanas a la entrada activa se levantan, como una
    ola que acompaña al rótulo;
  - los meses, en mono de 10.5 px.
  Pasar el cursor por un punto muestra su entrada en el rótulo; un clic baja
  hasta ella; con las flechas del teclado se va de un punto al siguiente. Un
  punto que el filtro deja fuera queda como un aro gris y no se puede pulsar.
  La regla sale de las fechas de las entradas, no de la fecha de hoy.
- **Entrada.** A la izquierda, la fecha en mono y los productos, que
  acompañan la lectura; a la derecha, en 650 px, el título (Inter 24 / 32,
  590), la figura en su marco con el degradado de Olibia, el texto, «Mejoras y arreglos» (una
  fila por cambio, con su etiqueta) y un enlace para leer más. Una línea
  separa las entradas. Bajo 1200 px de ancho la fecha y los productos van
  arriba del título.

## Ahora

El blog de Olibia. La portada (`app/now`) es una retícula de
publicaciones, con textos y dibujos propios; cada publicación abre su
artículo (`app/now/[slug]`), que es de Olibia. El contenido vive en
`content/now/`, un archivo MDX por artículo. **Los nueve artículos de hoy son
de ejemplo.**

### Portada del blog

- **Título** de 40 px en Season Mix.
- **Pestañas** de texto en 15 px (Todo · Changelog · Lanzamientos · Del
  equipo · De la comunidad · Prensa): la activa en primario, el resto en
  terciario. «Changelog» no filtra: lleva a su página. A la derecha, un
  buscador en forma de píldora (280 × 38 px).
- **Rejilla** de tres por fila, con 48 px entre columnas y una línea
  vertical a mitad de ese espacio; dos por fila bajo 1200 px y una en celular.
- **Tarjeta.** Un marco de 16:9 con un dibujo de línea, el título (Inter
  20 / 27, 590), dos o tres líneas en terciario y, abajo, quién firma y la
  fecha. Firma un equipo, no una persona. Al pasar el cursor, el dibujo toma
  el degradado de Olibia. Un clic abre el artículo, no una página de la
  documentación.
- **Sin resultados** (una pestaña vacía o una búsqueda sin coincidencias): el
  estado vacío limpio de siempre, con «Ver todo».
- **Franja del changelog**, al final y solo sin filtros: el título en Inter de
  32 px, las cuatro entregas más nuevas sobre una línea (cada una con el punto
  de su producto, el título, dos líneas y la fecha en mono) y «Ver todo».
- **Menú de la barra lateral:** «Todo» y, bajo «Publicaciones», una fila por
  artículo con su fecha; el abierto va marcado.

### Artículo

Un artículo no se ve como una página de la documentación (pedido del 5 dic
2026): el encabezado va centrado, la letra es un punto más grande y no hay
índice a la derecha.

- **Avance de la lectura.** Una línea de 2 px bajo la barra superior, del
  color del texto (negra en claro, blanca en oscuro), que crece mientras se
  baja.
- **Encabezado centrado:** la categoría, la
  fecha y los minutos de lectura (se calculan del texto, a 200 palabras por
  minuto); el título en Season Mix de 48 / 56; el resumen en terciario de
  18 / 28, y quién firma junto al isotipo.
- **Portada que se traza sola.** El dibujo de la publicación, en grande, sobre
  una hoja con puntos dentro del marco con el degradado de Olibia. Al abrir la página se
  dibuja forma por forma (1,1 s cada una, 80 ms entre formas) con el
  degradado de Olibia. Con movimiento reducido aparece completo.
- **Texto:** una columna de 650 px centrada, Inter 16,5 / 28, con 20 px entre
  párrafos y 56 px sobre cada H2. Usa las piezas de la documentación
  (código, figuras, preguntas) más tres propias:
  - **Nota al margen** (`<Aside>`): un dato que acompaña a un párrafo. Desde
    1440 px cuelga a la derecha del texto, fuera de la columna; con menos
    ancho va entre los párrafos como una caja.
  - **Frase destacada** (`<PullQuote>`): Season Mix de 26 / 36 con una línea
    del degradado a la izquierda. Es la única letra de título fuera del
    título: es una cita, no un encabezado.
  - **Demostración** (`<PromptDemo />`): una figura que se puede tocar. Se
    elige una frase, se escribe sola y la pantalla se arma bloque por bloque.
    Se reproduce la primera vez que entra en pantalla y tiene «Otra vez».
- **Al final:** una fila que lleva a la página de la documentación del tema
  («Sigue en la documentación») y «Sigue leyendo», con las dos publicaciones
  siguientes.
- **Migas:** «Ahora / Título del artículo»; «Ahora» devuelve a la portada
  (ver «Barra superior del contenido»).
- **Enlaces al changelog.** La pestaña «Changelog», «Ver todo» y la entrega
  más nueva de la franja abren el changelog desde su título; las demás
  entregas abren su entrada.

## Portada

- Migas: «Developers».
- Título de 40 px y una línea de resumen en terciario.
- Secciones con H2 de 20 px («Lo más visto», «Explora») cada 60 px.
- Rejilla de 4 tarjetas por fila, 16 px entre ellas. Desde 1344 px de ancho
  la rejilla sobresale 20 px a cada lado de la columna, para que el texto de
  las tarjetas quede alineado con los títulos; con menos ancho no sobresale,
  para no quedar pegada al borde.
- Las columnas siguen el ancho de la sección (consulta de contenedor), no el
  de la ventana: 4 desde 960 px, 3 desde 680 px (2 si son justo cuatro
  tarjetas, para no dejar una sola abajo), 2 desde 420 px y 1 por debajo.
- Tarjeta: 242 x 280 px (alto mínimo), fondo de superficie, borde de 1 px, esquinas de
  8 px. Arriba, una zona de 148 px con un ícono de 20 px en la esquina
  (20 px de relleno); una línea; abajo, título de 15 px y descripción de
  14 px en terciario, de hasta tres líneas.

## Celular

- Barra superior con isotipo, «Docs», la llamada a la acción y el botón del
  menú. La barra lateral se abre como panel.
- Contenido con 24 px a cada lado. Sin índice de la página.

## Oli

Oli, el asistente de Olibia, flota abajo a la derecha en todas las páginas y
responde con lo que dice la documentación. Replica el chat del DS
(`@biaenergy/ui/ai`):

- **Botón flotante.** Píldora de 44 px con el avatar de Oli (28 px, con un
  vaivén suave) y «Pregúntale a Oli». En celular, solo Oli, en un círculo de
  48 px.
- **Panel.** Una tarjeta de 420 px que flota a 8 px de los bordes, a todo el
  alto, esquinas de 16 px y la sombra de los menús. En celular ocupa la
  pantalla. Queda montado al cerrarlo: la conversación sigue al cambiar de
  página y al recargar (mientras la pestaña siga abierta). Escape lo cierra.
- **Saludo** (ChatWelcome): Oli saludando (160 px, con su versión oscura),
  «Hola, soy Oli» en Season Mix de 24 px, una bajada y las sugerencias
  (PromptChip: 12 px, esquinas de 8 px, con anillo). En una página del menú
  la primera sugerencia es «Explícame esta página».
- **Mensajes** (ChatMessage): la pregunta, en una burbuja celeste
  (`bg-chat-user`) a la derecha con la esquina superior derecha recortada; la
  respuesta, sin globo, en Markdown, con enlaces a las páginas y bloques de
  código con botón de copiar.
- **Buscando** (OliThinking, simplificado): Oli camina con sus binoculares y
  una frase pasa con un brillo; cambia cada 2,6 s.
- **Compositor** (Composer flotante): caja de 16 px de radio con sombra,
  «Pregúntale a Oli…», Enter envía, y el botón primario chico (28 px) con la
  flecha; mientras responde, el de detener. Debajo: «Oli usa IA y puede
  equivocarse».
- **Errores**: una línea con el ícono de error y, si sirve, «Reintentar».
  Sin credenciales, Oli dice que todavía no está conectado.
- Los dibujos de Oli son trazo negro sobre transparente: en oscuro se
  invierten. El saludo tiene su propio archivo oscuro.

## Movimiento

- Transiciones cortas (150 ms) en color de enlaces e ítems.
- El índice de la página sigue el scroll.
- Oli: el panel entra desde la derecha (240 ms), cada mensaje sube 6 px al
  aparecer y Oli camina o medita con su hoja de cuadros.
- Buscador: entra como el Modal del DS (aparece y crece desde el 96 %, 220 ms
  con `--ease-enter`) y sale más rápido (150 ms con `--ease-exit`); el fondo
  se oscurece y se aclara a la vez. La fila elegida se desliza (100 ms). Se
  monta cerrado cuando el navegador queda libre, para que el primer clic solo
  lo abra.
- Con movimiento reducido, sin transiciones ni animaciones: Oli queda en un
  cuadro fijo.

## Estilo de redacción

Tomado de cómo escribe la referencia, llevado al español neutro.

- **Primero una definición.** Cada página abre con una frase que dice qué
  es la cosa. Ejemplo: «Una acción es un botón de la ficha que abre un
  formulario y, al confirmar, hace algo sobre el registro».
- **«Resumen» como primera sección** de una guía, con la definición ampliada
  en dos o tres frases.
- **Segunda persona y verbos en imperativo** en los pasos: «Abre», «Elige»,
  «Escribe».
- **Frases cortas** en pasos y referencia; algo más largas al explicar un
  concepto.
- **Varias formas de hacer lo mismo, en viñetas**, cada una con su atajo.
- **Pasos numerados** solo cuando el orden importa.
- **Notas** para las salvedades, nunca para lo principal.
- **Enlace al final de la sección:** «Lee más en [Permisos]».
- **Una página técnica** describe capacidades y permisos en vez de recorrer
  tareas, y remite a la referencia para el detalle.
- Sin lenguaje de venta. Sin signos de exclamación.

## Organización del menú

La referencia agrupa por momento de uso (empezar, planear, trabajar,
integraciones, administración). Olibia hace lo mismo con sus temas. La API va
antes que el SDK porque el SDK se apoya en ella, y Publicar vive dentro del
SDK porque solo las apps con código se empaquetan y se suben:

| Grupo | Páginas (las subpáginas, sangradas) |
| --- | --- |
| Empezar | Guía de inicio (Conceptos, Formas de construir) |
| Apps sin código | Acciones personalizadas · Tablas de relación · Webviews · Apps con Oli |
| API | Introducción · Autenticación · Convenciones (Paginación, Errores, Límites, Versiones) · Filtros · Acciones · Webhooks y eventos · Referencia |
| SDK | Tu primera app · Estructura del proyecto · Lugares (Página, Pestaña de registro, Widget, Acción de registro, Acción masiva, Acción de objeto, Comando, Ajustes) · Componentes · Formularios · Diálogos y avisos · Navegación · Datos · Servidor (Llamadas firmadas, Funciones) · Conexiones · CLI · Publicar (Empaquetar, Subir una app, Chequeos y aprobación, Versiones, Publicar desde CI) |
| IA y agentes | MCP Olibia: Creador de Apps · MCP Olibia · Construir con agentes · Oli |
| Administración | Developers (Llaves, Webhooks, Conexiones) · Permisos y acceso |
| Novedades | Novedades |

Ese es el menú de **Developers**. Pie de la barra lateral: Documentación ·
Developers · Aprende · Changelog · Ahora · Pedir ayuda.

«Novedades» (`/release-notes`) son las notas de versión de la API y del SDK,
para quien programa. El Changelog (`/changelog`) es otra cosa: lo nuevo de
todo Olibia, para cualquiera.
