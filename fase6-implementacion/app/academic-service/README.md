# academic-service

**Responsable de datos:** períodos, cursos, docente asignado, cortes, matrícula, calificaciones y
auditoría académica.

Se conserva como un servicio para el MVP porque la matrícula requiere validar el estado del período,
la elegibilidad, la duplicidad y el cupo en una transacción local (RF-20 a RF-46). La lista de clase,
la nota definitiva y la consulta de resultados permanecen en el mismo límite de dominio (RF-37,
RF-45 a RF-51).

Períodos y cursos ya cuentan con registro, consulta, edición e inactivación/publicación. PostgreSQL
impone un solo período activo y códigos de curso únicos por período; el servicio valida docente
activo, créditos y cupo. Las matrículas se confirman en una transacción que bloquea el curso y al
estudiante, valida período, elegibilidad, duplicados y límite de siete cursos y reserva el cupo en el
mismo commit. Cancelar conserva historial y libera el cupo. Las personas se validan por API interna
autenticada y usan IDs externos, sin FKs entre bases.

La lista de clase consulta matrículas activas y canceladas por curso. La interfaz administrativa
permite seleccionar un curso, matricular estudiantes activos y cancelar una matrícula.
