import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Check, Clock3, ExternalLink, MapPin, Navigation, Play, Plus, RefreshCw, Route as RouteIcon, Send, Truck } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api, jsonBody, type GeoPoint, type Order, type Route, type Stop } from '../lib/api';
import { useDepots, useDrivers, useLiveDrivers, useOrders, useOptimizeRoute, usePublishRoute, useReorderStops, useRoutes, useVehicles } from '../lib/queries';
import { ErrorNotice, Loading, QueryState, StatusBadge, Toast } from '../components/Ui';
import { MapView, type MapPin as MapPinData } from '../components/MapView';

interface OptimizeJob {
  status: string;
  progress?: number;
  message?: string;
  route_id?: string;
  routes?: Route[];
  result?: { routes?: { route_id?: string }[]; unassigned?: { order_id: string; reference?: string; reason: string }[]; skipped?: unknown[] };
  error?: string;
}

interface TrackingLinkItem {
  stop_id: string;
  token: string;
  expires_at?: string;
}

export function PlannerPage() {
  const ordersQ = useOrders();
  const routesQ = useRoutes();
  const driversQ = useDrivers();
  const vehiclesQ = useVehicles();
  const depotsQ = useDepots();
  const liveDriversQ = useLiveDrivers();
  const optimize = useOptimizeRoute();
  const publish = usePublishRoute();
  const reorder = useReorderStops();

  const [selected, setSelected] = useState<string[]>([]);
  const [selectedRoute, setSelectedRoute] = useState('');
  const [jobId, setJobId] = useState('');
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [filter, setFilter] = useState('');
  const [moving, setMoving] = useState('');
  const [animateVehicle, setAnimateVehicle] = useState(true);
  const [trackingLinks, setTrackingLinks] = useState<TrackingLinkItem[]>([]);
  const completedJobRef = useRef('');
  const failedJobRef = useRef('');

  const orders = ordersQ.data ?? [];
  const routes = routesQ.data ?? [];
  const current = routes.find((r) => r.id === selectedRoute) || routes[0];

  useEffect(() => {
    if (!selectedRoute && routes[0]) setSelectedRoute(routes[0].id);
  }, [routes, selectedRoute]);

  const jobQ = useQuery({
    queryKey: ['job', jobId],
    queryFn: () => api<OptimizeJob>(`/jobs/${encodeURIComponent(jobId)}`),
    enabled: !!jobId,
    refetchInterval: (q) => (['completed', 'failed', 'cancelled'].includes(String(q.state.data?.status)) ? false : 1500),
  });

  useEffect(() => {
    if (!jobQ.data) return;
    if (jobQ.data.status === 'completed' && completedJobRef.current !== jobId) {
      completedJobRef.current = jobId;
      setToast('Route optimization completed');
      setSelected([]);
      const firstRouteId = jobQ.data.result?.routes?.[0]?.route_id;
      if (firstRouteId) setSelectedRoute(firstRouteId);
      void routesQ.refetch();
      void ordersQ.refetch();
    }
    if (jobQ.data.status === 'failed' && failedJobRef.current !== jobId) {
      failedJobRef.current = jobId;
      setError(jobQ.data.error || 'Route optimization failed.');
    }
  }, [jobId, jobQ.data, ordersQ, routesQ]);

  const queued = useMemo(() => {
    const routedOrderIds = new Set(routes.flatMap((r) => (r.stops ?? []).map((s) => s.order_id)));
    return orders.filter((o) => o.status === 'pending' && !o.route_id && !routedOrderIds.has(o.id));
  }, [orders, routes]);
  const activeDepot = useMemo(
    () => depotsQ.data?.find((d) => d.active && typeof d.lat === 'number' && typeof d.lon === 'number'),
    [depotsQ.data],
  );

  const { pins, routePath } = useMemo(() => {
    const selectedOrders =
      current?.stops?.map((s) => s.order ?? orders.find((o) => o.id === s.order_id)).filter((o): o is Order => !!o) ?? [];
    const candidates = selected.length ? orders.filter((o) => selected.includes(o.id)) : selectedOrders;
    const mappableStops = candidates.filter((o) => o.address?.lat != null && o.address?.lng != null);

    const nextPins: MapPinData[] = [];
    const nextPath: GeoPoint[] = [];

    if (activeDepot && typeof activeDepot.lat === 'number' && typeof activeDepot.lon === 'number') {
      const depotPos = { lat: activeDepot.lat, lng: activeDepot.lon };
      nextPins.push({
        id: `depot-${activeDepot.id}`,
        title: activeDepot.name,
        detail: activeDepot.address?.line1 || 'Dispatch depot',
        position: depotPos,
        kind: 'depot',
      });
      if (mappableStops.length > 0) {
        nextPath.push(depotPos);
      }
    }

    mappableStops.forEach((o, i) => {
      const pos = { lat: o.address!.lat!, lng: o.address!.lng! };
      nextPins.push({
        id: o.id,
        title: `${i + 1}. ${o.reference}`,
        detail: [o.address?.line1, o.address?.city].filter(Boolean).join(', '),
        position: pos,
        kind: 'stop',
        sequence: i + 1,
      });
      nextPath.push(pos);
    });

    const liveDrivers = liveDriversQ.data ?? [];
    const matchedDriver = current?.driver_id
      ? liveDrivers.find((d) => d.id === current.driver_id)
      : liveDrivers.find((d) => typeof d.current_location?.lat === 'number' && typeof d.current_location?.lng === 'number');

    if (
      matchedDriver &&
      typeof matchedDriver.current_location?.lat === 'number' &&
      typeof matchedDriver.current_location?.lng === 'number'
    ) {
      nextPins.push({
        id: `live-driver-${matchedDriver.id}`,
        title: matchedDriver.name,
        detail: current ? `Assigned to ${current.name}` : 'Live on shift',
        position: matchedDriver.current_location,
        kind: 'driver',
      });
    }

    return { pins: nextPins, routePath: nextPath };
  }, [activeDepot, current, liveDriversQ.data, orders, selected]);

  async function runOptimize() {
    setError('');
    const eligibleDrivers = (driversQ.data ?? []).filter((d) => d.active).map((d) => d.id);
    if (!eligibleDrivers.length) {
      setError('Add an active driver before optimizing routes.');
      return;
    }
    const eligibleVehicles = (vehiclesQ.data ?? []).filter((v) => v.active).map((v) => v.id);
    if (!eligibleVehicles.length) {
      setError('Add an active vehicle before optimizing routes.');
      return;
    }
    const queuedIds = new Set(queued.map((o) => o.id));
    const orderIds = (selected.length ? selected.filter((id) => queuedIds.has(id)) : queued.map((o) => o.id));
    if (!orderIds.length) {
      setError('Select at least one pending order to optimize.');
      return;
    }
    try {
      const res = await optimize.mutateAsync({
        service_date: new Date().toISOString(),
        order_ids: orderIds,
        driver_ids: eligibleDrivers,
        vehicle_ids: eligibleVehicles,
        depot_id: depotsQ.data?.find((d) => d.active)?.id,
      });
      setJobId(res.job_id);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to start optimization');
    }
  }

  async function publishRoute() {
    if (!current) return;
    setError('');
    try {
      const res = (await publish.mutateAsync(current.id)) as { tracking_links?: TrackingLinkItem[] };
      setTrackingLinks(Array.isArray(res?.tracking_links) ? res.tracking_links : []);
      setToast(`${current.name} published`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to publish route');
    }
  }

  async function nudge(stops: Stop[], idx: number, by: number) {
    const to = idx + by;
    if (to < 0 || to >= stops.length || !current) return;
    const ids = stops.map((s) => s.id);
    [ids[idx], ids[to]] = [ids[to], ids[idx]];
    try {
      await reorder.mutateAsync({ routeId: current.id, stop_ids: ids });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to reorder stops');
    }
  }

  async function moveStop(stopId: string, targetId: string) {
    if (!current || !targetId) return;
    try {
      await api(`/routes/${encodeURIComponent(current.id)}/stops/${encodeURIComponent(stopId)}/move`, {
        method: 'POST',
        body: jsonBody({ target_route_id: targetId }),
      });
      setMoving('');
      await routesQ.refetch();
      setToast('Stop moved to route');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to move stop');
    }
  }

  const job = jobQ.data;
  const running = !!jobId && !!job && !['completed', 'failed', 'cancelled'].includes(job.status);
  const stopCount = pins.filter((p) => p.kind === 'stop').length;
  const vehicleLabel = current?.driver_name || current?.name || 'Delivery vehicle';

  return (
    <div className="page-stack">
      <div className="page-heading">
        <div>
          <div className="eyebrow">DISPATCH CONTROL</div>
          <h2>Route planner</h2>
          <p>Build efficient routes from today’s ready orders.</p>
        </div>
        <div className="heading-actions">
          <button
            className="button secondary"
            onClick={() => {
              setSelected([]);
              void ordersQ.refetch();
              void routesQ.refetch();
            }}
          >
            <RefreshCw size={15} /> Refresh
          </button>
          <button className="button primary" onClick={() => void runOptimize()} disabled={optimize.isPending || running}>
            <Play size={15} />
            {optimize.isPending ? 'Starting…' : running ? 'Optimizing…' : 'Optimize routes'}
          </button>
        </div>
      </div>

      {(error || optimize.isError || publish.isError || reorder.isError || jobQ.isError) && (
        <ErrorNotice
          message={
            error ||
            optimize.error?.message ||
            publish.error?.message ||
            reorder.error?.message ||
            jobQ.error?.message ||
            'Unable to update routes'
          }
          onDismiss={() => setError('')}
        />
      )}

      <div className="planner-layout">
        <section className="planner-main">
          <div className="panel map-panel">
            <div className="panel-head">
              <div>
                <div className="section-kicker">ROUTE GEOGRAPHY</div>
                <h3>Stops &amp; coverage</h3>
              </div>
              <div className="map-header-tools">
                <button
                  type="button"
                  className={`button mini ${animateVehicle ? 'primary' : 'secondary'}`}
                  onClick={() => setAnimateVehicle((v) => !v)}
                >
                  <Navigation size={12} /> {animateVehicle ? 'Vehicle moving' : 'Vehicle paused'}
                </button>
                <div className="map-key">
                  <i /> Stops
                </div>
              </div>
            </div>
            <MapView
              pins={pins}
              routePath={routePath}
              animateVehicle={animateVehicle}
              vehicleLabel={vehicleLabel}
              className="planner-map"
            />
            <div className="map-foot">
              <span>
                <MapPin size={14} /> {stopCount} mappable stops
              </span>
              <span>© OpenStreetMap contributors</span>
            </div>
          </div>

          <section className="panel unassigned-panel">
            <div className="panel-head">
              <div>
                <div className="section-kicker">ORDER POOL</div>
                <h3>
                  Ready to assign <span className="count-tag">{queued.length}</span>
                </h3>
              </div>
              <label className="search-mini">
                <input
                  placeholder="Find an order"
                  aria-label="Filter available orders"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                />
              </label>
            </div>
            <p className="subtle-copy">Select orders, then optimize to form balanced routes.</p>
            {ordersQ.isLoading ? (
              <Loading label="Loading order pool" />
            ) : ordersQ.isError ? (
              <ErrorNotice message={ordersQ.error.message} onRetry={() => void ordersQ.refetch()} />
            ) : queued.filter((o) =>
                `${o.reference} ${o.customer_name} ${o.address?.city || ''}`.toLowerCase().includes(filter.toLowerCase()),
              ).length === 0 ? (
              <div className="mini-empty">
                <Check size={18} /> No unassigned orders are currently available.
              </div>
            ) : (
              <div className="order-select-list">
                {queued
                  .filter((o) =>
                    `${o.reference} ${o.customer_name} ${o.address?.city || ''}`.toLowerCase().includes(filter.toLowerCase()),
                  )
                  .map((o) => (
                    <label className="order-select-item" key={o.id}>
                      <input
                        type="checkbox"
                        checked={selected.includes(o.id)}
                        onChange={(e) =>
                          setSelected(e.target.checked ? [...selected, o.id] : selected.filter((id) => id !== o.id))
                        }
                      />
                      <span className="order-select-info">
                        <b>{o.reference}</b>
                        <small>
                          {o.customer_name} · {o.address?.city || o.address?.line1 || 'Address not available'}
                        </small>
                      </span>
                      <span className="priority">{o.priority || 'standard'}</span>
                    </label>
                  ))}
              </div>
            )}
          </section>
        </section>

        <aside className="planner-side">
          <section className="panel job-panel">
            <div className="panel-head">
              <div>
                <div className="section-kicker">ROUTE BUILDER</div>
                <h3>Optimization</h3>
              </div>
              <span className="optimization-icon">
                <RouteIcon size={16} />
              </span>
            </div>
            <p className="subtle-copy">
              Selected orders: <strong>{selected.length || queued.length}</strong> · Fleet capacity and delivery windows
              are considered by the optimizer.
            </p>
            {running && (
              <div className="job-progress">
                <div className="progress-caption">
                  <span>
                    <span className="live-dot" />
                    {job.message || 'Finding efficient route sequence'}
                  </span>
                  <b>{job.progress ?? 0}%</b>
                </div>
                <div className="progress-track">
                  <i style={{ width: `${Math.max(5, job.progress ?? 10)}%` }} />
                </div>
              </div>
            )}
            {jobQ.isLoading && <Loading label="Checking optimization job" />}
            {job && ['completed', 'succeeded', 'success'].includes(job.status) && (
              <div className="success-inline">
                <Check size={15} /> Optimization ready
              </div>
            )}
            {job?.result?.unassigned?.length ? (
              <div className="unassigned-reasons">
                <strong>Could not assign</strong>
                {job.result.unassigned.map((u) => (
                  <div key={u.order_id}>
                    <span>{u.reference || u.order_id}</span>
                    <small>{u.reason}</small>
                  </div>
                ))}
              </div>
            ) : null}
          </section>

          <section className="panel stops-panel">
            <div className="panel-head">
              <div>
                <div className="section-kicker">TODAY’S ROUTES</div>
                <h3>Route &amp; stops</h3>
              </div>
              <span className="count-tag">{routes.length}</span>
            </div>
            <QueryState query={routesQ} empty={routes.length === 0} emptyText="Optimize orders to create a route plan.">
              {(items: Route[]) => (
                <>
                  <label className="route-select-label">
                    Active plan
                    <select value={current?.id || ''} onChange={(e) => setSelectedRoute(e.target.value)}>
                      {items.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name} · {r.stops?.length || 0} stops
                        </option>
                      ))}
                    </select>
                  </label>

                  {current && (
                    <>
                      <div className="route-summary">
                        <div>
                          <strong>{current.driver_name || 'Driver not assigned'}</strong>
                          <small>
                            <Truck size={12} /> {current.vehicle_id || 'Vehicle unassigned'}
                          </small>
                        </div>
                        <StatusBadge status={current.status} />
                      </div>

                      <div className="stops-list">
                        {(current.stops || []).map((stop, i) => (
                          <div className="stop-row" key={stop.id}>
                            <div className="stop-number">{i + 1}</div>
                            <div className="stop-data">
                              <b>{stop.order?.reference || stop.order_id}</b>
                              <small>{stop.order?.address?.line1 || stop.address?.line1 || 'Address unavailable'}</small>
                              <small>{stop.eta ? new Date(stop.eta).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'ETA pending'}</small>
                            </div>
                            <div className="stop-controls">
                              <button
                                className="icon-btn"
                                disabled={i === 0 || reorder.isPending}
                                onClick={() => void nudge(current.stops, i, -1)}
                                aria-label={`Move stop ${i + 1} up`}
                                title="Move up"
                              >
                                <ArrowUp size={14} />
                              </button>
                              <button
                                className="icon-btn"
                                disabled={i === current.stops.length - 1 || reorder.isPending}
                                onClick={() => void nudge(current.stops, i, 1)}
                                aria-label={`Move stop ${i + 1} down`}
                                title="Move down"
                              >
                                <ArrowDown size={14} />
                              </button>
                              <button
                                className="icon-btn"
                                onClick={() => setMoving(moving === stop.id ? '' : stop.id)}
                                aria-label={`Move stop ${i + 1} to another route`}
                                title="Move to route"
                              >
                                <Plus size={14} />
                              </button>
                            </div>
                            {moving === stop.id && (
                              <div className="move-stop">
                                <select aria-label="Target route" defaultValue="">
                                  <option value="" disabled>
                                    Move to route…
                                  </option>
                                  {items
                                    .filter((r) => r.id !== current.id)
                                    .map((r) => (
                                      <option value={r.id} key={r.id}>
                                        {r.name}
                                      </option>
                                    ))}
                                </select>
                                <button
                                  className="button mini primary"
                                  onClick={(e) => {
                                    const sel = e.currentTarget.previousElementSibling as HTMLSelectElement;
                                    void moveStop(stop.id, sel.value);
                                  }}
                                >
                                  Move
                                </button>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>

                      <div className="route-stats">
                        <span>
                          <MapPin size={14} />
                          {current.distance_km ?? '—'} km
                        </span>
                        <span>
                          <Clock3 size={14} />
                          {current.duration_minutes ?? '—'} min
                        </span>
                        <span>
                          <Truck size={14} />
                          {current.stops?.length ?? 0} stops
                        </span>
                      </div>

                      <button
                        className="button primary publish-button"
                        disabled={publish.isPending || current.status === 'in_progress' || current.status === 'completed'}
                        onClick={() => void publishRoute()}
                      >
                        <Send size={15} />
                        {publish.isPending
                          ? 'Publishing…'
                          : current.status === 'published'
                            ? 'Republish route'
                            : 'Publish route'}
                      </button>

                      {trackingLinks.length > 0 && (
                        <div className="unassigned-reasons" style={{ marginTop: 0, marginBottom: 14 }}>
                          <strong>Customer tracking links (shown once)</strong>
                          {trackingLinks.map((link, idx) => (
                            <div key={link.stop_id}>
                              <span>Stop #{idx + 1}</span>
                              <Link className="small-link" to={`/track/${encodeURIComponent(link.token)}`}>
                                Open tracker <ExternalLink size={11} />
                              </Link>
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </>
              )}
            </QueryState>
          </section>
        </aside>
      </div>
      {toast && <Toast message={toast} onClose={() => setToast('')} />}
    </div>
  );
}
