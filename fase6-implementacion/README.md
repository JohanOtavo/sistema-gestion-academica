# Fase 6 — Implementación

Esta carpeta contiene todo el trabajo nuevo de implementación del SGA: arquitectura, contratos,
servicios, aplicación web, infraestructura y herramientas. Las fases anteriores permanecen en sus
carpetas históricas como fuente de requisitos y trazabilidad.

## Estado actual

**Base funcional implementada; cierre institucional pendiente.** ADR-014 reemplaza el monorepo NestJS/React por APIs Spring Boot y
repositorios Git independientes para gateway, identidad, personas, academia y app React Native/Expo.
Los cinco repositorios ya existen y están conectados aquí como submódulos. `infra/compose.spring.yaml`
levanta la nueva pila dockerizada. Identidad y personas exponen sesiones, cuentas, roles, marca y CRUD
de personas. Academia ofrece períodos, cursos, matrícula, cortes de evaluación, registro y auditoría
de calificaciones, cierre con nota final y aprobación, y consultas por rol. React Native/Expo incluye
vistas administrativas, libro docente y consulta estudiantil con cortes pendientes. La CI cubre los
cinco repositorios; se añadieron pruebas unitarias y pruebas de aceptación y recuperación Docker.
El respaldo admite S3 SSE-KMS con rol IAM. La institución aún debe configurar bucket, clave KMS y
retención, y completar la auditoría con lector de pantalla en sus dispositivos objetivo. El stack
previo permanece temporalmente disponible en `infra/compose.yaml`.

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
