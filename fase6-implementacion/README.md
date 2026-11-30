# Fase 6 — Implementación

Esta carpeta contiene todo el trabajo nuevo de implementación del SGA: arquitectura, contratos,
servicios, aplicación web, infraestructura y herramientas. Las fases anteriores permanecen en sus
carpetas históricas como fuente de requisitos y trazabilidad.

## Estado actual

**Etapa 1 — plataforma dockerizada en curso.** La base ejecutable está desplegada con Compose. El
servicio de identidad administra sesiones y cuentas; people-service ofrece registro, búsqueda,
edición e inactivación lógica de personas. La marca institucional se guarda por instalación. El
restablecimiento por correo opera con SMTP configurable; períodos, cursos y matrículas tienen
operaciones administrativas. Las listas de clase conservan el historial de cancelaciones. Calificaciones
y paneles académicos siguen en implementación.

## Estructura

| Carpeta | Propósito |
|---|---|
| [`api/`](api/README.md) | Gateway y contratos HTTP versionados |
| [`app/`](app/README.md) | Servicios de identidad, personas y dominio académico |
| [`docs/`](docs/arquitectura/README.md) | Arquitectura, ADR-013, diagramas y etapas |
| [`infra/`](infra/README.md) | Infraestructura reproducible y despliegues |
| [`page/`](page/README.md) | Aplicación web de producción |
| [`tool/`](tool/README.md) | Automatización de desarrollo y operación |

Consulta la [hoja de ruta](docs/arquitectura/hoja-de-ruta-fase6.md) para seguir las siguientes
etapas de construcción.
