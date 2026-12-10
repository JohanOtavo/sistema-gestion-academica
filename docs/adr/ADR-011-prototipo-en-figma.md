# ADR-011: Prototipo navegable en Figma, con versión web complementaria

- **Estado:** Aceptada
- **Fecha:** 2026-10-15
- **Decidido por:** Jannier Johan Otavo
- **Relacionado con:** ADR-001, ADR-006, RE-03, RE-06, RNF-11, RNF-12, Fase 5, Fase 6

## Contexto

La Fase 5 pide un prototipo navegable y la institución lo exige **en Figma**. La herramienta queda
fijada, pero quedan abiertas dos preguntas que sí hay que decidir.

La primera es cómo se arma el archivo. Son 22 pantallas que comparten barra superior, menú lateral,
tablas, formularios y mensajes. Armarlas como dibujos independientes —cada pantalla con sus propias
cajas y sus propios colores escritos a mano— funciona para las tres primeras y se desmorona en la
décima: cambiar el azul institucional o el alto de una fila obliga a repasar las 22, y lo que se
olvida no avisa.

La segunda es más incómoda. Dos requerimientos de interfaz **no se pueden verificar en Figma**:
RNF-11 exige que no haya desplazamiento horizontal desde 360 píxeles y RNF-12 fija una relación de
contraste mínima. Un frame tiene el ancho que uno le dibujó, no se adapta, y su contraste no se
calcula contra un fondo real. Eso no se arregla eligiendo mejor la herramienta de diseño: un
archivo de diseño se mira, no se mide.

## Decisión

Construir el prototipo en Figma sobre tres mecanismos de la propia herramienta, y no como dibujos
sueltos: **auto layout** en cada frame, **estilos** de color y texto, y **variables** para la
paleta y la escala de espaciado. Los componentes del sistema de diseño se definen una vez y se
reutilizan en las 22 pantallas.

Para verificar RNF-11 y RNF-12, construir una **versión web en HTML y CSS** con las mismas pantallas.
Figma sigue siendo el prototipo principal solicitado por la institución; la versión web se conserva
como complemento navegable, adaptable y fácil de abrir desde el repositorio.

## Consecuencias

Se vuelve más fácil:

- **Mantener la coherencia.** El sistema de diseño vive en estilos y variables, no repetido pantalla
  por pantalla. Cambiar un token cambia las 22 a la vez.
- **Editar sin romper.** Con auto layout, alargar un nombre de curso o añadir una fila a una tabla
  reacomoda el contenedor en lugar de descuadrar la pantalla.
- **Presentar.** El botón Presentar recorre el prototipo con las 142 conexiones y sus transiciones,
  que es exactamente lo que la institución va a revisar.
- **Verificar la accesibilidad con un número.** La medición en el navegador da un valor, no una
  impresión.

Se vuelve más difícil:

- **Arrancar.** Montar componentes, estilos y variables antes de la primera pantalla cuesta más que
  dibujarla directamente. Se recupera a partir de la tercera.
- **Revisar los cambios.** Un archivo de Figma no tiene diff: para saber qué cambió entre dos
  versiones hay que mirarlas. Es el precio de la herramienta exigida, y contrasta con ADR-006, que
  justamente eligió texto para los diagramas por esta razón.
- **Mantener dos representaciones.** Figma y HTML requieren coordinación cuando cambian las
  pantallas. Figma conserva la autoría visual y los flujos requeridos; HTML facilita la revisión
  directa, la adaptación de ventana y la inspección desde el repositorio.

## Alternativas consideradas

**Dibujar cada pantalla como cajas sueltas, sin componentes ni estilos.** Descartada por lo dicho en
el contexto: es más rápido al principio y se vuelve impagable a la décima pantalla, porque cada
cambio del sistema de diseño hay que repetirlo 22 veces a mano.

**Entregar solo HTML y CSS.** Se descarta porque no cumple el requisito institucional de presentar
el prototipo en Figma.

**Entregar Figma y HTML complementarios.** Se conserva Figma como referencia principal y HTML como
vista accesible desde el repositorio. Los cambios de interfaz deben reflejarse en ambas versiones.

**Mapa de pantallas en PlantUML.** Descartada como entregable principal porque la rúbrica pide un
prototipo **navegable**, y un diagrama no se recorre. Se conserva como complemento: los bocetos de
las figuras 3 y 4 de la Fase 5 están hechos así, y fijan la estructura antes de dibujar nada.
