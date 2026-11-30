# identity-service

**Responsable de datos:** cuentas, contraseñas, roles, eventos de seguridad y solicitudes de
restablecimiento. No administra los perfiles de estudiantes/docentes.

**Flujos MVP:** autenticación, cierre/expiración de sesión, autorización de operaciones, cambio y
restablecimiento seguro de contraseña (RF-01 a RF-09, RF-58 a RF-60).

**Contrato público:** [OpenAPI de identidad v1](../../api/openapi/identity-v1.yaml). Los roles del MVP
son un catálogo fijo (`ADMINISTRADOR`, `DOCENTE`, `ESTUDIANTE`): se pueden asignar a una cuenta, pero
no crear ni borrar como catálogo independiente. Inactivar una cuenta conserva el historial.

**Base ejecutable:** aplicación NestJS independiente con conexión a su base lógica y salud en
`/health/live` y `/health/ready`. Los endpoints de cuenta e inicio de sesión se implementarán en el
siguiente bloque del Sprint 1. Nunca registra contraseñas, tokens completos de recuperación ni
hashes de credenciales en logs.
