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
      CREATE TABLE IF NOT EXISTS person (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        document_type VARCHAR(2) NOT NULL CHECK (document_type IN ('CC','TI','CE','PA')),
        document_number VARCHAR(20) NOT NULL UNIQUE,
        first_names VARCHAR(60) NOT NULL CHECK (btrim(first_names)<>''),
        last_names VARCHAR(60) NOT NULL CHECK (btrim(last_names)<>''),
        email VARCHAR(120) NOT NULL UNIQUE,
        phone VARCHAR(20),
        category VARCHAR(10) NOT NULL CHECK (category IN ('ESTUDIANTE','DOCENTE')),
        status VARCHAR(10) NOT NULL DEFAULT 'ACTIVO' CHECK (status IN ('ACTIVO','INACTIVO')),
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT person_email_valid CHECK(position('@' IN email)>1 AND email LIKE '%.%' AND email NOT LIKE '% %')
      );
      CREATE INDEX IF NOT EXISTS person_search_idx ON person USING gin (to_tsvector('simple',first_names || ' ' || last_names || ' ' || email));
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
