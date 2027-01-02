import { useMemo, useState } from 'react'

export interface ConcertMapPin {
  id: string
  title: string
  location: string
  eventDate: string
  lat: number
  lng: number
  isPlayed: boolean
}

type MapScope = 'SK' | 'EU'

const SCOPES: Record<
  MapScope,
  { minLng: number; maxLng: number; minLat: number; maxLat: number }
> = {
  SK: { minLng: 16.65, maxLng: 22.75, minLat: 47.58, maxLat: 49.82 },
  EU: { minLng: 12.2, maxLng: 24.2, minLat: 46.1, maxLat: 51.4 },
}

const VIEW_W = 860
const VIEW_H = 410

function latToMercatorY(lat: number): number {
  const rad = (lat * Math.PI) / 180
  return Math.log(Math.tan(Math.PI / 4 + rad / 2))
}

function projectPoint(
  lat: number,
  lng: number,
  bounds: { minLng: number; maxLng: number; minLat: number; maxLat: number }
) {
  const x = ((lng - bounds.minLng) / (bounds.maxLng - bounds.minLng)) * VIEW_W
  const minY = latToMercatorY(bounds.minLat)
  const maxY = latToMercatorY(bounds.maxLat)
  const curY = latToMercatorY(lat)
  const y = VIEW_H - ((curY - minY) / (maxY - minY)) * VIEW_H
  return { x, y }
}

function ringToPath(
  coords: Array<[number, number]>,
  bounds: { minLng: number; maxLng: number; minLat: number; maxLat: number }
): string {
  return (
    coords
      .map(([lng, lat], idx) => {
        const { x, y } = projectPoint(lat, lng, bounds)
        return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`
      })
      .join(' ') + ' Z'
  )
}

// Kraje Slovenska (zjednodušené polygonové bloky [lng, lat] pre tmavý vizuál)
const REGIONS: Array<{
  id: string
  label: string
  labelPos: [number, number]
  poly: Array<[number, number]>
}> = [
  {
    id: 'BA',
    label: 'BRATISLAVA',
    labelPos: [17.15, 48.24],
    poly: [
      [16.86, 48.36], [17.16, 48.54], [17.42, 48.34], [17.34, 48.06], [17.02, 48.04],
    ],
  },
  {
    id: 'TT',
    label: 'TRNAVA',
    labelPos: [17.56, 48.46],
    poly: [
      [17.16, 48.54], [17.58, 48.84], [17.95, 48.62], [17.88, 47.76], [17.34, 48.06], [17.42, 48.34],
    ],
  },
  {
    id: 'TN',
    label: 'TRENČÍN',
    labelPos: [18.22, 48.92],
    poly: [
      [17.58, 48.84], [18.12, 49.28], [18.78, 49.24], [18.88, 48.78], [18.42, 48.56], [17.95, 48.62],
    ],
  },
  {
    id: 'NR',
    label: 'NITRA',
    labelPos: [18.28, 48.18],
    poly: [
      [17.88, 47.76], [17.95, 48.62], [18.42, 48.56], [18.88, 48.35], [18.82, 47.76],
    ],
  },
  {
    id: 'ZA',
    label: 'ŽILINA',
    labelPos: [19.25, 49.26],
    poly: [
      [18.12, 49.28], [18.88, 49.62], [19.86, 49.54], [20.12, 49.02], [19.45, 48.86], [18.88, 48.78], [18.78, 49.24],
    ],
  },
  {
    id: 'BB',
    label: 'BANSKÁ BYSTRICA',
    labelPos: [19.35, 48.46],
    poly: [
      [18.42, 48.56], [18.88, 48.78], [19.45, 48.86], [20.12, 49.02], [20.38, 48.42], [19.72, 48.04], [18.82, 47.76], [18.88, 48.35],
    ],
  },
  {
    id: 'PO',
    label: 'PREŠOV',
    labelPos: [21.35, 49.12],
    poly: [
      [20.12, 49.02], [19.86, 49.54], [21.15, 49.45], [22.54, 49.02], [22.25, 48.72], [21.12, 48.76], [20.38, 48.42],
    ],
  },
  {
    id: 'KE',
    label: 'KOŠICE',
    labelPos: [21.32, 48.62],
    poly: [
      [20.38, 48.42], [21.12, 48.76], [22.25, 48.72], [22.28, 48.36], [21.45, 48.34], [20.62, 48.18],
    ],
  },
]

export function ConcertsMap({ pins }: { pins: ConcertMapPin[] }) {
  const [scope, setScope] = useState<MapScope>('SK')
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const activeBounds = useMemo(() => {
    const base = SCOPES[scope]
    if (scope === 'SK' && pins.some((p) => p.lng < 16.5 || p.lng > 23.0 || p.lat < 47.4 || p.lat > 50.0)) {
      return SCOPES.EU
    }
    return base
  }, [scope, pins])

  const projectedPins = useMemo(
    () => pins.map((pin) => ({ ...pin, ...projectPoint(pin.lat, pin.lng, activeBounds) })),
    [pins, activeBounds]
  )

  const selectedPin = projectedPins.find((p) => p.id === selectedId) ?? projectedPins[0] ?? null

  return (
    <div
      style={{
        width: '100%',
        minWidth: 0,
        display: 'block',
        borderRadius: '16px',
        overflow: 'hidden',
        border: '1px solid rgba(255,255,255,0.14)',
        background: 'linear-gradient(180deg, rgba(20,18,24,0.98) 0%, rgba(10,10,12,1) 100%)',
        boxSizing: 'border-box',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px',
          padding: '12px 14px',
          borderBottom: '1px solid rgba(255,255,255,0.1)',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <strong style={{ fontSize: '14px' }}>Mapa koncertov ({pins.length})</strong>
          <span style={{ fontSize: '11px', color: '#D4D4D8', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <span style={{ width: 8, height: 8, borderRadius: 999, background: '#E11D48' }} />
            Odohrané
          </span>
          <span style={{ fontSize: '11px', color: '#D4D4D8', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <span style={{ width: 8, height: 8, borderRadius: 999, background: '#4ADE80' }} />
            Budeme hrať
          </span>
        </div>

        <div
          style={{
            display: 'inline-flex',
            padding: '2px',
            borderRadius: '9px',
            border: '1px solid rgba(255,255,255,0.14)',
            backgroundColor: 'rgba(255,255,255,0.04)',
          }}
        >
          {(['SK', 'EU'] as MapScope[]).map((key) => {
            const active = scope === key
            return (
              <button
                key={key}
                type="button"
                onClick={() => setScope(key)}
                style={{
                  padding: '4px 10px',
                  borderRadius: '7px',
                  border: 'none',
                  fontSize: '11px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  color: active ? '#FFFFFF' : 'rgba(255,255,255,0.65)',
                  backgroundColor: active ? 'rgba(225,29,72,0.35)' : 'transparent',
                }}
              >
                {key}
              </button>
            )
          })}
        </div>
      </div>

      {/* Pevný responzívny box, aby sa SVG nikdy nescvrklo na 0px */}
      <div style={{ width: '100%', height: '270px', position: 'relative' }}>
        <svg
          viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label="Mapa krajov Slovenska s koncertmi"
          style={{
            width: '100%',
            height: '100%',
            display: 'block',
            background: 'radial-gradient(circle at 52% 48%, rgba(225,29,72,0.15), rgba(10,10,12,0.98) 72%)',
          }}
        >
          {REGIONS.map((region) => {
            const pathD = ringToPath(region.poly, activeBounds)
            const labelPt = projectPoint(region.labelPos[1], region.labelPos[0], activeBounds)
            const hasPinInRegion = projectedPins.some(
              (p) => Math.hypot(p.x - labelPt.x, p.y - labelPt.y) < 95
            )

            return (
              <g key={region.id}>
                <path
                  d={pathD}
                  fill={hasPinInRegion ? 'rgba(225,29,72,0.13)' : 'rgba(255,255,255,0.04)'}
                  stroke="rgba(255,255,255,0.28)"
                  strokeWidth="1.5"
                />
                <text
                  x={labelPt.x}
                  y={labelPt.y}
                  textAnchor="middle"
                  fontSize="10"
                  letterSpacing="0.08em"
                  fill="rgba(255,255,255,0.42)"
                  fontFamily="system-ui, sans-serif"
                >
                  {region.label}
                </text>
              </g>
            )
          })}

          {projectedPins.map((pin) => {
            const isSelected = selectedPin?.id === pin.id
            const color = pin.isPlayed ? '#E11D48' : '#4ADE80'

            return (
              <g
                key={pin.id}
                transform={`translate(${pin.x}, ${pin.y})`}
                onClick={() => setSelectedId(pin.id)}
                style={{ cursor: 'pointer' }}
              >
                {isSelected && (
                  <circle r="18" fill="none" stroke={color} strokeOpacity="0.45" strokeWidth="2" />
                )}
                <circle r={isSelected ? 9.5 : 7.5} fill={color} stroke="#0A0A0C" strokeWidth="2.5" />
                <text
                  x="0"
                  y={isSelected ? -16 : -13}
                  textAnchor="middle"
                  fontSize="12"
                  fontWeight="700"
                  fill="#FFFFFF"
                  paintOrder="stroke"
                  stroke="#0A0A0C"
                  strokeWidth="4"
                >
                  {pin.location.split(',')[0]}
                </text>
              </g>
            )
          })}
        </svg>
      </div>

      {selectedPin && (
        <div
          style={{
            padding: '10px 14px',
            borderTop: '1px solid rgba(255,255,255,0.1)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '10px',
            fontSize: '12px',
          }}
        >
          <div style={{ minWidth: 0 }}>
            <strong style={{ color: '#FFFFFF', fontSize: '13px' }}>{selectedPin.title}</strong>
            <div style={{ color: 'rgba(255,255,255,0.68)' }}>
              {selectedPin.location} · {new Date(selectedPin.eventDate).toLocaleDateString('sk-SK')}
            </div>
          </div>
          <span
            style={{
              fontSize: '11px',
              fontWeight: 700,
              color: selectedPin.isPlayed ? '#FDA4AF' : '#4ADE80',
              whiteSpace: 'nowrap',
            }}
          >
            {selectedPin.isPlayed ? 'Odohrané' : 'Budeme hrať'}
          </span>
        </div>
      )}
    </div>
  )
}
