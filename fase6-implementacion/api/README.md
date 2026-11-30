# api/

Contratos HTTP/OpenAPI versionados y gateway de entrada del sistema.

## Responsabilidades

- Mantener el enrutamiento público `/v1/...` a los servicios de `app/`.
- Publicar esquemas de request/response, errores y requisitos de autorización.
- Asignar o propagar `X-Correlation-Id` para rastrear una solicitud.
- No almacenar datos de dominio ni contener reglas de negocio.

## Contratos publicados

- [Identidad y cuentas, versión 1](openapi/identity-v1.yaml): sesiones, cuentas, asignación de
  roles y cambio/restablecimiento de contraseña.
- [Personas, versión 1](openapi/people-v1.yaml): búsqueda, registro, edición e inactivación lógica
  de estudiantes y docentes.
- [Oferta académica, versión 1](openapi/academic-v1.yaml): períodos, cursos, matrículas, listas
  de clase, cupos y estados.

El gateway es una aplicación NestJS independiente. Enruta `/v1/people/**` a `people-service`,
`/v1/academic/**` a `academic-service` y las demás rutas versionadas a `identity-service`. Propaga
`X-Correlation-Id` y devuelve `502` con un error común si un servicio no está disponible.

Las operaciones de negocio aún están en construcción; el punto de partida expone comprobaciones de
salud y prepara el contrato de identidad v1. Las operaciones protegidas exigirán sesión y cada
servicio verificará autorización por rol y recurso; las reglas de interfaz no sustituyen esos
controles.
