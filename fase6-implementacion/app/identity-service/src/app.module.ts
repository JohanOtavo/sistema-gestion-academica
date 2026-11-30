import { Module } from '@nestjs/common';
import { DatabaseService } from './health/database.service';
import { HealthController } from './health/health.controller';
import { IdentityController } from './identity.controller';

@Module({
  controllers: [HealthController, IdentityController],
  providers: [DatabaseService],
})
export class AppModule {}
