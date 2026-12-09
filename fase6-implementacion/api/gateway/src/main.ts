import 'reflect-metadata';
import { randomUUID, timingSafeEqual } from 'node:crypto';
import { ServerResponse } from 'node:http';
import { NestFactory } from '@nestjs/core';
import type { Request, Response, NextFunction } from 'express';
import { createProxyMiddleware, fixRequestBody } from 'http-proxy-middleware';
import { AppModule } from './app.module';

function proxyTo(target: string) {
  return createProxyMiddleware({
    target,
    changeOrigin: true,
    proxyTimeout: 5_000,
    timeout: 5_000,
    on: {
      proxyReq: (proxyRequest, request) => fixRequestBody(proxyRequest, request),
      error: (_error, request, response) => {
        if (!(response instanceof ServerResponse) || response.headersSent) return;

        const header = request.headers['x-correlation-id'];
        const traceId = typeof header === 'string' ? header : randomUUID();
        response.writeHead(502, {
          'Content-Type': 'application/json; charset=utf-8',
          'X-Correlation-Id': traceId,
        });
        response.end(JSON.stringify({
          code: 'UPSTREAM_UNAVAILABLE',
          message: 'El servicio solicitado no está disponible.',
          traceId,
        }));
      },
    },
  });
}

function requireTarget(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Falta la variable obligatoria ${name}.`);
  return value;
}

function safeEqual(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && a.length > 0 && timingSafeEqual(a, b);
}

function allowedOrigins(): Set<string> {
  return new Set((process.env.APP_ALLOWED_ORIGINS ?? 'http://localhost:8088,http://127.0.0.1:8088')
    .split(',').map((origin) => origin.trim()).filter(Boolean).map((origin) => new URL(origin).origin));
}

const attempts = new Map<string, number[]>();
function rateLimited(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const recent = (attempts.get(key) ?? []).filter((time) => now - time < windowMs);
  if (recent.length >= limit) { attempts.set(key, recent); return true; }
  recent.push(now);
  attempts.set(key, recent);
  if (attempts.size > 10_000) for (const [entry, values] of attempts) if (values.every((time) => now - time >= windowMs)) attempts.delete(entry);
  return false;
}

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  app.enableShutdownHooks();

  const routes: Array<{ matches: (path: string) => boolean; proxy: ReturnType<typeof proxyTo>; adminOnly?: boolean }> = [
    {
      matches: (path) => path === '/v1/people' || path.startsWith('/v1/people/'),
      proxy: proxyTo(requireTarget('PEOPLE_SERVICE_URL')),
      adminOnly: true,
    },
    {
      matches: (path) => path === '/v1/academic' || path.startsWith('/v1/academic/'),
      proxy: proxyTo(requireTarget('ACADEMIC_SERVICE_URL')),
      adminOnly: true,
    },
    {
      matches: (path) => path.startsWith('/v1/'),
      proxy: proxyTo(requireTarget('IDENTITY_SERVICE_URL')),
    },
  ];

  const server = app.getHttpAdapter().getInstance();
  const trustedOrigins = allowedOrigins();
  const serviceToken = requireTarget('SERVICE_API_TOKEN');
  if (serviceToken.length < 32) throw new Error('SERVICE_API_TOKEN debe tener al menos 32 caracteres.');
  server.use(async (request: Request, response: Response, next: NextFunction) => {
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('X-Frame-Options', 'DENY');
    response.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    response.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    const incoming = request.header('x-correlation-id');
    const traceId = incoming && /^[0-9a-f-]{36}$/i.test(incoming) ? incoming : randomUUID();
    request.headers['x-correlation-id'] = traceId;
    response.setHeader('X-Correlation-Id', traceId);

    const path = request.path;
    const sensitiveLimit = path === '/v1/sessions' ? { count: 10, window: 15 * 60_000 } : path === '/v1/password-reset-requests' ? { count: 3, window: 60 * 60_000 } : undefined;
    if (sensitiveLimit) {
      const client = request.socket.remoteAddress ?? 'unknown';
      if (rateLimited(`${client}:${path}`, sensitiveLimit.count, sensitiveLimit.window)) {
        response.setHeader('Retry-After', String(Math.ceil(sensitiveLimit.window / 1000)));
        response.status(429).json({ code: 'RATE_LIMITED', message: 'Se alcanzó el límite de solicitudes. Intenta más tarde.', traceId });
        return;
      }
    }
    const route = routes.find((candidate) => candidate.matches(path));
    if (route?.adminOnly) {
      try {
        const session = await fetch(`${requireTarget('IDENTITY_SERVICE_URL')}/v1/sessions/me`, {
          headers: { cookie: request.header('cookie') ?? '' }, signal: AbortSignal.timeout(3_000),
        });
        if (!session.ok) {
          response.status(session.status === 403 ? 403 : 401).json({ code: 'UNAUTHENTICATED', message: 'Inicia sesión para continuar.', traceId });
          return;
        }
        const identity = await session.json() as { role?: string; mustChangePassword?: boolean; csrfToken?: string };
        if (identity.role !== 'ADMINISTRADOR' || identity.mustChangePassword) {
          response.status(403).json({ code: 'FORBIDDEN', message: 'No tienes permiso para esta operación.', traceId });
          return;
        }
        if (!['GET','HEAD','OPTIONS'].includes(request.method)) {
          const origin = request.header('origin');
          if (!request.header('x-csrf-token') || !safeEqual(request.header('x-csrf-token')!, identity.csrfToken ?? '') || !origin || !trustedOrigins.has(origin)) {
            response.status(403).json({ code: 'CSRF_REJECTED', message: 'No fue posible validar el origen de la solicitud.', traceId });
            return;
          }
        }
        request.headers['x-sga-authorized-role'] = 'ADMINISTRADOR';
        request.headers['x-sga-service-token'] = serviceToken;
      } catch {
        response.status(503).json({ code: 'AUTHORIZATION_UNAVAILABLE', message: 'No fue posible validar la sesión.', traceId });
        return;
      }
    }
    if (route) return route.proxy(request, response, next);
    next();
  });

  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port, '0.0.0.0');
}

void bootstrap();
