import { Injectable, OnApplicationShutdown, OnModuleInit } from '@nestjs/common';
import { randomBytes, scrypt as scryptCallback } from 'node:crypto';
import { promisify } from 'node:util';
import { Pool, type PoolClient } from 'pg';

const scrypt = promisify(scryptCallback);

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
      CREATE TABLE IF NOT EXISTS account (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        person_id VARCHAR(100) NOT NULL UNIQUE,
        email VARCHAR(254) NOT NULL UNIQUE,
        password_hash CHAR(64) NOT NULL,
        password_salt CHAR(32) NOT NULL,
        role VARCHAR(15) NOT NULL CHECK (role IN ('ADMINISTRADOR','DOCENTE','ESTUDIANTE')),
        status VARCHAR(10) NOT NULL DEFAULT 'ACTIVO' CHECK (status IN ('ACTIVO','INACTIVO')),
        must_change_password BOOLEAN NOT NULL DEFAULT TRUE,
        last_access_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      CREATE TABLE IF NOT EXISTS account_session (
        token_hash CHAR(64) PRIMARY KEY,
        account_id BIGINT NOT NULL REFERENCES account(id) ON DELETE CASCADE,
        csrf_hash CHAR(64) NOT NULL,
        csrf_token VARCHAR(64) NOT NULL,
        expires_at TIMESTAMPTZ NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      ALTER TABLE account_session ADD COLUMN IF NOT EXISTS csrf_token VARCHAR(64);
      DELETE FROM account_session WHERE csrf_token IS NULL;
      CREATE INDEX IF NOT EXISTS account_session_expiry_idx ON account_session(expires_at);
      CREATE TABLE IF NOT EXISTS password_reset_request (
        token_hash CHAR(64) PRIMARY KEY,
        account_id BIGINT NOT NULL REFERENCES account(id) ON DELETE CASCADE,
        expires_at TIMESTAMPTZ NOT NULL,
        used_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS password_reset_account_created_idx ON password_reset_request(account_id, created_at DESC);
      DELETE FROM password_reset_request WHERE created_at<now()-interval '30 days';
      DELETE FROM account_session WHERE expires_at<now();
      CREATE TABLE IF NOT EXISTS institution_branding (
        singleton BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (singleton),
        institution_name VARCHAR(100) NOT NULL,
        logo_url VARCHAR(500),
        primary_color CHAR(7) NOT NULL CHECK (primary_color ~ '^#[0-9A-Fa-f]{6}$'),
        accent_color CHAR(7) NOT NULL CHECK (accent_color ~ '^#[0-9A-Fa-f]{6}$'),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      INSERT INTO institution_branding(singleton, institution_name, logo_url, primary_color, accent_color)
      VALUES (TRUE, 'SGA · Grupo 6', NULL, '#183153', '#25B8B0')
      ON CONFLICT (singleton) DO NOTHING;
    `);

    const email = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
    const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;
    const personId = process.env.BOOTSTRAP_ADMIN_PERSON_ID?.trim();
    if (email && password && personId) {
      const existing = await this.pool.query('SELECT id FROM account WHERE email = $1', [email]);
      if (!existing.rowCount) {
        const salt = randomBytes(16).toString('hex');
        const hash = await this.hashPassword(password, salt);
        await this.pool.query(
          `INSERT INTO account(person_id,email,password_hash,password_salt,role,status,must_change_password)
           VALUES($1,$2,$3,$4,'ADMINISTRADOR','ACTIVO',TRUE)`,
          [personId, email, hash, salt],
        );
      }
    }
  }

  async query<T extends import('pg').QueryResultRow = import('pg').QueryResultRow>(sql: string, values?: unknown[]) {
    return this.pool.query<T>(sql, values);
  }

  async transaction<T>(operation: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await operation(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async hashPassword(password: string, salt: string): Promise<string> {
    const derived = await scrypt(password, Buffer.from(salt, 'hex'), 32) as Buffer;
    return derived.toString('hex');
  }

  async checkConnection(): Promise<void> {
    await this.pool.query('SELECT 1');
  }

  async onApplicationShutdown(): Promise<void> {
    await this.pool.end();
  }
}
