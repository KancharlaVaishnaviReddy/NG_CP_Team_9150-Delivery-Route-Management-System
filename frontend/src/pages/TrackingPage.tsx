import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Clock3, MapPin, PackageCheck, Radio, Route as RouteIcon, Search, Truck } from 'lucide-react';
import { getAccessToken, websocketUrl, type Driver, type GeoPoint, type TrackingShipment } from '../lib/api';
import { useLiveDrivers, useRoutes, useTracking } from '../lib/queries';
import { MapView, type MapPin as MapPinData } from '../components/MapView';
import { ErrorNotice, Loading, QueryState, StatusBadge } from '../components/Ui';

interface WsPing {
  driver_id: string;
  route_id?: string | null;
  lat: number;
  lon: number;
  recorded_at: string;
}

function hasValidLocation(loc?: Partial<GeoPoint> | null): loc is GeoPoint {
  return typeof loc?.lat === 'number' && Number.isFinite(loc.lat) && typeof loc?.lng === 'number' && Number.isFinite(loc.lng);
}

export function TrackingMapPage() {
  const q = useLiveDrivers();
  const routesQ = useRoutes();
  const [wsConnected, setWsConnected] = useState(false);
  const [liveOverrides, setLiveOverrides] = useState<Record<string, { pos: GeoPoint; routeId?: string | null; at: string }>>({});
  const [selectedDriverId, setSelectedDriverId] = useState<string>('');

  useEffect(() => {
    const token = getAccessToken();
    if (!token) return;
    let active = true;
    let socket: WebSocket | null = null;
    let reconnectTimer: number | undefined;

    const connect = () => {
      if (!active) return;
      try {
        socket = new WebSocket(websocketUrl(`/api/v1/ws/tracking?token=${encodeURIComponent(token)}`));
        socket.onopen = () => {
          if (active) setWsConnected(true);
        };
        socket.onmessage = (event) => {
          try {
            const msg = JSON.parse(String(event.data)) as WsPing;
            if (typeof msg.lat === 'number' && typeof msg.lon === 'number' && msg.driver_id) {
              setLiveOverrides((prev) => ({
                ...prev,
                [msg.driver_id]: {
                  pos: { lat: msg.lat, lng: msg.lon },
                  routeId: msg.route_id,
                  at: msg.recorded_at || new Date().toISOString(),
                },
              }));
            }
          } catch {
            /* ignore malformed ping */
          }
        };
        socket.onclose = () => {
          if (!active) return;
          setWsConnected(false);
          reconnectTimer = window.setTimeout(connect, 3000);
        };
        socket.onerror = () => {
          socket?.close();
        };
      } catch {
        setWsConnected(false);
      }
    };

    connect();
    return () => {
      active = false;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      socket?.close();
    };
  }, []);

  const drivers = useMemo(() => {
    const base = q.data ?? [];
    return base.map((d) => {
      const override = liveOverrides[d.id];
      if (!override) return d;
      return {
        ...d,
        current_location: override.pos,
        route_id: override.routeId ?? d.route_id,
        last_ping_at: override.at,
      };
    });
  }, [liveOverrides, q.data]);

  const routes = routesQ.data ?? [];
  const activeRoute = useMemo(() => {
    const chosen = drivers.find((d) => d.id === selectedDriverId) ?? drivers[0];
    if (chosen?.route_id) {
      return routes.find((r) => r.id === chosen.route_id) ?? null;
    }
    return routes.find((r) => r.status === 'in_progress' || r.status === 'published') ?? routes[0] ?? null;
  }, [drivers, routes, selectedDriverId]);

  const { pins, routePath, mappedCount } = useMemo(() => {
    const nextPins: MapPinData[] = [];
    const nextPath: GeoPoint[] = [];

    const orderedStops = [...(activeRoute?.stops ?? [])].sort((a, b) => a.sequence - b.sequence);
    orderedStops.forEach((s, idx) => {
      const lat = s.order?.address?.lat ?? s.address?.lat;
      const lng = s.order?.address?.lng ?? s.address?.lng;
      if (typeof lat === 'number' && typeof lng === 'number') {
        const pos = { lat, lng };
        nextPins.push({
          id: `stop-${s.id}`,
          title: `${idx + 1}. ${s.order?.reference || 'Parcel stop'}`,
          detail: `${s.status.replaceAll('_', ' ')}${s.order?.address?.line1 ? ` · ${s.order.address.line1}` : ''}`,
          position: pos,
          kind: 'stop',
          sequence: idx + 1,
          color: s.status === 'delivered' ? '#59d2a6' : s.status === 'failed' ? '#ff647d' : '#bb58f4',
        });
        nextPath.push(pos);
      }
    });

    let liveCount = 0;
    drivers.forEach((d) => {
      if (hasValidLocation(d.current_location)) {
        liveCount += 1;
        nextPins.push({
          id: d.id,
          title: d.name,
          detail: activeRoute && d.route_id === activeRoute.id ? `${activeRoute.name} · Live GPS` : 'On shift · Live GPS',
          position: d.current_location,
          kind: 'driver',
        });
      }
    });

    return { pins: nextPins, routePath: nextPath, mappedCount: liveCount };
  }, [activeRoute, drivers]);

  return (
    <div className="page-stack">
      <div className="page-heading">
        <div>
          <div className="eyebrow">LIVE FLEET VIEW</div>
          <h2>Tracking map</h2>
          <p>Real-time parcel stops and driver GPS movement streamed over WebSocket.</p>
        </div>
        <span className="live-label">
          <span className="live-dot" />
          {wsConnected ? 'Live GPS stream connected' : 'Syncing every 5 seconds'}
        </span>
      </div>

      <div className="tracking-grid">
        <section className="panel tracking-map-panel">
          <div className="panel-head">
            <div>
              <div className="section-kicker">FLEET POSITIONS</div>
              <h3>{activeRoute ? `${activeRoute.name} · Live route` : 'Drivers in the field'}</h3>
            </div>
            <span className="count-tag">{mappedCount} live GPS</span>
          </div>
          {q.isLoading ? (
            <Loading />
          ) : q.isError ? (
            <ErrorNotice message={q.error.message} onRetry={() => void q.refetch()} />
          ) : (
            <MapView pins={pins} routePath={routePath} className="tracking-map" />
          )}
        </section>

        <section className="panel driver-list-panel">
          <div className="panel-head">
            <div>
              <div className="section-kicker">SHIFT STATUS</div>
              <h3>
                Drivers <span className="count-tag">{drivers.length}</span>
              </h3>
            </div>
          </div>
          {q.isLoading ? (
            <Loading />
          ) : q.isError ? (
            <ErrorNotice message={q.error.message} onRetry={() => void q.refetch()} />
          ) : drivers.length === 0 ? (
            <div className="mini-empty">
              <Truck size={20} />
              No active driver shifts right now. Start a shift in the Driver workspace.
            </div>
          ) : (
            drivers.map((d: Driver) => {
              const gpsOk = hasValidLocation(d.current_location);
              return (
                <button
                  type="button"
                  className={`driver-track-row driver-track-btn ${selectedDriverId === d.id ? 'selected' : ''}`}
                  key={d.id}
                  onClick={() => setSelectedDriverId(d.id)}
                >
                  <div className="avatar driver-avatar">{d.name.slice(0, 1).toUpperCase()}</div>
                  <div className="route-meta">
                    <strong>{d.name}</strong>
                    <small>
                      {gpsOk ? (
                        <span className="gps-ready">
                          <Radio size={11} /> Live GPS ({d.current_location!.lat.toFixed(4)}, {d.current_location!.lng.toFixed(4)})
                        </span>
                      ) : (
                        'On shift · waiting for GPS ping'
                      )}
                    </small>
                  </div>
                  <StatusBadge status={gpsOk ? 'active' : d.status} />
                </button>
              );
            })
          )}
        </section>
      </div>

      <div className="private-note">
        <PackageCheck size={16} /> Customer tracking links are separate and only reveal public shipment information.
      </div>
    </div>
  );
}

export function PublicTrackingPage() {
  const { token = '' } = useParams();
  const navigate = useNavigate();
  const [lookup, setLookup] = useState(token);
  const q = useTracking(token);

  useEffect(() => {
    setLookup(token);
  }, [token]);

  function submitLookup(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = lookup.trim();
    if (!cleaned) return;
    navigate(`/track/${encodeURIComponent(cleaned)}`);
  }

  return (
    <div className="public-tracking-page">
      <header className="public-header">
        <Link className="brand public-brand" to="/">
          <div className="brand-mark">
            <RouteIcon size={19} />
          </div>
          <strong>routely</strong>
        </Link>
        <span>SHIPMENT TRACKING</span>
      </header>
      <main className="public-content">
        <div className="public-top-bar">
          <Link to="/" className="back-link" style={{ marginBottom: 0 }}>
            <ArrowLeft size={14} /> Back to Routely
          </Link>
          <form className="public-lookup-form" onSubmit={submitLookup}>
            <div className="c-track-input">
              <Search size={14} />
              <input
                type="text"
                value={lookup}
                onChange={(e) => setLookup(e.target.value)}
                placeholder="Order ref (e.g. DEMO-1003) or token…"
                aria-label="Order reference or tracking token"
              />
            </div>
            <button type="submit" className="button primary mini">
              Track <ArrowRight size={13} />
            </button>
          </form>
        </div>
        {!token ? (
          <section className="panel empty-state">
            <div className="empty-icon">
              <MapPin size={19} />
            </div>
            <h3>Track a shipment</h3>
            <p>Enter an order reference such as DEMO-1003 or paste your tracking token above.</p>
          </section>
        ) : (
        <QueryState query={q}>
          {(shipment: TrackingShipment) => {
            const pins: MapPinData[] = [];
            const routePath: GeoPoint[] = [];

            if (hasValidLocation(shipment.driver?.location)) {
              pins.push({
                id: 'shipment-driver',
                position: shipment.driver!.location!,
                title: shipment.driver?.name ? `${shipment.driver.name} (Courier)` : 'Delivery vehicle',
                detail: 'Live GPS location',
                kind: 'driver',
              });
              routePath.push(shipment.driver!.location!);
            }

            const stops = shipment.route?.stops ?? [];
            stops.forEach((s) => {
              if (hasValidLocation(s.address)) {
                routePath.push({ lat: s.address!.lat!, lng: s.address!.lng! });
              }
            });

            if (hasValidLocation(shipment.destination)) {
              const destPos = { lat: shipment.destination!.lat!, lng: shipment.destination!.lng! };
              pins.push({
                id: 'shipment-destination',
                position: destPos,
                title: `Parcel ${shipment.reference}`,
                detail: 'Your delivery destination',
                kind: 'stop',
                color: '#59d2a6',
              });
              if (!stops.length) {
                routePath.push(destPos);
              }
            }

            return (
              <div className="public-grid">
                <section className="panel public-summary">
                  <div className="section-kicker">DELIVERY UPDATE</div>
                  <div className="public-reference">{shipment.reference}</div>
                  <div className="public-status-row">
                    <StatusBadge status={shipment.status} />
                    {shipment.estimated_delivery && (
                      <span className="eta">
                        <Clock3 size={14} /> Est.{' '}
                        {new Date(shipment.estimated_delivery).toLocaleString(undefined, {
                          weekday: 'short',
                          hour: 'numeric',
                          minute: '2-digit',
                        })}
                      </span>
                    )}
                  </div>
                  <div className="public-destination">
                    <MapPin size={16} />
                    <div>
                      <small>DELIVERING TO</small>
                      <strong>
                        {shipment.destination?.city ||
                          shipment.destination?.region ||
                          (hasValidLocation(shipment.destination)
                            ? `${shipment.destination!.lat!.toFixed(4)}, ${shipment.destination!.lng!.toFixed(4)}`
                            : 'Destination on file')}
                      </strong>
                    </div>
                  </div>
                  <div className="timeline">
                    <h3>Shipment progress</h3>
                    {shipment.timeline.length ? (
                      shipment.timeline.map((event, i) => (
                        <div
                          className={`timeline-row ${i === 0 ? 'timeline-current' : ''}`}
                          key={`${event.status}-${event.occurred_at}`}
                        >
                          <div className="timeline-marker" />
                          <div>
                            <strong>{event.status.replaceAll('_', ' ')}</strong>
                            {event.note && <p>{event.note}</p>}
                            <small>{new Date(event.occurred_at).toLocaleString()}</small>
                          </div>
                        </div>
                      ))
                    ) : (
                      <p className="muted">Tracking events will appear here when available.</p>
                    )}
                  </div>
                  <p className="public-privacy">
                    This secure tracking page shows shipment progress only. Contact details and dispatch information
                    are not displayed.
                  </p>
                </section>

                <section className="panel public-map-panel">
                  <div className="panel-head">
                    <div>
                      <div className="section-kicker">DELIVERY PROGRESS</div>
                      <h3>Shipment map</h3>
                    </div>
                    {shipment.driver?.location ? (
                      <span className="driver-on-route">
                        <span className="live-dot" />
                        {shipment.driver.name ? `${shipment.driver.name} · Live GPS` : 'Driver live'}
                      </span>
                    ) : (
                      <span className="muted" style={{ fontSize: 10 }}>
                        Waiting for driver GPS
                      </span>
                    )}
                  </div>
                  <MapView className="public-map" pins={pins} routePath={routePath} />
                  {shipment.route?.stops && (
                    <div className="public-stop-count">
                      <RouteIcon size={15} />
                      {shipment.route.stops.length} delivery stops on route
                    </div>
                  )}
                </section>
              </div>
            );
          }}
        </QueryState>
        )}
      </main>
      <footer className="public-footer">Routely · Delivery, made visible</footer>
    </div>
  );
}
