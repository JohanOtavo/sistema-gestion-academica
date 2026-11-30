import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { ServerResponse } from 'node:http';
import { NestFactory } from '@nestjs/core';
import type { Request, Response, NextFunction } from 'express';
import { createProxyMiddleware } from 'http-proxy-middleware';
import { AppModule } from './app.module';

function proxyTo(target: string) {
  return createProxyMiddleware({
    target,
    changeOrigin: true,
    proxyTimeout: 5_000,
    timeout: 5_000,
    on: {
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

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  app.enableShutdownHooks();

  const routes: Array<{ matches: (path: string) => boolean; proxy: ReturnType<typeof proxyTo> }> = [
    {
      matches: (path) => path === '/v1/people' || path.startsWith('/v1/people/'),
      proxy: proxyTo(requireTarget('PEOPLE_SERVICE_URL')),
    },
    {
      matches: (path) => path === '/v1/academic' || path.startsWith('/v1/academic/'),
      proxy: proxyTo(requireTarget('ACADEMIC_SERVICE_URL')),
    },
    {
      matches: (path) => path.startsWith('/v1/'),
      proxy: proxyTo(requireTarget('IDENTITY_SERVICE_URL')),
    },
  ];

  const server = app.getHttpAdapter().getInstance();
  server.use((request: Request, response: Response, next: NextFunction) => {
    const incoming = request.header('x-correlation-id');
    const traceId = incoming && /^[0-9a-f-]{36}$/i.test(incoming) ? incoming : randomUUID();
    request.headers['x-correlation-id'] = traceId;
    response.setHeader('X-Correlation-Id', traceId);

    const path = request.path;
    const route = routes.find((candidate) => candidate.matches(path));
    if (route) return route.proxy(request, response, next);
    next();
  });

  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port, '0.0.0.0');
}

void bootstrap();
