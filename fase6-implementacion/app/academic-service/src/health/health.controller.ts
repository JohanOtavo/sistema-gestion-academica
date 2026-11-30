import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { DatabaseService } from './database.service';

@Controller('health')
export class HealthController {
  constructor(private readonly database: DatabaseService) {}

  @Get('live')
  live() {
    return { status: 'alive', service: 'academic-service' };
  }

  @Get('ready')
  async ready() {
    try {
      await this.database.checkConnection();
      return { status: 'ready', service: 'academic-service', dependencies: { postgres: 'ready' } };
    } catch {
      throw new ServiceUnavailableException({
        status: 'unavailable',
        service: 'academic-service',
        dependencies: { postgres: 'unavailable' },
      });
    }
  }
}
