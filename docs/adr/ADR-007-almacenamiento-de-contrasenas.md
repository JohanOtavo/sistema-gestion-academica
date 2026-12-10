# ADR-007: Contraseñas con función de resumen y sal, y canal cifrado

- **Estado:** Aceptada
- **Fecha:** 2026-08-20
- **Decidido por:** Jannier Johan Otavo
- **Relacionado con:** RNF-17, RNF-22, RN-21, RF-01, RF-04, RF-08

## Contexto

El sistema custodiará datos personales de estudiantes, buena parte de ellos menores de edad, lo que
nos sitúa bajo la restricción normativa RE-09. Las cuentas se crean con una contraseña temporal que
asigna el administrador (RF-04), de modo que muchas personas empezarán con una credencial que no
eligieron.

Si las contraseñas se guardaran en texto plano, cualquier acceso a la base de datos —incluido el de
el propio desarrollador durante la construcción— expondría las credenciales reales de personas que,
además, probablemente reutilizan esa contraseña en otros servicios.

## Decisión

Almacenar únicamente el resumen criptográfico de la contraseña, calculado con una función diseñada
para ese propósito y con sal única por usuario. Servir toda la aplicación sobre HTTPS y redirigir
cualquier acceso por HTTP.

## Estado de la implementación

El resumen con sal está en `AuthenticationService` y `PasswordHashes`: sal única por cuenta,
derivación con factor de trabajo configurable y re-derivación al factor actual en el siguiente
inicio de sesión correcto.

El canal cifrado **se termina en el proxy de entrada del despliegue**, no dentro de los
contenedores del sistema. La aplicación está construida para esa frontera y no la supone:

- El nginx que sirve la aplicación (`repositories/sga-mobile/nginx.conf`) anuncia HSTS solo
  cuando la petición original llegó por HTTPS, leyendo `X-Forwarded-Proto`. Sobre HTTP en claro
  no la fija, porque el navegador la ignoraría y porque fijarla a ciegas rompería una
  instalación interna que todavía sirva sin cifrar.
- La cookie de sesión se marca `Secure` cuando `APP_ENV=production` (`RequestSecurity`). En
  desarrollo no, porque sobre `http://localhost` el navegador la rechazaría y nadie podría
  entrar.
- El servicio de identidad valida el origen de las escrituras comparando el `Origin` del
  navegador con `X-Forwarded-Proto://X-Forwarded-Host`, o con `APP_PUBLIC_URL` cuando está
  configurada, de modo que el proxy debe reenviar esas cabeceras o declararse en esa variable.

Lo que queda del lado del operador: el certificado, su renovación, la redirección de HTTP a
HTTPS y `APP_ENV=production`. El compose de desarrollo publica HTTP en localhost a propósito;
no es el entorno al que aplica esta decisión.

## Consecuencias

Se vuelve más fácil: cumplir RNF-17 y RNF-22; y responder ante un acceso indebido a la base de
datos, porque las contraseñas no quedan expuestas.

Se vuelve más difícil: no podremos recuperar una contraseña olvidada, solo restablecerla, lo que
mantiene al administrador en el circuito mientras HU-32 siga fuera del alcance; y el despliegue
exige gestionar un certificado, con su vencimiento y su renovación.

## Alternativas consideradas

**Cifrado reversible de la contraseña.** Descartada: permitiría recuperarla, pero cualquiera con la
clave de cifrado obtendría todas las contraseñas en claro.

**Resumen sin sal.** Descartada porque dos usuarios con la misma contraseña producirían el mismo
resumen, lo que facilita los ataques por tablas precalculadas.
