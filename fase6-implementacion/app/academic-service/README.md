# academic-service

**Responsable de datos:** períodos, cursos, docente asignado, cortes, matrícula, calificaciones y
auditoría académica.

Se conserva como un servicio para el MVP porque la matrícula requiere validar el estado del período,
la elegibilidad, la duplicidad y el cupo en una transacción local (RF-20 a RF-46). La lista de clase,
la nota definitiva y la consulta de resultados permanecen en el mismo límite de dominio (RF-37,
RF-45 a RF-51).

Períodos y cursos ya cuentan con registro, consulta, edición e inactivación/publicación. PostgreSQL
impone un solo período activo y códigos de curso únicos por período; el servicio valida docente
activo, créditos y cupo. Las referencias a usuarios/personas usan IDs externos, sin FKs entre bases.
No se extraerá matrícula
sin un diseño explícito de reservas/idempotencia/compensación y una revisión de RNF-15.
