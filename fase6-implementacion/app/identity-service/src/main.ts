import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { NestFactory } from '@nestjs/core';
import type { Request, Response, NextFunction } from 'express';
import { AppModule } from './app.module';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  app.enableShutdownHooks();
  app.use((request: Request, response: Response, next: NextFunction) => {
    const incoming = request.header('x-correlation-id');
    const traceId = incoming && /^[0-9a-f-]{36}$/i.test(incoming) ? incoming : randomUUID();
    request.headers['x-correlation-id'] = traceId;
    response.setHeader('X-Correlation-Id', traceId);
    next();
  });
  await app.listen(Number(process.env.PORT ?? 3000), '0.0.0.0');
}

void bootstrap();
