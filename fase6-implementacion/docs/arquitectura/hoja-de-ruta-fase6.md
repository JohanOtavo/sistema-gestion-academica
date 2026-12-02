# Hoja de ruta de desarrollo — Fase 6

El trabajo se entrega en etapas pequeñas, cada una con alcance y revisión propios. La Fase 6 tiene
cuatro sprints de dos semanas; las etapas 1 a 4 se proponen como un sprint cada una. Los cambios de
arquitectura pueden reordenarse si una historia prioritaria o un riesgo de seguridad lo requiere.

## Etapa 0 — Análisis y base del repositorio (completada)

- Contrastar estructura, reglas, restricciones, diagramas y scripts de Fases 1–5.
- Proponer límites iniciales, convenciones del monorepo y despliegue de bajo costo.
- Preparar la [propuesta de stack](propuesta-stack-fase6.md) para cerrar ADR-008.
- Mantener pendiente el lenguaje/framework hasta registrar la decisión en ADR-008.
- Entregable: análisis, diagrama, mapa de carpetas, ADR-013 y hoja de ruta.

## Etapa 1 — Plataforma y acceso (base implementada; configuración institucional pendiente)

- Stack decidido en [ADR-008](../../../docs/adr/ADR-008-stack-tecnologico.md); evaluación en
  [propuesta de stack](propuesta-stack-fase6.md).
- Preparar arranque local reproducible, gateway, PostgreSQL, migraciones y CI básica. La base
  dockerizada de web, gateway y tres servicios ya está en construcción.
- Implementados: readiness/liveness con Actuator, endpoint de métricas Prometheus etiquetado por
  servicio, respuestas genéricas para errores inesperados y script de respaldo/restauración con
  SHA-256 y confirmación explícita antes de reemplazar datos. El ensayo aislado simuló un fallo tras
  restaurar la primera base; el reintento desde la copia consistente recuperó las tres.
- Implementados: autenticación por sesión, roles, CSRF, autorización en gateway y contratos versionados.
- Aceptación verificada: la pila arranca en un proyecto Docker aislado con volumen vacío y todos los
  servicios alcanzan estado saludable; el smoke test confirma sesión y escritura sin CSRF rechazada.
- CI automatizada añadida para los cinco repositorios: Maven verify por API y lint, TypeScript,
  Expo Doctor, compilación web, aceptación Docker y recuperación ante restauración interrumpida.
  La primera corrida en GitHub después de integrar el PR 19 terminó con los tres jobs aprobados.
- Respaldo externo opcional: AWS S3 con SSE-KMS usando las credenciales del entorno y sin claves
  estáticas en el script. No es requisito para instalar el SGA: se puede usar respaldo local y cada
  operador elige su almacenamiento y define su retención. El destino S3 crea una carpeta por fecha;
  restauración remota descarga a una carpeta temporal, valida SHA-256 y requiere confirmación antes
  de reemplazar datos. La transferencia real a un bucket queda pendiente hasta que una instalación
  configure su proveedor y destino. El despliegue actual es dedicado a una institución; SaaS con
  múltiples instituciones y aislamiento por tenant requiere una etapa de arquitectura adicional.
- Criterio original: instalación limpia documentada, servicio saludable, credenciales no versionadas,
  migración reversible o con procedimiento de recuperación y acceso no autorizado denegado.

## Etapa 2 — Personas y oferta académica (Sprint 2, base funcional implementada)

- Implementar altas, consulta, modificación e inactivación de estudiantes/docentes.
- Implementar períodos, cursos, cupo y asignación de docente con reglas RN correspondientes.
- Implementados: CRUD y filtros de personas, períodos/cursos, docentes validados por servicio, cupos y
  protección administrativa en gateway. Aceptación base: datos únicos, inactivación lógica y rol.

## Etapa 3 — Matrícula y listas (Sprint 3, base funcional implementada)

- Implementar registro/cancelación de matrícula y lista de clase en `academic-service`.
- Conservar atomicidad, cupo, no duplicidad, estudiante activo, período vigente y tope por período.
- Implementados: matrícula y cancelación con historial; las operaciones bloquean curso/estudiante para
  respetar cupo, no duplicidad y el límite de cursos. La prueba aislada lanza dos matrículas simultáneas
  contra un cupo y verifica una respuesta exitosa y un conflicto, con una sola plaza ocupada.
- Implementado: las órdenes HTTP de matrícula y cancelación exigen `Idempotency-Key`, persisten el
  hash del comando y la respuesta; un reintento válido reproduce el resultado y reutilizar una clave
  con otro contenido devuelve conflicto. La aceptación también verifica solicitudes concurrentes al
  último cupo.
- Las pruebas de unidad de `IdempotencyKeys` validan formato de clave y hash estable ligado al
  comando; la aceptación Docker comprueba reintento HTTP, reutilización con contenido distinto y
  concurrencia real de cupos.

## Etapa 4 — Notas e interfaz operativa (Sprint 4, base funcional implementada)

- Implementar cortes, registro y modificación de notas, auditoría y cálculo de nota definitiva.
- Completar flujos web de administrador, docente y estudiante con adaptación desde 360 px.
- Aplicar catálogo de errores, seguridad, accesibilidad, observabilidad y respaldo/restauración.
- Implementados: cortes con ponderaciones que suman 100%, registro/corrección atómica con auditoría,
  nota parcial/final, aprobación desde 3.0 al cerrar el período, promedio ponderado por créditos y
  rutas de docente/estudiante limitadas por sesión y persona en gateway. La app incluye libro de notas
  docente, configuración administrativa de cortes y consulta estudiantil con PENDIENTE.
- Mejoras añadidas: logout invalida la sesión en servidor; las vistas docente y estudiante toman logo
  y colores institucionales; controles de notas y ponderaciones tienen nombres accesibles y espacio
  táctil ampliado; el editor informa y bloquea cambios cuando ya existen notas. Las vistas de
  administración, personas y academia incluyen roles de botones, nombres accesibles en campos,
  estados seleccionados en navegación/filtros y acciones contextualizadas por cuenta o persona. Se
  completó una revisión estática de etiquetas y jerarquía de títulos; falta validar manualmente todas
  las pantallas con VoiceOver/TalkBack y teclado en los dispositivos de destino.
- Verificación del cliente: `npx expo lint` y `npx tsc --noEmit` completan sin errores. La exportación
  web se construye dentro de Docker, el contexto excluye dependencias y cachés locales, y Nginx entrega
  el prototipo con respuesta HTTP 200 en `localhost:8089`.
- Verificación de flujos: `infra/scripts/acceptance.ps1` crea un stack Docker aislado y valida sesión,
  CSRF, roles, CRUD, concurrencia, idempotencia, aislamiento de datos de docente/estudiantes y nota
  ponderada. `infra/scripts/restore-drill.ps1` comprueba fallo parcial, recuperación, y validación de
  integridad en PostgreSQL separado. Ambos ensayos terminaron correctamente. Los cuatro servicios
  Spring tienen pruebas unitarias versionadas (cinco pruebas en total hasta este corte).
- Aceptación: un docente solo cambia sus cursos, el estudiante solo ve sus datos, notas y promedio
  corresponden al cálculo manual y el despliegue se reconstruye siguiendo la guía.

## Fuera del MVP inicial

Boletines PDF, reportes de ocupación, tableros, exportación avanzada, matrícula de autogestión y
servicio de reportes separado quedan sujetos a la prioridad marcada en Fase 2. No se expandirá el
alcance de MVP para justificar una arquitectura más compleja.

## Definition of Done por etapa

- Requerimientos y reglas relacionados identificados con sus IDs.
- Código, contratos y migraciones pertenecen al componente dueño; no hay acceso cruzado a tablas.
- Validaciones de seguridad y errores respetan los requisitos escritos.
- Se documenta cómo levantar y revisar el bloque desde un entorno limpio.
- El bloque queda en uno o varios commits descriptivos, sin incluir archivos locales ajenos a la
  etapa.
