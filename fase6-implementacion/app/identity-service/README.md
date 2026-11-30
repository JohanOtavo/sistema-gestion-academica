# identity-service

**Responsable de datos:** cuentas, contraseñas, roles, eventos de seguridad y solicitudes de
restablecimiento. No administra los perfiles de estudiantes/docentes.

**Flujos MVP:** autenticación, cierre/expiración de sesión, autorización de operaciones, cambio y
restablecimiento seguro de contraseña (RF-01 a RF-09, RF-58 a RF-60).

**Contrato público:** [OpenAPI de identidad v1](../../api/openapi/identity-v1.yaml). Los roles del MVP
son un catálogo fijo (`ADMINISTRADOR`, `DOCENTE`, `ESTUDIANTE`): se pueden asignar a una cuenta, pero
no crear ni borrar como catálogo independiente. Inactivar una cuenta conserva el historial.

**Implementado:** sesiones persistentes en servidor con cookie HttpOnly, expiración por inactividad,
token CSRF para mutaciones y hash `scrypt` con sal aleatoria. El primer ingreso exige cambiar la
contraseña. El panel puede listar cuentas, filtrar por correo/rol/primer ingreso, asignar rol e
activar o inactivar sin eliminar historial. Al menos una cuenta administradora activa se conserva.
Puede crear cuentas para personas activas ya registradas; la credencial temporal se define al crear
y se comparte por un canal institucional externo. El catálogo de roles es fijo. La marca
institucional se persiste por instalación.

El restablecimiento por correo guarda solo el hash del token, vence a los 30 minutos, se usa una vez
y limita los envíos a tres por cuenta cada hora. Para habilitarlo configura `SMTP_URL` con TLS y
`SMTP_FROM`; `APP_PUBLIC_URL` debe ser la URL pública de esta instalación. Sin SMTP, el endpoint
responde con servicio no disponible y no revela si el correo existe.

La cuenta inicial se crea una sola vez, si no existe, con `BOOTSTRAP_ADMIN_EMAIL`,
`BOOTSTRAP_ADMIN_PASSWORD` y `BOOTSTRAP_ADMIN_PERSON_ID`; configura esos valores en `.env` antes del
primer arranque y cambia la contraseña temporal al ingresar. El resto de dominios académicos sigue
pendiente. No se registran contraseñas,
tokens de recuperación ni hashes de credenciales en logs.
