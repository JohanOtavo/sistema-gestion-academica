# api/

Contratos HTTP/OpenAPI versionados y gateway de entrada del sistema.

## Responsabilidades

- Mantener el enrutamiento público `/v1/...` a los servicios de `app/`.
- Publicar esquemas de request/response, errores y requisitos de autorización.
- Asignar o propagar `X-Correlation-Id` para rastrear una solicitud.
- No almacenar datos de dominio ni contener reglas de negocio.

Los contratos se agregarán una vez fijados los formatos de autenticación y la tecnología en ADR-008.
