import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';

type View = 'login' | 'reset' | 'confirm';
type Message = { kind: 'error' | 'success'; text: string } | null;
type ActiveSession = { accountId: string; personId: string; email: string; role: string; mustChangePassword: boolean; csrfToken: string };
type Account = { accountId: string; personId: string; personDisplayName?: string | null; email: string; role: string; status: string; mustChangePassword: boolean; lastAccessAt: string | null; createdAt: string };
type Brand = { institutionName: string; logoUrl: string | null; primaryColor: string; accentColor: string };
type Person = { personId: string; documentType: string; documentNumber: string; firstNames: string; lastNames: string; displayName: string; email: string; phone: string | null; category: string; status: string; createdAt: string };
type PersonForm = { documentType: string; documentNumber: string; firstNames: string; lastNames: string; email: string; phone: string; category: string };
type Period = { periodId: string; code: string; name: string; startDate: string; endDate: string; status: string };
type Course = { courseId: string; periodId: string; periodCode: string; teacherPersonId: string | null; code: string; name: string; credits: number; capacity: number; enrolled: number; status: string };
type Enrollment = { enrollmentId: string; courseId: string; studentPersonId: string; status: string; enrolledAt: string; cancelledAt: string | null };

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? '/api/v1';

export default function App() {
  const [resetToken, setResetToken] = useState(() => new URLSearchParams(window.location.search).get('reset') ?? '');
  const [view, setView] = useState<View>(() => new URLSearchParams(window.location.search).has('reset') ? 'confirm' : 'login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<Message>(null);
  const [activeSession, setActiveSession] = useState<ActiveSession | null>(null);
  const [brand, setBrand] = useState<Brand>({ institutionName: 'SGA · Grupo 6', logoUrl: null, primaryColor: '#183153', accentColor: '#25B8B0' });
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [section, setSection] = useState<'accounts' | 'people' | 'periods' | 'courses' | 'enrollments' | 'branding'>('accounts');
  const [accountSearch, setAccountSearch] = useState('');
  const [personSearch, setPersonSearch] = useState('');
  const [personDraft, setPersonDraft] = useState<PersonForm>({ documentType: 'CC', documentNumber: '', firstNames: '', lastNames: '', email: '', phone: '', category: 'ESTUDIANTE' });
  const [editingPersonId, setEditingPersonId] = useState<string | null>(null);
  const [showPersonForm, setShowPersonForm] = useState(false);
  const [showAccountForm, setShowAccountForm] = useState(false);
  const [accountDraft, setAccountDraft] = useState({ personId: '', email: '', role: 'ESTUDIANTE', temporaryPassword: '' });
  const [periods, setPeriods] = useState<Period[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [selectedRosterCourse, setSelectedRosterCourse] = useState('');
  const [periodDraft, setPeriodDraft] = useState({ code: '', name: '', startDate: '', endDate: '' });
  const [editingPeriodId, setEditingPeriodId] = useState<string | null>(null);
  const [showPeriodForm, setShowPeriodForm] = useState(false);
  const [courseDraft, setCourseDraft] = useState({ periodId: '', teacherPersonId: '', code: '', name: '', credits: '3', capacity: '30' });
  const [editingCourseId, setEditingCourseId] = useState<string | null>(null);
  const [showCourseForm, setShowCourseForm] = useState(false);
  const [panelMessage, setPanelMessage] = useState('');

  useEffect(() => {
    fetch(`${API_BASE}/branding`).then((response) => response.ok ? response.json() : null).then((data) => data && setBrand(data)).catch(() => undefined);
    if (!resetToken) fetch(`${API_BASE}/sessions/me`, { credentials: 'include' }).then((response) => response.ok ? response.json() : null).then((data) => data && setActiveSession(data)).catch(() => undefined);
  }, [resetToken]);

  useEffect(() => {
    document.documentElement.style.setProperty('--institution-primary', brand.primaryColor);
    document.documentElement.style.setProperty('--institution-accent', brand.accentColor);
    document.title = `${brand.institutionName} · Gestión académica`;
  }, [activeSession, brand]);

  useEffect(() => {
    if (!activeSession || activeSession.role !== 'ADMINISTRADOR' || activeSession.mustChangePassword) return;
    Promise.all([fetch(`${API_BASE}/accounts`, { credentials: 'include' }), fetch(`${API_BASE}/people`, { credentials: 'include' })]).then(async ([accountResponse, peopleResponse]) => {
      const accountData = accountResponse.ok ? await accountResponse.json() : null;
      const peopleData = peopleResponse.ok ? await peopleResponse.json() : null;
      if (peopleData) setPeople(peopleData.items);
      if (accountData) setAccounts(accountData.items.map((account: Account) => ({ ...account, personDisplayName: peopleData?.items.find((person: Person) => person.personId === account.personId)?.displayName ?? null })));
    }).catch(() => undefined);
  }, [activeSession]);

  async function api(path: string, init: RequestInit = {}) {
    const response = await fetch(`${API_BASE}${path}`, {
      ...init, credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...(activeSession?.csrfToken && init.method && init.method !== 'GET' ? { 'X-CSRF-Token': activeSession.csrfToken } : {}), ...init.headers },
    });
    const payload = response.status === 204 ? null : await response.json().catch(() => null);
    if (!response.ok) throw new Error(payload?.message ?? 'No se pudo completar la operación.');
    return payload;
  }

  async function loadAccounts(search = accountSearch) {
    try {
      const [data, peopleData] = await Promise.all([api(`/accounts?email=${encodeURIComponent(search)}`), api('/people')]);
      setAccounts(data.items.map((account: Account) => ({ ...account, personDisplayName: peopleData.items.find((person: Person) => person.personId === account.personId)?.displayName ?? null })));
      setPeople(peopleData.items);
    } catch (error) { setPanelMessage(error instanceof Error ? error.message : 'Error al cargar cuentas.'); }
  }

  async function loadPeople(search = personSearch) {
    try {
      const data = await api(`/people?pageSize=100&search=${encodeURIComponent(search)}`);
      setPeople(data.items);
    } catch (error) { setPanelMessage(error instanceof Error ? error.message : 'Error al cargar personas.'); }
  }

  async function loadPeriods() {
    try { setPeriods((await api('/academic/periods')).items); }
    catch (error) { setPanelMessage(error instanceof Error ? error.message : 'Error al cargar períodos.'); }
  }

  async function loadCourses() {
    try { setCourses((await api('/academic/courses')).items); }
    catch (error) { setPanelMessage(error instanceof Error ? error.message : 'Error al cargar cursos.'); }
  }

  async function loadEnrollments(courseId = selectedRosterCourse) {
    if (!courseId) { setEnrollments([]); return; }
    try { setEnrollments((await api(`/academic/courses/${courseId}/enrollments`)).items); }
    catch (error) { setPanelMessage(error instanceof Error ? error.message : 'Error al cargar la lista de clase.'); }
  }

  async function enrollStudent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    try {
      await api(`/academic/courses/${selectedRosterCourse}/enrollments`, { method: 'POST', body: JSON.stringify({ studentPersonId: String(form.get('studentPersonId')) }) });
      setPanelMessage('Estudiante matriculado correctamente.');
      await Promise.all([loadEnrollments(), loadCourses()]);
      formElement.reset();
    } catch (error) { setPanelMessage(error instanceof Error ? error.message : 'No se pudo crear la matrícula.'); }
  }

  async function cancelEnrollment(enrollment: Enrollment) {
    if (!window.confirm('¿Cancelar la matrícula seleccionada? El cupo quedará disponible.')) return;
    try {
      await api(`/academic/enrollments/${enrollment.enrollmentId}/cancel`, { method: 'PATCH' });
      setPanelMessage('Matrícula cancelada y cupo liberado.');
      await Promise.all([loadEnrollments(), loadCourses()]);
    } catch (error) { setPanelMessage(error instanceof Error ? error.message : 'No se pudo cancelar la matrícula.'); }
  }

  async function savePeriod(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      const method = editingPeriodId ? 'PATCH' : 'POST';
      const path = editingPeriodId ? `/academic/periods/${editingPeriodId}` : '/academic/periods';
      await api(path, { method, body: JSON.stringify(periodDraft) });
      setPanelMessage(editingPeriodId ? 'Período actualizado.' : 'Período creado.');
      setShowPeriodForm(false); setEditingPeriodId(null); setPeriodDraft({ code: '', name: '', startDate: '', endDate: '' });
      await loadPeriods();
    } catch (error) { setPanelMessage(error instanceof Error ? error.message : 'No se pudo guardar el período.'); }
  }

  async function changePeriodStatus(period: Period) {
    const status = period.status === 'ACTIVO' ? 'CERRADO' : period.status === 'PLANEADO' ? 'ACTIVO' : 'PLANEADO';
    try { await api(`/academic/periods/${period.periodId}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }); setPanelMessage('Estado del período actualizado.'); await loadPeriods(); }
    catch (error) { setPanelMessage(error instanceof Error ? error.message : 'No se pudo cambiar el estado.'); }
  }

  async function saveCourse(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      const method = editingCourseId ? 'PATCH' : 'POST';
      const path = editingCourseId ? `/academic/courses/${editingCourseId}` : '/academic/courses';
      await api(path, { method, body: JSON.stringify({ ...courseDraft, teacherPersonId: courseDraft.teacherPersonId || null, credits: Number(courseDraft.credits), capacity: Number(courseDraft.capacity) }) });
      setPanelMessage(editingCourseId ? 'Curso actualizado.' : 'Curso creado.');
      setShowCourseForm(false); setEditingCourseId(null); setCourseDraft({ periodId: '', teacherPersonId: '', code: '', name: '', credits: '3', capacity: '30' });
      await loadCourses();
    } catch (error) { setPanelMessage(error instanceof Error ? error.message : 'No se pudo guardar el curso.'); }
  }

  async function changeCourseStatus(course: Course) {
    const status = course.status === 'INACTIVO' ? 'CREADO' : course.status === 'DISPONIBLE' ? 'INACTIVO' : 'DISPONIBLE';
    try { await api(`/academic/courses/${course.courseId}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }); setPanelMessage('Estado del curso actualizado.'); await loadCourses(); }
    catch (error) { setPanelMessage(error instanceof Error ? error.message : 'No se pudo cambiar el estado.'); }
  }

  async function savePerson(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      const method = editingPersonId ? 'PATCH' : 'POST';
      const path = editingPersonId ? `/people/${editingPersonId}` : '/people';
      await api(path, { method, body: JSON.stringify({ ...personDraft, phone: personDraft.phone || null }) });
      setPanelMessage(editingPersonId ? 'Persona actualizada.' : 'Persona registrada.');
      setPersonDraft({ documentType: 'CC', documentNumber: '', firstNames: '', lastNames: '', email: '', phone: '', category: 'ESTUDIANTE' });
      setEditingPersonId(null);
      setShowPersonForm(false);
      await loadPeople();
    } catch (error) { setPanelMessage(error instanceof Error ? error.message : 'No se pudo guardar la persona.'); }
  }

  async function createAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      await api('/accounts', { method: 'POST', body: JSON.stringify(accountDraft) });
      setPanelMessage('Cuenta creada. Comparte la contraseña temporal por el canal institucional; el usuario deberá cambiarla al ingresar.');
      setAccountDraft({ personId: '', email: '', role: 'ESTUDIANTE', temporaryPassword: '' });
      setShowAccountForm(false);
      await loadAccounts();
    } catch (error) { setPanelMessage(error instanceof Error ? error.message : 'No se pudo crear la cuenta.'); }
  }

  async function editPerson(person: Person) {
    setPersonDraft({ documentType: person.documentType, documentNumber: person.documentNumber, firstNames: person.firstNames, lastNames: person.lastNames, email: person.email, phone: person.phone ?? '', category: person.category });
    setEditingPersonId(person.personId);
    setShowPersonForm(true);
  }

  async function updatePersonStatus(person: Person) {
    try {
      await api(`/people/${person.personId}/status`, { method: 'PATCH', body: JSON.stringify({ status: person.status === 'ACTIVO' ? 'INACTIVO' : 'ACTIVO' }) });
      setPanelMessage('Estado de la persona actualizado.');
      await loadPeople();
      if (person.status === 'ACTIVO') await loadAccounts();
    } catch (error) { setPanelMessage(error instanceof Error ? error.message : 'No se pudo cambiar el estado.'); }
  }

  async function saveBrand(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      setBrand(await api('/branding', { method: 'PATCH', body: JSON.stringify(brand) }));
      setPanelMessage('La identidad visual se guardó correctamente.');
    } catch (error) { setPanelMessage(error instanceof Error ? error.message : 'No se pudo guardar la marca.'); }
  }

  async function updateAccount(account: Account, data: Record<string, string>) {
    try {
      const field = data.role ? 'role' : 'status';
      const value = data.role ?? data.status;
      await api(`/accounts/${account.accountId}/${field}`, { method: 'PATCH', body: JSON.stringify({ [field]: value }) });
      setPanelMessage('La cuenta se actualizó correctamente.');
      await loadAccounts();
    } catch (error) { setPanelMessage(error instanceof Error ? error.message : 'No se pudo actualizar la cuenta.'); }
  }

  async function signOut() {
    try { await api('/sessions/current', { method: 'DELETE' }); } catch { /* La sesión pudo vencer. */ }
    setActiveSession(null);
    setPassword('');
  }

  if (activeSession) {
    if (activeSession.mustChangePassword) return <main className="admin-shell"><section className="settings-card"><p className="eyebrow">SEGURIDAD DE LA CUENTA</p><h1>Actualiza tu contraseña</h1><p>Este es tu primer ingreso. Define una contraseña personal para continuar.</p><form className="settings-form" onSubmit={async (event) => { event.preventDefault(); const form = new FormData(event.currentTarget); try { await api('/me/password', { method: 'PATCH', body: JSON.stringify({ currentPassword: String(form.get('currentPassword')), newPassword: String(form.get('newPassword')) }) }); setActiveSession({ ...activeSession, mustChangePassword: false }); setPanelMessage('Contraseña actualizada.'); if (activeSession.role === 'ADMINISTRADOR') await loadAccounts(); } catch (error) { setPanelMessage(error instanceof Error ? error.message : 'No se pudo cambiar la contraseña.'); } }}><label>Contraseña temporal<input name="currentPassword" type="password" required autoComplete="current-password" /></label><label>Nueva contraseña<input name="newPassword" type="password" minLength={8} required autoComplete="new-password" /></label><p className="panel-message" role="status">{panelMessage}</p><button className="submit-button">Guardar y continuar</button></form></section></main>;
    return <main className="admin-shell">
      <header className="admin-topbar"><a className="admin-brand" href="#inicio">{brand.logoUrl ? <img src={brand.logoUrl} alt="" /> : <span className="brand-mark">{brand.institutionName.charAt(0).toUpperCase()}</span>}<strong>{brand.institutionName}</strong><small>Administración</small></a><div className="admin-user"><span>{activeSession.role}</span><b>{activeSession.email}</b><button onClick={signOut}>Cerrar sesión</button></div></header>
      <div className="admin-layout"><aside className="admin-sidebar"><p>PERSONAS</p><button className={section === 'people' ? 'selected' : ''} onClick={() => { setSection('people'); void loadPeople(); }}>Estudiantes y docentes</button><button className={section === 'accounts' ? 'selected' : ''} onClick={() => { setSection('accounts'); void loadAccounts(); }}>Cuentas y roles</button><p>OFERTA ACADÉMICA</p><button className={section === 'periods' ? 'selected' : ''} onClick={() => { setSection('periods'); void loadPeriods(); }}>Períodos</button><button className={section === 'courses' ? 'selected' : ''} onClick={async () => { setSection('courses'); await Promise.all([loadCourses(), loadPeriods(), loadPeople('')]); }}>Cursos</button><button className={section === 'enrollments' ? 'selected' : ''} onClick={async () => { setSection('enrollments'); await Promise.all([loadCourses(), loadPeople('')]); }}>Matrículas y listas</button><p>INSTITUCIÓN</p><button className={section === 'branding' ? 'selected' : ''} onClick={() => setSection('branding')}>Identidad visual</button><p>MI CUENTA</p><button onClick={() => setPanelMessage('El cambio de contraseña se ofrece durante el primer ingreso.')}>Seguridad</button></aside>
        <section className="admin-content">{section === 'accounts' ? <>
          <div className="page-heading"><div><span className="breadcrumb">Panel › Cuentas y roles</span><h1>Cuentas de acceso</h1><p>Administra accesos, roles y estado institucional.</p></div><button className="button-primary" onClick={async () => { await loadPeople(''); setShowAccountForm(true); }}>＋ Nueva cuenta</button></div>
          <div className="notice"><strong>ⓘ Las contraseñas no se pueden consultar, solo restablecer.</strong><span>El sistema guarda únicamente su resumen criptográfico (ADR-007).</span></div>
          <form className="account-filters" onSubmit={(event) => { event.preventDefault(); void loadAccounts(); }}><label>Buscar por correo<input type="search" value={accountSearch} onChange={(event) => setAccountSearch(event.target.value)} placeholder="nombre@institucion.edu.co" /></label><label>Rol<select onChange={(event) => { const value = event.target.value; void api(`/accounts?email=${encodeURIComponent(accountSearch)}${value ? `&role=${value}` : ''}`).then((data) => setAccounts(data.items)); }}><option value="">Todos</option><option value="ADMINISTRADOR">Administrador</option><option value="DOCENTE">Docente</option><option value="ESTUDIANTE">Estudiante</option></select></label><label>Primer ingreso<select onChange={(event) => { const value = event.target.value; void api(`/accounts?email=${encodeURIComponent(accountSearch)}${value ? `&mustChangePassword=${value}` : ''}`).then((data) => setAccounts(data.items)); }}><option value="">Todos</option><option value="true">Pendiente</option><option value="false">Completado</option></select></label><button className="filter-button">Filtrar</button></form>
          <p className="account-count">{accounts.length} cuentas encontradas</p><div className="account-table-wrap"><table className="account-table"><thead><tr><th>Correo</th><th>Persona</th><th>Rol</th><th>Último acceso</th><th>Estado</th><th>Acciones</th></tr></thead><tbody>{accounts.map((account) => <tr key={account.accountId}><td data-label="Correo">{account.email}</td><td data-label="Persona">{account.personDisplayName ?? account.personId}</td><td data-label="Rol"><select aria-label={`Rol de ${account.email}`} value={account.role} onChange={(event) => void updateAccount(account, { role: event.target.value })}><option value="ADMINISTRADOR">Administrador</option><option value="DOCENTE">Docente</option><option value="ESTUDIANTE">Estudiante</option></select></td><td data-label="Último acceso">{account.lastAccessAt ? new Date(account.lastAccessAt).toLocaleString('es-CO') : 'Nunca'}</td><td data-label="Estado"><span className={`status-pill ${account.status === 'ACTIVO' ? 'active' : 'inactive'}`}>{account.status === 'ACTIVO' ? 'Activa' : 'Inactiva'}{account.mustChangePassword ? ' · Temporal' : ''}</span></td><td data-label="Acciones"><button className="link-action" onClick={() => void updateAccount(account, { status: account.status === 'ACTIVO' ? 'INACTIVO' : 'ACTIVO' })}>{account.status === 'ACTIVO' ? 'Inactivar' : 'Activar'}</button></td></tr>)}</tbody></table>{accounts.length === 0 && <p className="empty-state">No hay cuentas para mostrar. Ajusta los filtros o registra personas.</p>}</div>
          {showAccountForm && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowAccountForm(false); }}><section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="account-form-title"><button className="modal-close" type="button" onClick={() => setShowAccountForm(false)} aria-label="Cerrar">×</button><p className="eyebrow">NUEVO ACCESO</p><h2 id="account-form-title">Crear cuenta</h2><p>Elige una persona activa y asigna su rol institucional.</p><form className="settings-form" onSubmit={createAccount}><label>Persona<select required value={accountDraft.personId} onChange={(event) => { const selected = people.find((item) => item.personId === event.target.value); setAccountDraft({ ...accountDraft, personId: event.target.value, email: selected?.email ?? '', role: selected?.category ?? 'ESTUDIANTE' }); }}><option value="">Selecciona una persona</option>{people.filter((person) => person.status === 'ACTIVO').map((person) => <option key={person.personId} value={person.personId}>{person.displayName} · {person.documentNumber}</option>)}</select></label><label>Correo de acceso<input required type="email" maxLength={254} value={accountDraft.email} onChange={(event) => setAccountDraft({ ...accountDraft, email: event.target.value })} /></label><label>Rol<select value={accountDraft.role} onChange={(event) => setAccountDraft({ ...accountDraft, role: event.target.value })}><option value="ADMINISTRADOR">Administrador</option><option value="DOCENTE">Docente</option><option value="ESTUDIANTE">Estudiante</option></select></label><label>Contraseña temporal<input required type="password" minLength={8} maxLength={128} autoComplete="new-password" value={accountDraft.temporaryPassword} onChange={(event) => setAccountDraft({ ...accountDraft, temporaryPassword: event.target.value })} /><small>Se almacena como hash. Comparte la contraseña por el canal institucional y solicita que la cambien al ingresar.</small></label><p className="panel-message" role="status">{panelMessage}</p><button className="submit-button">Crear cuenta <span>→</span></button></form></section></div>}
          <div className="notice secondary"><strong>El usuario puede restablecer su contraseña por sí mismo.</strong><span>El enlace se envía por correo institucional y vence a los 30 minutos.</span></div>
        </> : section === 'people' ? <>
          <div className="page-heading"><div><span className="breadcrumb">Panel › Personas</span><h1>Estudiantes y docentes</h1><p>Registra y actualiza datos institucionales sin eliminar el historial.</p></div><button className="button-primary" onClick={() => { setEditingPersonId(null); setPersonDraft({ documentType: 'CC', documentNumber: '', firstNames: '', lastNames: '', email: '', phone: '', category: 'ESTUDIANTE' }); setShowPersonForm((visible) => !visible); }}>＋ Nueva persona</button></div>
          <form className="account-filters person-search" onSubmit={(event) => { event.preventDefault(); void loadPeople(); }}><label>Buscar por nombre, correo o documento<input type="search" value={personSearch} onChange={(event) => setPersonSearch(event.target.value)} placeholder="Nombre o número de documento" /></label><label>Tipo de persona<select onChange={(event) => { const value = event.target.value; void api(`/people?search=${encodeURIComponent(personSearch)}${value ? `&category=${value}` : ''}`).then((data) => setPeople(data.items)); }}><option value="">Todos</option><option value="ESTUDIANTE">Estudiante</option><option value="DOCENTE">Docente</option></select></label><button className="filter-button">Buscar</button></form>
          {showPersonForm && <form className="person-form-card" onSubmit={savePerson}><div className="person-form-heading"><div><p className="eyebrow">REGISTRO INSTITUCIONAL</p><h2>{editingPersonId ? 'Editar persona' : 'Nueva persona'}</h2></div><button type="button" className="link-action" onClick={() => setShowPersonForm(false)}>Cancelar</button></div><div className="person-form-grid"><label>Tipo de documento<select value={personDraft.documentType} onChange={(event) => setPersonDraft({ ...personDraft, documentType: event.target.value })}><option value="CC">Cédula</option><option value="TI">Tarjeta de identidad</option><option value="CE">Cédula de extranjería</option><option value="PA">Pasaporte</option></select></label><label>Número de documento<input required maxLength={20} value={personDraft.documentNumber} onChange={(event) => setPersonDraft({ ...personDraft, documentNumber: event.target.value })} /></label><label>Nombres<input required maxLength={60} value={personDraft.firstNames} onChange={(event) => setPersonDraft({ ...personDraft, firstNames: event.target.value })} /></label><label>Apellidos<input required maxLength={60} value={personDraft.lastNames} onChange={(event) => setPersonDraft({ ...personDraft, lastNames: event.target.value })} /></label><label>Correo<input required type="email" maxLength={120} value={personDraft.email} onChange={(event) => setPersonDraft({ ...personDraft, email: event.target.value })} /></label><label>Teléfono<input maxLength={20} value={personDraft.phone} onChange={(event) => setPersonDraft({ ...personDraft, phone: event.target.value })} /></label><label>Categoría<select value={personDraft.category} onChange={(event) => setPersonDraft({ ...personDraft, category: event.target.value })}><option value="ESTUDIANTE">Estudiante</option><option value="DOCENTE">Docente</option></select></label></div><button className="button-primary">{editingPersonId ? 'Guardar cambios' : 'Registrar persona'}</button></form>}
          <p className="account-count">{people.length} personas encontradas</p><div className="account-table-wrap"><table className="account-table"><thead><tr><th>Documento</th><th>Nombre</th><th>Correo</th><th>Tipo</th><th>Estado</th><th>Acciones</th></tr></thead><tbody>{people.map((person) => <tr key={person.personId}><td data-label="Documento">{person.documentType} · {person.documentNumber}</td><td data-label="Nombre">{person.displayName}</td><td data-label="Correo">{person.email}</td><td data-label="Tipo">{person.category === 'DOCENTE' ? 'Docente' : 'Estudiante'}</td><td data-label="Estado"><span className={`status-pill ${person.status === 'ACTIVO' ? 'active' : 'inactive'}`}>{person.status === 'ACTIVO' ? 'Activa' : 'Inactiva'}</span></td><td data-label="Acciones"><button className="link-action" onClick={() => void editPerson(person)}>Editar</button><button className="link-action" onClick={() => void updatePersonStatus(person)}>{person.status === 'ACTIVO' ? 'Inactivar' : 'Activar'}</button></td></tr>)}</tbody></table>{people.length === 0 && <p className="empty-state">Todavía no hay personas registradas.</p>}</div>
        </> : section === 'periods' ? <>
          <div className="page-heading"><div><span className="breadcrumb">Panel › Oferta académica</span><h1>Períodos académicos</h1><p>Define los ciclos, sus fechas y cuál está activo.</p></div><button className="button-primary" onClick={() => { setEditingPeriodId(null); setPeriodDraft({ code: '', name: '', startDate: '', endDate: '' }); setShowPeriodForm((visible) => !visible); }}>＋ Nuevo período</button></div>
          {showPeriodForm && <form className="person-form-card" onSubmit={savePeriod}><div className="person-form-heading"><div><p className="eyebrow">CALENDARIO ACADÉMICO</p><h2>{editingPeriodId ? 'Editar período' : 'Nuevo período'}</h2></div><button type="button" className="link-action" onClick={() => setShowPeriodForm(false)}>Cancelar</button></div><div className="person-form-grid"><label>Código<input required maxLength={10} value={periodDraft.code} onChange={(event) => setPeriodDraft({ ...periodDraft, code: event.target.value.toUpperCase() })} placeholder="2026-1" /></label><label>Nombre<input required maxLength={60} value={periodDraft.name} onChange={(event) => setPeriodDraft({ ...periodDraft, name: event.target.value })} placeholder="Primer semestre 2026" /></label><label>Fecha de inicio<input type="date" required value={periodDraft.startDate} onChange={(event) => setPeriodDraft({ ...periodDraft, startDate: event.target.value })} /></label><label>Fecha de cierre<input type="date" required min={periodDraft.startDate} value={periodDraft.endDate} onChange={(event) => setPeriodDraft({ ...periodDraft, endDate: event.target.value })} /></label></div><p className="panel-message" role="status">{panelMessage}</p><button className="button-primary">{editingPeriodId ? 'Guardar cambios' : 'Crear período'}</button></form>}
          <p className="account-count">{periods.length} períodos registrados</p><div className="account-table-wrap"><table className="account-table"><thead><tr><th>Código</th><th>Nombre</th><th>Inicio</th><th>Cierre</th><th>Estado</th><th>Acciones</th></tr></thead><tbody>{periods.map((period) => <tr key={period.periodId}><td data-label="Código">{period.code}</td><td data-label="Nombre">{period.name}</td><td data-label="Inicio">{period.startDate}</td><td data-label="Cierre">{period.endDate}</td><td data-label="Estado"><span className={`status-pill ${period.status === 'ACTIVO' ? 'active' : 'inactive'}`}>{period.status}</span></td><td data-label="Acciones"><button className="link-action" onClick={() => { setPeriodDraft({ code: period.code, name: period.name, startDate: period.startDate, endDate: period.endDate }); setEditingPeriodId(period.periodId); setShowPeriodForm(true); }}>Editar</button>{period.status !== 'CERRADO' && <button className="link-action" onClick={() => void changePeriodStatus(period)}>{period.status === 'ACTIVO' ? 'Cerrar' : 'Activar'}</button>}</td></tr>)}</tbody></table>{periods.length === 0 && <p className="empty-state">Todavía no hay períodos. Crea el primero para organizar cursos.</p>}</div>
        </> : section === 'courses' ? <>
          <div className="page-heading"><div><span className="breadcrumb">Panel › Oferta académica</span><h1>Cursos</h1><p>Organiza códigos, créditos, cupos y asignaciones docentes.</p></div><button className="button-primary" onClick={async () => { await Promise.all([loadPeriods(), loadPeople('')]); setEditingCourseId(null); setCourseDraft({ periodId: '', teacherPersonId: '', code: '', name: '', credits: '3', capacity: '30' }); setShowCourseForm((visible) => !visible); }}>＋ Nuevo curso</button></div>
          {showCourseForm && <form className="person-form-card" onSubmit={saveCourse}><div className="person-form-heading"><div><p className="eyebrow">OFERTA ACADÉMICA</p><h2>{editingCourseId ? 'Editar curso' : 'Nuevo curso'}</h2></div><button type="button" className="link-action" onClick={() => setShowCourseForm(false)}>Cancelar</button></div><div className="person-form-grid"><label>Período<select required value={courseDraft.periodId} onChange={(event) => setCourseDraft({ ...courseDraft, periodId: event.target.value })}><option value="">Selecciona un período</option>{periods.filter((period) => period.status !== 'CERRADO').map((period) => <option key={period.periodId} value={period.periodId}>{period.code} · {period.name}</option>)}</select></label><label>Docente<select value={courseDraft.teacherPersonId} onChange={(event) => setCourseDraft({ ...courseDraft, teacherPersonId: event.target.value })}><option value="">Sin asignar</option>{people.filter((person) => person.category === 'DOCENTE' && person.status === 'ACTIVO').map((person) => <option key={person.personId} value={person.personId}>{person.displayName}</option>)}</select></label><label>Código<input required maxLength={15} value={courseDraft.code} onChange={(event) => setCourseDraft({ ...courseDraft, code: event.target.value.toUpperCase() })} /></label><label>Nombre<input required maxLength={80} value={courseDraft.name} onChange={(event) => setCourseDraft({ ...courseDraft, name: event.target.value })} /></label><label>Créditos<input type="number" min={1} max={10} required value={courseDraft.credits} onChange={(event) => setCourseDraft({ ...courseDraft, credits: event.target.value })} /></label><label>Cupo máximo<input type="number" min={1} required value={courseDraft.capacity} onChange={(event) => setCourseDraft({ ...courseDraft, capacity: event.target.value })} /></label></div><p className="panel-message" role="status">{panelMessage}</p><button className="button-primary">{editingCourseId ? 'Guardar cambios' : 'Crear curso'}</button></form>}
          <form className="account-filters person-search" onSubmit={(event) => { event.preventDefault(); void api(`/academic/courses?periodId=${event.currentTarget.periodId.value}`).then((data) => setCourses(data.items)); }}><label>Período<select name="periodId"><option value="">Todos los períodos</option>{periods.map((period) => <option key={period.periodId} value={period.periodId}>{period.code} · {period.name}</option>)}</select></label><label>Buscar curso<input name="search" placeholder="Código o nombre" onChange={(event) => { const period = (event.currentTarget.form?.elements.namedItem('periodId') as HTMLSelectElement)?.value ?? ''; void api(`/academic/courses?periodId=${period}&search=${encodeURIComponent(event.target.value)}`).then((data) => setCourses(data.items)); }} /></label><button className="filter-button">Filtrar</button></form>
          <p className="account-count">{courses.length} cursos encontrados</p><div className="account-table-wrap"><table className="account-table"><thead><tr><th>Código</th><th>Curso</th><th>Período</th><th>Docente</th><th>Créditos</th><th>Cupo</th><th>Estado</th><th>Acciones</th></tr></thead><tbody>{courses.map((course) => <tr key={course.courseId}><td data-label="Código">{course.code}</td><td data-label="Curso">{course.name}</td><td data-label="Período">{course.periodCode}</td><td data-label="Docente">{people.find((person) => person.personId === course.teacherPersonId)?.displayName ?? 'Sin asignar'}</td><td data-label="Créditos">{course.credits}</td><td data-label="Cupo">{course.enrolled}/{course.capacity}</td><td data-label="Estado"><span className={`status-pill ${course.status === 'DISPONIBLE' ? 'active' : 'inactive'}`}>{course.status}</span></td><td data-label="Acciones"><button className="link-action" onClick={() => { setCourseDraft({ periodId: course.periodId, teacherPersonId: course.teacherPersonId ?? '', code: course.code, name: course.name, credits: String(course.credits), capacity: String(course.capacity) }); setEditingCourseId(course.courseId); setShowCourseForm(true); }}>Editar</button><button className="link-action" onClick={() => void changeCourseStatus(course)}>{course.status === 'DISPONIBLE' ? 'Inactivar' : 'Publicar'}</button></td></tr>)}</tbody></table>{courses.length === 0 && <p className="empty-state">Todavía no hay cursos. Crea períodos y luego agrega cursos.</p>}</div>
        </> : section === 'enrollments' ? <>
          <div className="page-heading"><div><span className="breadcrumb">Panel › Oferta académica</span><h1>Matrículas y listas de clase</h1><p>Gestiona la ocupación de cada curso y conserva el historial de cancelaciones.</p></div></div>
          <div className="settings-card roster-toolbar"><label>Curso<select value={selectedRosterCourse} onChange={(event) => { setSelectedRosterCourse(event.target.value); void loadEnrollments(event.target.value); }}><option value="">Selecciona un curso disponible</option>{courses.filter((course) => course.status === 'DISPONIBLE').map((course) => <option key={course.courseId} value={course.courseId}>{course.periodCode} · {course.code} — {course.name} ({course.enrolled}/{course.capacity})</option>)}</select></label><div className="roster-counter"><strong>{enrollments.filter((item) => item.status === 'ACTIVA').length}</strong><span>estudiantes activos</span></div></div>
          {selectedRosterCourse && <><form className="account-filters roster-enroll" onSubmit={enrollStudent}><label>Agregar estudiante<select name="studentPersonId" required><option value="">Selecciona una persona activa</option>{people.filter((person) => person.category === 'ESTUDIANTE' && person.status === 'ACTIVO' && !enrollments.some((enrollment) => enrollment.status === 'ACTIVA' && enrollment.studentPersonId === person.personId)).map((person) => <option key={person.personId} value={person.personId}>{person.displayName} · {person.documentNumber}</option>)}</select></label><button className="button-primary" disabled={!courses.find((course) => course.courseId === selectedRosterCourse)?.capacity || (courses.find((course) => course.courseId === selectedRosterCourse)?.enrolled ?? 0) >= (courses.find((course) => course.courseId === selectedRosterCourse)?.capacity ?? 0)}>＋ Matricular</button></form>
          <p className="panel-message" role="status">{panelMessage}</p><div className="account-table-wrap"><table className="account-table"><thead><tr><th>Estudiante</th><th>Documento</th><th>Fecha de matrícula</th><th>Estado</th><th>Acciones</th></tr></thead><tbody>{enrollments.map((enrollment) => { const student = people.find((person) => person.personId === enrollment.studentPersonId); return <tr key={enrollment.enrollmentId}><td data-label="Estudiante">{student?.displayName ?? `Persona ${enrollment.studentPersonId}`}</td><td data-label="Documento">{student ? `${student.documentType} · ${student.documentNumber}` : '—'}</td><td data-label="Fecha de matrícula">{new Date(enrollment.enrolledAt).toLocaleDateString('es-CO')}</td><td data-label="Estado"><span className={`status-pill ${enrollment.status === 'ACTIVA' ? 'active' : 'inactive'}`}>{enrollment.status}</span></td><td data-label="Acciones">{enrollment.status === 'ACTIVA' ? <button className="link-action" onClick={() => void cancelEnrollment(enrollment)}>Cancelar matrícula</button> : <span>Sin acciones</span>}</td></tr>; })}</tbody></table>{enrollments.length === 0 && <p className="empty-state">Este curso todavía no tiene estudiantes matriculados.</p>}</div></>}
        </> : <>
          <div className="page-heading"><div><span className="breadcrumb">Panel › Institución</span><h1>Identidad visual</h1><p>Personaliza la experiencia con la marca de cada institución.</p></div></div>
          <form className="settings-card settings-form" onSubmit={saveBrand}><div><p className="eyebrow">PERSONALIZACIÓN DEL PORTAL</p><h2>Marca institucional</h2><p>Estos ajustes se aplican a toda esta instalación del sistema.</p></div><label>Nombre de la institución<input maxLength={100} required value={brand.institutionName} onChange={(event) => setBrand({ ...brand, institutionName: event.target.value })} /></label><label>URL del logo<input maxLength={500} type="url" placeholder="https://institucion.edu.co/logo.svg" value={brand.logoUrl ?? ''} onChange={(event) => setBrand({ ...brand, logoUrl: event.target.value || null })} /><small>Usa una URL HTTPS o una ruta local de imagen.</small></label><div className="color-fields"><label>Color principal<input type="color" value={brand.primaryColor} onChange={(event) => setBrand({ ...brand, primaryColor: event.target.value })} /><code>{brand.primaryColor}</code></label><label>Color de acento<input type="color" value={brand.accentColor} onChange={(event) => setBrand({ ...brand, accentColor: event.target.value })} /><code>{brand.accentColor}</code></label></div><div className="brand-preview" style={{ background: `linear-gradient(130deg, ${brand.primaryColor}, #152339)` }}><span className="preview-logo">{brand.logoUrl ? <img src={brand.logoUrl} alt="Vista previa del logo" /> : brand.institutionName.slice(0, 1).toUpperCase()}</span><div><small>VISTA PREVIA</small><strong>{brand.institutionName || 'Nombre institucional'}</strong><span>Portal de gestión académica</span></div><button type="button" style={{ background: brand.accentColor }}>Ingresar</button></div><p className="panel-message" role="status">{panelMessage}</p><button className="submit-button">Guardar identidad institucional <span>→</span></button></form>
        </>}</section>
      </div>
    </main>;
  }

  function switchView(nextView: View) {
    setView(nextView);
    setMessage(null);
    if (nextView === 'login' && resetToken) {
      setResetToken('');
      window.history.replaceState({}, '', window.location.pathname);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setMessage(null);

    const isLogin = view === 'login';
    const isConfirm = view === 'confirm';
    if (isConfirm && newPassword !== confirmPassword) {
      setMessage({ kind: 'error', text: 'Las contraseñas no coinciden.' });
      setPending(false);
      return;
    }
    const endpoint = isLogin ? '/sessions' : isConfirm ? '/password-resets' : '/password-reset-requests';
    const body = isLogin ? { email: email.trim(), password } : isConfirm ? { token: resetToken, newPassword } : { email: email.trim() };

    try {
      const response = await fetch(`${API_BASE}${endpoint}`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (response.ok) {
        if (isLogin) {
          const session = await response.json() as ActiveSession;
          setActiveSession(session);
          setPanelMessage('');
        } else if (isConfirm) {
          setView('login');
          setResetToken('');
          setNewPassword('');
          setConfirmPassword('');
          window.history.replaceState({}, '', window.location.pathname);
          setMessage({ kind: 'success', text: 'Contraseña actualizada. Ya puedes iniciar sesión.' });
        } else {
          setMessage({
            kind: 'success',
            text: 'Si el correo está asociado a una cuenta activa, recibirá instrucciones.',
          });
        }
      } else if (response.status === 401) {
        setMessage({ kind: 'error', text: 'El correo o la contraseña no son correctos.' });
      } else if (response.status === 429) {
        setMessage({ kind: 'error', text: 'Espera un momento antes de intentarlo de nuevo.' });
      } else if (response.status === 410) {
        setMessage({ kind: 'error', text: 'El enlace venció o ya se utilizó. Solicita uno nuevo.' });
      } else if (response.status === 503) {
        setMessage({ kind: 'error', text: 'El correo institucional aún no está disponible. Contacta con soporte.' });
      } else if (response.status === 404 || response.status === 502 || response.status === 503) {
        setMessage({
          kind: 'error',
          text: 'El servicio de acceso todavía se está preparando. Inténtalo más tarde.',
        });
      } else {
        setMessage({ kind: 'error', text: 'No fue posible completar la solicitud.' });
      }
    } catch {
      setMessage({
        kind: 'error',
        text: 'No se pudo conectar con el sistema. Revisa que el entorno esté disponible.',
      });
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="access-page">
      <div className="ambient ambient-one" aria-hidden="true" />
      <div className="ambient ambient-two" aria-hidden="true" />

      <header className="topbar">
        <a className="brand" href="/" aria-label="SGA, inicio">
          {brand.logoUrl ? <img className="login-brand-logo" src={brand.logoUrl} alt="" /> : <span className="brand-mark">{brand.institutionName.charAt(0).toUpperCase()}</span>}
          <span className="brand-name">{brand.institutionName} <span>Gestión académica</span></span>
        </a>
        <div className="secure-label"><span /> Acceso institucional seguro</div>
      </header>

      <section className="access-layout" aria-labelledby="welcome-title">
        <div className="intro-panel">
          <p className="eyebrow"><span className="eyebrow-line" /> PLATAFORMA ACADÉMICA</p>
          <h1 id="welcome-title">Todo tu mundo académico, <em>en un solo lugar.</em></h1>
          <p className="intro-copy">
            Una experiencia clara para gestionar cursos, matrículas y resultados con la información
            que necesitas, cuando la necesitas.
          </p>

          <div className="preview-card" aria-hidden="true">
            <div className="preview-top">
              <div className="preview-brand"><span className="mini-mark">S</span> SGA <span>Resumen académico</span></div>
              <span className="preview-live"><i /> En línea</span>
            </div>
            <div className="preview-heading"><span>Vista general</span><strong>Tu progreso, de un vistazo</strong></div>
            <div className="preview-stats">
              <div className="preview-stat"><span>Cursos activos</span><strong>06</strong><b>Este período</b></div>
              <div className="preview-stat accent"><span>Promedio actual</span><strong>4.2</strong><b>+0.3 este corte</b></div>
            </div>
            <div className="preview-chart">
              <div className="chart-label"><span>Progreso del período</span><b>78%</b></div>
              <div className="chart-track"><span /></div>
            </div>
            <div className="preview-orb" />
          </div>

          <div className="trust-row">
            <span className="trust-icon" aria-hidden="true">✓</span>
            <span><strong>Tu información está protegida</strong><small>Acceso seguro según tu rol institucional</small></span>
          </div>
        </div>

        <section className="login-card" aria-labelledby="form-title">
          <div className="card-glow" aria-hidden="true" />
          <div className="card-content">
            <div className="form-heading">
              <div className="form-icon" aria-hidden="true">
                {view === 'login' ? (
                  <svg viewBox="0 0 24 24"><path d="M12 3 5 6v5c0 4.6 2.9 8.2 7 10 4.1-1.8 7-5.4 7-10V6l-7-3Z" /><path d="m9 12 2 2 4-4" /></svg>
                ) : (
                  <svg viewBox="0 0 24 24"><path d="M4 7.5 12 13l8-5.5" /><rect x="3" y="5" width="18" height="14" rx="3" /></svg>
                )}
              </div>
              <p className="eyebrow">{view === 'login' ? 'BIENVENIDO DE NUEVO' : view === 'confirm' ? 'NUEVA CONTRASEÑA' : 'RECUPERAR ACCESO'}</p>
              <h2 id="form-title">{view === 'login' ? 'Inicia sesión' : view === 'confirm' ? 'Define una contraseña nueva' : 'Restablece tu contraseña'}</h2>
              <p className="form-copy">
                {view === 'login'
                  ? 'Ingresa tus datos institucionales para continuar.'
                  : view === 'confirm' ? 'Elige una clave de al menos ocho caracteres para proteger tu cuenta.' : 'Te enviaremos instrucciones al correo de tu cuenta.'}
              </p>
            </div>

            <form className="login-form" onSubmit={handleSubmit}>
              {view !== 'confirm' && <><label htmlFor="email">Correo institucional</label><div className="input-wrap"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3" /><path d="m4 7 8 6 8-6" /></svg><input id="email" type="email" name="email" autoComplete="username" placeholder="nombre@institucion.edu.co" value={email} onChange={(event) => setEmail(event.target.value)} maxLength={254} required /></div></>}

              {view === 'login' && (
                <>
                  <div className="password-label">
                    <label htmlFor="password">Contraseña</label>
                    <button className="text-button" type="button" onClick={() => switchView('reset')}>
                      ¿La olvidaste?
                    </button>
                  </div>
                  <div className="input-wrap">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="10" width="16" height="11" rx="2.5" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /><path d="M12 14v3" /></svg>
                    <input
                      id="password"
                      type={passwordVisible ? 'text' : 'password'}
                      name="password"
                      autoComplete="current-password"
                      placeholder="Ingresa tu contraseña"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      required
                    />
                    <button
                      className="password-toggle"
                      type="button"
                      onClick={() => setPasswordVisible((visible) => !visible)}
                      aria-label={passwordVisible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    >
                      {passwordVisible ? 'Ocultar' : 'Mostrar'}
                    </button>
                  </div>
                </>
              )}

              {view === 'confirm' && <><label htmlFor="new-password">Nueva contraseña</label><div className="input-wrap"><input id="new-password" type="password" autoComplete="new-password" minLength={8} maxLength={128} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} required /></div><label htmlFor="confirm-password">Confirma la contraseña</label><div className="input-wrap"><input id="confirm-password" type="password" autoComplete="new-password" minLength={8} maxLength={128} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required /></div></>}

              {message && (
                <p className={`form-message ${message.kind}`} role={message.kind === 'error' ? 'alert' : 'status'}>
                  <span aria-hidden="true">{message.kind === 'error' ? '!' : '✓'}</span>{message.text}
                </p>
              )}

              <button className="submit-button" type="submit" disabled={pending}>
                <span>{pending ? 'Procesando…' : view === 'login' ? 'Ingresar al sistema' : view === 'confirm' ? 'Guardar contraseña nueva' : 'Enviar instrucciones'}</span>
                {!pending && <span className="button-arrow" aria-hidden="true">→</span>}
              </button>

              {view !== 'login' && (
                <button className="back-button" type="button" onClick={() => switchView('login')}>
                  Volver al inicio de sesión
                </button>
              )}
            </form>

            <div className="card-footer"><span className="lock-dot">⌑</span> Tus credenciales se transmiten de forma segura</div>
          </div>
        </section>
      </section>

      <footer className="page-footer">
        <span>© 2026 SGA · Sistema de Gestión Académica</span>
        <span>Ayuda de acceso <b>·</b> Privacidad</span>
      </footer>
    </main>
  );
}
