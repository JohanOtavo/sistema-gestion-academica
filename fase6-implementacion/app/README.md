# app/

Servicios de dominio independientes del sistema. Cada servicio contiene su lógica, sus migraciones,
su contrato interno y sus credenciales de persistencia.

| Servicio | Propiedad |
|---|---|
| [identity-service](identity-service/README.md) | Cuentas, credenciales, roles y recuperación |
| [people-service](people-service/README.md) | Personas, estudiantes y docentes |
| [academic-service](academic-service/README.md) | Oferta, cupos, matrícula, notas y auditoría académica |

El lenguaje y framework siguen pendientes en ADR-008. No se creó un esqueleto fuente que luego haya
que reemplazar: cada etapa añadirá archivos ejecutables después de decidir el stack.
