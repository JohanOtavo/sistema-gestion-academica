# people-service

**Responsable de datos:** persona, estudiante, docente y datos de contacto. Aplica documento único,
estados e inactivación lógica. No almacena contraseñas ni roles de acceso.

**Flujos MVP:** registro y consulta de estudiantes/docentes, actualización de datos permitidos e
inactivación (RF-10 a RF-18, RF-61, RF-62).

El servicio ejecuta su propia base PostgreSQL y expone registro, búsqueda, edición e inactivación
lógica de personas con documento/correo únicos. El gateway exige sesión administradora y CSRF para
escrituras; las cuentas consultan la persona por ID mediante un token de servicio interno. No se
accede a tablas del `identity-service`. Los datos adicionales de estudiante/docente se incorporan en
la etapa académica correspondiente.
