import { Module } from '@nestjs/common';
import { DatabaseService } from './health/database.service';
import { HealthController } from './health/health.controller';
import { PeopleController } from './people.controller';

@Module({
  controllers: [HealthController, PeopleController],
  providers: [DatabaseService],
})
export class AppModule {}
