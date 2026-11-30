# page/

Aplicación web React/TypeScript de producción para los roles administrador, docente y estudiante.
La primera vista es el acceso y recuperación de contraseña; consume el contrato público de `api/`
y no conecta directamente con PostgreSQL ni con bases internas de servicios. Vite la compila y
Nginx sirve los archivos estáticos dentro de su propio contenedor.

El contenido de [`fase5-mockup/prototipo/`](../../fase5-mockup/prototipo/) es un artefacto de prototipado
de la Fase 5; se conserva separado de esta aplicación nueva.
