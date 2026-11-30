# page/ (implementación previa)

Aplicación web React/TypeScript de producción para los roles administrador, docente y estudiante.
La aplicación ofrece acceso, cambio obligatorio en primer ingreso, vistas administrativas de
personas, cuentas/roles, períodos, cursos, matrículas/listas de clase y configuración de marca.
Consume el gateway de `api/`
y no conecta directamente con PostgreSQL ni con bases internas. Vite la compila y Nginx sirve los
archivos estáticos dentro de su contenedor. La app universal objetivo vive en el repositorio Expo
[`sga-mobile`](../repositories/sga-mobile/README.md) y se sirve también como web mediante React Native Web.

El contenido de [`fase5-mockup/prototipo/`](../../fase5-mockup/prototipo/) es un artefacto de prototipado
de la Fase 5; se conserva separado de esta aplicación nueva.
