# Arquitectura objetivo del SGA

**Estado:** propuesta de partida para Fase 6 · **Fecha:** 2026-11-30

## 1. Hallazgos del repositorio

El repositorio concluyó las fases de requisitos, UML, base de datos y prototipo. Contiene 49
requerimientos funcionales priorizados, 33 reglas de negocio, 28 requerimientos no funcionales, un
modelo para PostgreSQL 16 y scripts de esquema, reglas, vistas, datos ficticios y verificación.
También contiene un prototipo navegable en Figma y HTML/CSS. No contiene aún un backend funcional,
una aplicación frontend de producción, contenedores de servicios ni una herramienta de compilación
del producto. El stack de la Fase 6 no está decidido (ADR-008).

La especificación tiene dos fuerzas importantes para la arquitectura:

- La matrícula debe ser atómica: un fallo no puede dejar un cupo alterado sin matrícula o una
  matrícula sin cupo (RNF-15, RF-30 a RF-36).
- La solución debe poder operarse con recursos limitados; el plan asume cuatro sprints de dos
  semanas y una sola persona (RE-03, RE-05, RE-06).

Los 12 objetos de tabla actuales cubren persona, estudiante, docente, usuario, eventos y solicitudes
de seguridad, períodos, cursos, cortes, matrículas, calificaciones y auditoría académica. Las
funciones y disparadores de Fase 4 documentan el comportamiento esperado; se mantienen como
referencia, no como autorización para crear dependencias entre las bases de los nuevos servicios.

## 2. Estructura del monorepo

```text
sistema-gestion-academica/
├── fase6-implementacion/
│   ├── api/                     Gateway y contratos HTTP/OpenAPI
│   ├── app/
│   │   ├── identity-service/    Cuentas, autenticación y seguridad
│   │   ├── people-service/      Personas, estudiantes y docentes
│   │   └── academic-service/    Oferta, matrícula y calificaciones
│   ├── docs/
│   │   ├── adr/                 ADR específicos de implementación
│   │   └── arquitectura/        Diseño, diagramas y etapas
│   ├── infra/                   Docker Compose, PostgreSQL y despliegues
│   ├── page/                    Interfaz web adaptable
│   └── tool/                    Scripts repetibles de desarrollo y operación
├── fase1-epicas-historias/      Evidencia histórica de análisis
├── fase2-requerimientos/
├── fase3-modelado-uml/
├── fase4-base-de-datos/
└── fase5-mockup/                Prototipo y evidencia visual
```

Las carpetas de fases 1–5 se conservan como documentación de origen y trazabilidad. No se trasladan
ni renombran en esta primera etapa. `fase5-mockup/prototipo/` es la versión web del prototipo, no el
frontend de producción; la aplicación nueva se desarrollará bajo `fase6-implementacion/page/`.

## 3. Límites de servicio

| Servicio | Datos de los que es dueño | Responsabilidad principal |
|---|---|---|
| `identity-service` | Cuentas, credenciales, roles, eventos de seguridad y solicitudes de recuperación | Autenticación, autorización de identidad, cierre de sesión y recuperación segura |
| `people-service` | Persona, estudiante, docente y contacto | Ciclo de vida y consulta de personas, unicidad del documento e inactivación |
| `academic-service` | Períodos, cursos, cortes, matrículas, calificaciones y auditoría académica | Oferta, asignación docente, matrícula transaccional, listas, notas y promedios |
| `api` (gateway) | No es dueño de datos de negocio | Entrada HTTP única, enrutamiento, límites y correlación de solicitudes |
| `page` (web) | Estado de interfaz no persistente | Flujos de los roles administrador, docente y estudiante |

La tabla `usuario` actual enlaza directamente con `persona`. En la implementación, identidad y perfil
se vincularán mediante identificadores estables definidos en los contratos; ningún servicio
consultará tablas privadas de otro. La transición se especificará antes de implementar autenticación.

## 4. Persistencia y consistencia

PostgreSQL 16 sigue siendo el motor relacional decidido en ADR-009. Un único clúster local compartido
reduce costo operativo; cada servicio usará una base lógica y un usuario de base de datos distinto.
Los cambios de esquema y los permisos de escritura pertenecen al servicio dueño. No se crean claves
foráneas que crucen servicios.

`academic-service` conserva un solo límite transaccional para curso/cupo y matrícula en la primera
versión. La base lógica del servicio puede tener subesquemas y módulos internos para oferta,
matrícula y notas, sin convertir cada módulo en una red de llamadas. La cancelación, las matrículas
duplicadas, el límite de cursos y el cupo se verifican en el servidor dentro de la operación
transaccional correspondiente.

Las lecturas de datos propios se hacen en la base local. Las lecturas que requieren información de
otro propietario usan contratos HTTP o una proyección explícita; no se importan vistas SQL que
crucen bases. El patrón outbox, la mensajería y los modelos de lectura se incorporarán cuando un
caso de uso lo justifique, no como requisito previo para arrancar.

## 5. Seguridad y operación

- TLS desde navegador a gateway y políticas de autorización en cada servicio (ADR-003, RNF-19,
  RNF-22).
- Credenciales fuera del repositorio; variables de entorno locales documentadas y secretos de
  despliegue gestionados por el entorno.
- El gateway genera o valida `X-Correlation-Id`; el servicio registra operaciones sin incluir
  contraseñas, tokens de recuperación ni datos sensibles innecesarios.
- Los eventos de calificación y matrícula conservan actor, hora y trazabilidad (RNF-20, RNF-21).
- Docker Compose es el punto de partida de desarrollo reproducible (RNF-27). No se introduce
  Kubernetes, un broker ni un mesh para el primer MVP.
- Los respaldos y la restauración de PostgreSQL deben cubrir el clúster lógico compartido, con
  restauración verificada (RNF-16).

La tecnología de ejecución se decidirá en ADR-008 considerando el dominio real del equipo, facilidad
de pruebas, transacciones, costo y despliegue institucional. Los archivos fuente de servicios se
iniciarán después de esa decisión para no generar un esqueleto desechable.

## 6. Criterios de extracción futura

`academic-service` solo se dividirá si hay evidencia de que una parte necesita despliegue, escala,
disponibilidad o ciclo de cambio propio y puede definir su consistencia a través de una API o evento
idempotente. Si se extrae matrícula, la reserva de cupo y el alta deberán rediseñarse como saga con
compensación; una transacción local PostgreSQL ya no abarcará ambos servicios. Ese cambio requiere
un ADR, pruebas de concurrencia y revisión de los criterios RNF-15 antes de separarlo.

## 7. Referencias

- [ADR-003: autorización en el servidor](../../../docs/adr/ADR-003-autorizacion-en-servidor.md)
- [ADR-005: arquitectura en tres capas](../../../docs/adr/ADR-005-arquitectura-en-capas.md)
- [ADR-008: conjunto tecnológico pendiente](../../../docs/adr/ADR-008-stack-tecnologico.md)
- [ADR-009: PostgreSQL](../../../docs/adr/ADR-009-motor-postgresql.md)
- [ADR-013: decisión de arquitectura](../../../docs/adr/ADR-013-arquitectura-microservicios.md)
- [Fase 2: requisitos](../../../fase2-requerimientos/fase2-requerimientos.md)
- [Fase 4: modelo de datos y scripts](../../../fase4-base-de-datos/fase4-base-de-datos.md)
