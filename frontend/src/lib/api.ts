export type Id = string;
export type Status = 'pending' | 'assigned' | 'in_progress' | 'delivered' | 'failed' | 'cancelled' | 'active' | 'available' | 'offline' | 'completed' | 'draft' | 'published' | 'en_route' | 'rescheduled';
export interface GeoPoint { lat: number; lng: number }
export interface Address { line1: string; line2?: string; city?: string; region?: string; postal_code?: string; country?: string; lat?: number; lng?: number }
export interface Order { id: Id; reference: string; customer_name: string; customer_phone?: string; customer_email?: string; address: Address; status: Status; priority?: string; promised_at?: string; time_window_start?: string; time_window_end?: string; notes?: string; route_id?: Id | null; driver_name?: string; created_at?: string; lat?: number; lon?: number; demand?: number; service_minutes?: number }
export interface Stop { id: Id; route_id?: Id; order_id: Id; sequence: number; status: Status; order?: Order; address?: Address; eta?: string; estimated_minutes?: number; failure_reason?: string; reschedule_for?: string }
export interface Route { id: Id; name: string; date: string; status: Status; driver_id?: Id | null; driver_name?: string; vehicle_id?: Id | null; stops: Stop[]; distance_km?: number; duration_minutes?: number; color?: string }
export interface Driver { id: Id; name: string; email?: string; phone?: string; status: Status; active?: boolean; max_shift_minutes?: number; user_id?: string | null; current_location?: GeoPoint; route_id?: Id | null; vehicle_id?: Id | null; license_number?: string; last_ping_at?: string | null }
export interface Vehicle { id: Id; name: string; label?: string; registration?: string; type?: string; capacity?: number; status: Status; active?: boolean; vehicle_type?: string; driver_name?: string }
export interface Depot { id: Id; name: string; address: Address; status?: Status; active?: boolean; lat?: number; lon?: number; opening_time?: string; closing_time?: string }
export interface DashboardData { orders_today: number; active_routes: number; active_drivers: number; on_time_rate: number; delivery_trend?: { label: string; delivered: number; failed: number }[]; recent_orders?: Order[]; routes?: Route[]; driver_activity?: { id: string; name: string; event: string; occurred_at: string }[] }
export interface TrackingShipment { reference: string; status: Status; route_status?: string; customer_name?: string; destination?: Address; estimated_delivery?: string; timeline: { status: string; occurred_at: string; note?: string }[]; driver?: { name: string; location?: GeoPoint }; route?: { stops: Stop[]; current_stop?: number } }
export interface AnalyticsData { delivery_rate: number; average_delivery_minutes: number; total_deliveries: number; failed_deliveries: number; by_day: { label: string; delivered: number; failed: number }[]; by_driver: { name: string; deliveries: number; on_time_rate: number }[] }
export interface AuthSession { access_token: string; expires_in?: number; user: { id: string; name: string; email: string; role?: string } }
export interface ApiErrorBody { detail?: string | { message?: string;[key: string]: unknown }; message?: string; errors?: Record<string, string[]> }

const API = '/api/v1';
let accessToken: string | null = null;
try { accessToken = sessionStorage.getItem('routely.access_token'); } catch { /* storage may be disabled */ }
let refreshInFlight: Promise<string | null> | null = null;
let initialRestore: Promise<boolean> | null = null;
export function setAccessToken(token: string | null) { accessToken = token; try { if (token) sessionStorage.setItem('routely.access_token', token); else sessionStorage.removeItem('routely.access_token'); } catch { /* in-memory token remains available */ } }
export function getAccessToken() { return accessToken; }
export class ApiError extends Error { constructor(message: string, public status: number, public body?: ApiErrorBody) { super(message); this.name = 'ApiError'; } }

export function normalizeUser(input: Record<string, unknown>) {
  return { id: String(input.id ?? ''), name: String(input.full_name ?? input.name ?? ''), email: String(input.email ?? ''), role: String(input.role ?? '') };
}
export async function restoreSession(): Promise<boolean> {
  if (accessToken) return true;
  if (!initialRestore) initialRestore = (async () => {
    const token = await refreshToken();
    if (!token) return false;
    try {
      const raw = await api<Record<string, unknown>>('/auth/me', {}, false);
      sessionStorage.setItem('routely.user', JSON.stringify(normalizeUser(raw)));
    } catch { setAccessToken(null); return false; }
    return true;
  })().finally(() => { initialRestore = null; });
  return initialRestore;
}
async function refreshToken(): Promise<string | null> {
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = fetch(`${API}/auth/refresh`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({}) })
    .then(async r => { if (!r.ok) return null; const data = await r.json() as Partial<AuthSession>; if (data.access_token) setAccessToken(data.access_token); return data.access_token ?? null; })
    .catch(() => null).finally(() => { refreshInFlight = null; });
  return refreshInFlight;
}

export async function api<T>(path: string, init: RequestInit = {}, retry = true): Promise<T> {
  const headers = new Headers(init.headers);
  if (!(init.body instanceof FormData) && init.body !== undefined && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);
  const response = await fetch(`${API}${path.startsWith('/') ? path : `/${path}`}`, { ...init, headers, credentials: 'include' });
  if (response.status === 401 && retry && !path.startsWith('/auth/')) {
    const token = await refreshToken();
    if (token) return api<T>(path, init, false);
    setAccessToken(null);
    window.dispatchEvent(new CustomEvent('routely:unauthorized'));
  }
  if (!response.ok) {
    let body: ApiErrorBody = {};
    try { body = await response.json() as ApiErrorBody; } catch { /* non-JSON response */ }
    const detail = typeof body.detail === 'string' ? body.detail : body.detail?.message;
    throw new ApiError(detail || body.message || `Request failed (${response.status})`, response.status, body);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}
export const apiUrl = (path: string) => `${API}${path.startsWith('/') ? path : `/${path}`}`;
export function websocketUrl(path: string) { const url = new URL(path.startsWith('/') ? path : `/${path}`, window.location.href); url.protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'; return url.toString(); }
export const jsonBody = (value: unknown) => JSON.stringify(value);
export function publicApi<T>(path: string) { return api<T>(path); }

export interface BackendOrder { id: string; reference: string; customer_name: string; customer_phone?: string | null; customer_email?: string | null; address: string; lat: number; lon: number; demand: number; service_minutes: number; window_start?: string | null; window_end?: string | null; status: Status; notes?: string | null }
export function normalizeOrder(o: BackendOrder, routeId?: string): Order {
  return {
    id: o.id, reference: o.reference, customer_name: o.customer_name, customer_phone: o.customer_phone ?? undefined, customer_email: o.customer_email ?? undefined,
    address: { line1: o.address, lat: o.lat, lng: o.lon }, lat: o.lat, lon: o.lon, demand: o.demand, service_minutes: o.service_minutes,
    status: o.status, time_window_start: o.window_start ?? undefined, time_window_end: o.window_end ?? undefined,
    promised_at: o.window_start ?? undefined, notes: o.notes ?? undefined, route_id: routeId ?? null
  };
}
export function orderPayload(value: Partial<Order> & Record<string, unknown>): Record<string, unknown> {
  const addr = value.address as Address | string | undefined;
  const address = typeof addr === 'string' ? addr : [addr?.line1, addr?.line2, addr?.city, addr?.region, addr?.postal_code, addr?.country].filter(Boolean).join(', ');
  const lat = value.lat ?? (typeof addr === 'object' ? addr?.lat : undefined);
  const lon = value.lon ?? (typeof addr === 'object' ? addr?.lng : undefined);
  const payload: Record<string, unknown> = {};
  for (const key of ['reference', 'customer_id', 'customer_name', 'customer_email', 'customer_phone', 'demand', 'service_minutes', 'notes', 'status'] as const) if (value[key] !== undefined) payload[key] = value[key] || (['demand', 'service_minutes'].includes(key) ? value[key] : undefined);
  if (address) payload.address = address;
  if (lat !== undefined && lat !== null && String(lat) !== '') payload.lat = Number(lat);
  if (lon !== undefined && lon !== null && String(lon) !== '') payload.lon = Number(lon);
  const start = value.time_window_start ?? value.promised_at;
  const end = value.time_window_end;
  if (start !== undefined) payload.window_start = start || null;
  if (end !== undefined) payload.window_end = end || null;
  return payload;
}
export function normalizeRoute(raw: Record<string, unknown>): Route {
  const stops = (Array.isArray(raw.stops) ? raw.stops : []).map((v, i) => {
    const s = v as Record<string, unknown>;
    const rawOrder = (s.order && typeof s.order === 'object' ? s.order : {}) as Record<string, unknown>;
    const rawAddress = rawOrder.address ?? s.address;
    const address: Address = typeof rawAddress === 'string'
      ? { line1: rawAddress, lat: s.lat == null ? undefined : Number(s.lat), lng: s.lon == null ? undefined : Number(s.lon) }
      : { ...(rawAddress as Address | undefined), line1: String((rawAddress as Address | undefined)?.line1 ?? ''), lat: s.lat == null ? undefined : Number(s.lat), lng: s.lon == null ? undefined : Number(s.lon) };
    const order: Order = { id: String(rawOrder.id ?? s.order_id ?? ''), reference: String(rawOrder.reference ?? s.reference ?? ''), customer_name: String(rawOrder.customer_name ?? s.customer_name ?? ''), customer_phone: rawOrder.customer_phone as string | undefined, customer_email: rawOrder.customer_email as string | undefined, address, lat: address.lat, lon: address.lng, status: (rawOrder.status ?? s.status) as Status, route_id: String(raw.id ?? '') };
    return { id: String(s.id ?? ''), route_id: String(raw.id ?? ''), order_id: String(s.order_id ?? ''), sequence: Number(s.sequence ?? i + 1), status: s.status as Status, order, address: order.address, eta: s.eta ? String(s.eta) : undefined, failure_reason: s.failure_reason as string | undefined, reschedule_for: s.reschedule_for as string | undefined };
  });
  return { id: String(raw.id ?? ''), name: String(raw.name ?? ''), date: String(raw.service_date ?? raw.date ?? ''), status: raw.status as Status, driver_id: raw.driver_id as string | null | undefined, driver_name: raw.driver_name as string | undefined, vehicle_id: raw.vehicle_id as string | null | undefined, stops, distance_km: Number(raw.total_distance_km ?? raw.distance_km ?? 0), duration_minutes: Number(raw.estimated_minutes ?? raw.duration_minutes ?? 0) };
}
export function normalizeDriver(d: Record<string, unknown>): Driver { return { id: String(d.id), name: String(d.name), email: d.email as string | undefined, phone: d.phone as string | undefined, active: Boolean(d.active), status: d.active ? 'active' : 'offline', max_shift_minutes: Number(d.max_shift_minutes ?? 480), user_id: d.user_id as string | null | undefined }; }
export function normalizeVehicle(v: Record<string, unknown>): Vehicle { return { id: String(v.id), name: String(v.label ?? v.name), label: String(v.label ?? v.name), registration: '', type: String(v.vehicle_type ?? v.type ?? ''), vehicle_type: String(v.vehicle_type ?? v.type ?? ''), capacity: Number(v.capacity ?? 0), active: Boolean(v.active), status: v.active ? 'active' : 'offline' }; }
export function normalizeDepot(d: Record<string, unknown>): Depot { return { id: String(d.id), name: String(d.name), address: { line1: String(d.address ?? ''), lat: Number(d.lat), lng: Number(d.lon) }, lat: Number(d.lat), lon: Number(d.lon), active: Boolean(d.active), status: d.active ? 'active' : 'offline' }; }
