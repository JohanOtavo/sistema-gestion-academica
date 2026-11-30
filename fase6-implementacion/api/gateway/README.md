# API gateway

Aplicación NestJS HTTP que publica el prefijo `/v1`, propaga `X-Correlation-Id`, enruta las
solicitudes al servicio dueño y comprueba la disponibilidad de los tres servicios de dominio.
Devuelve una respuesta `502` con código y trace ID si el destino no responde. Verifica sesión y
rol administrador antes de enrutar personas o academia, y exige origen y token CSRF para escrituras;
el rol que pasa a los servicios se establece en el gateway, no se acepta desde el navegador.

`/health/live` informa que el proceso está arriba. `/health/ready` consulta la disponibilidad de
identity, people y academic; Compose espera a que los tres estén listos antes de marcar el gateway
como saludable.

Se construye desde `infra/docker/nest-service.Dockerfile` y se ejecuta solo en Docker Compose. En
el MVP no contiene reglas de negocio ni consulta bases de datos.
