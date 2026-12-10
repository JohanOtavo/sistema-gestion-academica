# Contratos OpenAPI

Un contrato por servicio, en OpenAPI 3.1. Las rutas de cada archivo son relativas a su
`servers.url`, que es el prefijo con el que el gateway publica ese servicio.

| Archivo | Servicio | Prefijo público |
|---|---|---|
| `identity-v1.yaml` | Identidad: sesiones, cuentas, roles, restablecimiento de contraseña, marca institucional | `/v1/identity` |
| `people-v1.yaml` | Personas: estudiantes y docentes | `/v1/people` |
| `academic-v1.yaml` | Académico: períodos, cursos, matrículas, cortes y calificaciones | `/v1/academic` |

## El gateway no tiene contrato propio

`sga-api-gateway` no expone API suya: enruta los tres prefijos de arriba hacia su
servicio. Lo que sí hace, y conviene leer antes de usar la API, está en
`repositories/sga-api-gateway/src/main/java/edu/sga/gateway/IdentityAuthorizationFilter.java`:

- Traduce la cookie `SGA_SESSION` a rol y persona, y reescribe las cabeceras
  `X-SGA-Authorized-Role` y `X-SGA-Authorized-Person`. Las que llegan del cliente se
  descartan siempre, así que un cliente no puede declararse administrador.
- En las escrituras exige el token CSRF y reenvía el origen para que identity lo valide.
- Devuelve 404 a cualquier ruta que contenga `/internal/`: esas rutas son conversaciones
  entre servicios dentro de la red y no se publican hacia fuera.

## Las rutas `/internal`

Están documentadas porque alguien tiene que mantenerlas, no porque un cliente deba
llamarlas. Exigen la cabecera `X-SGA-Service-Token`, van de un servicio a otro
directamente y el gateway no las deja pasar.

## Mantenerlos al día

Un contrato que ya no coincide con el código es peor que no tenerlo: promete endpoints
que no existen y oculta los que sí. El verificador compara las rutas de los
controladores con la sección `paths` de cada contrato, y además revisa que el YAML de
flujo esté bien cerrado:

```powershell
pwsh ./infra/scripts/check-api-contracts.ps1
```

Falla con código 1 si sobra o falta una ruta en cualquiera de los tres.
