import { MapContainer, Marker, Polyline, Popup, TileLayer, useMap } from 'react-leaflet';
import L, { type LatLngExpression } from 'leaflet';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { GeoPoint } from '../lib/api';

export interface MapPin {
  id: string;
  position: GeoPoint;
  title: string;
  detail?: string;
  kind?: 'driver' | 'stop' | 'depot';
  color?: string;
  sequence?: number;
  heading?: number;
}

function isValidPoint(p?: Partial<GeoPoint> | null): p is GeoPoint {
  return typeof p?.lat === 'number' && Number.isFinite(p.lat) && typeof p?.lng === 'number' && Number.isFinite(p.lng);
}

function computeBearing(from: GeoPoint, to: GeoPoint): number {
  const lat1 = (from.lat * Math.PI) / 180;
  const lat2 = (to.lat * Math.PI) / 180;
  const dLon = ((to.lng - from.lng) * Math.PI) / 180;
  const y = Math.sin(dLon) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

function stopIcon(pin: MapPin) {
  if (pin.kind === 'depot') {
    return L.divIcon({
      className: 'map-marker-wrap',
      html: `<span class="map-marker-depot" title="${pin.title}">H</span>`,
      iconSize: [24, 24],
      iconAnchor: [12, 12],
    });
  }
  const color = pin.color ?? '#bb58f4';
  if (typeof pin.sequence === 'number') {
    return L.divIcon({
      className: 'map-marker-wrap',
      html: `<span class="map-stop-pin" style="--marker-color:${color}">${pin.sequence}</span>`,
      iconSize: [24, 24],
      iconAnchor: [12, 12],
    });
  }
  return L.divIcon({
    className: 'map-marker-wrap',
    html: `<span class="map-marker stop" style="--marker-color:${color}"></span>`,
    iconSize: [20, 20],
    iconAnchor: [10, 10],
  });
}

function vehicleIcon(heading = 0, label?: string) {
  return L.divIcon({
    className: 'vehicle-marker-wrap',
    html: `<div class="vehicle-marker">
      <span class="vehicle-pulse"></span>
      <div class="vehicle-puck" style="transform: rotate(${Math.round(heading)}deg)">
        <span class="vehicle-beam"></span>
        <svg viewBox="0 0 36 36" width="26" height="26" aria-hidden="true">
          <rect x="10" y="5" width="16" height="25" rx="7" fill="#fb4b70" stroke="#ffffff" stroke-width="2.2"/>
          <rect x="12.5" y="9" width="11" height="7" rx="3" fill="#18171c"/>
          <rect x="13" y="18" width="10" height="8" rx="2.5" fill="rgba(255,255,255,0.22)"/>
          <circle cx="13.5" cy="6.8" r="1.4" fill="#ffe29a"/>
          <circle cx="22.5" cy="6.8" r="1.4" fill="#ffe29a"/>
        </svg>
      </div>
      ${label ? `<span class="vehicle-tag">${label}</span>` : ''}
    </div>`,
    iconSize: [44, 44],
    iconAnchor: [22, 22],
  });
}

function FitPoints({ points, fitKey }: { points: GeoPoint[]; fitKey: string }) {
  const map = useMap();
  useEffect(() => {
    if (points.length > 1) {
      map.fitBounds(
        points.map((p) => [p.lat, p.lng] as [number, number]),
        { padding: [44, 44], maxZoom: 14 },
      );
    } else if (points.length === 1) {
      map.setView([points[0].lat, points[0].lng], 13);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey, map]);
  return null;
}

function LiveVehicleMarker({
  pin,
}: {
  pin: MapPin;
}) {
  const [pos, setPos] = useState<GeoPoint>(pin.position);
  const [heading, setHeading] = useState<number>(pin.heading ?? 0);
  const prevTargetRef = useRef<GeoPoint>(pin.position);

  useEffect(() => {
    const start = pos;
    const end = pin.position;
    if (start.lat === end.lat && start.lng === end.lng) return;

    const distance = Math.hypot(end.lat - start.lat, end.lng - start.lng);
    if (distance > 0.00001) {
      setHeading(computeBearing(start, end));
    }
    prevTargetRef.current = end;

    const duration = 1100;
    const startedAt = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - startedAt) / duration);
      const ease = 1 - Math.pow(1 - t, 3);
      setPos({
        lat: start.lat + (end.lat - start.lat) * ease,
        lng: start.lng + (end.lng - start.lng) * ease,
      });
      if (t < 1) {
        raf = requestAnimationFrame(tick);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pin.position.lat, pin.position.lng]);

  const icon = useMemo(() => vehicleIcon(heading, pin.title), [heading, pin.title]);

  return (
    <Marker position={[pos.lat, pos.lng]} icon={icon} zIndexOffset={600}>
      <Popup>
        <strong>{pin.title}</strong>
        {pin.detail && <div>{pin.detail}</div>}
      </Popup>
    </Marker>
  );
}

function RouteAnimatedVehicle({
  path,
  label = 'On route',
}: {
  path: GeoPoint[];
  label?: string;
}) {
  const [state, setState] = useState<{ pos: GeoPoint; heading: number }>(() => ({
    pos: path[0],
    heading: path.length > 1 ? computeBearing(path[0], path[1]) : 0,
  }));

  useEffect(() => {
    if (path.length < 2) return;
    const segments: { from: GeoPoint; to: GeoPoint; len: number; bearing: number }[] = [];
    let total = 0;
    for (let i = 0; i < path.length - 1; i++) {
      const from = path[i];
      const to = path[i + 1];
      const len = Math.hypot(to.lat - from.lat, to.lng - from.lng);
      if (len > 0) {
        segments.push({ from, to, len, bearing: computeBearing(from, to) });
        total += len;
      }
    }
    if (!segments.length || total === 0) return;

    const cycleMs = Math.max(8500, segments.length * 4200);
    const startTime = performance.now();
    let raf = 0;

    const step = (now: number) => {
      const progress = ((now - startTime) % cycleMs) / cycleMs;
      let targetDist = progress * total;
      let chosen = segments[segments.length - 1];
      let localT = 1;

      for (const seg of segments) {
        if (targetDist <= seg.len) {
          chosen = seg;
          localT = targetDist / seg.len;
          break;
        }
        targetDist -= seg.len;
      }

      setState({
        pos: {
          lat: chosen.from.lat + (chosen.to.lat - chosen.from.lat) * localT,
          lng: chosen.from.lng + (chosen.to.lng - chosen.from.lng) * localT,
        },
        heading: chosen.bearing,
      });
      raf = requestAnimationFrame(step);
    };

    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [path]);

  const icon = useMemo(() => vehicleIcon(state.heading, label), [state.heading, label]);

  return (
    <Marker position={[state.pos.lat, state.pos.lng]} icon={icon} zIndexOffset={600}>
      <Popup>
        <strong>{label}</strong>
        <div>Moving along planned route</div>
      </Popup>
    </Marker>
  );
}

export function MapView({
  pins = [],
  routePath = [],
  animateVehicle = false,
  vehicleLabel,
  className = '',
  center = [39.8283, -98.5795],
  zoom = 4,
  onPinClick,
}: {
  pins?: MapPin[];
  routePath?: GeoPoint[];
  animateVehicle?: boolean;
  vehicleLabel?: string;
  className?: string;
  center?: LatLngExpression;
  zoom?: number;
  onPinClick?: (id: string) => void;
}) {
  const validPins = useMemo(() => pins.filter((p) => isValidPoint(p.position)), [pins]);
  const validPath = useMemo(() => routePath.filter((p) => isValidPoint(p)), [routePath]);

  const staticPoints = useMemo(() => {
    const pts = validPins.filter((p) => p.kind !== 'driver').map((p) => p.position);
    return pts.length ? pts : validPins.map((p) => p.position);
  }, [validPins]);

  const fitKey = useMemo(
    () =>
      staticPoints
        .map((p) => `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`)
        .join('|') + `|${validPath.length}`,
    [staticPoints, validPath.length],
  );

  const hasLiveDriver = validPins.some((p) => p.kind === 'driver');
  const polylineCoords = useMemo(
    () => validPath.map((p) => [p.lat, p.lng] as [number, number]),
    [validPath],
  );

  return (
    <div className={`map-frame ${className}`}>
      <MapContainer center={center} zoom={zoom} scrollWheelZoom className="leaflet-map">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitPoints points={staticPoints.length ? staticPoints : validPath} fitKey={fitKey} />

        {polylineCoords.length >= 2 && (
          <>
            <Polyline
              positions={polylineCoords}
              pathOptions={{ color: '#fb4b70', weight: 7, opacity: 0.22, lineCap: 'round', lineJoin: 'round' }}
            />
            <Polyline
              positions={polylineCoords}
              pathOptions={{
                color: '#ff5d84',
                weight: 3.2,
                opacity: 0.92,
                dashArray: '8 8',
                lineCap: 'round',
                lineJoin: 'round',
              }}
            />
          </>
        )}

        {validPins.map((pin) =>
          pin.kind === 'driver' ? (
            <LiveVehicleMarker key={pin.id} pin={pin} />
          ) : (
            <Marker
              key={pin.id}
              position={[pin.position.lat, pin.position.lng]}
              icon={stopIcon(pin)}
              eventHandlers={{ click: () => onPinClick?.(pin.id) }}
            >
              <Popup>
                <strong>{pin.title}</strong>
                {pin.detail && <div>{pin.detail}</div>}
              </Popup>
            </Marker>
          ),
        )}

        {animateVehicle && !hasLiveDriver && validPath.length >= 2 && (
          <RouteAnimatedVehicle path={validPath} label={vehicleLabel} />
        )}
      </MapContainer>

      {!validPins.length && validPath.length < 2 && (
        <div className="map-overlay-note">
          <span className="live-dot" />
          Map is ready · locations appear as data is received
        </div>
      )}
    </div>
  );
}
