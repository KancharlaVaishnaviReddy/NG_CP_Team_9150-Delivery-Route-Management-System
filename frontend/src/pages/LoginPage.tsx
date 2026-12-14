import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Eye, EyeOff, Package, Route, ShieldCheck, Truck } from 'lucide-react';
import { api, normalizeUser, setAccessToken, type AuthSession } from '../lib/api';
import { homePathForRole, parseRoleParam, ROLE_META, ROLE_ORDER, type UserRole } from '../lib/auth';
import { ErrorNotice } from '../components/Ui';

const ROLE_ICONS: Record<UserRole, typeof Route> = {
  dispatcher: Route,
  admin: ShieldCheck,
  driver: Truck,
};

export function LoginPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [role, setRole] = useState<UserRole>(() => parseRoleParam(searchParams.get('role')));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    const paramRole = searchParams.get('role');
    if (paramRole === 'admin' || paramRole === 'dispatcher' || paramRole === 'driver') {
      setRole(paramRole);
    }
  }, [searchParams]);

  const roleMeta = ROLE_META[role];
  const ActiveRoleIcon = ROLE_ICONS[role];

  function selectRole(nextRole: UserRole) {
    setRole(nextRole);
    setError('');
    setSearchParams({ role: nextRole }, { replace: true });
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const session = await api<AuthSession>(
        '/auth/login',
        { method: 'POST', body: JSON.stringify({ email, password, role }) },
        false,
      );
      if (!session.access_token) {
        throw new Error('The sign-in response did not include an access token.');
      }
      const user = normalizeUser(session.user as unknown as Record<string, unknown>);
      setAccessToken(session.access_token);
      sessionStorage.setItem('routely.user', JSON.stringify(user));
      navigate(homePathForRole(user.role), { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-page">
      <div className="login-art">
        <div className="login-grid" />
        <Link to="/" className="login-brand">
          <div className="brand-mark">
            <Route size={20} />
          </div>
          <span>routely</span>
        </Link>
        <div className="login-presentation">
          <div className="eyebrow">
            <span className="live-dot" />
            DELIVERY OPERATIONS
          </div>
          <h1>
            Every delivery,
            <br />
            <span>in sync.</span>
          </h1>
          <p>
            One clear view from dispatch to doorstep. Plan confidently, move efficiently, and keep every customer in
            the loop.
          </p>
          <div className="login-feature">
            <div>
              <Package size={17} />
            </div>
            <span>
              Real-time operations
              <br />
              <small>Orders, routes, and fleet together</small>
            </span>
          </div>
          <div className="login-feature">
            <div>
              <ShieldCheck size={17} />
            </div>
            <span>
              Role-based access
              <br />
              <small>Dedicated workspaces for Dispatcher, Admin, and Driver</small>
            </span>
          </div>
        </div>
        <div className="login-art-foot">
          ROUTELY OPERATIONS PLATFORM <span>·</span> CONNECTED DELIVERY
        </div>
      </div>

      <div className="login-form-side">
        <form className="login-form" onSubmit={submit}>
          <Link to="/" className="back-link login-back-link">
            <ArrowLeft size={14} /> Back to home
          </Link>

          <div className="mobile-login-logo">
            <div className="brand-mark">
              <Route size={20} />
            </div>
            <strong>routely</strong>
          </div>

          <span className="eyebrow">ROLE-BASED SIGN IN</span>
          <h2>Sign in as {roleMeta.label}</h2>
          <p className="muted">Choose your operational role and enter the credentials provided by your administrator.</p>

          <div className="role-selector" role="tablist" aria-label="Select sign-in role">
            {ROLE_ORDER.map((roleKey) => {
              const item = ROLE_META[roleKey];
              const Icon = ROLE_ICONS[roleKey];
              const active = role === roleKey;
              return (
                <button
                  key={roleKey}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={`role-tab ${active ? 'active' : ''}`}
                  onClick={() => selectRole(roleKey)}
                >
                  <Icon size={15} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          <div className="role-summary-box">
            <div className="role-summary-icon">
              <ActiveRoleIcon size={15} />
            </div>
            <div>
              <strong>{roleMeta.workspaceName}</strong>
              <small>{roleMeta.tagline}</small>
            </div>
          </div>

          {error && <ErrorNotice message={error} />}

          <label className="field">
            <span>{roleMeta.label} email address</span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="username"
              placeholder={roleMeta.placeholder}
              required
            />
          </label>

          <label className="field">
            <span>Password</span>
            <div className="password-field">
              <input
                type={show ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                placeholder="Enter your password"
                required
              />
              <button
                type="button"
                className="icon-btn"
                onClick={() => setShow(!show)}
                aria-label={show ? 'Hide password' : 'Show password'}
              >
                {show ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
          </label>

          <button className="button primary login-submit" disabled={busy}>
            {busy ? `Signing in as ${roleMeta.label}…` : `Sign in as ${roleMeta.label}`}
            {!busy && <ArrowRight size={17} />}
          </button>

          <div className="secure-note">
            <ShieldCheck size={15} /> Role-verified access to {roleMeta.workspaceName.toLowerCase()}
          </div>
        </form>
      </div>
    </div>
  );
}
