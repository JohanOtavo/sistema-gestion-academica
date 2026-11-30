import { Injectable, OnApplicationShutdown, OnModuleInit } from '@nestjs/common';
import { Pool } from 'pg';

@Injectable()
export class DatabaseService implements OnApplicationShutdown, OnModuleInit {
  private readonly pool = new Pool({
    host: process.env.DATABASE_HOST,
    port: Number(process.env.DATABASE_PORT ?? 5432),
    database: process.env.DATABASE_NAME,
    user: process.env.DATABASE_USER,
    password: process.env.DATABASE_PASSWORD,
    max: 5,
    connectionTimeoutMillis: 2_000,
    idleTimeoutMillis: 30_000,
  });

  async onModuleInit(): Promise<void> {
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS academic_period (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        code VARCHAR(10) NOT NULL UNIQUE,
        name VARCHAR(60) NOT NULL,
        start_date DATE NOT NULL,
        end_date DATE NOT NULL,
        status VARCHAR(10) NOT NULL DEFAULT 'PLANEADO' CHECK(status IN ('PLANEADO','ACTIVO','CERRADO')),
        CHECK(end_date>start_date)
      );
      CREATE UNIQUE INDEX IF NOT EXISTS academic_period_single_active_idx ON academic_period(status) WHERE status='ACTIVO';
      CREATE TABLE IF NOT EXISTS course (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        period_id BIGINT NOT NULL REFERENCES academic_period(id) ON DELETE RESTRICT,
        teacher_person_id VARCHAR(100),
        code VARCHAR(15) NOT NULL,
        name VARCHAR(80) NOT NULL,
        credits SMALLINT NOT NULL CHECK(credits BETWEEN 1 AND 10),
        capacity SMALLINT NOT NULL CHECK(capacity>0),
        enrolled SMALLINT NOT NULL DEFAULT 0,
        status VARCHAR(12) NOT NULL DEFAULT 'CREADO' CHECK(status IN ('CREADO','DISPONIBLE','INACTIVO')),
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT course_code_period_unique UNIQUE(period_id,code),
        CONSTRAINT course_enrollment_capacity CHECK(enrolled BETWEEN 0 AND capacity)
      );
      CREATE INDEX IF NOT EXISTS course_period_status_idx ON course(period_id,status);
    `);
  }

  query<T extends import('pg').QueryResultRow = import('pg').QueryResultRow>(sql: string, values?: unknown[]) {
    return this.pool.query<T>(sql, values);
  }

  async checkConnection(): Promise<void> {
    await this.pool.query('SELECT 1');
  }

  async onApplicationShutdown(): Promise<void> {
    await this.pool.end();
  }
}
