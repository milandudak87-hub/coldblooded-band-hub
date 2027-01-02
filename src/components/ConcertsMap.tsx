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

// Hrubý orez pre strednú Európu (SK / CZ / AT / HU / PL) – presný na prehľad koncertov
const BOUNDS = {
  minLng: 11.5,
  maxLng: 24.5,
  minLat: 45.8,
  maxLat: 51.4,
}

const WIDTH = 640
const HEIGHT = 300

function projectToSvg(lat: number, lng: number) {
  const clampedLng = Math.max(BOUNDS.minLng, Math.min(BOUNDS.maxLng, lng))
  const clampedLat = Math.max(BOUNDS.minLat, Math.min(BOUNDS.maxLat, lat))

  const x = ((clampedLng - BOUNDS.minLng) / (BOUNDS.maxLng - BOUNDS.minLng)) * WIDTH
  const y = HEIGHT - ((clampedLat - BOUNDS.minLat) / (BOUNDS.maxLat - BOUNDS.minLat)) * HEIGHT
  return { x, y }
}

// Zjednodušený obrys Slovenska pre orientáciu v tmavom štýle
const SLOVAKIA_OUTLINE =
  'M 164 218 L 222 198 L 296 184 L 385 162 L 478 145 L 555 168 L 598 205 L 585 246 L 520 264 L 448 258 L 368 268 L 282 260 L 204 248 Z'

export function ConcertsMap({ pins }: { pins: ConcertMapPin[] }) {
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const projectedPins = useMemo(
    () =>
      pins.map((pin) => ({
        ...pin,
        ...projectToSvg(pin.lat, pin.lng),
      })),
    [pins]
  )

  const selectedPin =
    projectedPins.find((p) => p.id === selectedId) ?? projectedPins[0] ?? null

  return (
    <div
      style={{
        width: '100%',
        borderRadius: '14px',
        overflow: 'hidden',
        border: '1px solid rgba(255,255,255,0.14)',
        backgroundColor: '#0A0A0C',
        boxSizing: 'border-box',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px',
          padding: '10px 14px',
          borderBottom: '1px solid rgba(255,255,255,0.1)',
          fontSize: '12px',
          color: '#E4E4E7',
          flexWrap: 'wrap',
        }}
      >
        <strong style={{ fontSize: '13px', letterSpacing: '0.02em' }}>
          Mapa koncertov ({pins.length})
        </strong>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <span
              style={{
                width: '9px',
                height: '9px',
                borderRadius: '999px',
                backgroundColor: '#E11D48',
              }}
            />
            Odohrané
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <span
              style={{
                width: '9px',
                height: '9px',
                borderRadius: '999px',
                backgroundColor: '#4ADE80',
              }}
            />
            Budeme hrať
          </span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label="Mapa koncertov COLDBLOODED Hub"
        style={{
          display: 'block',
          width: '100%',
          height: '220px',
          background:
            'radial-gradient(circle at 50% 45%, rgba(225,29,72,0.12), rgba(10,10,12,0.98) 72%)',
        }}
      >
        {/* Jemná mriežka */}
        {[60, 120, 180, 240].map((y) => (
          <line
            key={`h-${y}`}
            x1={0}
            y1={y}
            x2={WIDTH}
            y2={y}
            stroke="rgba(255,255,255,0.05)"
            strokeDasharray="4 6"
          />
        ))}
        {[120, 240, 360, 480].map((x) => (
          <line
            key={`v-${x}`}
            x1={x}
            y1={0}
            x2={x}
            y2={HEIGHT}
            stroke="rgba(255,255,255,0.05)"
            strokeDasharray="4 6"
          />
        ))}

        {/* Silueta regiónu */}
        <path
          d={SLOVAKIA_OUTLINE}
          fill="rgba(255,255,255,0.04)"
          stroke="rgba(255,255,255,0.22)"
          strokeWidth="1.5"
        />

        {/* Piny koncertov */}
        {projectedPins.map((pin) => {
          const isSelected = selectedPin?.id === pin.id
          const fill = pin.isPlayed ? '#E11D48' : '#4ADE80'

          return (
            <g
              key={pin.id}
              transform={`translate(${pin.x}, ${pin.y})`}
              onClick={() => setSelectedId(pin.id)}
              style={{ cursor: 'pointer' }}
            >
              {isSelected && (
                <circle
                  r={15}
                  fill="none"
                  stroke={fill}
                  strokeOpacity={0.45}
                  strokeWidth="2"
                />
              )}
              <circle
                r={isSelected ? 8 : 6.5}
                fill={fill}
                stroke="#0A0A0C"
                strokeWidth="2"
              />
            </g>
          )
        })}
      </svg>

      {selectedPin ? (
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
            <strong style={{ color: '#FFFFFF' }}>{selectedPin.title}</strong>
            <div style={{ color: 'rgba(255,255,255,0.68)' }}>
              {selectedPin.location} ·{' '}
              {new Date(selectedPin.eventDate).toLocaleDateString('sk-SK')}
            </div>
          </div>
          <span
            style={{
              fontSize: '11px',
              fontWeight: 600,
              color: selectedPin.isPlayed ? '#FDA4AF' : '#4ADE80',
              whiteSpace: 'nowrap',
            }}
          >
            {selectedPin.isPlayed ? 'Odohrané' : 'Budeme hrať'}
          </span>
        </div>
      ) : (
        <div
          style={{
            padding: '10px 14px',
            borderTop: '1px solid rgba(255,255,255,0.1)',
            fontSize: '12px',
            color: 'rgba(255,255,255,0.6)',
          }}
        >
          Žiadne koncerty so súradnicami.
        </div>
      )}
    </div>
  )
}
