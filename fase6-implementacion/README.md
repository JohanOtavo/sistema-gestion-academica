# Fase 6 — Implementación

Esta carpeta contiene todo el trabajo nuevo de implementación del SGA: arquitectura, contratos,
servicios, aplicación web, infraestructura y herramientas. Las fases anteriores permanecen en sus
carpetas históricas como fuente de requisitos y trazabilidad.

## Estado actual

**Migración de stack en curso.** ADR-014 reemplaza el monorepo NestJS/React por APIs Spring Boot y
repositorios Git independientes para gateway, identidad, personas, academia y app React Native/Expo.
Los cinco repositorios ya existen y están conectados aquí como submódulos. `infra/compose.spring.yaml`
levanta la nueva pila dockerizada. Identidad y personas ya exponen operaciones funcionales: sesiones,
cuentas, roles, marca, CRUD de personas, períodos, cursos, cupos y matrículas. La app React Native/Expo
incluye estas vistas administrativas. Notas, listados por rol y paneles continúan en desarrollo; el
stack previo permanece temporalmente disponible en `infra/compose.yaml`.

## Estructura

| Carpeta | Propósito |
|---|---|
| [`repositories/`](repositories) | Submódulos con historia Git independiente por API y app |
| [`api/`](api/README.md) | Contratos HTTP versionados del proyecto |
| [`docs/`](docs/arquitectura/README.md) | Arquitectura, ADR-013, diagramas y etapas |
| [`infra/`](infra/README.md) | Infraestructura reproducible y despliegues |
| [`page/`](page/README.md) | Interfaz React previa, conservada durante la migración |
| [`tool/`](tool/README.md) | Automatización de desarrollo y operación |

Consulta la [hoja de ruta](docs/arquitectura/hoja-de-ruta-fase6.md) para seguir las siguientes
etapas de construcción.
