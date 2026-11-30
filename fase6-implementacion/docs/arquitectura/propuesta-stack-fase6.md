# Propuesta de stack para la Fase 6

**Estado:** recomendación para revisión; todavía no es una decisión aceptada  
**Fecha:** 2026-11-30  
**ADR relacionado:** [ADR-008 — conjunto tecnológico](../../../docs/adr/ADR-008-stack-tecnologico.md)

## Resumen

Se recomienda probar **TypeScript en Node.js 24 LTS** para el gateway y los tres servicios con
**NestJS**, más **React y Vite** para la aplicación web. **PostgreSQL 16** se mantiene como motor y
se propone `pg` con migraciones SQL propiedad de cada servicio, para conservar el control sobre las
transacciones, restricciones, vistas y disparadores existentes.

La propuesta busca que una sola persona pueda trabajar en frontend y backend con TypeScript, use
herramientas ya presentes en este entorno y pueda ejecutar el monorepo sin infraestructura pesada.
El prototipo HTML/CSS de Fase 5 seguirá como referencia visual; `page/` será la web de producción.

## Evidencia del proyecto

- El equipo trabaja con una sola persona y dispone de cuatro sprints para el MVP (RE-05 y RE-06).
- El entorno observado ya tiene Node.js 24.21.0, npm 11.19.0 y Docker 29.7.2.
- Node.js 24 está en soporte LTS y recibe actualizaciones hasta abril de 2028. Node.js recomienda
  usar líneas Active LTS o Maintenance LTS en producción ([ciclo oficial de versiones](https://nodejs.org/en/about/previous-releases),
  [soporte de Node 24](https://nodejs.org/en/blog/migrations/v22-to-v24)).
- La Fase 4 contiene SQL específico de PostgreSQL y reglas de transacción que no se deben reemplazar
  por una traducción mecánica a un ORM.
- La web ya tiene un prototipo HTML/CSS adaptable; la implementación deberá conservar sus flujos y
  trazabilidad de requisitos.

La presencia de Node en el equipo demuestra que puede iniciarse una prueba técnica sin instalar un
runtime adicional; **no demuestra por sí sola que la persona desarrolladora domine TypeScript**. La
experiencia real sigue siendo el criterio principal indicado por ADR-008.

## Comparación

| Opción | Ventajas para este SGA | Costos o riesgos | Resultado |
|---|---|---|---|
| **NestJS + React/TypeScript** | Un lenguaje para servicios y UI; organización por módulos; soporte de OpenAPI; modo monorepo con varias aplicaciones; runtime Node ya instalado | Hay que aprender TypeScript y convenciones de NestJS; cuidar no introducir microservicios por cada submódulo | **Recomendada para la prueba técnica**, sujeta a la experiencia de quien desarrolla |
| **FastAPI + React/TypeScript** | Arranque ligero; routers, validación y generación OpenAPI integrados; buen ajuste para APIs HTTP | Dos lenguajes de aplicación (Python y TypeScript); Python no aparece instalado ni usado en los artefactos revisados | Alternativa preferible si la persona domina Python más que TypeScript |
| **Spring Boot + interfaz web** | Ecosistema maduro para servicios transaccionales | Java no aparece en el entorno; mayor costo inicial de configuración para el calendario actual | No recomendada para el primer MVP salvo experiencia previa fuerte |
| **HTML/CSS/JavaScript sin framework** | Reutiliza de forma directa la estructura del prototipo | A medida que hay filtros, formularios, navegación por rol y estados de carga, aumenta la lógica de UI manual | Adecuado para preservar el prototipo; no elegido para la web de producción |

La documentación de NestJS ofrece módulos explícitos, generación OpenAPI y modo monorepo para
varias aplicaciones ([módulos](https://docs.nestjs.com/modules),
[monorepo](https://docs.nestjs.com/cli/monorepo), [OpenAPI](https://docs.nestjs.com/openapi)).
React documenta el uso con TypeScript y Vite ofrece una plantilla oficial `react-ts`; Vite admite
Node 24 ([React y TypeScript](https://react.dev/learn/typescript),
[guía de Vite](https://vite.dev/guide/)).

## Propuesta de componentes

| Área | Propuesta | Límite |
|---|---|---|
| Runtime | Node.js 24 LTS, fijado a la línea 24.x | No usar versiones Current ni Alpha en despliegues |
| Lenguaje | TypeScript con configuración estricta | Sin compartir modelos de persistencia entre servicios |
| Backend | NestJS sobre HTTP/JSON | API gateway, `identity-service`, `people-service` y `academic-service` como aplicaciones ejecutables independientes |
| Contratos | OpenAPI 3.1 versionado | El contrato de identidad v1 ya se encuentra en `api/openapi/` |
| Web | React + TypeScript + Vite | Interfaz responsive que consume el gateway y conserva los flujos de Fase 5 |
| Paquetes | npm workspaces dentro de `fase6-implementacion/` | Dependencias explícitas por workspace; no publicar paquetes privados al registro |
| Base de datos | PostgreSQL 16, decidido en ADR-009 | Una base lógica y credencial por servicio en el mismo clúster local inicial |
| Acceso a datos | Cliente `pg` y SQL parametrizado | SQL/migraciones bajo el servicio dueño; transacciones con una misma conexión cliente |
| Infraestructura | Docker Compose | Un entorno local reproducible, sin Kubernetes, broker ni service mesh |

NestJS se usaría inicialmente como framework HTTP normal. Sus transportes de microservicios y los
mensajeros quedan fuera de la primera etapa: los límites de red serán HTTP/JSON. El workspace de
npm permite instalar y ejecutar paquetes locales desde un `package.json` raíz
([documentación oficial de workspaces](https://docs.npmjs.com/cli/v11/using-npm/workspaces/)).

Para una transacción, `pg` exige usar el mismo cliente para todas las sentencias entre `BEGIN`,
`COMMIT` y `ROLLBACK`; el servicio académico deberá hacer cumplirlo en matrícula y cupos
([guía de transacciones de node-postgres](https://node-postgres.com/features/transactions)).

## Prueba técnica que debe cerrar ADR-008

Antes de generar las cuatro aplicaciones completas, la prueba debe demostrar en un bloque pequeño:

1. Una ruta NestJS que cumple el contrato de login y devuelve errores con el esquema común.
2. Una consulta segura a PostgreSQL 16 y una transacción con `pg` que use una sola conexión cliente.
3. Una pantalla React/TypeScript servida por Vite que filtre la lista de cuentas contra un mock HTTP.
4. Arranque local documentado con Node 24 y Docker Compose, sin secretos versionados.

La prueba no reemplaza los casos de aceptación de Fase 2. Si el equipo ya domina otro stack, ADR-008
debe registrar esa experiencia y comparar la alternativa antes de aceptar esta propuesta.

## Decisión pendiente

Esta evaluación no cambia el estado de ADR-008. La decisión final debe registrarse en ese ADR tras
revisar la experiencia de quien desarrollará el sistema y el resultado de la prueba técnica. Hasta
entonces, el contrato OpenAPI permanece neutral respecto del framework y no se crea código de
servicio que pueda quedar desechable.
