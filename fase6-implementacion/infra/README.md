# Infraestructura de Fase 6

La arquitectura objetivo mantiene repositorios independientes para el cliente y cada API. El gateway y los tres servicios de dominio usan Spring Boot; la aplicación multiplataforma usa React Native con Expo y React Native Web. PostgreSQL 16 proporciona una base lógica y un usuario separado por servicio. Docker Compose orquesta el entorno sin convertir los repositorios en un monolito. El despliegue actual corresponde a una institución por instalación; cada institución conserva sus propios datos, usuarios y configuración visual.

Hay dos archivos Compose durante la migración. `compose.spring.yaml` ejecuta la arquitectura nueva. `compose.yaml` conserva la aplicación NestJS/React previa como referencia funcional mientras se portan sus módulos. Identidad gestiona sesiones, cuentas, roles y marca; Personas implementa CRUD y sincronización de acceso; Academia gestiona períodos, cursos, cupos, listas, matrículas y calificaciones con auditoría y resultados por rol.

## Requisitos

- Docker Engine/Desktop con soporte para Docker Compose v2.
- Pila Spring: puertos locales `8089` (web), `8081` (gateway) y `5434` (PostgreSQL; configurables).
- Pila anterior: puertos locales `8088` (web), `8080` (gateway) y `5433` (PostgreSQL; configurable).

No es necesario instalar Java, Node.js, PostgreSQL ni Nginx en el host para iniciar los servicios contenedorizados.

## Variables locales

Desde `fase6-implementacion/`, crea el archivo local a partir del ejemplo:

```powershell
Copy-Item .env.example .env
```

Los valores del ejemplo son solo para desarrollo. Cambia las credenciales antes de cualquier despliegue. Las contraseñas se leen desde `.env`, ignorado por Git; en producción usa el gestor de secretos institucional.
`SPRING_APP_PUBLIC_URL` debe coincidir con el origen web desde el que se usa la app; el servicio lo valida en las escrituras protegidas con CSRF. Después del primer inicio, la persona administradora puede configurar nombre, logo y colores desde el módulo de marca institucional. Cada despliegue lleva su propia configuración y no requiere datos de otra institución.

## Pila objetivo Spring Boot + React Native

```powershell
docker compose --env-file .env -f infra/compose.spring.yaml up --build -d
docker compose --env-file .env -f infra/compose.spring.yaml ps
```

- Web adaptable: <http://localhost:8089>
- Gateway: <http://localhost:8081/health/ready>
- Métricas Prometheus del gateway: <http://localhost:8081/actuator/prometheus> (acceso local; endpoints de servicios internos solo dentro de la red Docker).
- PostgreSQL: enlazado a `127.0.0.1` en el puerto `SPRING_POSTGRES_PORT`.

La app React Native se compila como web para este despliegue local; el proyecto Expo también es la base de las compilaciones móviles. Cada API tiene su propio repositorio Git bajo `repositories/`. Al clonar el orquestador, incluye los repositorios con `git clone --recurse-submodules`.

## Pila anterior en transición

La aplicación anterior NestJS/React se mantiene ejecutable mientras se migran sus módulos:

```powershell
docker compose --env-file .env -f infra/compose.yaml up --build -d
docker compose --env-file .env -f infra/compose.yaml ps
```

- Web anterior: <http://localhost:8088>
- Gateway anterior: <http://localhost:8080/health/ready>
- PostgreSQL: enlazado a `127.0.0.1` en el puerto `POSTGRES_PORT`.

## Operación

```powershell
docker compose --env-file .env -f infra/compose.spring.yaml logs -f
docker compose --env-file .env -f infra/compose.spring.yaml down
```

`down` conserva los volúmenes. `down -v` elimina permanentemente los datos locales y solo se debe usar para reinicializar el entorno desde cero. El script de creación de roles y bases de datos solo se ejecuta cuando PostgreSQL arranca con un volumen vacío.

Actuator proporciona readiness/liveness y métricas HTTP/DB con etiqueta estática por servicio. Los detalles de salud están ocultos para respuestas públicas; consulta los logs agregados con Compose cuando debas diagnosticar un fallo.

## Respaldo y restauración

Con la pila Spring activa y el `.env` creado, genera un respaldo coherente por base de servicio en formato PostgreSQL custom:

```powershell
./infra/scripts/backup.ps1
```

El script guarda `sga_identity`, `sga_people` y `sga_academic` en `infra/backups/<fecha-UTC>/`, crea un manifiesto con SHA-256 y borra los temporales del contenedor al terminar. Conserva la carpeta de respaldo en almacenamiento cifrado fuera del equipo.

Para restaurar, indica una carpeta con `manifest.json` y los tres `.dump`. El script valida los hashes y exige escribir `RESTAURAR` antes de reemplazar los datos:

```powershell
./infra/scripts/backup.ps1 -Action Restore -BackupPath ./infra/backups/20261201-120000Z
```

La restauración se aplica a cada base por separado; si se interrumpe, repite la operación desde el mismo respaldo antes de reabrir el sistema. Para ensayos de recuperación aislados, el script admite `-EnvFile` y `-ComposeFile`; proporciona además `-Confirmation RESTAURAR` solo cuando el entorno sea desechable y esté verificado como tal.

### Respaldo externo opcional (AWS S3)

El sistema funciona sin AWS: el respaldo local y la restauración se pueden usar en cualquier instalación Docker. Si el operador de una instalación elige AWS S3, puede enviar una copia cifrada con:

```powershell
./infra/scripts/backup.ps1 -S3Uri s3://<bucket>/<prefijo> -KmsKeyId <kms-key-id>
```

Cada ejecución crea una carpeta remota independiente con fecha UTC para conservar respaldos anteriores. Para restaurar una carpeta específica, usa un directorio temporal vacío:

```powershell
./infra/scripts/backup.ps1 -Action Restore -BackupPath ./infra/backups/recuperacion -S3Uri s3://<bucket>/<prefijo>/<fecha-UTC>
```

El script descarga los archivos, valida el manifiesto y sus hashes SHA-256, y pide confirmación antes de modificar las bases. AWS CLI y el acceso a S3/KMS son opcionales y se configuran solo en el entorno que los use mediante el mecanismo de credenciales del proveedor. Este ejemplo no obliga a las demás instituciones a tener una cuenta AWS. La política de copias, retención y recuperación se decide durante el despliegue según las reglas de cada institución.

## Verificación de aceptación aislada

Desde `fase6-implementacion/`, ejecuta:

```powershell
./infra/scripts/acceptance.ps1
./infra/scripts/restore-drill.ps1
```

La primera verificación levanta una pila con proyecto, puertos, credenciales y volumen propios; comprueba estado saludable, autenticación, CSRF, roles, operaciones de personas/cuentas/oferta y dos solicitudes simultáneas para un curso con un solo cupo. El ensayo de respaldo inserta datos temporales en las tres bases, simula una interrupción al restaurar la segunda, comprueba el estado parcial y reintenta desde el respaldo íntegro. También comprueba que una copia con SHA-256 alterado se rechaza. Ambos scripts eliminan al terminar únicamente los recursos efímeros que crearon; el stack local `sga-spring` y sus datos no se tocan.

## TLS en el despliegue

El compose de este directorio publica HTTP en `127.0.0.1` a propósito: es el entorno de
desarrollo. [ADR-007](../../docs/adr/ADR-007-almacenamiento-de-contrasenas.md) exige HTTPS en el
despliegue, y el cifrado se termina en el proxy de entrada, por delante del contenedor que sirve
la aplicación.

Lo que ese proxy debe hacer:

1. Escuchar en 443 con el certificado de la institución y redirigir el tráfico de 80 a 443.
2. Reenviar `Origin`, `X-Forwarded-Host` y `X-Forwarded-Proto`. El servicio de identidad acepta
   una escritura cuando el `Origin` del navegador coincide con `X-Forwarded-Proto://X-Forwarded-Host`
   (si falta alguna, cae en `Host` y en `http`, que tras un proxy HTTPS no coincidirán) o con
   `APP_PUBLIC_URL`. Un proxy que reescriba el host sin reenviar estas cabeceras hace que toda
   escritura responda `CSRF_REJECTED`.
3. Pasar `X-Forwarded-Proto: https`, que es lo que hace al nginx de la aplicación anunciar HSTS.

Y en el servicio de identidad, dos variables: `APP_ENV=production`, que marca la cookie de sesión
como `Secure`, y `APP_PUBLIC_URL` con la URL pública exacta, que es la salida cuando el proxy no
puede reenviar las cabeceras de arriba.

Para comprobarlo después de desplegar: `curl -sI http://<host>/` debe responder 301 o 308 hacia
`https://`, y `curl -sI https://<host>/` debe traer `Strict-Transport-Security` y la cookie de
sesión con `Secure`.
