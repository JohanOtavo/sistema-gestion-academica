import {
  Body, ConflictException, Controller, Get, NotFoundException, Patch, Post,
  Query, Req, ServiceUnavailableException, UnauthorizedException, UnprocessableEntityException,
} from '@nestjs/common';
import type { Request } from 'express';
import { timingSafeEqual } from 'node:crypto';
import { DatabaseService } from './health/database.service';

type Person = {
  personId: string; documentType: string; documentNumber: string; firstNames: string;
  lastNames: string; displayName: string; email: string; phone: string | null;
  category: 'ESTUDIANTE' | 'DOCENTE'; status: 'ACTIVO' | 'INACTIVO'; createdAt: string;
};
const present = (row: Record<string, unknown>): Person => ({
  personId: String(row.id), documentType: String(row.document_type), documentNumber: String(row.document_number),
  firstNames: String(row.first_names), lastNames: String(row.last_names), displayName: `${row.last_names}, ${row.first_names}`,
  email: String(row.email), phone: row.phone ? String(row.phone) : null,
  category: row.category as Person['category'], status: row.status as Person['status'],
  createdAt: new Date(String(row.created_at)).toISOString(),
});

@Controller('v1/people')
export class PeopleController {
  constructor(private readonly database: DatabaseService) {}

  private authorize(request: Request, internal = false): void {
    if (internal) {
      const expected = process.env.SERVICE_API_TOKEN ?? '';
      const provided = request.header('x-sga-service-token') ?? '';
      if (expected.length >= 32 && provided.length === expected.length && timingSafeEqual(Buffer.from(provided), Buffer.from(expected))) return;
    }
    if (request.header('x-sga-authorized-role') !== 'ADMINISTRADOR') {
      throw new UnauthorizedException({ code: 'UNAUTHENTICATED', message: 'No tienes acceso a este recurso.' });
    }
  }

  private personId(request: Request): string {
    const value = request.params.personId;
    return Array.isArray(value) ? value[0] ?? '' : value ?? '';
  }

  @Get()
  async list(@Req() request: Request, @Query() query: Record<string, string>) {
    this.authorize(request);
    const page = Math.max(0, Number.parseInt(query.page ?? '0', 10) || 0);
    const pageSize = Math.min(100, Math.max(1, Number.parseInt(query.pageSize ?? '20', 10) || 20));
    const values: unknown[] = [];
    const clauses: string[] = [];
    if (query.search?.trim()) { values.push(`%${query.search.trim()}%`); clauses.push(`(first_names ILIKE $${values.length} OR last_names ILIKE $${values.length} OR email ILIKE $${values.length} OR document_number ILIKE $${values.length})`); }
    if (query.category === 'ESTUDIANTE' || query.category === 'DOCENTE') { values.push(query.category); clauses.push(`category=$${values.length}`); }
    if (query.status === 'ACTIVO' || query.status === 'INACTIVO') { values.push(query.status); clauses.push(`status=$${values.length}`); }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const count = await this.database.query(`SELECT count(*)::int total FROM person ${where}`, values);
    const rows = await this.database.query(`SELECT * FROM person ${where} ORDER BY created_at DESC LIMIT $${values.length + 1} OFFSET $${values.length + 2}`, [...values, pageSize, page * pageSize]);
    return { items: rows.rows.map(present), page, pageSize, total: count.rows[0].total };
  }

  @Get(':personId')
  async get(@Req() request: Request) {
    this.authorize(request, true);
    const id = this.personId(request);
    if (!/^\d+$/.test(id)) throw new NotFoundException({ code: 'PERSON_NOT_FOUND', message: 'No se encontró la persona.' });
    const result = await this.database.query('SELECT * FROM person WHERE id=$1', [id]);
    if (!result.rows[0]) throw new NotFoundException({ code: 'PERSON_NOT_FOUND', message: 'No se encontró la persona.' });
    return present(result.rows[0]);
  }

  @Post()
  async create(@Req() request: Request, @Body() body: Record<string, unknown>) {
    this.authorize(request);
    const data = this.validate(body);
    try {
      const result = await this.database.query(
        `INSERT INTO person(document_type,document_number,first_names,last_names,email,phone,category)
         VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
        [data.documentType, data.documentNumber, data.firstNames, data.lastNames, data.email, data.phone, data.category],
      );
      return present(result.rows[0]);
    } catch (error) {
      if ((error as { code?: string }).code === '23505') throw new ConflictException({ code: 'PERSON_ALREADY_REGISTERED', message: 'El documento o correo ya está asociado a otra persona.' });
      throw error;
    }
  }

  @Patch(':personId')
  async update(@Req() request: Request, @Body() body: Record<string, unknown>) {
    this.authorize(request);
    const id = this.personId(request);
    if (!/^\d+$/.test(id)) throw new NotFoundException({ code: 'PERSON_NOT_FOUND', message: 'No se encontró la persona.' });
    const data = this.validate(body);
    try {
      const result = await this.database.query(
        `UPDATE person SET document_type=$1,document_number=$2,first_names=$3,last_names=$4,email=$5,phone=$6,category=$7,updated_at=now()
         WHERE id=$8 RETURNING *`,
        [data.documentType, data.documentNumber, data.firstNames, data.lastNames, data.email, data.phone, data.category, id],
      );
      if (!result.rows[0]) throw new NotFoundException({ code: 'PERSON_NOT_FOUND', message: 'No se encontró la persona.' });
      return present(result.rows[0]);
    } catch (error) {
      if ((error as { code?: string }).code === '23505') throw new ConflictException({ code: 'PERSON_ALREADY_REGISTERED', message: 'El documento o correo ya está asociado a otra persona.' });
      throw error;
    }
  }

  @Patch(':personId/status')
  async updateStatus(@Req() request: Request, @Body() body: Record<string, unknown>) {
    this.authorize(request);
    const id = this.personId(request);
    if (!/^\d+$/.test(id)) throw new NotFoundException({ code: 'PERSON_NOT_FOUND', message: 'No se encontró la persona.' });
    if (body.status !== 'ACTIVO' && body.status !== 'INACTIVO') throw new UnprocessableEntityException({ code: 'VALIDATION_ERROR', message: 'Selecciona un estado válido.' });
    if (body.status === 'INACTIVO') {
      const identityUrl = process.env.IDENTITY_SERVICE_URL;
      const token = process.env.SERVICE_API_TOKEN;
      if (!identityUrl || !token) throw new ServiceUnavailableException({ code: 'IDENTITY_SERVICE_UNAVAILABLE', message: 'No fue posible sincronizar el acceso de la persona.' });
      try {
        const identity = await fetch(`${identityUrl}/v1/internal/people/${encodeURIComponent(id)}/status`, {
          method: 'PATCH', headers: { 'content-type': 'application/json', 'x-sga-service-token': token },
          body: JSON.stringify({ status: 'INACTIVO' }), signal: AbortSignal.timeout(3_000),
        });
        if (!identity.ok) throw new Error('identity update failed');
      } catch {
        throw new ServiceUnavailableException({ code: 'IDENTITY_SERVICE_UNAVAILABLE', message: 'No fue posible sincronizar el acceso; la persona conserva su estado actual.' });
      }
    }
    const result = await this.database.query('UPDATE person SET status=$1,updated_at=now() WHERE id=$2 RETURNING *', [body.status, id]);
    if (!result.rows[0]) throw new NotFoundException({ code: 'PERSON_NOT_FOUND', message: 'No se encontró la persona.' });
    return present(result.rows[0]);
  }

  private validate(body: Record<string, unknown>) {
    const documentType = body.documentType;
    const documentNumber = typeof body.documentNumber === 'string' ? body.documentNumber.trim() : '';
    const firstNames = typeof body.firstNames === 'string' ? body.firstNames.trim() : '';
    const lastNames = typeof body.lastNames === 'string' ? body.lastNames.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const phone = body.phone === null || body.phone === '' ? null : typeof body.phone === 'string' ? body.phone.trim() : undefined;
    const category = body.category;
    if (!['CC','TI','CE','PA'].includes(String(documentType)) || !documentNumber || documentNumber.length > 20 || !firstNames || firstNames.length > 60 || !lastNames || lastNames.length > 60 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120 || (phone !== null && (typeof phone !== 'string' || phone.length > 20)) || !['ESTUDIANTE','DOCENTE'].includes(String(category))) {
      throw new UnprocessableEntityException({ code: 'VALIDATION_ERROR', message: 'Revisa tipo y número de documento, nombres, apellidos, correo, teléfono y categoría.' });
    }
    return { documentType, documentNumber, firstNames, lastNames, email, phone: phone ?? null, category };
  }
}
