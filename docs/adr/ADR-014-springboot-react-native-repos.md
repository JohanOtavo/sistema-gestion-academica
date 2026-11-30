# ADR-014: Spring Boot, React Native y repositorios por servicio

- **Estado:** Aceptada
- **Fecha:** 2026-11-30
- **Decidido por:** Propietario del proyecto
- **Relacionado con:** ADR-003, ADR-005, ADR-008, ADR-009, ADR-013, RNF-15, RNF-24

## Contexto

La implementación inicial de Fase 6 eligió NestJS, React web y un monorepo mediante ADR-008. El
propietario del proyecto solicita Spring Boot para las APIs, React Native para el cliente y
repositorios independientes para evitar que los servicios compartan un único ciclo de desarrollo.
La solución debe conservar el prototipo web y ejecutarse en Docker.

## Decisión

- Implementar gateway, identidad, personas y dominio académico como aplicaciones independientes de
  **Spring Boot**, con APIs HTTP versionadas y bases lógicas aisladas por servicio.
- Mantener un repositorio Git por servicio/API. Ningún servicio importa código fuente ni accede a
  las tablas de otro servicio; la integración se realiza mediante contratos HTTP.
- Implementar el cliente con **React Native y Expo**, usando React Native Web para publicar también
  la experiencia web. Las vistas conservarán el diseño aprobado para laptop de 1440 × 1024 y se
  adaptarán a móvil.
- Mantener Docker Compose en el repositorio de plataforma como orquestador; cada contenedor se
  construye desde el repositorio independiente correspondiente. La carpeta de Fase 6 funciona como
  plataforma/documentación y no como repositorio monolítico de servicios.
- Mantener PostgreSQL y la propiedad de datos por servicio. La matrícula y su cupo se actualizan en
  una transacción local del servicio académico.
- Usar versiones estables compatibles de Java/Spring Boot y Expo/React Native, fijadas en los
  archivos de construcción de cada repositorio y verificadas al generar cada imagen.

## Consecuencias

- Un servicio puede versionarse, revisarse y desplegarse por separado.
- Docker Compose debe obtener cada repositorio antes de arrancar; se documentará la inicialización
  de los submódulos y las etiquetas de versión compatibles.
- Los contratos OpenAPI serán el límite compartido entre servicios y cliente.
- La migración será progresiva por etapas; no se mezclarán repositorios ni se mantendrán dos
  implementaciones activas de la misma API tras completar cada etapa.
- React Native Web comparte la interfaz y los flujos del cliente entre navegador y aplicaciones
  móviles, aunque ciertos controles y estilos requerirán adaptación por plataforma.

## Migración

ADR-008 queda supersedida. La implementación NestJS/React existente permanece como antecedente hasta
que cada servicio y la aplicación Expo hayan sido migrados y desplegados en Compose. Los nuevos
repositorios se integrarán como submódulos del repositorio de plataforma para mantener una única
entrada de desarrollo sin convertirlos en un único repositorio de código.
