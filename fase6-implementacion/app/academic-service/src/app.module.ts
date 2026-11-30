import { Module } from '@nestjs/common';
import { DatabaseService } from './health/database.service';
import { HealthController } from './health/health.controller';

@Module({
  controllers: [HealthController],
  providers: [DatabaseService],
})
export class AppModule {}
