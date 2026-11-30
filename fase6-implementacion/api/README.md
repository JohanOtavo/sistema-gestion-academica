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

El contrato es independiente del lenguaje y framework. El gateway y los servicios ejecutables se
implementarán cuando ADR-008 cierre el stack. Las operaciones protegidas exigen sesión válida y
cada servicio verifica autorización por rol y recurso; las reglas de interfaz no son controles de
seguridad.
