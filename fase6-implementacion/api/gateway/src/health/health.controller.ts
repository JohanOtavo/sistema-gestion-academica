import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import type { Response } from 'express';

type DependencyState = 'ready' | 'unavailable';

@Controller('health')
export class HealthController {
  @Get('live')
  live() {
    return { status: 'alive', service: 'api-gateway' };
  }

  @Get('ready')
  async ready(@Res() response: Response) {
    const dependencies = {
      identity: process.env.IDENTITY_SERVICE_URL,
      people: process.env.PEOPLE_SERVICE_URL,
      academic: process.env.ACADEMIC_SERVICE_URL,
    };

    const entries = await Promise.all(
      Object.entries(dependencies).map(async ([name, baseUrl]): Promise<[string, DependencyState]> => {
        if (!baseUrl) return [name, 'unavailable'];
        try {
          const result = await fetch(`${baseUrl}/health/ready`, {
            signal: AbortSignal.timeout(1_500),
          });
          return [name, result.ok ? 'ready' : 'unavailable'];
        } catch {
          return [name, 'unavailable'];
        }
      }),
    );

    const states = Object.fromEntries(entries);
    const available = Object.values(states).every((state) => state === 'ready');
    return response.status(available ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE).json({
      status: available ? 'ready' : 'unavailable',
      service: 'api-gateway',
      dependencies: states,
    });
  }
}
