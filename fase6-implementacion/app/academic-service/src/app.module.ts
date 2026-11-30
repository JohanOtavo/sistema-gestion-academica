import { Module } from '@nestjs/common';
import { DatabaseService } from './health/database.service';
import { HealthController } from './health/health.controller';
import { AcademicController } from './academic.controller';

@Module({
  controllers: [HealthController, AcademicController],
  providers: [DatabaseService],
})
export class AppModule {}
