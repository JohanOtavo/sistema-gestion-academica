import {
  Body, ConflictException, Controller, Get, NotFoundException, Patch, Post,
  Query, Req, ServiceUnavailableException, UnauthorizedException, UnprocessableEntityException,
} from '@nestjs/common';
import type { Request } from 'express';
import { DatabaseService } from './health/database.service';

type Period = { periodId: string; code: string; name: string; startDate: string; endDate: string; status: string };
type Course = { courseId: string; periodId: string; teacherPersonId: string | null; code: string; name: string; credits: number; capacity: number; enrolled: number; status: string; createdAt: string };
const periodDto = (row: Record<string, unknown>): Period => ({ periodId: String(row.id), code: String(row.code), name: String(row.name), startDate: String(row.start_date).slice(0, 10), endDate: String(row.end_date).slice(0, 10), status: String(row.status) });
const courseDto = (row: Record<string, unknown>): Course => ({ courseId: String(row.id), periodId: String(row.period_id), teacherPersonId: row.teacher_person_id ? String(row.teacher_person_id) : null, code: String(row.code), name: String(row.name), credits: Number(row.credits), capacity: Number(row.capacity), enrolled: Number(row.enrolled), status: String(row.status), createdAt: new Date(String(row.created_at)).toISOString() });

@Controller('v1/academic')
export class AcademicController {
  constructor(private readonly database: DatabaseService) {}

  private authorize(request: Request): void {
    if (request.header('x-sga-authorized-role') !== 'ADMINISTRADOR') throw new UnauthorizedException({ code: 'UNAUTHENTICATED', message: 'No tienes acceso a este recurso.' });
  }
  private id(request: Request, name: string): string {
    const raw = request.params[name];
    const value = Array.isArray(raw) ? raw[0] ?? '' : raw ?? '';
    if (!/^\d+$/.test(value)) throw new NotFoundException({ code: 'RESOURCE_NOT_FOUND', message: 'No se encontró el registro solicitado.' });
    return value;
  }
  private periodInput(body: Record<string, unknown>) {
    const code = typeof body.code === 'string' ? body.code.trim().toUpperCase() : '';
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const startDate = typeof body.startDate === 'string' ? body.startDate : '';
    const endDate = typeof body.endDate === 'string' ? body.endDate : '';
    const validDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
    if (!/^[A-Z0-9-]{1,10}$/.test(code) || !name || name.length > 60 || !validDate(startDate) || !validDate(endDate) || endDate <= startDate) {
      throw new UnprocessableEntityException({ code: 'VALIDATION_ERROR', message: 'Revisa el código, nombre y fechas del período.' });
    }
    return { code, name, startDate, endDate };
  }

  private async validateTeacher(personId: string | null): Promise<void> {
    if (!personId) return;
    const peopleUrl = process.env.PEOPLE_SERVICE_URL;
    const token = process.env.SERVICE_API_TOKEN;
    if (!peopleUrl || !token) throw new ServiceUnavailableException({ code: 'PEOPLE_SERVICE_UNAVAILABLE', message: 'No fue posible validar el docente.' });
    try {
      const response = await fetch(`${peopleUrl}/v1/people/${encodeURIComponent(personId)}`, {
        headers: { 'X-SGA-Service-Token': token }, signal: AbortSignal.timeout(3_000),
      });
      if (response.status === 404) throw new NotFoundException({ code: 'TEACHER_NOT_FOUND', message: 'No se encontró el docente.' });
      if (!response.ok) throw new ServiceUnavailableException({ code: 'PEOPLE_SERVICE_UNAVAILABLE', message: 'El servicio de personas no está disponible.' });
      const teacher = await response.json() as { category?: string; status?: string };
      if (teacher.category !== 'DOCENTE' || teacher.status !== 'ACTIVO') throw new UnprocessableEntityException({ code: 'TEACHER_NOT_ACTIVE', message: 'Selecciona un docente activo.' });
    } catch (error) {
      if (error instanceof NotFoundException || error instanceof ServiceUnavailableException || error instanceof UnprocessableEntityException) throw error;
      throw new ServiceUnavailableException({ code: 'PEOPLE_SERVICE_UNAVAILABLE', message: 'No fue posible validar el docente.' });
    }
  }

  private async validateStudent(personId: string): Promise<void> {
    const peopleUrl = process.env.PEOPLE_SERVICE_URL;
    const token = process.env.SERVICE_API_TOKEN;
    if (!peopleUrl || !token) throw new ServiceUnavailableException({ code: 'PEOPLE_SERVICE_UNAVAILABLE', message: 'No fue posible validar al estudiante.' });
    try {
      const response = await fetch(`${peopleUrl}/v1/people/${encodeURIComponent(personId)}`, {
        headers: { 'X-SGA-Service-Token': token }, signal: AbortSignal.timeout(3_000),
      });
      if (response.status === 404) throw new NotFoundException({ code: 'STUDENT_NOT_FOUND', message: 'No se encontró al estudiante.' });
      if (!response.ok) throw new ServiceUnavailableException({ code: 'PEOPLE_SERVICE_UNAVAILABLE', message: 'El servicio de personas no está disponible.' });
      const student = await response.json() as { category?: string; status?: string };
      if (student.category !== 'ESTUDIANTE' || student.status !== 'ACTIVO') throw new UnprocessableEntityException({ code: 'STUDENT_NOT_ACTIVE', message: 'Selecciona un estudiante activo.' });
    } catch (error) {
      if (error instanceof NotFoundException || error instanceof ServiceUnavailableException || error instanceof UnprocessableEntityException) throw error;
      throw new ServiceUnavailableException({ code: 'PEOPLE_SERVICE_UNAVAILABLE', message: 'No fue posible validar al estudiante.' });
    }
  }

  @Get('courses/:courseId/enrollments')
  async listEnrollments(@Req() request: Request) {
    this.authorize(request);
    const courseId = this.id(request, 'courseId');
    const result = await this.database.query(
      `SELECT e.id,e.course_id,e.student_person_id,e.status,e.enrolled_at,e.cancelled_at
       FROM enrollment e WHERE e.course_id=$1 ORDER BY e.enrolled_at DESC,e.id DESC`, [courseId],
    );
    return { items: result.rows.map((row) => ({
      enrollmentId: String(row.id), courseId: String(row.course_id), studentPersonId: String(row.student_person_id),
      status: String(row.status), enrolledAt: new Date(String(row.enrolled_at)).toISOString(),
      cancelledAt: row.cancelled_at ? new Date(String(row.cancelled_at)).toISOString() : null,
    })) };
  }

  @Post('courses/:courseId/enrollments')
  async createEnrollment(@Req() request: Request, @Body() body: Record<string, unknown>) {
    this.authorize(request);
    const courseId = this.id(request, 'courseId');
    const studentPersonId = typeof body.studentPersonId === 'string' ? body.studentPersonId.trim() : '';
    if (!/^\d+$/.test(studentPersonId)) throw new UnprocessableEntityException({ code: 'VALIDATION_ERROR', message: 'Selecciona un estudiante válido.' });
    await this.validateStudent(studentPersonId);
    try {
      const enrollment = await this.database.transaction(async (client) => {
        const course = await client.query(
          `SELECT c.status,c.enrolled,c.capacity,p.status AS period_status
           FROM course c JOIN academic_period p ON p.id=c.period_id WHERE c.id=$1 FOR UPDATE OF c`, [courseId],
        );
        if (!course.rows[0]) throw new NotFoundException({ code: 'COURSE_NOT_FOUND', message: 'No se encontró el curso.' });
        if (course.rows[0].period_status !== 'ACTIVO' || course.rows[0].status !== 'DISPONIBLE') throw new ConflictException({ code: 'COURSE_NOT_AVAILABLE', message: 'Solo se permiten matrículas en cursos disponibles del período activo.' });
        const existing = await client.query('SELECT id FROM enrollment WHERE course_id=$1 AND student_person_id=$2 AND status=\'ACTIVA\'', [courseId, studentPersonId]);
        if (existing.rowCount) throw new ConflictException({ code: 'ENROLLMENT_EXISTS', message: 'El estudiante ya está matriculado en este curso.' });
        const capacity = await client.query('UPDATE course SET enrolled=enrolled+1,updated_at=now() WHERE id=$1 AND enrolled<capacity RETURNING id', [courseId]);
        if (!capacity.rowCount) throw new ConflictException({ code: 'COURSE_FULL', message: 'El curso alcanzó su cupo máximo.' });
        const result = await client.query('INSERT INTO enrollment(course_id,student_person_id) VALUES($1,$2) RETURNING *', [courseId, studentPersonId]);
        return result.rows[0];
      });
      return { enrollmentId: String(enrollment.id), courseId: String(enrollment.course_id), studentPersonId: String(enrollment.student_person_id), status: String(enrollment.status), enrolledAt: new Date(String(enrollment.enrolled_at)).toISOString(), cancelledAt: null };
    } catch (error) {
      if ((error as { code?: string }).code === '23505') throw new ConflictException({ code: 'ENROLLMENT_EXISTS', message: 'El estudiante ya está matriculado en este curso.' });
      throw error;
    }
  }

  @Patch('enrollments/:enrollmentId/cancel')
  async cancelEnrollment(@Req() request: Request) {
    this.authorize(request);
    const enrollmentId = this.id(request, 'enrollmentId');
    return this.database.transaction(async (client) => {
      const current = await client.query('SELECT course_id,status FROM enrollment WHERE id=$1 FOR UPDATE', [enrollmentId]);
      if (!current.rows[0]) throw new NotFoundException({ code: 'ENROLLMENT_NOT_FOUND', message: 'No se encontró la matrícula.' });
      if (current.rows[0].status === 'CANCELADA') throw new ConflictException({ code: 'ENROLLMENT_CANCELLED', message: 'La matrícula ya está cancelada.' });
      await client.query('UPDATE enrollment SET status=\'CANCELADA\',cancelled_at=now() WHERE id=$1', [enrollmentId]);
      await client.query('UPDATE course SET enrolled=GREATEST(enrolled-1,0),updated_at=now() WHERE id=$1', [current.rows[0].course_id]);
      return { enrollmentId, status: 'CANCELADA' };
    });
  }

  @Get('periods')
  async listPeriods(@Req() request: Request, @Query('status') status?: string) {
    this.authorize(request);
    const rows = status && ['PLANEADO','ACTIVO','CERRADO'].includes(status)
      ? await this.database.query('SELECT * FROM academic_period WHERE status=$1 ORDER BY start_date DESC', [status])
      : await this.database.query('SELECT * FROM academic_period ORDER BY start_date DESC');
    return { items: rows.rows.map(periodDto) };
  }

  @Post('periods')
  async createPeriod(@Req() request: Request, @Body() body: Record<string, unknown>) {
    this.authorize(request);
    const data = this.periodInput(body);
    try {
      const result = await this.database.query('INSERT INTO academic_period(code,name,start_date,end_date) VALUES($1,$2,$3,$4) RETURNING *', [data.code, data.name, data.startDate, data.endDate]);
      return periodDto(result.rows[0]);
    } catch (error) {
      if ((error as { code?: string }).code === '23505') throw new ConflictException({ code: 'PERIOD_CODE_EXISTS', message: 'Ya existe un período con ese código.' });
      if ((error as { code?: string }).code === '23514') throw new UnprocessableEntityException({ code: 'VALIDATION_ERROR', message: 'La fecha final debe ser posterior a la inicial.' });
      throw error;
    }
  }

  @Patch('periods/:periodId')
  async updatePeriod(@Req() request: Request, @Body() body: Record<string, unknown>) {
    this.authorize(request);
    const id = this.id(request, 'periodId');
    const data = this.periodInput(body);
    try {
      const result = await this.database.query('UPDATE academic_period SET code=$1,name=$2,start_date=$3,end_date=$4 WHERE id=$5 RETURNING *', [data.code, data.name, data.startDate, data.endDate, id]);
      if (!result.rows[0]) throw new NotFoundException({ code: 'PERIOD_NOT_FOUND', message: 'No se encontró el período.' });
      return periodDto(result.rows[0]);
    } catch (error) {
      if ((error as { code?: string }).code === '23505') throw new ConflictException({ code: 'PERIOD_CODE_EXISTS', message: 'Ya existe un período con ese código.' });
      if ((error as { code?: string }).code === '23514') throw new UnprocessableEntityException({ code: 'VALIDATION_ERROR', message: 'La fecha final debe ser posterior a la inicial.' });
      throw error;
    }
  }

  @Patch('periods/:periodId/status')
  async updatePeriodStatus(@Req() request: Request, @Body() body: Record<string, unknown>) {
    this.authorize(request);
    const id = this.id(request, 'periodId');
    if (!['PLANEADO','ACTIVO','CERRADO'].includes(String(body.status))) throw new UnprocessableEntityException({ code: 'VALIDATION_ERROR', message: 'Selecciona un estado válido.' });
    try {
      const result = await this.database.query('UPDATE academic_period SET status=$1 WHERE id=$2 RETURNING *', [body.status, id]);
      if (!result.rows[0]) throw new NotFoundException({ code: 'PERIOD_NOT_FOUND', message: 'No se encontró el período.' });
      return periodDto(result.rows[0]);
    } catch (error) {
      if ((error as { code?: string }).code === '23505') throw new ConflictException({ code: 'ACTIVE_PERIOD_EXISTS', message: 'Ya existe otro período activo. Ciérralo antes de activar este.' });
      throw error;
    }
  }

  @Get('courses')
  async listCourses(@Req() request: Request, @Query() query: Record<string, string>) {
    this.authorize(request);
    const values: unknown[] = [];
    const filters: string[] = [];
    if (query.periodId && /^\d+$/.test(query.periodId)) { values.push(query.periodId); filters.push(`period_id=$${values.length}`); }
    if (query.status && ['CREADO','DISPONIBLE','INACTIVO'].includes(query.status)) { values.push(query.status); filters.push(`c.status=$${values.length}`); }
    if (query.search?.trim()) { values.push(`%${query.search.trim()}%`); filters.push(`(c.code ILIKE $${values.length} OR c.name ILIKE $${values.length})`); }
    const where = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
    const result = await this.database.query(`SELECT c.*,p.code AS period_code,p.name AS period_name FROM course c JOIN academic_period p ON p.id=c.period_id ${where} ORDER BY p.start_date DESC,c.code`, values);
    return { items: result.rows.map((row) => ({ ...courseDto(row), periodCode: String(row.period_code), periodName: String(row.period_name) })) };
  }

  @Post('courses')
  async createCourse(@Req() request: Request, @Body() body: Record<string, unknown>) {
    this.authorize(request);
    const data = this.courseInput(body);
    await this.validateTeacher(data.teacherPersonId);
    const period = await this.database.query('SELECT status FROM academic_period WHERE id=$1', [data.periodId]);
    if (!period.rows[0]) throw new NotFoundException({ code: 'PERIOD_NOT_FOUND', message: 'No se encontró el período.' });
    if (period.rows[0].status === 'CERRADO') throw new ConflictException({ code: 'PERIOD_CLOSED', message: 'No se pueden crear cursos en un período cerrado.' });
    try {
      const result = await this.database.query('INSERT INTO course(period_id,teacher_person_id,code,name,credits,capacity) VALUES($1,$2,$3,$4,$5,$6) RETURNING *', [data.periodId, data.teacherPersonId, data.code, data.name, data.credits, data.capacity]);
      return courseDto(result.rows[0]);
    } catch (error) {
      if ((error as { code?: string }).code === '23505') throw new ConflictException({ code: 'COURSE_CODE_EXISTS', message: 'Ese código ya está asignado en el período.' });
      throw error;
    }
  }

  @Patch('courses/:courseId')
  async updateCourse(@Req() request: Request, @Body() body: Record<string, unknown>) {
    this.authorize(request);
    const id = this.id(request, 'courseId');
    const data = this.courseInput(body);
    await this.validateTeacher(data.teacherPersonId);
    const period = await this.database.query('SELECT status FROM academic_period WHERE id=$1', [data.periodId]);
    if (!period.rows[0]) throw new NotFoundException({ code: 'PERIOD_NOT_FOUND', message: 'No se encontró el período.' });
    if (period.rows[0].status === 'CERRADO') throw new ConflictException({ code: 'PERIOD_CLOSED', message: 'No se pueden editar cursos de un período cerrado.' });
    try {
      const result = await this.database.query(
        `UPDATE course SET period_id=$1,teacher_person_id=$2,code=$3,name=$4,credits=$5,capacity=$6,updated_at=now() WHERE id=$7 RETURNING *`,
        [data.periodId, data.teacherPersonId, data.code, data.name, data.credits, data.capacity, id],
      );
      if (!result.rows[0]) throw new NotFoundException({ code: 'COURSE_NOT_FOUND', message: 'No se encontró el curso.' });
      return courseDto(result.rows[0]);
    } catch (error) {
      if ((error as { code?: string }).code === '23505') throw new ConflictException({ code: 'COURSE_CODE_EXISTS', message: 'Ese código ya está asignado en el período.' });
      if ((error as { code?: string }).code === '23514') throw new ConflictException({ code: 'CAPACITY_BELOW_ENROLLED', message: 'El cupo no puede ser inferior a las matrículas confirmadas.' });
      throw error;
    }
  }

  @Patch('courses/:courseId/status')
  async updateCourseStatus(@Req() request: Request, @Body() body: Record<string, unknown>) {
    this.authorize(request);
    const id = this.id(request, 'courseId');
    if (!['CREADO','DISPONIBLE','INACTIVO'].includes(String(body.status))) throw new UnprocessableEntityException({ code: 'VALIDATION_ERROR', message: 'Selecciona un estado válido.' });
    if (body.status === 'DISPONIBLE') {
      const period = await this.database.query('SELECT p.status FROM course c JOIN academic_period p ON p.id=c.period_id WHERE c.id=$1', [id]);
      if (!period.rows[0]) throw new NotFoundException({ code: 'COURSE_NOT_FOUND', message: 'No se encontró el curso.' });
      if (period.rows[0].status !== 'ACTIVO') throw new ConflictException({ code: 'PERIOD_NOT_ACTIVE', message: 'Solo se pueden publicar cursos de un período activo.' });
    }
    const result = await this.database.query('UPDATE course SET status=$1,updated_at=now() WHERE id=$2 RETURNING *', [body.status, id]);
    if (!result.rows[0]) throw new NotFoundException({ code: 'COURSE_NOT_FOUND', message: 'No se encontró el curso.' });
    return courseDto(result.rows[0]);
  }

  private courseInput(body: Record<string, unknown>) {
    const periodId = typeof body.periodId === 'string' ? body.periodId : String(body.periodId ?? '');
    const teacherPersonId = body.teacherPersonId === null || body.teacherPersonId === '' || body.teacherPersonId === undefined ? null : String(body.teacherPersonId);
    const code = typeof body.code === 'string' ? body.code.trim().toUpperCase() : '';
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const credits = Number(body.credits);
    const capacity = Number(body.capacity);
    if (!/^\d+$/.test(periodId) || !/^[A-Z0-9-]{1,15}$/.test(code) || !name || name.length > 80 || !Number.isInteger(credits) || credits < 1 || credits > 10 || !Number.isInteger(capacity) || capacity < 1 || (teacherPersonId !== null && !/^\d+$/.test(teacherPersonId))) {
      throw new UnprocessableEntityException({ code: 'VALIDATION_ERROR', message: 'Revisa período, docente, código, nombre, créditos y cupo.' });
    }
    return { periodId, teacherPersonId, code, name, credits, capacity };
  }
}
