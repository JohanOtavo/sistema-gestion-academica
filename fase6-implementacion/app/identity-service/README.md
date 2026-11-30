# identity-service

**Responsable de datos:** cuentas, contraseñas, roles, eventos de seguridad y solicitudes de
restablecimiento. No administra los perfiles de estudiantes/docentes.

**Flujos MVP:** autenticación, cierre/expiración de sesión, autorización de operaciones, cambio y
restablecimiento seguro de contraseña (RF-01 a RF-09, RF-58 a RF-60).

**Contrato público:** [OpenAPI de identidad v1](../../api/openapi/identity-v1.yaml). Los roles del MVP
son un catálogo fijo (`ADMINISTRADOR`, `DOCENTE`, `ESTUDIANTE`): se pueden asignar a una cuenta, pero
no crear ni borrar como catálogo independiente. Inactivar una cuenta conserva el historial.

**Implementación:** el servicio ejecutable, el proveedor de correo y el despliegue de sesión siguen
pendientes de ADR-008. Nunca registra contraseñas, tokens completos de recuperación ni hashes de
credenciales en logs.
