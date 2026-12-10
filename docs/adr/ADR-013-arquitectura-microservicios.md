# ADR-013: Arquitectura inicial de microservicios para la Fase 6

> **Supersedida para el stack y la organización de código por la [ADR-014](ADR-014-springboot-react-native-repos.md).** Los límites de dominio y la consistencia transaccional documentados aquí siguen vigentes.

- **Estado:** Aceptada; stack y organización de código reemplazados por ADR-014
- **Fecha:** 2026-11-30
- **Decidido por:** Propietario del proyecto
- **Relacionado con:** ADR-003, ADR-005, ADR-008, ADR-009, RE-03, RE-05, RE-06, RNF-15, RNF-24

## Contexto

Las fases 1 a 5 del SGA entregan requisitos, modelos, scripts SQL y prototipos. El repositorio aún no
contiene una aplicación funcional de la Fase 6 y ADR-008 mantiene pendiente el lenguaje y el marco
de trabajo. La nueva estructura solicitada separa contratos, servicios, documentación,
infraestructura, interfaz y herramientas en un monorepo.

El sistema tiene una restricción transaccional central: registrar o cancelar una matrícula no debe
dejar desactualizado el cupo del curso (RNF-15; RF-30 a RF-36). El modelo actual conserva matrícula,
curso, cortes y calificaciones en PostgreSQL y sus reglas en una transacción. Además, el MVP tiene
cuatro sprints de dos semanas y una sola persona desarrolladora (RE-05 y RE-06); la operación debe
funcionar con la infraestructura de la institución y sin servidores de alto costo (RE-03).

## Decisión propuesta

Organizar el código como un monorepo con tres servicios de dominio inicialmente desplegables por
separado, una interfaz web y un punto de entrada HTTP:

1. **identity-service:** cuentas, credenciales, roles, sesión, auditoría de seguridad y
   restablecimiento de contraseña.
2. **people-service:** personas, estudiantes, docentes y datos de contacto.
3. **academic-service:** períodos, cursos, asignaciones, cortes, matrículas, calificaciones y
   auditoría académica. Mantiene dentro del mismo límite de datos las operaciones que deben ser
   atómicas, en particular la matrícula y el cupo.

`api/` alojará el gateway y los contratos HTTP versionados; `page/`, la aplicación web; `infra/`,
la definición reproducible de los servicios y PostgreSQL; `tool/`, automatización de desarrollo y
operación; `docs/`, los ADR, los diagramas y la trazabilidad. El mapa y el plan inicial están en
[`fase6-implementacion/docs/arquitectura/`](../../fase6-implementacion/docs/arquitectura/).

Cada servicio será dueño de sus tablas y migraciones. En el primer MVP pueden ejecutarse en un mismo
clúster PostgreSQL de bajo costo, pero cada servicio tendrá base lógica y credenciales propias. No
habrá claves foráneas entre bases de servicios ni escritura directa de un servicio en las tablas de
otro. Las referencias entre contextos usarán identificadores estables y contratos explícitos.

El gateway verificará tokens y aplicará controles de entrada; cada servicio seguirá autorizando sus
operaciones según rol y propietario del recurso (ADR-003). El interior de cada servicio conservará
las capas presentación/entrada, aplicación/dominio y persistencia definidas por ADR-005. La
comunicación inicial será HTTP con contratos versionados; se posponen broker, service mesh,
Kubernetes y microservicios adicionales hasta que un requisito medible los justifique.

Esta propuesta conserva el mandato de microservicios y evita separar hoy las reglas que requieren
consistencia inmediata. El stack de implementación continúa sujeto a ADR-008; esta propuesta no
elige lenguaje, framework ni proveedor de identidad.

## Consecuencias

- La interfaz, las cuentas, las personas y el núcleo académico pueden evolucionar y desplegarse con
  límites claros; la matrícula conserva consistencia local ACID.
- Se requiere documentar contratos, autenticación entre servicios, observabilidad, errores,
  migraciones y despliegues de más de una unidad.
- El clúster PostgreSQL puede compartirse para reducir costo, pero el aislamiento lógico y las
  credenciales por servicio deben configurarse desde el primer entorno.
- Las lecturas que combinan datos de varios servicios requerirán composición por el gateway o una
  vista de lectura explícita; no se resolverán con joins entre bases.
- El servicio académico será el más grande al inicio. Su división futura necesita métricas de carga,
  cambios independientes o requisitos de disponibilidad que demuestren que el costo de una
  transacción distribuida compensa.
- No se autoriza migrar las tablas actuales mecánicamente. Las reglas SQL y los datos de prueba de
  Fase 4 son la especificación de comportamiento que la implementación deberá preservar y verificar.

## Alternativas consideradas

**Un único servicio con módulos internos.** Reduce el trabajo operativo y sirve como etapa de
transición, pero no satisface la estructura de microservicios solicitada para la Fase 6.

**Un servicio por cada módulo M1–M6.** Se descarta para la primera entrega: crea seis despliegues y
distribuye la matrícula, la oferta y las calificaciones aunque hoy comparten reglas y transacciones.

**Una base compartida con tablas escribibles por todos los servicios.** Se descarta porque vuelve a
acoplar despliegues mediante el esquema y permite saltarse las reglas del servicio propietario.

**Broker y sagas desde el primer sprint.** Se posponen porque el MVP no declara una necesidad de
procesamiento asíncrono y la transacción de matrícula exige una garantía inmediata verificable.
