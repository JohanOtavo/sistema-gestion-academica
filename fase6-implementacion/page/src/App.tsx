import { useState } from 'react';
import type { FormEvent } from 'react';

type View = 'login' | 'reset';
type Message = { kind: 'error' | 'success'; text: string } | null;

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? '/api/v1';

export default function App() {
  const [view, setView] = useState<View>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<Message>(null);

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
          setMessage({
            kind: 'success',
            text: 'Acceso confirmado. El panel de tu rol se habilitará en la siguiente etapa.',
          });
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
          <span className="brand-mark">S</span>
          <span className="brand-name">SGA <span>Gestión académica</span></span>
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
