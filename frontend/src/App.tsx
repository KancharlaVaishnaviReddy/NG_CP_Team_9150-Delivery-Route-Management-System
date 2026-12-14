import { lazy, Suspense, useEffect, useState } from 'react';
import { Link, Navigate, NavLink, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Bell,
  Building2,
  ChevronRight,
  Command,
  LayoutDashboard,
  LogOut,
  Map,
  MapPinned,
  Menu,
  Package,
  Route as RouteIcon,
  Truck,
  UserRound,
  X,
} from 'lucide-react';
import { api, getAccessToken, normalizeUser, restoreSession, setAccessToken, type AuthSession } from './lib/api';
import { getStoredUser, homePathForRole, ROLE_META, type UserRole } from './lib/auth';
import { ErrorNotice, Loading } from './components/Ui';

const LandingPage = lazy(() => import('./pages/LandingPage').then((m) => ({ default: m.LandingPage })));
const LoginPage = lazy(() => import('./pages/LoginPage').then((m) => ({ default: m.LoginPage })));
const OverviewPage = lazy(() => import('./pages/OverviewPage').then((m) => ({ default: m.OverviewPage })));
const OrdersPage = lazy(() => import('./pages/OrdersPage').then((m) => ({ default: m.OrdersPage })));
const PlannerPage = lazy(() => import('./pages/PlannerPage').then((m) => ({ default: m.PlannerPage })));
const DriversPage = lazy(() => import('./pages/ResourcesPage').then((m) => ({ default: m.DriversPage })));
const VehiclesPage = lazy(() => import('./pages/ResourcesPage').then((m) => ({ default: m.VehiclesPage })));
const DepotsPage = lazy(() => import('./pages/ResourcesPage').then((m) => ({ default: m.DepotsPage })));
const TrackingMapPage = lazy(() => import('./pages/TrackingPage').then((m) => ({ default: m.TrackingMapPage })));
const PublicTrackingPage = lazy(() => import('./pages/TrackingPage').then((m) => ({ default: m.PublicTrackingPage })));
const AnalyticsPage = lazy(() => import('./pages/ReleaseTwoPage').then((m) => ({ default: m.AnalyticsPage })));
const NotificationsPage = lazy(() => import('./pages/ReleaseTwoPage').then((m) => ({ default: m.NotificationsPage })));
const DriverPage = lazy(() => import('./pages/DriverPage').then((m) => ({ default: m.DriverPage })));

interface NavItem {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  roles: UserRole[];
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

const nav: NavGroup[] = [
  {
    label: 'Workspace',
    items: [
      { to: '/dashboard', label: 'Overview', icon: LayoutDashboard, roles: ['admin', 'dispatcher'] },
      { to: '/orders', label: 'Orders', icon: Package, roles: ['admin', 'dispatcher'] },
      { to: '/planner', label: 'Route planner', icon: RouteIcon, roles: ['admin', 'dispatcher'] },
      { to: '/tracking', label: 'Live tracking', icon: MapPinned, roles: ['admin', 'dispatcher'] },
    ],
  },
  {
    label: 'Fleet',
    items: [
      { to: '/drivers', label: 'Drivers', icon: UserRound, roles: ['admin', 'dispatcher'] },
      { to: '/vehicles', label: 'Vehicles', icon: Truck, roles: ['admin', 'dispatcher'] },
      { to: '/depots', label: 'Depots', icon: Building2, roles: ['admin', 'dispatcher'] },
    ],
  },
  {
    label: 'Insights',
    items: [
      { to: '/analytics', label: 'Analytics', icon: BarChart3, roles: ['admin', 'dispatcher'] },
      { to: '/notifications', label: 'Notifications', icon: Bell, roles: ['admin'] },
    ],
  },
  {
    label: 'Driver app',
    items: [{ to: '/driver', label: 'Driver dashboard', icon: Activity, roles: ['driver'] }],
  },
];

function Shell() {
  const navigate = useNavigate();
  const location = useLocation();
  const [user, setUser] = useState<AuthSession['user'] | null>(getStoredUser);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setUser(getStoredUser());
  }, [location.pathname]);

  useEffect(() => {
    const fn = () => {
      setAccessToken(null);
      sessionStorage.removeItem('routely.user');
      setUser(null);
      navigate('/login');
    };
    window.addEventListener('routely:unauthorized', fn);
    return () => window.removeEventListener('routely:unauthorized', fn);
  }, [navigate]);

  const activeRole = (user?.role === 'admin' || user?.role === 'dispatcher' || user?.role === 'driver'
    ? user.role
    : 'dispatcher') as UserRole;

  const visibleNav = nav
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => item.roles.includes(activeRole)),
    }))
    .filter((group) => group.items.length > 0);

  const title =
    nav.flatMap((g) => g.items).find((i) => i.to === location.pathname)?.label ??
    (location.pathname === '/driver' ? 'Driver workspace' : 'Operations');

  async function logout() {
    try {
      await api('/auth/logout', { method: 'POST' }, false);
    } catch {
      /* ignore logout network errors and clear local session */
    }
    setAccessToken(null);
    try {
      sessionStorage.removeItem('routely.user');
    } catch {
      /* storage may be disabled */
    }
    setUser(null);
    navigate('/login', { replace: true });
  }

  const workspaceLabel = ROLE_META[activeRole].workspaceName;

  return (
    <div className="app-shell">
      <aside className={`sidebar ${open ? 'sidebar-open' : ''}`}>
        <div className="brand">
          <Link to="/" className="brand-home-link" onClick={() => setOpen(false)}>
            <div className="brand-mark">
              <Command size={20} />
            </div>
            <div>
              <strong>routely</strong>
              <span>DELIVERY OPERATIONS</span>
            </div>
          </Link>
          <button
            className="icon-btn mobile-close"
            aria-label="Close navigation"
            onClick={() => setOpen(false)}
          >
            <X size={18} />
          </button>
        </div>

        <div className="workspace-switch">
          <div className="workspace-dot">R</div>
          <div>
            <strong>{workspaceLabel}</strong>
            <small>{ROLE_META[activeRole].label} portal</small>
          </div>
          <ChevronRight size={15} />
        </div>

        <nav className="nav-groups" aria-label="Main navigation">
          {visibleNav.map((group) => (
            <div className="nav-group" key={group.label}>
              <div className="nav-caption">{group.label}</div>
              {group.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => setOpen(false)}
                  className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                >
                  <item.icon size={17} />
                  <span>{item.label}</span>
                  {item.to === '/orders' && <span className="nav-ping" />}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="service-state">
            <span className="live-dot" />
            Connected to operations API
          </div>
          <div className="user-card">
            <div className="avatar">{user?.name?.slice(0, 1)?.toUpperCase() ?? 'R'}</div>
            <div className="user-info">
              <strong>{user?.name ?? ROLE_META[activeRole].label}</strong>
              <small>{user?.role ?? user?.email ?? 'Operations team'}</small>
            </div>
            <button
              className="icon-btn"
              onClick={() => void logout()}
              aria-label="Sign out"
              title="Sign out"
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>

      {open && (
        <button
          className="sidebar-scrim"
          aria-label="Close navigation"
          onClick={() => setOpen(false)}
        />
      )}

      <main className="main-shell">
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="icon-btn mobile-menu"
              aria-label="Open navigation"
              onClick={() => setOpen(true)}
            >
              <Menu size={20} />
            </button>
            <div>
              <div className="breadcrumbs">
                Routely <ChevronRight size={12} /> <span>{title}</span>
              </div>
              <h1>{title}</h1>
            </div>
          </div>

          <div className="topbar-actions">
            <div className="api-indicator">
              <span className="live-dot" />
              Live
            </div>
            <span className="date-chip">
              {ROLE_META[activeRole].label} ·{' '}
              {new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' }).format(
                new Date(),
              )}
            </span>
            {activeRole === 'admin' && (
              <button
                className="icon-btn notification-button"
                aria-label="Notification settings"
                onClick={() => navigate('/notifications')}
              >
                <Bell size={18} />
                <i />
              </button>
            )}
            <div className="top-avatar">{user?.name?.slice(0, 1)?.toUpperCase() ?? 'R'}</div>
          </div>
        </header>

        {error && <ErrorNotice message={error} onDismiss={() => setError('')} />}
        <div className="page-content">
          <Outlet context={{ setError }} />
        </div>
      </main>
    </div>
  );
}

function RequireAuth({ ready }: { ready: boolean }) {
  if (!ready) return <Loading label="Restoring secure session" />;
  return getAccessToken() ? <Outlet /> : <Navigate to="/login" replace />;
}

function RequireRole({ allowed }: { allowed: UserRole[] }) {
  const user = getStoredUser();
  const role = user?.role as UserRole | undefined;
  if (!role || !allowed.includes(role)) {
    return <Navigate to={homePathForRole(role)} replace />;
  }
  return <Outlet />;
}

function NotFound() {
  const user = getStoredUser();
  return (
    <div className="empty-state">
      <Map size={24} />
      <h2>Page not found</h2>
      <p>The page you requested isn’t available.</p>
      <NavLink to={homePathForRole(user?.role)} className="button primary">
        Back to workspace
      </NavLink>
    </div>
  );
}

export default function App() {
  const [sessionReady, setSessionReady] = useState(!!getAccessToken());

  useEffect(() => {
    if (getAccessToken()) return;
    let active = true;
    void restoreSession().then((ok) => {
      if (!active) return;
      if (ok) {
        try {
          const raw = JSON.parse(sessionStorage.getItem('routely.user') || '{}') as Record<string, unknown>;
          sessionStorage.setItem('routely.user', JSON.stringify(normalizeUser(raw)));
        } catch {
          /* ignore storage errors */
        }
      }
      setSessionReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <Suspense fallback={<Loading label="Opening workspace" />}>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/track" element={<PublicTrackingPage />} />
        <Route path="/track/:token" element={<PublicTrackingPage />} />
        <Route element={<RequireAuth ready={sessionReady} />}>
          <Route element={<Shell />}>
            <Route element={<RequireRole allowed={['admin', 'dispatcher']} />}>
              <Route path="dashboard" element={<OverviewPage />} />
              <Route path="overview" element={<Navigate to="/dashboard" replace />} />
              <Route path="orders" element={<OrdersPage />} />
              <Route path="planner" element={<PlannerPage />} />
              <Route path="drivers" element={<DriversPage />} />
              <Route path="vehicles" element={<VehiclesPage />} />
              <Route path="depots" element={<DepotsPage />} />
              <Route path="tracking" element={<TrackingMapPage />} />
              <Route path="analytics" element={<AnalyticsPage />} />
            </Route>
            <Route element={<RequireRole allowed={['admin']} />}>
              <Route path="notifications" element={<NotificationsPage />} />
            </Route>
            <Route element={<RequireRole allowed={['driver']} />}>
              <Route path="driver" element={<DriverPage />} />
            </Route>
            <Route path="*" element={<NotFound />} />
          </Route>
        </Route>
      </Routes>
    </Suspense>
  );
}
