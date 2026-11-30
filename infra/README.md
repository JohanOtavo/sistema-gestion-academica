# infra/

Infraestructura reproducible del entorno local y del despliegue institucional: Docker Compose,
PostgreSQL 16, configuración del gateway, comprobaciones de salud, TLS, respaldo y observabilidad.

Cada etapa añadirá solo los recursos necesarios para ejecutar y recuperar el bloque entregado. Los
secretos se inyectan desde el entorno local o de despliegue; no se versionan. El MVP apunta a un
único host/clúster de bajo costo, sin Kubernetes, service mesh ni broker obligatorio.
