# app/ (implementación previa)

Servicios de dominio independientes del sistema. Cada servicio contiene su lógica, sus migraciones,
su contrato interno y sus credenciales de persistencia. PostgreSQL prueba la conectividad en
`/health/ready`; la ruta `/health/live` solo informa que el proceso está activo.

| Servicio | Propiedad |
|---|---|
| [identity-service](identity-service/README.md) | Cuentas, credenciales, roles y recuperación |
| [people-service](people-service/README.md) | Personas, estudiantes y docentes |
| [academic-service](academic-service/README.md) | Oferta, cupos, matrícula, notas y auditoría académica |

Los tres servicios previos tienen una aplicación NestJS independiente, una conexión PostgreSQL con
credencial propia y endpoints `/health/live` y `/health/ready`. La implementación objetivo vive en
los repositorios Spring Boot enlazados en [`repositories/`](../repositories); este código queda como
referencia durante la migración.
