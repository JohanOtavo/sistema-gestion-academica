# Arquitectura de la Fase 6

Esta carpeta traduce los requisitos y modelos de las fases 1–5 a una arquitectura ejecutable. La
estructura de código vive dentro de `fase6-implementacion/`, con `api/`, `app/`, `docs/`, `infra/`, `page/` y `tool/`.

## Documentos

- [Arquitectura objetivo y límites de servicio](arquitectura-microservicios.md)
- [Desarrollo por etapas y entregables](hoja-de-ruta-fase6.md)
- [Propuesta de stack para ADR-008](propuesta-stack-fase6.md)
- [Contexto inicial de servicios](01-contexto-microservicios.puml)
- [ADR-013: arquitectura de microservicios](../../../docs/adr/ADR-013-arquitectura-microservicios.md)

## Estado

**Etapas 1–4 — base funcional implementada; endurecimiento y aceptación pendientes.** La decisión de
stack está aceptada en [ADR-008](../../../docs/adr/ADR-008-stack-tecnologico.md). El proyecto arranca
desde imágenes Docker independientes para la web, gateway y tres servicios. La compilación de la web
dentro de Docker está verificada y el contenedor móvil sirve el prototipo en el puerto 8089. La
implementación de las operaciones del MVP está documentada por etapas en la hoja de ruta; todavía
quedan pendientes ensayos de restauración, concurrencia, auditoría visual integral y aceptación final.
