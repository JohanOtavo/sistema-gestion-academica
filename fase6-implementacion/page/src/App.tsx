import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';

type View = 'login' | 'reset';
type Message = { kind: 'error' | 'success'; text: string } | null;
type ActiveSession = { accountId: string; personId: string; email: string; role: string; mustChangePassword: boolean; csrfToken: string };
type Account = { accountId: string; personId: string; email: string; role: string; status: string; mustChangePassword: boolean; lastAccessAt: string | null; createdAt: string };
type Brand = { institutionName: string; logoUrl: string | null; primaryColor: string; accentColor: string };

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? '/api/v1';

export default function App() {
  const [view, setView] = useState<View>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<Message>(null);
  const [activeSession, setActiveSession] = useState<ActiveSession | null>(null);
  const [brand, setBrand] = useState<Brand>({ institutionName: 'SGA · Grupo 6', logoUrl: null, primaryColor: '#183153', accentColor: '#25B8B0' });
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [section, setSection] = useState<'accounts' | 'branding'>('accounts');
  const [accountSearch, setAccountSearch] = useState('');
  const [panelMessage, setPanelMessage] = useState('');

  useEffect(() => {
    fetch(`${API_BASE}/branding`).then((response) => response.ok ? response.json() : null).then((data) => data && setBrand(data)).catch(() => undefined);
    fetch(`${API_BASE}/sessions/me`, { credentials: 'include' }).then((response) => response.ok ? response.json() : null).then((data) => data && setActiveSession(data)).catch(() => undefined);
  }, []);

  useEffect(() => {
    document.documentElement.style.setProperty('--institution-primary', brand.primaryColor);
    document.documentElement.style.setProperty('--institution-accent', brand.accentColor);
    document.title = `${brand.institutionName} · Gestión académica`;
  }, [activeSession, brand]);

  useEffect(() => {
    if (!activeSession || activeSession.role !== 'ADMINISTRADOR' || activeSession.mustChangePassword) return;
    fetch(`${API_BASE}/accounts`, { credentials: 'include' }).then((response) => response.ok ? response.json() : null).then((data) => data && setAccounts(data.items)).catch(() => undefined);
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
      const data = await api(`/accounts?email=${encodeURIComponent(search)}`);
      setAccounts(data.items);
    } catch (error) { setPanelMessage(error instanceof Error ? error.message : 'Error al cargar cuentas.'); }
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
      <div className="admin-layout"><aside className="admin-sidebar"><p>PERSONAS</p><button className={section === 'accounts' ? 'selected' : ''} onClick={() => { setSection('accounts'); void loadAccounts(); }}>Cuentas y roles</button><p>INSTITUCIÓN</p><button className={section === 'branding' ? 'selected' : ''} onClick={() => setSection('branding')}>Identidad visual</button><p>MI CUENTA</p><button onClick={() => setPanelMessage('Usa “Cambiar contraseña” desde la sección de cuenta.')}>Seguridad</button></aside>
        <section className="admin-content">{section === 'accounts' ? <>
          <div className="page-heading"><div><span className="breadcrumb">Panel › Cuentas y roles</span><h1>Cuentas de acceso</h1><p>Administra accesos, roles y estado institucional.</p></div><button className="button-primary" onClick={() => setPanelMessage('Para crear una cuenta, primero registra a la persona en el módulo Personas.')}>＋ Nueva cuenta</button></div>
          <div className="notice"><strong>ⓘ Las contraseñas no se pueden consultar, solo restablecer.</strong><span>El sistema guarda únicamente su resumen criptográfico (ADR-007).</span></div>
          <form className="account-filters" onSubmit={(event) => { event.preventDefault(); void loadAccounts(); }}><label>Buscar por correo<input type="search" value={accountSearch} onChange={(event) => setAccountSearch(event.target.value)} placeholder="nombre@institucion.edu.co" /></label><label>Rol<select onChange={(event) => { const value = event.target.value; void api(`/accounts?email=${encodeURIComponent(accountSearch)}${value ? `&role=${value}` : ''}`).then((data) => setAccounts(data.items)); }}><option value="">Todos</option><option value="ADMINISTRADOR">Administrador</option><option value="DOCENTE">Docente</option><option value="ESTUDIANTE">Estudiante</option></select></label><label>Primer ingreso<select onChange={(event) => { const value = event.target.value; void api(`/accounts?email=${encodeURIComponent(accountSearch)}${value ? `&mustChangePassword=${value}` : ''}`).then((data) => setAccounts(data.items)); }}><option value="">Todos</option><option value="true">Pendiente</option><option value="false">Completado</option></select></label><button className="filter-button">Filtrar</button></form>
          <p className="account-count">{accounts.length} cuentas encontradas</p><div className="account-table-wrap"><table className="account-table"><thead><tr><th>Correo</th><th>Persona</th><th>Rol</th><th>Último acceso</th><th>Estado</th><th>Acciones</th></tr></thead><tbody>{accounts.map((account) => <tr key={account.accountId}><td data-label="Correo">{account.email}</td><td data-label="Persona">{account.personId}</td><td data-label="Rol"><select aria-label={`Rol de ${account.email}`} value={account.role} onChange={(event) => void updateAccount(account, { role: event.target.value })}><option value="ADMINISTRADOR">Administrador</option><option value="DOCENTE">Docente</option><option value="ESTUDIANTE">Estudiante</option></select></td><td data-label="Último acceso">{account.lastAccessAt ? new Date(account.lastAccessAt).toLocaleString('es-CO') : 'Nunca'}</td><td data-label="Estado"><span className={`status-pill ${account.status === 'ACTIVO' ? 'active' : 'inactive'}`}>{account.status === 'ACTIVO' ? 'Activa' : 'Inactiva'}{account.mustChangePassword ? ' · Temporal' : ''}</span></td><td data-label="Acciones"><button className="link-action" onClick={() => void updateAccount(account, { status: account.status === 'ACTIVO' ? 'INACTIVO' : 'ACTIVO' })}>{account.status === 'ACTIVO' ? 'Inactivar' : 'Activar'}</button></td></tr>)}</tbody></table>{accounts.length === 0 && <p className="empty-state">No hay cuentas para mostrar. Ajusta los filtros o registra personas.</p>}</div>
          <div className="notice secondary"><strong>El usuario puede restablecer su contraseña por sí mismo.</strong><span>En el siguiente bloque se conecta el envío de instrucciones al correo institucional.</span></div>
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
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setMessage(null);

    const isLogin = view === 'login';
    const endpoint = isLogin ? '/sessions' : '/password-reset-requests';
    const body = isLogin ? { email: email.trim(), password } : { email: email.trim() };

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
              <p className="eyebrow">{view === 'login' ? 'BIENVENIDO DE NUEVO' : 'RECUPERAR ACCESO'}</p>
              <h2 id="form-title">{view === 'login' ? 'Inicia sesión' : 'Restablece tu contraseña'}</h2>
              <p className="form-copy">
                {view === 'login'
                  ? 'Ingresa tus datos institucionales para continuar.'
                  : 'Te enviaremos instrucciones al correo de tu cuenta.'}
              </p>
            </div>

            <form className="login-form" onSubmit={handleSubmit}>
              <label htmlFor="email">Correo institucional</label>
              <div className="input-wrap">
                <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3" /><path d="m4 7 8 6 8-6" /></svg>
                <input
                  id="email"
                  type="email"
                  name="email"
                  autoComplete="username"
                  placeholder="nombre@institucion.edu.co"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  maxLength={254}
                  required
                />
              </div>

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

              {message && (
                <p className={`form-message ${message.kind}`} role={message.kind === 'error' ? 'alert' : 'status'}>
                  <span aria-hidden="true">{message.kind === 'error' ? '!' : '✓'}</span>{message.text}
                </p>
              )}

              <button className="submit-button" type="submit" disabled={pending}>
                <span>{pending ? 'Procesando…' : view === 'login' ? 'Ingresar al sistema' : 'Enviar instrucciones'}</span>
                {!pending && <span className="button-arrow" aria-hidden="true">→</span>}
              </button>

              {view === 'reset' && (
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
