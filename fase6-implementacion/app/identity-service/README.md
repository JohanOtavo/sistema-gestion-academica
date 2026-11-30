# identity-service

**Responsable de datos:** cuentas, contraseñas, roles, eventos de seguridad y solicitudes de
restablecimiento. No administra los perfiles de estudiantes/docentes.

**Flujos MVP:** autenticación, cierre/expiración de sesión, autorización de operaciones, cambio y
restablecimiento seguro de contraseña (RF-01 a RF-09, RF-58 a RF-60).

**Contrato:** su implementación y el modelo de tokens se definen después de ADR-008. Nunca registra
contraseñas, tokens completos de recuperación ni hashes de credenciales en logs.
