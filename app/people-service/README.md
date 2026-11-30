# people-service

**Responsable de datos:** persona, estudiante, docente y datos de contacto. Aplica documento único,
estados e inactivación lógica. No almacena contraseñas ni roles de acceso.

**Flujos MVP:** registro y consulta de estudiantes/docentes, actualización de datos permitidos e
inactivación (RF-10 a RF-18, RF-61, RF-62).

Las cuentas enlazan con el perfil mediante identificadores estables intercambiados por contrato; no
se accede a tablas del `identity-service`.
