# ADR-008: Conjunto tecnológico de construcción

- **Estado:** Supersedida por [ADR-014](ADR-014-springboot-react-native-repos.md)
- **Fecha:** 2026-11-30
- **Decidido por:** Jannier Johan Otavo
- **Relacionado con:** ADR-001, ADR-002, ADR-005, ADR-009, RE-03, RE-05, RE-06, RG-5, RNF-15, RNF-24, RNF-26

## Contexto

La Fase 6 implementa el SGA como monorepo de microservicios. El MVP dispone de cuatro sprints y una
persona desarrolladora (RE-05 y RE-06), debe ejecutarse sobre infraestructura de costo bajo (RE-03)
y necesita conservar las reglas transaccionales de PostgreSQL 16 (ADR-009, RNF-15). El entorno de
desarrollo ya cuenta con Node.js 24, npm y Docker. La propuesta evaluada está en
[`fase6-implementacion/docs/arquitectura/propuesta-stack-fase6.md`](../../fase6-implementacion/docs/arquitectura/propuesta-stack-fase6.md).

## Decisión

Adoptar el siguiente stack para el MVP:

- **Runtime:** Node.js 24 LTS en imágenes Docker `node:24-bookworm-slim`.
- **Lenguaje del backend y frontend:** TypeScript, con configuración estricta y workspaces npm.
- **Backend:** NestJS 12 para el gateway HTTP y los servicios de identidad, personas y dominio
  académico, como aplicaciones ejecutables independientes que se comunican por HTTP/JSON.
- **Interfaz web:** React 19 con Vite 8, servida en producción por Nginx.
- **Persistencia:** PostgreSQL 16, con una base lógica y una credencial por servicio. El acceso se
  hará con `pg`, SQL parametrizado y migraciones SQL controladas por el servicio dueño; no se
  incorporará un ORM al núcleo inicial.
- **Contenedores:** Docker Compose para levantar PostgreSQL, gateway, servicios y web. No se usarán
  servicios en el host para el flujo normal de desarrollo.

Las versiones exactas de npm se fijan en `fase6-implementacion/package-lock.json`; las imágenes de
base conservan sus líneas compatibles (`24` y `16`). La comunicación entre servicios seguirá HTTP
versionado. No se agregan broker, Kubernetes ni service mesh al MVP.

## Consecuencias

- Compartir TypeScript entre cliente y servidor reduce el cambio de contexto; NestJS aporta módulos,
  validación y puntos comunes para guards, errores y observabilidad.
- La UI React consume exclusivamente la API pública. El prototipo HTML/CSS de Fase 5 se conserva como
  referencia y no se ejecuta como interfaz productiva.
- Las aplicaciones se despliegan como contenedores distintos, aunque el entorno inicial pueda vivir
  en un único host institucional.
- Cada servicio controla sus migraciones SQL y su base lógica. Las reglas de Fase 4 guían la
  conversión; sus scripts monolíticos no se copian sin adaptar las claves entre servicios.
- La reserva de cupo y la matrícula deben ejecutarse en una transacción PostgreSQL del mismo
  `academic-service`. La capa de datos usa la misma conexión cliente durante cada transacción.
- La selección NestJS/React debe revaluarse si evidencia posterior muestra que su curva de
  aprendizaje compromete el calendario o la mantenibilidad.
- Docker Compose local no sustituye TLS, backups, rotación de secretos ni monitoreo del entorno
  institucional.

## Alternativas consideradas

**FastAPI + React/TypeScript.** Mantiene un backend ligero y OpenAPI, pero introduce Python además de
TypeScript y no hay evidencia de que Python esté instalado o se use actualmente en el proyecto.
Será preferible si la persona desarrolladora acredita mayor dominio de Python que de TypeScript.

**Spring Boot.** Es una alternativa madura para servicios y transacciones, pero no hay runtime Java
en el entorno revisado y su configuración inicial aumenta el costo del primer sprint.

**HTML/CSS/JavaScript sin framework.** Se conserva para el prototipo; no se elige para la aplicación
productiva porque la navegación por rol, las tablas, los formularios y sus estados requieren
componentes y validación de interfaz consistentes.

**Kubernetes y mensajería.** Se posponen porque el MVP de una persona y bajo costo no los necesita; se
revisarán ante un requisito medible de escala, disponibilidad o asincronía.
