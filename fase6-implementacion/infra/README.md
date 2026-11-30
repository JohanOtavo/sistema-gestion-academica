# infra/

Todos los procesos de la Fase 6 se ejecutan en contenedores. Docker Compose construye la web, el
gateway y los tres servicios NestJS; PostgreSQL 16 corre en su propio contenedor con una base lógica
y un usuario por servicio.

## Requisitos

- Docker Engine/Desktop con soporte para Docker Compose v2.
- Puertos locales disponibles: `8088` (web), `8080` (gateway) y `5433` (PostgreSQL por defecto; configurable).

No es necesario instalar Node.js, npm, PostgreSQL ni Nginx en el host para iniciar la aplicación.

## Inicio local

Desde `fase6-implementacion/`, crea un archivo local de variables a partir del ejemplo. Estos
valores son solo para desarrollo y no deben reutilizarse en un despliegue:

```powershell
Copy-Item .env.example .env
```

Los valores del ejemplo son exclusivamente locales. Cambia las credenciales y define los tres campos
`BOOTSTRAP_ADMIN_*` antes del primer arranque: la primera cuenta se crea solo si no hay una cuenta con
ese correo y debe cambiar su contraseña en el primer ingreso. Los cambios posteriores de esas
variables no alteran una cuenta ya creada. `SERVICE_API_TOKEN` debe ser aleatorio y privado; permite
comunicación de confianza entre servicios y se comparte solo en el entorno interno de Compose.
Para habilitar recuperación de contraseña configura `SMTP_URL` con transporte TLS, `SMTP_FROM` y
`APP_PUBLIC_URL` con el dominio público del portal. El enlace de recuperación usa esa URL y expira a
los 30 minutos. Deja `SMTP_URL` sin valor en desarrollo si no hay un servidor de correo; el servicio
responderá que la función no está configurada.

Construye y levanta todos los servicios:

```powershell
docker compose --env-file .env -f infra/compose.yaml up --build -d
docker compose --env-file .env -f infra/compose.yaml ps
```

- Web: <http://localhost:8088>
- Gateway: <http://localhost:8080/health/ready>
- PostgreSQL: solo enlazado a `127.0.0.1` en el puerto configurable `POSTGRES_PORT`.

El comando `ps` muestra el estado de salud de cada contenedor. `identity-service` crea su esquema
idempotente al iniciar; las migraciones de personas y dominio académico se agregan en sus etapas.

## Operación y datos

```powershell
docker compose --env-file .env -f infra/compose.yaml logs -f
docker compose --env-file .env -f infra/compose.yaml down
```

`down` conserva el volumen de PostgreSQL. **`down -v` elimina permanentemente los datos locales**
y debe usarse solo cuando se quiera inicializar el entorno desde cero. El script de creación de
roles y bases solo se ejecuta cuando PostgreSQL arranca con un volumen vacío.

Las credenciales se leen de `.env`, que está ignorado por Git. Las contraseñas de base de datos
solo se entregan al contenedor propietario o al inicializador de PostgreSQL. En despliegue, deben
provenir del gestor de secretos de la institución y rotarse de manera independiente.
