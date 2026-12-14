import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  MapPin,
  Package,
  Route as RouteIcon,
  ShieldCheck,
  Sparkles,
  Truck,
} from 'lucide-react';
import { getAccessToken } from '../lib/api';
import { getStoredUser, homePathForRole, type UserRole } from '../lib/auth';

const ROLE_CARDS: {
  id: UserRole;
  label: string;
  summary: string;
  points: string[];
  icon: typeof RouteIcon;
}[] = [
  {
    id: 'dispatcher',
    label: 'Dispatcher',
    summary: 'Manage daily orders, optimize multi-stop routes, and monitor active drivers live.',
    points: ['Order intake & CSV import', 'OR-Tools route optimization'],
    icon: RouteIcon,
  },
  {
    id: 'admin',
    label: 'Admin',
    summary: 'Configure depots, fleet vehicles, team roles, analytics, and alert channels.',
    points: ['Fleet & user administration', 'Email, SMS & push settings'],
    icon: ShieldCheck,
  },
  {
    id: 'driver',
    label: 'Driver',
    summary: 'Run shifts with consent-based GPS, offline stop sync, and doorstep proof.',
    points: ['Offline delivery queue', 'Photo & signature POD'],
    icon: Truck,
  },
];

export function LandingPage() {
  const navigate = useNavigate();
  const rootRef = useRef<HTMLDivElement>(null);
  const trackInputRef = useRef<HTMLInputElement>(null);
  const [token, setToken] = useState('');
  const [trackError, setTrackError] = useState('');
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  const signedInUser = getAccessToken() ? getStoredUser() : null;
  const workspacePath = homePathForRole(signedInUser?.role);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const targets = Array.from(root.querySelectorAll<HTMLElement>('[data-reveal]'));
    if (!('IntersectionObserver' in window)) {
      targets.forEach((el) => el.classList.add('is-visible'));
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.14, rootMargin: '0px 0px -30px 0px' },
    );
    targets.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  function onHeroMove(e: React.PointerEvent<HTMLDivElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - box.left) / box.width - 0.5;
    const ny = (e.clientY - box.top) / box.height - 0.5;
    setTilt({ x: ny * -4, y: nx * 5 });
  }

  function focusTracker() {
    document.getElementById('track')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => trackInputRef.current?.focus(), 350);
  }

  function submitTrack(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = token.trim();
    if (!cleaned) {
      setTrackError('Please enter an order reference or tracking token.');
      return;
    }
    setTrackError('');
    navigate(`/track/${encodeURIComponent(cleaned)}`);
  }

  return (
    <div className="cartoon-landing" ref={rootRef}>
      <header className="c-nav">
        <div className="c-nav-inner">
          <Link to="/" className="c-brand">
            <span className="brand-mark c-brand-mark">
              <RouteIcon size={17} />
            </span>
            <div>
              <strong>routely</strong>
              <span>DELIVERY OPERATIONS</span>
            </div>
          </Link>

          <nav className="c-nav-links" aria-label="Primary">
            <a href="#features">Features</a>
            <a href="#roles">Roles</a>
            <a href="#track">Track shipment</a>
          </nav>

          <div className="c-nav-actions">
            {signedInUser ? (
              <Link to={workspacePath} className="button primary">
                Open workspace <ArrowRight size={15} />
              </Link>
            ) : (
              <>
                <Link to="/login?role=driver" className="button secondary mini c-driver-btn">
                  Driver portal
                </Link>
                <Link to="/login" className="button primary">
                  Sign in <ArrowRight size={15} />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="c-main">
        <section className="c-hero">
          <div className="c-hero-copy" data-reveal="">
            <span className="c-eyebrow">
              <span className="live-dot" /> CONNECTED DELIVERY OPERATIONS
            </span>
            <h1>
              Smarter routes,
              <br />
              <span>happier deliveries.</span>
            </h1>
            <p className="c-lead">
              Plan multi-stop routes in seconds, keep dispatchers and drivers aligned in real time, and capture signed
              proof at every doorstep.
            </p>

            <div className="c-hero-actions">
              <Link to={signedInUser ? workspacePath : '/login'} className="button primary c-cta-btn">
                {signedInUser ? `Continue as ${signedInUser.role || 'user'}` : 'Sign in to workspace'}{' '}
                <ArrowRight size={16} />
              </Link>
              <button type="button" className="button secondary c-cta-btn" onClick={focusTracker}>
                <MapPin size={15} /> Track a package
              </button>
            </div>

            <div className="c-role-pills" aria-label="Quick role login">
              <span>Jump straight to:</span>
              {ROLE_CARDS.map((role) => {
                const Icon = role.icon;
                return (
                  <Link key={role.id} to={`/login?role=${role.id}`} className="c-pill">
                    <Icon size={13} /> {role.label}
                  </Link>
                );
              })}
            </div>
          </div>

          <div
            className="c-hero-visual"
            data-reveal=""
            onPointerMove={onHeroMove}
            onPointerLeave={() => setTilt({ x: 0, y: 0 })}
            style={{
              transform: `perspective(1100px) rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`,
            }}
          >
            <div className="c-art-frame hero-bob">
              <img
                src="/images/hero-cartoon.jpg"
                alt="Animated cartoon delivery van navigating glowing city routes"
              />
              <div className="c-art-vignette" />
              <svg className="c-route-spark" viewBox="0 0 360 120" fill="none" aria-hidden="true">
                <path
                  d="M 16 94 C 95 20, 175 112, 260 44 C 295 16, 328 24, 344 38"
                  stroke="url(#cSpark)"
                  strokeWidth="2.5"
                  strokeDasharray="7 8"
                  strokeLinecap="round"
                />
                <circle r="5" fill="#59d2a6">
                  <animateMotion
                    dur="4.5s"
                    repeatCount="indefinite"
                    path="M 16 94 C 95 20, 175 112, 260 44 C 295 16, 328 24, 344 38"
                  />
                </circle>
                <defs>
                  <linearGradient id="cSpark" x1="0" y1="0" x2="360" y2="0" gradientUnits="userSpaceOnUse">
                    <stop stopColor="#fb4b70" />
                    <stop offset="1" stopColor="#59d2a6" />
                  </linearGradient>
                </defs>
              </svg>
            </div>

            <div className="c-float-badge badge-top">
              <Package size={14} />
              <span>Route R-104 · 12 stops</span>
            </div>
            <div className="c-float-badge badge-bottom">
              <span className="live-dot" />
              <span>98.4% on-time delivery</span>
            </div>
          </div>
        </section>

        <section id="features" className="c-features">
          <div className="c-feature-row" data-reveal="">
            <div className="c-feature-copy">
              <span className="c-eyebrow">
                <Sparkles size={12} /> ROUTE INTELLIGENCE
              </span>
              <h2>Optimize every stop automatically</h2>
              <p>
                Import delivery orders via CSV or API, let background optimization balance vehicle capacity and time
                windows, and drag-and-drop stops before publishing to the road.
              </p>
              <ul className="c-check-list">
                <li>
                  <CheckCircle2 size={15} /> Capacity &amp; time-window aware routing
                </li>
                <li>
                  <CheckCircle2 size={15} /> Live fleet map with driver telemetry
                </li>
                <li>
                  <CheckCircle2 size={15} /> One-click route publish &amp; tracking links
                </li>
              </ul>
            </div>

            <div className="c-feature-visual">
              <div className="c-art-frame gentle-float">
                <img
                  src="/images/dispatch-cartoon.jpg"
                  alt="Cartoon dispatcher coordinating glowing delivery routes"
                  loading="lazy"
                />
                <div className="c-art-vignette" />
              </div>
              <div className="c-float-badge badge-corner">
                <RouteIcon size={14} />
                <span>OR-Tools synced</span>
              </div>
            </div>
          </div>

          <div className="c-feature-row reverse" data-reveal="">
            <div className="c-feature-visual">
              <div className="c-art-frame gentle-float-alt">
                <img
                  src="/images/driver-cartoon.jpg"
                  alt="Cartoon driver delivering parcel with proof confirmation"
                  loading="lazy"
                />
                <div className="c-art-vignette" />
              </div>
              <div className="c-float-badge badge-mint">
                <CheckCircle2 size={14} />
                <span>Signed POD captured</span>
              </div>
            </div>

            <div className="c-feature-copy">
              <span className="c-eyebrow">
                <Truck size={12} /> DRIVER EXPERIENCE
              </span>
              <h2>Built for drivers on the move</h2>
              <p>
                Drivers start shifts with explicit GPS consent, work smoothly even when signal drops, and capture
                customer signatures and delivery photos in seconds.
              </p>
              <ul className="c-check-list">
                <li>
                  <CheckCircle2 size={15} /> Shift-scoped, consent-based GPS tracking
                </li>
                <li>
                  <CheckCircle2 size={15} /> Offline queue auto-syncs when reconnected
                </li>
                <li>
                  <CheckCircle2 size={15} /> Instant recipient signature &amp; photo proof
                </li>
              </ul>
            </div>
          </div>
        </section>

        <section id="roles" className="c-roles">
          <div className="c-section-head" data-reveal="">
            <span className="c-eyebrow">ROLE-BASED ACCESS</span>
            <h2>Dedicated workspaces for every role</h2>
            <p>Pick your role to sign directly into the tools built for your day.</p>
          </div>

          <div className="c-role-grid">
            {ROLE_CARDS.map((role, index) => {
              const Icon = role.icon;
              return (
                <article
                  key={role.id}
                  className="panel c-role-card"
                  data-reveal=""
                  style={{ transitionDelay: `${index * 90}ms` }}
                >
                  <div className={`c-role-icon role-${role.id}`}>
                    <Icon size={20} />
                  </div>
                  <h3>{role.label}</h3>
                  <p>{role.summary}</p>
                  <ul className="c-role-points">
                    {role.points.map((pt) => (
                      <li key={pt}>
                        <CheckCircle2 size={13} /> {pt}
                      </li>
                    ))}
                  </ul>
                  <Link to={`/login?role=${role.id}`} className="button secondary c-role-btn">
                    Sign in as {role.label} <ArrowRight size={14} />
                  </Link>
                </article>
              );
            })}
          </div>
        </section>

        <section id="track" className="panel c-track-card" data-reveal="">
          <div>
            <span className="c-eyebrow">CUSTOMER TRACKING</span>
            <h3>Track a shipment in real time</h3>
            <p className="muted">Enter an order reference (e.g. DEMO-1003) or tracking token to view live progress.</p>
          </div>
          <form className="c-track-form" onSubmit={submitTrack}>
            <div className="c-track-input">
              <MapPin size={15} />
              <input
                ref={trackInputRef}
                type="text"
                value={token}
                onChange={(e) => {
                  setToken(e.target.value);
                  if (trackError) setTrackError('');
                }}
                placeholder="Order ref (e.g. DEMO-1003) or token…"
                aria-label="Order reference or tracking token"
              />
            </div>
            <button type="submit" className="button primary">
              Track package <ArrowRight size={15} />
            </button>
            {trackError && <small className="c-track-error">{trackError}</small>}
          </form>
        </section>
      </main>

      <footer className="c-footer">
        <div className="c-footer-inner">
          <span>Routely · Connected Delivery Operations</span>
          <div className="c-footer-links">
            <Link to="/login?role=dispatcher">Dispatcher</Link>
            <Link to="/login?role=admin">Admin</Link>
            <Link to="/login?role=driver">Driver</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
