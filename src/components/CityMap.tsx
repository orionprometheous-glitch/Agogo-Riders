import { useMemo, type MouseEvent } from 'react';
import { Crosshair, Navigation } from 'lucide-react';
import { CITIES } from '../lib/fare';
import type { CityKey, DriverProfile } from '../types/rideapp';

interface CityMapProps {
  city: CityKey;
  pickup: { lat: number; lng: number; label: string };
  dropoff: { lat: number; lng: number; label: string };
  driverPos?: { lat: number; lng: number } | null;
  onlineDrivers?: DriverProfile[];
  pinMode?: 'pickup' | 'dropoff' | null;
  accentColor?: 'teal' | 'amber';
  onSelectPoint?: (lat: number, lng: number, nearestLandmark?: string) => void;
}

export function CityMap({
  city,
  pickup,
  dropoff,
  driverPos,
  onlineDrivers = [],
  pinMode = null,
  accentColor = 'teal',
  onSelectPoint,
}: CityMapProps) {
  const cfg = CITIES[city];
  const width = 800;
  const height = 460;

  const project = useMemo(() => {
    const { minLat, maxLat, minLng, maxLng } = cfg.bounds;
    return (lat: number, lng: number) => {
      const x = ((lng - minLng) / (maxLng - minLng)) * width;
      const y = height - ((lat - minLat) / (maxLat - minLat)) * height;
      return {
        x: Math.max(24, Math.min(width - 24, x)),
        y: Math.max(24, Math.min(height - 24, y)),
      };
    };
  }, [cfg]);

  const unproject = (xRatio: number, yRatio: number) => {
    const { minLat, maxLat, minLng, maxLng } = cfg.bounds;
    const lng = minLng + xRatio * (maxLng - minLng);
    const lat = maxLat - yRatio * (maxLat - minLat);
    return {
      lat: Number(lat.toFixed(5)),
      lng: Number(lng.toFixed(5)),
    };
  };

  const handleSvgClick = (e: MouseEvent<SVGSVGElement>) => {
    if (!onSelectPoint) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const xRatio = (e.clientX - rect.left) / rect.width;
    const yRatio = (e.clientY - rect.top) / rect.height;
    const coords = unproject(xRatio, yRatio);
    onSelectPoint(coords.lat, coords.lng);
  };

  const pPt = project(pickup.lat, pickup.lng);
  const dPt = project(dropoff.lat, dropoff.lng);
  const drvPt = driverPos ? project(driverPos.lat, driverPos.lng) : null;

  const strokePrimary = accentColor === 'amber' ? '#D97706' : '#0F766E';
  const midX = (pPt.x + dPt.x) / 2 + (dPt.y - pPt.y) * 0.14;
  const midY = (pPt.y + dPt.y) / 2 - (dPt.x - pPt.x) * 0.14;

  // Deterministic street grid + arterial avenues per city
  const gridLines = useMemo(() => {
    const cols = [80, 160, 240, 320, 400, 480, 560, 640, 720];
    const rows = [65, 130, 195, 260, 325, 390];
    return { cols, rows };
  }, []);

  return (
    <div className="relative w-full h-full min-h-[340px] rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 select-none">
      {/* Map top overlay instructions */}
      <div className="absolute top-3 left-3 right-3 z-10 flex items-center justify-between gap-2 pointer-events-none">
        <div className="bg-white/95 backdrop-blur-sm border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-medium text-slate-700 pointer-events-auto flex items-center gap-2">
          <Navigation className="w-3.5 h-3.5 text-slate-500" />
          <span>{cfg.name}</span>
          <span aria-hidden="true" className="text-slate-300">
            ·
          </span>
          <span className="font-mono-nums text-slate-500">
            {pickup.lat.toFixed(3)}, {pickup.lng.toFixed(3)}
          </span>
        </div>

        {pinMode && (
          <div className="bg-slate-900 text-white rounded-lg px-3 py-1.5 text-xs font-medium flex items-center gap-1.5 pointer-events-auto">
            <Crosshair className="w-3.5 h-3.5" />
            <span>Click map to set {pinMode}</span>
          </div>
        )}
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        onClick={handleSvgClick}
        className={`w-full h-full block ${onSelectPoint ? 'cursor-crosshair' : ''}`}
        role="img"
        aria-label={`Interactive transit map of ${cfg.name}`}
      >
        <defs>
          <pattern id="minorGrid" width="40" height="40" patternUnits="userSpaceOnUse">
            <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#E2E8F0" strokeWidth="0.8" />
          </pattern>
        </defs>

        {/* Base urban canvas */}
        <rect width={width} height={height} fill="#F1F5F9" />
        <rect width={width} height={height} fill="url(#minorGrid)" />

        {/* Waterfront & greenway geometry */}
        {city === 'accra' && (
          <>
            <path d="M 0 365 Q 240 340 500 375 T 800 355 L 800 460 L 0 460 Z" fill="#DBEAFE" opacity="0.8" />
            <rect x="210" y="75" width="140" height="75" rx="8" fill="#DCFCE7" />
          </>
        )}
        {city === 'nyc' && (
          <>
            <path d="M 0 0 L 95 0 L 75 460 L 0 460 Z" fill="#DBEAFE" opacity="0.7" />
            <path d="M 710 0 L 800 0 L 800 460 L 665 460 Z" fill="#DBEAFE" opacity="0.7" />
            <rect x="330" y="20" width="135" height="90" rx="8" fill="#DCFCE7" />
          </>
        )}
        {city === 'lagos' && (
          <>
            <path d="M 0 250 Q 280 210 520 275 T 800 245 L 800 325 Q 520 355 280 295 T 0 330 Z" fill="#DBEAFE" opacity="0.75" />
            <rect x="460" y="135" width="110" height="60" rx="8" fill="#DCFCE7" />
          </>
        )}
        {city === 'default' && (
          <>
            <path d="M 650 0 L 800 0 L 800 280 Q 710 240 650 0 Z" fill="#DBEAFE" opacity="0.7" />
            <rect x="170" y="245" width="120" height="65" rx="8" fill="#DCFCE7" />
          </>
        )}

        {/* Major arterial corridors */}
        {gridLines.cols.map((x) => (
          <line key={`c-${x}`} x1={x} y1={0} x2={x} y2={height} stroke="#FFFFFF" strokeWidth="4" />
        ))}
        {gridLines.rows.map((y) => (
          <line key={`r-${y}`} x1={0} y1={y} x2={width} y2={y} stroke="#FFFFFF" strokeWidth="4" />
        ))}
        <line x1="0" y1="350" x2={width} y2="120" stroke="#FFFFFF" strokeWidth="5.5" />

        {/* City landmarks */}
        {cfg.landmarks.map((lm) => {
          const pt = project(lm.lat, lm.lng);
          return (
            <g
              key={lm.name}
              onClick={(ev) => {
                if (!onSelectPoint) return;
                ev.stopPropagation();
                onSelectPoint(lm.lat, lm.lng, lm.name);
              }}
              className={onSelectPoint ? 'cursor-pointer' : ''}
            >
              <circle cx={pt.x} cy={pt.y} r={5} fill="#CBD5E1" stroke="#64748B" strokeWidth="1.5" />
              <text
                x={pt.x + 9}
                y={pt.y + 4}
                fontSize="11"
                fontWeight="500"
                fill="#475569"
                fontFamily="DM Sans, sans-serif"
              >
                {lm.name}
              </text>
            </g>
          );
        })}

        {/* Nearby online drivers */}
        {onlineDrivers.map((drv) => {
          const pt = project(drv.lat, drv.lng);
          return (
            <g key={drv.driverId} transform={`translate(${pt.x}, ${pt.y})`}>
              <rect x="-9" y="-9" width="18" height="18" rx="5" fill="#F59E0B" stroke="#FFFFFF" strokeWidth="2" />
              <circle cx="0" cy="0" r="2.5" fill="#0F172A" />
            </g>
          );
        })}

        {/* Route polyline */}
        <path
          d={`M ${pPt.x} ${pPt.y} Q ${midX} ${midY} ${dPt.x} ${dPt.y}`}
          fill="none"
          stroke={strokePrimary}
          strokeWidth="4"
          strokeLinecap="round"
        />

        {/* Driver to pickup dashed vector when active */}
        {drvPt && (
          <line
            x1={drvPt.x}
            y1={drvPt.y}
            x2={pPt.x}
            y2={pPt.y}
            stroke="#F59E0B"
            strokeWidth="2.5"
            strokeDasharray="6 5"
          />
        )}

        {/* Pickup Marker */}
        <g transform={`translate(${pPt.x}, ${pPt.y})`}>
          <circle cx="0" cy="0" r="14" fill="#0F766E" opacity="0.16" />
          <circle cx="0" cy="0" r="7.5" fill="#0F766E" stroke="#FFFFFF" strokeWidth="2.5" />
          <rect x="12" y="-12" width={Math.max(66, pickup.label.length * 6.5 + 14)} height="22" rx="5" fill="#0F172A" />
          <text x="19" y="2" fontSize="11" fontWeight="600" fill="#FFFFFF" fontFamily="DM Sans, sans-serif">
            {pickup.label.slice(0, 20)}
          </text>
        </g>

        {/* Dropoff Marker */}
        <g transform={`translate(${dPt.x}, ${dPt.y})`}>
          <circle cx="0" cy="0" r="14" fill="#DC2626" opacity="0.16" />
          <rect x="-6.5" y="-6.5" width="13" height="13" rx="2.5" fill="#DC2626" stroke="#FFFFFF" strokeWidth="2.5" />
          <rect x="12" y="-12" width={Math.max(66, dropoff.label.length * 6.5 + 14)} height="22" rx="5" fill="#FFFFFF" stroke="#E2E8F0" />
          <text x="19" y="2" fontSize="11" fontWeight="600" fill="#0F172A" fontFamily="DM Sans, sans-serif">
            {dropoff.label.slice(0, 20)}
          </text>
        </g>

        {/* Live Assigned Driver Marker */}
        {drvPt && (
          <g transform={`translate(${drvPt.x}, ${drvPt.y})`}>
            <circle cx="0" cy="0" r="16" fill="#F59E0B" opacity="0.22" />
            <rect x="-11" y="-11" width="22" height="22" rx="6" fill="#F59E0B" stroke="#0F172A" strokeWidth="2" />
            <circle cx="0" cy="0" r="3" fill="#0F172A" />
          </g>
        )}
      </svg>

      {/* Legend footer */}
      <div className="absolute bottom-3 left-3 bg-white/95 backdrop-blur-sm border border-slate-200 rounded-lg px-3 py-1.5 flex items-center gap-4 text-xs text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-teal-700 inline-block" />
          Pickup
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-red-600 inline-block" />
          Dropoff
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-amber-500 inline-block" />
          Driver
        </span>
      </div>
    </div>
  );
}
