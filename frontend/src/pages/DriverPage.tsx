import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  Clock3,
  CloudOff,
  MapPin,
  Navigation,
  PenLine,
  Play,
  RefreshCw,
  Smartphone,
  Square,
} from 'lucide-react';
import { api, jsonBody, normalizeRoute, type GeoPoint, type Stop } from '../lib/api';
import { ErrorNotice, Field, Loading, Modal, StatusBadge, Toast } from '../components/Ui';

interface QueueUpdate {
  key: string;
  route_id: string;
  stop_id: string;
  status: 'delivered' | 'failed';
  failure_reason?: string;
  reschedule_for?: string;
  recipient_name?: string;
  notes?: string;
  photo?: string;
  signature?: string;
  created_at: string;
}

const QUEUE_KEY = 'routely.driver.queue.v2';
const SHIFT_KEY = 'routely.driver.shift.v1';

function readQueue(): QueueUpdate[] {
  try {
    return JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]') as QueueUpdate[];
  } catch {
    return [];
  }
}

function dataUrlFile(data: string, name: string): File {
  const [meta, encoded] = data.split(',');
  const mime = meta.match(/data:([^;]+)/)?.[1] || 'image/png';
  const binary = atob(encoded || '');
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new File([bytes], name, { type: mime });
}

function proofForm(item: QueueUpdate) {
  const form = new FormData();
  if (item.recipient_name) form.append('recipient_name', item.recipient_name);
  if (item.notes) form.append('notes', item.notes);
  if (item.photo) form.append('photo', dataUrlFile(item.photo, 'delivery-photo.png'));
  if (item.signature) form.append('signature', dataUrlFile(item.signature, 'recipient-signature.png'));
  return form;
}

function signaturePad(canvas: HTMLCanvasElement | null) {
  const ctx = canvas?.getContext('2d');
  if (!ctx || !canvas) return;
  const ratio = window.devicePixelRatio || 1;
  const box = canvas.getBoundingClientRect();
  canvas.width = box.width * ratio;
  canvas.height = box.height * ratio;
  ctx.scale(ratio, ratio);
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#f6f4f8';
}

export function DriverPage() {
  const q = useQuery({
    queryKey: ['driver-routes'],
    queryFn: async () => {
      const data = await api<Record<string, unknown>[]>('/routes');
      return data.map(normalizeRoute);
    },
  });
  const consentQ = useQuery({
    queryKey: ['driver-consent'],
    queryFn: () => api<{ consent: boolean }>('/drivers/me/consent'),
  });
  const shiftQ = useQuery({
    queryKey: ['driver-shift'],
    queryFn: () => api<{ active: boolean; route_id?: string | null }>('/drivers/me/shift'),
  });

  const routes = q.data ?? [];
  const [shiftActive, setShiftActive] = useState(() => {
    try {
      return localStorage.getItem(SHIFT_KEY) === 'active';
    } catch {
      return false;
    }
  });
  const [consent, setConsent] = useState(false);
  const [queue, setQueue] = useState<QueueUpdate[]>(readQueue);
  const [online, setOnline] = useState(navigator.onLine);
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');
  const [modal, setModal] = useState<{ stop: Stop; mode: 'delivered' | 'failed' } | null>(null);
  const [reason, setReason] = useState('');
  const [reschedule, setReschedule] = useState('');
  const [photo, setPhoto] = useState('');
  const [busy, setBusy] = useState(false);
  const [hasSignature, setHasSignature] = useState(false);
  const [simulatingGps, setSimulatingGps] = useState(false);
  const [lastGps, setLastGps] = useState<GeoPoint | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const last = useRef<{ x: number; y: number } | null>(null);
  const watchRef = useRef<number | null>(null);
  const lastPing = useRef(0);
  const photoRef = useRef<HTMLInputElement>(null);
  const attachedRouteRef = useRef('');

  const activeRoute = routes.find((r) => ['published', 'in_progress'].includes(r.status)) ?? routes[0];
  const stops = activeRoute?.stops ?? [];

  const gpsWaypoints = useMemo(() => {
    const pts: GeoPoint[] = [];
    stops.forEach((s) => {
      const lat = s.order?.address?.lat ?? s.address?.lat;
      const lng = s.order?.address?.lng ?? s.address?.lng;
      if (typeof lat === 'number' && typeof lng === 'number') {
        pts.push({ lat, lng });
      }
    });
    if (pts.length === 1) {
      pts.unshift({ lat: pts[0].lat - 0.01, lng: pts[0].lng - 0.01 });
    }
    return pts;
  }, [stops]);

  useEffect(() => {
    if (consentQ.data) setConsent(consentQ.data.consent);
  }, [consentQ.data]);

  useEffect(() => {
    if (shiftQ.data) setShiftActive(shiftQ.data.active);
  }, [shiftQ.data]);

  useEffect(() => {
    if (
      shiftQ.data?.active &&
      !shiftQ.data.route_id &&
      activeRoute &&
      ['published', 'in_progress'].includes(activeRoute.status) &&
      attachedRouteRef.current !== activeRoute.id
    ) {
      attachedRouteRef.current = activeRoute.id;
      void api(`/drivers/me/shift/attach?route_id=${encodeURIComponent(activeRoute.id)}`, { method: 'POST' })
        .then(() => {
          void shiftQ.refetch();
          void q.refetch();
        })
        .catch(() => {
          attachedRouteRef.current = '';
        });
    }
  }, [activeRoute, q, shiftQ]);

  useEffect(() => {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
  }, [queue]);

  useEffect(() => {
    try {
      if (shiftActive) localStorage.setItem(SHIFT_KEY, 'active');
      else localStorage.removeItem(SHIFT_KEY);
    } catch {
      /* ignore storage errors */
    }
  }, [shiftActive]);

  async function submitStop(item: QueueUpdate) {
    await api(`/routes/${encodeURIComponent(item.route_id)}/stops/${encodeURIComponent(item.stop_id)}`, {
      method: 'PATCH',
      body: jsonBody({
        status: item.status,
        ...(item.failure_reason ? { failure_reason: item.failure_reason } : {}),
        ...(item.reschedule_for ? { reschedule_for: item.reschedule_for } : {}),
      }),
    });
    if (item.status === 'delivered') {
      await api(`/stops/${encodeURIComponent(item.stop_id)}/proof`, {
        method: 'POST',
        body: proofForm(item),
      });
    }
  }

  async function updateConsent(value: boolean) {
    setError('');
    try {
      await api('/drivers/me/consent', { method: 'POST', body: jsonBody({ consent: value }) });
      setConsent(value);
      await consentQ.refetch();
      if (!value) {
        stopLocationWatch();
        setSimulatingGps(false);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save location consent');
    }
  }

  async function shift() {
    setError('');
    if (!online) {
      setError('An active connection is required to start or end a shift.');
      return;
    }
    setBusy(true);
    try {
      if (shiftActive) {
        await api('/drivers/me/shift/end', { method: 'POST' });
        setShiftActive(false);
        setSimulatingGps(false);
        stopLocationWatch();
        setToast('Shift ended');
      } else {
        const suffix = activeRoute ? `?route_id=${encodeURIComponent(activeRoute.id)}` : '';
        await api(`/drivers/me/shift/start${suffix}`, { method: 'POST' });
        setShiftActive(true);
        setToast('Shift started');
      }
      void shiftQ.refetch();
      void q.refetch();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to update shift status');
    } finally {
      setBusy(false);
    }
  }

  function position(e: React.PointerEvent<HTMLCanvasElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  function startDraw(e: React.PointerEvent<HTMLCanvasElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    drawing.current = true;
    last.current = position(e);
  }

  function draw(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current || !canvasRef.current || !last.current) return;
    const p = position(e);
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;
    ctx.beginPath();
    ctx.moveTo(last.current.x, last.current.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    last.current = p;
    setHasSignature(true);
  }

  function clearSignature() {
    const c = canvasRef.current;
    const ctx = c?.getContext('2d');
    if (c && ctx) ctx.clearRect(0, 0, c.width, c.height);
    setHasSignature(false);
  }

  function openAction(stop: Stop, mode: 'delivered' | 'failed') {
    setModal({ stop, mode });
    setReason('');
    setReschedule('');
    setPhoto('');
    setHasSignature(false);
    setError('');
    setTimeout(() => signaturePad(canvasRef.current), 30);
  }

  async function finishStop(e: React.FormEvent) {
    e.preventDefault();
    if (!modal || !activeRoute) return;
    setError('');
    if (modal.mode === 'failed' && !reason) {
      setError('Choose a reason for the failed delivery.');
      return;
    }
    if (modal.mode === 'delivered' && !hasSignature) {
      setError('Capture a recipient signature before completing delivery.');
      return;
    }
    const item: QueueUpdate = {
      key: crypto.randomUUID(),
      route_id: activeRoute.id,
      stop_id: modal.stop.id,
      status: modal.mode,
      failure_reason: modal.mode === 'failed' ? reason : undefined,
      reschedule_for: reschedule ? new Date(reschedule).toISOString() : undefined,
      recipient_name: modal.mode === 'delivered' ? reason : undefined,
      photo: photo || undefined,
      signature: modal.mode === 'delivered' ? canvasRef.current?.toDataURL('image/png') : undefined,
      created_at: new Date().toISOString(),
    };
    setBusy(true);
    try {
      if (!online) {
        setQueue((v) => [...v, item]);
        setModal(null);
        setToast('Stop update saved offline for later sync');
        return;
      }
      await submitStop(item);
      setModal(null);
      setToast(modal.mode === 'delivered' ? 'Delivery and proof recorded' : 'Failed delivery recorded');
      void q.refetch();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to submit stop update');
    } finally {
      setBusy(false);
    }
  }

  async function syncQueue() {
    if (!queue.length) return;
    if (!online) {
      setError('You are offline. Queued updates remain saved on this device.');
      return;
    }
    setBusy(true);
    setError('');
    const remaining: QueueUpdate[] = [];
    for (let index = 0; index < queue.length; index++) {
      const item = queue[index];
      try {
        await submitStop(item);
      } catch (e) {
        remaining.push(...queue.slice(index));
        setError(e instanceof Error ? e.message : 'A queued update could not be synced');
        break;
      }
    }
    setQueue(remaining);
    if (!remaining.length) setToast('All queued stop updates synced');
    setBusy(false);
    void q.refetch();
  }

  function stopLocationWatch() {
    if (watchRef.current !== null) {
      navigator.geolocation.clearWatch(watchRef.current);
      watchRef.current = null;
    }
  }

  useEffect(() => {
    if (!shiftActive || !consent || !online || simulatingGps) return;
    if (!('geolocation' in navigator)) {
      setError('This device does not support location access.');
      return;
    }
    lastPing.current = 0;
    watchRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const now = Date.now();
        if (now - lastPing.current < 3_000) return;
        lastPing.current = now;
        const point = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setLastGps(point);
        void api('/tracking/location', {
          method: 'POST',
          body: jsonBody({
            lat: pos.coords.latitude,
            lon: pos.coords.longitude,
            accuracy_m: pos.coords.accuracy,
            recorded_at: new Date(pos.timestamp).toISOString(),
          }),
        }).catch((e) => setError(e instanceof Error ? `Location update failed: ${e.message}` : 'Location update failed'));
      },
      (err) => {
        setError(
          err.code === 1
            ? 'Location permission was denied. Enable location permission to share your location during this shift.'
            : `Unable to read your location: ${err.message}`,
        );
      },
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 15000 },
    );
    return () => stopLocationWatch();
  }, [shiftActive, consent, online, simulatingGps]);

  useEffect(() => {
    if (!simulatingGps || !shiftActive || !consent || !online || gpsWaypoints.length < 2) return;
    stopLocationWatch();

    const samples: GeoPoint[] = [];
    const stepsPerSegment = 10;
    for (let i = 0; i < gpsWaypoints.length - 1; i++) {
      const a = gpsWaypoints[i];
      const b = gpsWaypoints[i + 1];
      for (let s = 0; s < stepsPerSegment; s++) {
        const t = s / stepsPerSegment;
        samples.push({
          lat: a.lat + (b.lat - a.lat) * t,
          lng: a.lng + (b.lng - a.lng) * t,
        });
      }
    }
    samples.push(gpsWaypoints[gpsWaypoints.length - 1]);

    let idx = 0;
    const sendSample = () => {
      const p = samples[idx % samples.length];
      idx += 1;
      setLastGps(p);
      void api('/tracking/location', {
        method: 'POST',
        body: jsonBody({
          lat: p.lat,
          lon: p.lng,
          accuracy_m: 8,
          recorded_at: new Date().toISOString(),
        }),
      }).catch((e) => {
        setError(e instanceof Error ? `GPS demo ping failed: ${e.message}` : 'GPS demo ping failed');
        setSimulatingGps(false);
      });
    };

    sendSample();
    const timer = window.setInterval(sendSample, 1500);
    return () => window.clearInterval(timer);
  }, [simulatingGps, shiftActive, consent, online, gpsWaypoints]);

  useEffect(() => {
    const onlineFn = () => setOnline(true);
    const offlineFn = () => setOnline(false);
    window.addEventListener('online', onlineFn);
    window.addEventListener('offline', offlineFn);
    return () => {
      window.removeEventListener('online', onlineFn);
      window.removeEventListener('offline', offlineFn);
      stopLocationWatch();
    };
  }, []);

  useEffect(() => {
    if (online && queue.length) void syncQueue();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online]);

  async function selectPhoto(file?: File) {
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) {
      setError('Please choose a photo under 8 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setPhoto(String(reader.result));
    reader.onerror = () => setError('Could not read this photo.');
    reader.readAsDataURL(file);
  }

  return (
    <div className="driver-app">
      <div className="driver-top">
        <div>
          <div className="eyebrow">DRIVER WORKSPACE</div>
          <h2>Today’s deliveries</h2>
          <p>Stops, delivery proof, and shift status in one place.</p>
        </div>
        <span className={`connection-pill ${online ? 'online' : 'offline'}`}>
          <span className="live-dot" />
          {online ? 'Online' : 'Offline'}
        </span>
      </div>

      {error && <ErrorNotice message={error} onDismiss={() => setError('')} />}

      <section className={`panel shift-card ${shiftActive ? 'shift-active' : ''}`}>
        <div className="shift-symbol">{shiftActive ? <CheckCircle2 size={19} /> : <Clock3 size={19} />}</div>
        <div className="shift-copy">
          <div className="section-kicker">CURRENT SHIFT</div>
          <h3>{shiftActive ? 'You’re on shift' : 'Shift not started'}</h3>
          <p>
            {simulatingGps && lastGps
              ? `Streaming live route GPS (${lastGps.lat.toFixed(4)}, ${lastGps.lng.toFixed(4)})`
              : shiftActive
                ? 'Location sharing is active while consented. Use Live GPS drive to demo movement.'
                : 'Start your shift to access delivery actions.'}
          </p>
        </div>
        <div className="shift-actions">
          <label className="consent-check">
            <input
              type="checkbox"
              checked={consent}
              disabled={consentQ.isLoading || busy}
              onChange={(e) => void updateConsent(e.target.checked)}
            />
            <span>I consent to location tracking while on shift</span>
          </label>
          {shiftActive && consent && gpsWaypoints.length >= 2 && (
            <button
              type="button"
              className={`button ${simulatingGps ? 'primary' : 'secondary'}`}
              disabled={!online}
              onClick={() => setSimulatingGps((v) => !v)}
            >
              <Navigation size={14} /> {simulatingGps ? 'Stop GPS drive' : 'Demo GPS drive'}
            </button>
          )}
          <button className={`button ${shiftActive ? 'secondary' : 'primary'}`} disabled={busy || !online} onClick={() => void shift()}>
            {shiftActive ? (
              <>
                <Square size={15} /> End shift
              </>
            ) : (
              <>
                <Play size={15} /> Start shift
              </>
            )}
          </button>
        </div>
      </section>

      {queue.length > 0 && (
        <section className="offline-queue">
          <CloudOff size={17} />
          <div>
            <strong>
              {queue.length} stop update{queue.length === 1 ? '' : 's'} saved on this device
            </strong>
            <small>Delivery and proof updates sync together when connected.</small>
          </div>
          <button className="button secondary" disabled={busy || !online} onClick={() => void syncQueue()}>
            <RefreshCw size={14} /> Sync now
          </button>
        </section>
      )}

      {q.isLoading ? (
        <Loading label="Loading assigned routes" />
      ) : q.isError ? (
        <ErrorNotice message={q.error.message} onRetry={() => void q.refetch()} />
      ) : routes.length === 0 ? (
        <section className="panel empty-state">
          <div className="empty-icon">
            <Smartphone size={19} />
          </div>
          <h3>No route assigned</h3>
          <p>Your assigned route will appear here when dispatch publishes it.</p>
        </section>
      ) : (
        <>
          <div className="driver-route-heading">
            <div>
              <div className="section-kicker">ASSIGNED ROUTE</div>
              <h3>{activeRoute?.name || 'Your route'}</h3>
            </div>
            <div>
              <StatusBadge status={activeRoute?.status} />
              <span className="driver-stop-count">{stops.length} stops</span>
            </div>
          </div>
          <div className="driver-stops">
            {stops.map((stop, i) => {
              const order = stop.order;
              const address = order?.address?.line1 || stop.address?.line1 || 'Address details unavailable';
              return (
                <article
                  className={`panel driver-stop ${['delivered', 'failed', 'rescheduled'].includes(stop.status) ? 'stop-finished' : ''}`}
                  key={stop.id}
                >
                  <div className="driver-stop-index">{stop.status === 'delivered' ? <Check size={15} /> : i + 1}</div>
                  <div className="driver-stop-content">
                    <div className="driver-stop-top">
                      <strong>{order?.reference || stop.order_id}</strong>
                      <StatusBadge status={stop.status} />
                    </div>
                    <div className="driver-stop-address">
                      <MapPin size={14} />
                      {address}
                    </div>
                    {order?.customer_name && <span className="driver-customer">Recipient: {order.customer_name}</span>}
                    {stop.eta && (
                      <span className="driver-eta">
                        <Clock3 size={13} /> ETA {new Date(stop.eta).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    )}
                    {!['delivered', 'failed', 'rescheduled'].includes(stop.status) && (
                      <div className="driver-stop-actions">
                        <button
                          className="button primary mini"
                          disabled={!shiftActive || busy}
                          onClick={() => openAction(stop, 'delivered')}
                        >
                          <Check size={14} /> Delivered
                        </button>
                        <button
                          className="button secondary mini"
                          disabled={!shiftActive || busy}
                          onClick={() => openAction(stop, 'failed')}
                        >
                          <AlertTriangle size={14} /> Unable to deliver
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}

      <Modal
        open={!!modal}
        title={modal?.mode === 'delivered' ? 'Complete delivery' : 'Record failed attempt'}
        onClose={() => setModal(null)}
        wide
      >
        <form onSubmit={(e) => void finishStop(e)}>
          {modal?.mode === 'failed' && (
            <>
              <Field label="Reason for failed attempt">
                <select required value={reason} onChange={(e) => setReason(e.target.value)}>
                  <option value="">Select a reason…</option>
                  {['recipient_unavailable', 'access_issue', 'incorrect_address', 'customer_refused', 'damaged_package', 'other'].map(
                    (v) => (
                      <option key={v} value={v}>
                        {v.replaceAll('_', ' ')}
                      </option>
                    ),
                  )}
                </select>
              </Field>
              <Field label="Reschedule delivery (optional)">
                <input type="datetime-local" value={reschedule} onChange={(e) => setReschedule(e.target.value)} />
              </Field>
            </>
          )}
          {modal?.mode === 'delivered' && (
            <>
              <Field label="Recipient signature">
                <div className="signature-wrap">
                  <canvas
                    ref={canvasRef}
                    className="signature-canvas"
                    onPointerDown={startDraw}
                    onPointerMove={draw}
                    onPointerUp={() => {
                      drawing.current = false;
                      last.current = null;
                    }}
                    aria-label="Draw recipient signature"
                  />
                  <span className="signature-hint">
                    <PenLine size={14} /> Sign above
                  </span>
                  <button type="button" className="button secondary mini" onClick={clearSignature}>
                    Clear signature
                  </button>
                </div>
              </Field>
              <Field label="Recipient name (optional)">
                <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={160} />
              </Field>
              <Field label="Proof photo (optional)">
                <div className="photo-input">
                  <input
                    ref={photoRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    capture="environment"
                    onChange={(e) => void selectPhoto(e.target.files?.[0])}
                  />
                  {photo ? (
                    <span>
                      <Check size={14} /> Photo attached
                    </span>
                  ) : (
                    <span>
                      <Camera size={14} /> Take or choose photo
                    </span>
                  )}
                </div>
              </Field>
            </>
          )}
          {error && <ErrorNotice message={error} />}
          <div className="modal-actions">
            <button type="button" className="button secondary" onClick={() => setModal(null)}>
              Cancel
            </button>
            <button className="button primary" disabled={busy || !shiftActive}>
              {busy ? 'Saving…' : modal?.mode === 'delivered' ? 'Confirm delivery' : 'Save failed attempt'}
            </button>
          </div>
        </form>
      </Modal>
      {toast && <Toast message={toast} onClose={() => setToast('')} />}
    </div>
  );
}
