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
  { label: string; minLng: number; maxLng: number; minLat: number; maxLat: number }
> = {
  SK: {
    label: 'Slovensko',
    minLng: 16.6,
    maxLng: 22.8,
    minLat: 47.55,
    maxLat: 49.85,
  },
  EU: {
    label: 'Stredná Európa',
    minLng: 11.8,
    maxLng: 24.4,
    minLat: 45.9,
    maxLat: 51.6,
  },
}

const VIEW_W = 800
const VIEW_H = 380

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
  coords: Array<[number, number]>, // [lng, lat]
  bounds: { minLng: number; maxLng: number; minLat: number; maxLat: number }
): string {
  return coords
    .map(([lng, lat], idx) => {
      const { x, y } = projectPoint(lat, lng, bounds)
      return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`
    })
    .join(' ') + ' Z'
}

// Zjednodušené, ale geograficky verné polygonové obrysy [lng, lat]
const SLOVAKIA_POLY: Array<[number, number]> = [
  [17.05, 48.13], [16.84, 48.38], [17.13, 48.72], [17.56, 48.85], [18.12, 48.96],
  [18.55, 49.18], [18.86, 49.42], [19.22, 49.61], [19.65, 49.55], [20.12, 49.41],
  [20.68, 49.36], [21.12, 49.42], [21.62, 49.28], [22.15, 49.12], [22.56, 48.95],
  [22.34, 48.62], [22.12, 48.38], [21.55, 48.36], [20.92, 48.52], [20.42, 48.46],
  [19.86, 48.18], [19.25, 48.05], [18.68, 47.82], [18.14, 47.74], [17.64, 47.76],
  [17.28, 47.95],
]

const CZECHIA_POLY: Array<[number, number]> = [
  [12.1, 50.3], [12.9, 50.9], [14.3, 51.05], [15.1, 50.95], [16.1, 50.6],
  [16.9, 50.35], [17.9, 49.9], [18.85, 49.55], [18.1, 49.1], [17.2, 48.75],
  [16.0, 48.65], [14.9, 48.75], [13.8, 48.9], [12.9, 49.5],
]

const HUNGARY_POLY: Array<[number, number]> = [
  [16.15, 46.9], [17.2, 47.85], [18.1, 47.72], [19.3, 48.02], [20.5, 48.42],
  [21.6, 48.34], [22.4, 48.32], [22.85, 47.95], [21.8, 47.2], [21.2, 46.3],
  [19.8, 46.1], [18.6, 45.85], [17.2, 46.1], [16.4, 46.5],
]

const AUSTRIA_POLY: Array<[number, number]> = [
  [9.6, 47.2], [11.4, 47.4], [12.9, 47.6], [14.2, 48.5], [15.5, 48.7],
  [16.9, 48.65], [17.1, 48.1], [16.2, 46.9], [14.8, 46.5], [13.2, 46.6],
  [11.3, 46.8],
]

const REF_CITIES: Array<{ name: string; lat: number; lng: number; scopes: MapScope[] }> = [
  { name: 'BA', lat: 48.1486, lng: 17.1077, scopes: ['SK', 'EU'] },
  { name: 'ZA', lat: 49.2231, lng: 18.7394, scopes: ['SK'] },
  { name: 'BB', lat: 48.7363, lng: 19.1462, scopes: ['SK'] },
  { name: 'KE', lat: 48.7164, lng: 21.2611, scopes: ['SK', 'EU'] },
  { name: 'PRG', lat: 50.0755, lng: 14.4378, scopes: ['EU'] },
  { name: 'VIE', lat: 48.2082, lng: 16.3738, scopes: ['EU'] },
  { name: 'BUD', lat: 47.4979, lng: 19.0402, scopes: ['EU'] },
]

export function ConcertsMap({ pins }: { pins: ConcertMapPin[] }) {
  const [scope, setScope] = useState<MapScope>('SK')
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const activeBounds = useMemo(() => {
    const base = SCOPES[scope]
    if (pins.length === 0) return base

    // Ak sú piny výrazne mimo aktuálneho rozsahu, automaticky rozširuj na EU
    const hasOutOfSk = pins.some(
      (p) => p.lng < 16.5 || p.lng > 23.0 || p.lat < 47.4 || p.lat > 50.0
    )
    if (scope === 'SK' && hasOutOfSk) {
      return SCOPES.EU
    }
    return base
  }, [scope, pins])

  const projectedPins = useMemo(
    () =>
      pins.map((pin) => ({
        ...pin,
        ...projectPoint(pin.lat, pin.lng, activeBounds),
      })),
    [pins, activeBounds]
  )

  const selectedPin =
    projectedPins.find((p) => p.id === selectedId) ?? projectedPins[0] ?? null

  const skPath = useMemo(() => ringToPath(SLOVAKIA_POLY, activeBounds), [activeBounds])
  const czPath = useMemo(() => ringToPath(CZECHIA_POLY, activeBounds), [activeBounds])
  const huPath = useMemo(() => ringToPath(HUNGARY_POLY, activeBounds), [activeBounds])
  const atPath = useMemo(() => ringToPath(AUSTRIA_POLY, activeBounds), [activeBounds])

  return (
    <div
      style={{
        width: '100%',
        minWidth: 0,
        borderRadius: '16px',
        overflow: 'hidden',
        border: '1px solid rgba(255,255,255,0.14)',
        background:
          'linear-gradient(180deg, rgba(18,18,24,0.98) 0%, rgba(10,10,12,1) 100%)',
        boxSizing: 'border-box',
      }}
    >
      {/* Horný panel */}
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
          <strong style={{ fontSize: '14px', letterSpacing: '0.02em' }}>
            Mapa koncertov ({pins.length})
          </strong>
          <div style={{ display: 'inline-flex', gap: '10px', fontSize: '11px', color: '#D4D4D8' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
              <span
                style={{
                  width: '8px',
                  height: '8px',
                  borderRadius: '999px',
                  backgroundColor: '#E11D48',
                  boxShadow: '0 0 8px rgba(225,29,72,0.8)',
                }}
              />
              Odohrané
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
              <span
                style={{
                  width: '8px',
                  height: '8px',
                  borderRadius: '999px',
                  backgroundColor: '#4ADE80',
                  boxShadow: '0 0 8px rgba(74,222,128,0.75)',
                }}
              />
              Budeme hrať
            </span>
          </div>
        </div>

        {/* Prepínač rozsahu */}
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

      {/* SVG mapa */}
      <div style={{ position: 'relative', width: '100%' }}>
        <svg
          viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
          role="img"
          aria-label="Mapa koncertov COLDBLOODED Hub"
          style={{
            display: 'block',
            width: '100%',
            height: 'auto',
            aspectRatio: '800 / 380',
            minHeight: '220px',
            maxHeight: '380px',
            background:
              'radial-gradient(circle at 52% 48%, rgba(225,29,72,0.14), rgba(10,10,12,0.98) 70%)',
          }}
        >
          <defs>
            <pattern id="cbGrid" width="40" height="40" patternUnits="userSpaceOnUse">
              <path
                d="M 40 0 L 0 0 0 40"
                fill="none"
                stroke="rgba(255,255,255,0.045)"
                strokeWidth="1"
              />
            </pattern>
          </defs>

          <rect width={VIEW_W} height={VIEW_H} fill="url(#cbGrid)" />

          {/* Susedné krajiny */}
          <path d={czPath} fill="rgba(255,255,255,0.025)" stroke="rgba(255,255,255,0.12)" strokeWidth="1.2" />
          <path d={atPath} fill="rgba(255,255,255,0.025)" stroke="rgba(255,255,255,0.12)" strokeWidth="1.2" />
          <path d={huPath} fill="rgba(255,255,255,0.025)" stroke="rgba(255,255,255,0.12)" strokeWidth="1.2" />

          {/* Zvýraznené Slovensko */}
          <path
            d={skPath}
            fill="rgba(225,29,72,0.09)"
            stroke="rgba(255,255,255,0.34)"
            strokeWidth="1.8"
          />

          {/* Orientačné mestá */}
          {REF_CITIES.filter((c) => c.scopes.includes(scope) || activeBounds === SCOPES.EU).map(
            (city) => {
              const pt = projectPoint(city.lat, city.lng, activeBounds)
              return (
                <g key={city.name} transform={`translate(${pt.x}, ${pt.y})`}>
                  <circle r="2.3" fill="rgba(255,255,255,0.38)" />
                  <text
                    x="6"
                    y="3"
                    fontSize="10"
                    fill="rgba(255,255,255,0.42)"
                    fontFamily="system-ui, sans-serif"
                  >
                    {city.name}
                  </text>
                </g>
              )
            }
          )}

          {/* Piny koncertov */}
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
                  <circle
                    r="18"
                    fill="none"
                    stroke={color}
                    strokeOpacity="0.45"
                    strokeWidth="2"
                  />
                )}
                <circle
                  r={isSelected ? 9.5 : 7.5}
                  fill={color}
                  stroke="#0A0A0C"
                  strokeWidth="2.5"
                />
                <text
                  x="0"
                  y={isSelected ? -16 : -13}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fill="#FFFFFF"
                  paintOrder="stroke"
                  stroke="#0A0A0C"
                  strokeWidth="3.5"
                >
                  {pin.location.split(',')[0]}
                </text>
              </g>
            )
          })}
        </svg>
      </div>

      {/* Detail vybraného koncertu + rýchle prepínanie */}
      <div
        style={{
          padding: '10px 14px',
          borderTop: '1px solid rgba(255,255,255,0.1)',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
        }}
      >
        {selectedPin ? (
          <div
            style={{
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
        ) : (
          <div style={{ fontSize: '12px', color: 'rgba(255,255,255,0.6)' }}>
            Žiadne koncerty so súradnicami.
          </div>
        )}

        {projectedPins.length > 1 && (
          <div style={{ display: 'flex', gap: '6px', overflowX: 'auto', paddingBottom: '2px' }}>
            {projectedPins.map((pin) => {
              const active = selectedPin?.id === pin.id
              return (
                <button
                  key={pin.id}
                  type="button"
                  onClick={() => setSelectedId(pin.id)}
                  style={{
                    flexShrink: 0,
                    padding: '5px 9px',
                    borderRadius: '999px',
                    border: active
                      ? '1px solid rgba(255,255,255,0.45)'
                      : '1px solid rgba(255,255,255,0.12)',
                    backgroundColor: active
                      ? 'rgba(255,255,255,0.12)'
                      : 'rgba(255,255,255,0.03)',
                    color: '#FFFFFF',
                    fontSize: '11px',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  <span
                    style={{
                      width: '7px',
                      height: '7px',
                      borderRadius: '999px',
                      backgroundColor: pin.isPlayed ? '#E11D48' : '#4ADE80',
                    }}
                  />
                  {pin.location.split(',')[0] || pin.title}
                </button>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
