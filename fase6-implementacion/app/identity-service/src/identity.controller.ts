import {
  Body, ConflictException, Controller, Delete, ForbiddenException, Get, HttpCode, HttpStatus,
  Patch, Post, Query, Req, Res, UnauthorizedException, UnprocessableEntityException,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { DatabaseService } from './health/database.service';

type Role = 'ADMINISTRADOR' | 'DOCENTE' | 'ESTUDIANTE';
type Account = {
  accountId: string; personId: string; email: string; role: Role; status: 'ACTIVO' | 'INACTIVO';
  mustChangePassword: boolean; lastAccessAt: string | null; createdAt: string;
};
type SessionAccount = { id: string; person_id: string; email: string; role: Role; must_change_password: boolean; csrf_hash: string };

const roles: Array<{ code: Role; label: string }> = [
  { code: 'ADMINISTRADOR', label: 'Administrador' },
  { code: 'DOCENTE', label: 'Docente' },
  { code: 'ESTUDIANTE', label: 'Estudiante' },
];
const digest = (value: string) => createHash('sha256').update(value).digest('hex');
const cookieToken = (request: Request): string | undefined => {
  const raw = request.headers.cookie ?? '';
  return raw.split(';').map((part) => part.trim()).find((part) => part.startsWith('SGA_SESSION='))?.slice('SGA_SESSION='.length);
};
const present = (row: Record<string, unknown>): Account => ({
  accountId: String(row.id), personId: String(row.person_id), email: String(row.email),
  role: row.role as Role, status: row.status as 'ACTIVO' | 'INACTIVO',
  mustChangePassword: Boolean(row.must_change_password),
  lastAccessAt: row.last_access_at ? new Date(String(row.last_access_at)).toISOString() : null,
  createdAt: new Date(String(row.created_at)).toISOString(),
});

@Controller('v1')
export class IdentityController {
  constructor(private readonly database: DatabaseService) {}

  private validRole(value: unknown): value is Role { return roles.some((role) => role.code === value); }
  private accountId(request: Request): string {
    const value = request.params.accountId;
    return Array.isArray(value) ? value[0] ?? '' : value ?? '';
  }

  private async preserveAdministrator(accountId: string): Promise<void> {
    const count = await this.database.query(
      `SELECT count(*)::int AS total FROM account WHERE role='ADMINISTRADOR' AND status='ACTIVO' AND id<>$1`, [accountId],
    );
    if (count.rows[0].total < 1) throw new ConflictException({ code: 'LAST_ADMINISTRATOR', message: 'Debe permanecer al menos una cuenta administradora activa.' });
  }

  private async session(request: Request, requiredRole?: Role, csrf = false): Promise<SessionAccount> {
    const token = cookieToken(request);
    if (!token) throw new UnauthorizedException({ code: 'UNAUTHENTICATED', message: 'Inicia sesión para continuar.' });
    const found = await this.database.query<SessionAccount>(
      `SELECT a.id,a.person_id,a.email,a.role,a.must_change_password,s.csrf_hash
       FROM account_session s JOIN account a ON a.id=s.account_id
       WHERE s.token_hash=$1 AND s.expires_at>now() AND a.status='ACTIVO'`, [digest(token)],
    );
    const current = found.rows[0];
    if (!current) throw new UnauthorizedException({ code: 'UNAUTHENTICATED', message: 'La sesión venció.' });
    if (requiredRole && current.role !== requiredRole) throw new ForbiddenException({ code: 'FORBIDDEN', message: 'No tienes permiso para esta operación.' });
    if (csrf) {
      const header = request.header('x-csrf-token');
      const origin = request.header('origin');
      const forwardedHost = request.header('x-forwarded-host')?.split(',')[0].trim() ?? request.header('host');
      const forwardedProto = request.header('x-forwarded-proto')?.split(',')[0].trim() ?? 'http';
      const allowedOrigin = forwardedHost ? `${forwardedProto}://${forwardedHost}` : undefined;
      if (!header || !origin || origin !== allowedOrigin || !timingSafeEqual(Buffer.from(digest(header)), Buffer.from(current.csrf_hash))) {
        throw new ForbiddenException({ code: 'CSRF_REJECTED', message: 'No fue posible validar el origen de la solicitud.' });
      }
    }
    if (current.must_change_password && !request.path.endsWith('/me/password') && !request.path.endsWith('/sessions/me')) {
      throw new ForbiddenException({ code: 'PASSWORD_CHANGE_REQUIRED', message: 'Cambia tu contraseña para continuar.' });
    }
    await this.database.query('UPDATE account_session SET expires_at=now()+interval \'30 minutes\' WHERE token_hash=$1', [digest(token)]);
    return current;
  }

  @Get('branding')
  async getBranding() {
    const result = await this.database.query('SELECT institution_name AS "institutionName", logo_url AS "logoUrl", primary_color AS "primaryColor", accent_color AS "accentColor" FROM institution_branding WHERE singleton=TRUE');
    return result.rows[0];
  }

  @Patch('branding')
  async updateBranding(@Req() request: Request, @Body() body: Record<string, unknown>) {
    await this.session(request, 'ADMINISTRADOR', true);
    const name = typeof body.institutionName === 'string' ? body.institutionName.trim() : '';
    const logo = body.logoUrl === null || body.logoUrl === '' ? null : body.logoUrl;
    const primary = body.primaryColor;
    const accent = body.accentColor;
    if (!name || name.length > 100 || (logo !== null && (typeof logo !== 'string' || logo.length > 500 || !(/^(https:\/\/|\/)[^\s]*$/i.test(logo)))) ||
        typeof primary !== 'string' || !/^#[0-9a-f]{6}$/i.test(primary) || typeof accent !== 'string' || !/^#[0-9a-f]{6}$/i.test(accent)) {
      throw new UnprocessableEntityException({ code: 'VALIDATION_ERROR', message: 'Revisa el nombre, logo y colores institucionales.' });
    }
    const result = await this.database.query(
      `UPDATE institution_branding SET institution_name=$1,logo_url=$2,primary_color=$3,accent_color=$4,updated_at=now()
       WHERE singleton=TRUE RETURNING institution_name AS "institutionName",logo_url AS "logoUrl",primary_color AS "primaryColor",accent_color AS "accentColor"`,
      [name, logo, primary, accent],
    );
    return result.rows[0];
  }

  @Post('sessions')
  async login(@Body() body: Record<string, unknown>, @Res({ passthrough: true }) response: Response) {
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    if (!email || !password || email.length > 254) throw new UnprocessableEntityException({ code: 'VALIDATION_ERROR', message: 'Ingresa correo y contraseña.' });
    const result = await this.database.query('SELECT * FROM account WHERE email=$1', [email]);
    const account = result.rows[0];
    const expected = account ? await this.database.hashPassword(password, String(account.password_salt)) : await this.database.hashPassword(password, '00000000000000000000000000000000');
    if (!account || account.status !== 'ACTIVO' || !timingSafeEqual(Buffer.from(expected), Buffer.from(String(account.password_hash)))) {
      throw new UnauthorizedException({ code: 'INVALID_CREDENTIALS', message: 'El correo o la contraseña no son correctos.' });
    }
    const token = randomBytes(32).toString('base64url');
    const csrf = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + 30 * 60_000);
    await this.database.query('INSERT INTO account_session(token_hash,account_id,csrf_hash,expires_at) VALUES($1,$2,$3,$4)', [digest(token), account.id, digest(csrf), expiresAt]);
    await this.database.query('UPDATE account SET last_access_at=now() WHERE id=$1', [account.id]);
    response.cookie('SGA_SESSION', token, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', expires: expiresAt });
    return { accountId: String(account.id), personId: String(account.person_id), email: account.email, role: account.role, mustChangePassword: account.must_change_password, expiresAt: expiresAt.toISOString(), csrfToken: csrf };
  }

  @Get('sessions/me')
  async currentSession(@Req() request: Request) {
    const current = await this.session(request);
    const csrf = randomBytes(32).toString('base64url');
    const result = await this.database.query('UPDATE account_session SET csrf_hash=$1 WHERE token_hash=$2 RETURNING expires_at', [digest(csrf), digest(cookieToken(request)!)]);
    return { accountId: current.id, personId: current.person_id, email: current.email, role: current.role, mustChangePassword: current.must_change_password, expiresAt: new Date(String(result.rows[0].expires_at)).toISOString(), csrfToken: csrf };
  }

  @Delete('sessions/current')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    await this.session(request, undefined, true);
    await this.database.query('DELETE FROM account_session WHERE token_hash=$1', [digest(cookieToken(request)!)]);
    response.clearCookie('SGA_SESSION', { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/' });
  }

  @Get('accounts')
  async accounts(@Req() request: Request, @Query() query: Record<string, string>) {
    await this.session(request, 'ADMINISTRADOR');
    const page = Math.max(0, Number.parseInt(query.page ?? '0', 10) || 0);
    const pageSize = Math.min(100, Math.max(1, Number.parseInt(query.pageSize ?? '20', 10) || 20));
    const values: unknown[] = [];
    const clauses: string[] = [];
    if (query.email) { values.push(`%${query.email.trim().toLowerCase()}%`); clauses.push(`email ILIKE $${values.length}`); }
    if (query.role && this.validRole(query.role)) { values.push(query.role); clauses.push(`role=$${values.length}`); }
    if (query.status === 'ACTIVO' || query.status === 'INACTIVO') { values.push(query.status); clauses.push(`status=$${values.length}`); }
    if (query.mustChangePassword === 'true' || query.mustChangePassword === 'false') { values.push(query.mustChangePassword === 'true'); clauses.push(`must_change_password=$${values.length}`); }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const count = await this.database.query(`SELECT count(*)::int AS total FROM account ${where}`, values);
    const rows = await this.database.query(`SELECT * FROM account ${where} ORDER BY created_at DESC LIMIT $${values.length + 1} OFFSET $${values.length + 2}`, [...values, pageSize, page * pageSize]);
    return { items: rows.rows.map(present), page, pageSize, total: count.rows[0].total };
  }

  @Get('roles')
  async getRoles(@Req() request: Request) {
    await this.session(request, 'ADMINISTRADOR');
    return { items: roles };
  }

  @Get('accounts/:accountId')
  async account(@Req() request: Request) {
    await this.session(request, 'ADMINISTRADOR');
    const id = this.accountId(request);
    if (!/^\d+$/.test(id)) throw new UnauthorizedException({ code: 'ACCOUNT_NOT_FOUND', message: 'No se encontró la cuenta.' });
    const found = await this.database.query('SELECT * FROM account WHERE id=$1', [id]);
    if (!found.rows[0]) throw new UnauthorizedException({ code: 'ACCOUNT_NOT_FOUND', message: 'No se encontró la cuenta.' });
    return present(found.rows[0]);
  }

  @Patch('accounts/:accountId/role')
  async changeRole(@Req() request: Request, @Body() body: Record<string, unknown>) {
    await this.session(request, 'ADMINISTRADOR', true);
    if (!this.validRole(body.role)) throw new UnprocessableEntityException({ code: 'VALIDATION_ERROR', message: 'Selecciona un rol válido.' });
    const id = this.accountId(request);
    if (body.role !== 'ADMINISTRADOR') {
      const current = await this.database.query('SELECT role,status FROM account WHERE id=$1', [id]);
      if (current.rows[0]?.role === 'ADMINISTRADOR' && current.rows[0]?.status === 'ACTIVO') await this.preserveAdministrator(id);
    }
    const result = await this.database.query('UPDATE account SET role=$1 WHERE id=$2 RETURNING *', [body.role, id]);
    if (!result.rows[0]) throw new UnauthorizedException({ code: 'ACCOUNT_NOT_FOUND', message: 'No se encontró la cuenta.' });
    return present(result.rows[0]);
  }

  @Patch('accounts/:accountId/status')
  async changeStatus(@Req() request: Request, @Body() body: Record<string, unknown>) {
    await this.session(request, 'ADMINISTRADOR', true);
    if (body.status !== 'ACTIVO' && body.status !== 'INACTIVO') throw new UnprocessableEntityException({ code: 'VALIDATION_ERROR', message: 'Selecciona un estado válido.' });
    const id = this.accountId(request);
    if (body.status === 'INACTIVO') {
      const current = await this.database.query('SELECT role,status FROM account WHERE id=$1', [id]);
      if (current.rows[0]?.role === 'ADMINISTRADOR' && current.rows[0]?.status === 'ACTIVO') await this.preserveAdministrator(id);
    }
    const result = await this.database.query('UPDATE account SET status=$1 WHERE id=$2 RETURNING *', [body.status, id]);
    if (!result.rows[0]) throw new UnauthorizedException({ code: 'ACCOUNT_NOT_FOUND', message: 'No se encontró la cuenta.' });
    if (body.status === 'INACTIVO') await this.database.query('DELETE FROM account_session WHERE account_id=$1', [id]);
    return present(result.rows[0]);
  }

  @Patch('me/password')
  @HttpCode(HttpStatus.NO_CONTENT)
  async changePassword(@Req() request: Request, @Body() body: Record<string, unknown>) {
    const current = await this.session(request, undefined, true);
    const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
    const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
    if (newPassword.length < 8) throw new UnprocessableEntityException({ code: 'VALIDATION_ERROR', message: 'La nueva contraseña debe tener al menos ocho caracteres.' });
    const account = await this.database.query('SELECT password_hash,password_salt FROM account WHERE id=$1', [current.id]);
    const hash = await this.database.hashPassword(currentPassword, String(account.rows[0].password_salt));
    if (!timingSafeEqual(Buffer.from(hash), Buffer.from(String(account.rows[0].password_hash)))) throw new UnauthorizedException({ code: 'INVALID_CREDENTIALS', message: 'La contraseña actual no es correcta.' });
    const salt = randomBytes(16).toString('hex');
    const newHash = await this.database.hashPassword(newPassword, salt);
    await this.database.query('UPDATE account SET password_hash=$1,password_salt=$2,must_change_password=FALSE WHERE id=$3', [newHash, salt, current.id]);
    await this.database.query('DELETE FROM account_session WHERE account_id=$1 AND token_hash<>$2', [current.id, digest(cookieToken(request)!)]);
  }
}
