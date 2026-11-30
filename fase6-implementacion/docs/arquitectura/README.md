# Arquitectura de la Fase 6

Esta carpeta traduce los requisitos y modelos de las fases 1–5 a una arquitectura ejecutable. La
estructura de código vive dentro de `fase6-implementacion/`, con `api/`, `app/`, `docs/`, `infra/`, `page/` y `tool/`.

## Documentos

- [Arquitectura objetivo y límites de servicio](arquitectura-microservicios.md)
- [Desarrollo por etapas y entregables](hoja-de-ruta-fase6.md)
- [Propuesta de stack para ADR-008](propuesta-stack-fase6.md)
- [Contexto inicial de servicios](01-contexto-microservicios.puml)
- [ADR-013: propuesta de microservicios](../adr/ADR-013-arquitectura-microservicios.md)

## Estado

**Etapa 1 — plataforma dockerizada en curso.** La decisión de stack está aceptada en
[ADR-008](../../../docs/adr/ADR-008-stack-tecnologico.md). El proyecto arranca desde imágenes Docker
independientes para la web, gateway y tres servicios; las operaciones del MVP se incorporarán por
etapas.
