# page/

Aplicación web React/TypeScript de producción para los roles administrador, docente y estudiante.
La aplicación ofrece acceso, cambio obligatorio en primer ingreso, vistas administrativas de
personas, cuentas/roles, períodos y cursos, y configuración de nombre, logo y paleta institucional.
Consume el gateway de `api/`
y no conecta directamente con PostgreSQL ni con bases internas. Vite la compila y Nginx sirve los
archivos estáticos dentro de su contenedor.

El contenido de [`fase5-mockup/prototipo/`](../../fase5-mockup/prototipo/) es un artefacto de prototipado
de la Fase 5; se conserva separado de esta aplicación nueva.
