import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

export interface ConcertMapPin {
  id: string
  title: string
  location: string
  eventDate: string
  lat: number
  lng: number
  isPlayed: boolean
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

const DEFAULT_CENTER: L.LatLngTuple = [48.669, 19.699]
const DEFAULT_ZOOM = 7

const TILE_LAYERS = [
  'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
  'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
]

export function ConcertsMap({ pins }: { pins: ConcertMapPin[] }) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null)
  const mapInstanceRef = useRef<L.Map | null>(null)
  const markersLayerRef = useRef<L.LayerGroup | null>(null)
  const pinsRef = useRef<ConcertMapPin[]>(pins)
  pinsRef.current = pins

  const [selectedPin, setSelectedPin] = useState<ConcertMapPin | null>(null)
  const [tileWarning, setTileWarning] = useState<string | null>(null)
  const [mapReady, setMapReady] = useState(false)

  const renderPins = (map: L.Map, layer: L.LayerGroup, currentPins: ConcertMapPin[]) => {
    layer.clearLayers()

    if (currentPins.length === 0) {
      map.setView(DEFAULT_CENTER, DEFAULT_ZOOM, { animate: false })
      return
    }

    const bounds: L.LatLngTuple[] = []

    for (const pin of currentPins) {
      const color = pin.isPlayed ? '#E11D48' : '#4ADE80'
      const statusLabel = pin.isPlayed ? 'Odohrané' : 'Budeme hrať'

      const marker = L.circleMarker([pin.lat, pin.lng], {
        radius: 9,
        color: '#FFFFFF',
        weight: 2,
        fillColor: color,
        fillOpacity: 0.95,
      })

      const formattedDate = new Date(pin.eventDate).toLocaleDateString('sk-SK')
      marker.bindPopup(
        `<div style="color:#111;min-width:155px;font-family:system-ui,sans-serif;">
          <strong>${escapeHtml(pin.title)}</strong><br/>
          <span>${escapeHtml(pin.location)}</span><br/>
          <small>${escapeHtml(formattedDate)} · <b>${statusLabel}</b></small>
        </div>`
      )

      marker.on('click', () => {
        setSelectedPin(pin)
      })

      marker.addTo(layer)
      bounds.push([pin.lat, pin.lng])
    }

    if (bounds.length === 1) {
      map.setView(bounds[0], 11, { animate: false })
    } else {
      map.fitBounds(bounds, { padding: [32, 32], maxZoom: 11, animate: false })
    }
  }

  useEffect(() => {
    const container = mapContainerRef.current
    if (!container) return

    let disposed = false
    let rafId = 0
    let errorCount = 0
    let fallbackAdded = false

    const syncSize = () => {
      const map = mapInstanceRef.current
      if (!map || disposed) return
      window.cancelAnimationFrame(rafId)
      rafId = window.requestAnimationFrame(() => {
        if (!disposed && mapInstanceRef.current) {
          mapInstanceRef.current.invalidateSize({ animate: false })
        }
      })
    }

    const mountMap = () => {
      if (disposed || mapInstanceRef.current) return
      if (container.clientWidth === 0 || container.clientHeight === 0) return

      const map = L.map(container, {
        center: DEFAULT_CENTER,
        zoom: DEFAULT_ZOOM,
        zoomControl: true,
        attributionControl: true,
      })

      const addLayer = (url: string, isFallback: boolean) => {
        const layer = L.tileLayer(url, {
          attribution: isFallback ? '&copy; OpenStreetMap' : '&copy; CARTO',
          maxZoom: 19,
          subdomains: 'abcd',
        })

        layer.on('tileerror', () => {
          if (disposed) return
          errorCount += 1
          if (!isFallback && !fallbackAdded && errorCount >= 4) {
            fallbackAdded = true
            map.removeLayer(layer)
            addLayer(TILE_LAYERS[1], true)
          } else if (isFallback && errorCount >= 8) {
            setTileWarning('Dlaždice mapy sa nepodarilo načítať (skontroluj pripojenie alebo CSP).')
          }
        })

        layer.addTo(map)
      }

      addLayer(TILE_LAYERS[0], false)

      const markers = L.layerGroup().addTo(map)
      mapInstanceRef.current = map
      markersLayerRef.current = markers

      renderPins(map, markers, pinsRef.current)
      setMapReady(true)
      syncSize()
      window.setTimeout(syncSize, 250)
      window.setTimeout(syncSize, 700)
    }

    mountMap()

    const observer =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            if (!mapInstanceRef.current) {
              mountMap()
            } else {
              syncSize()
            }
          })
        : null

    observer?.observe(container)

    const onResize = () => {
      if (!mapInstanceRef.current) mountMap()
      else syncSize()
    }

    window.addEventListener('resize', onResize)
    window.addEventListener('orientationchange', onResize)

    return () => {
      disposed = true
      window.cancelAnimationFrame(rafId)
      observer?.disconnect()
      window.removeEventListener('resize', onResize)
      window.removeEventListener('orientationchange', onResize)

      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove()
        mapInstanceRef.current = null
        markersLayerRef.current = null
      }
    }
  }, [])

  useEffect(() => {
    const map = mapInstanceRef.current
    const layer = markersLayerRef.current
    if (!map || !layer) return

    renderPins(map, layer, pins)
    map.invalidateSize({ animate: false })
  }, [pins])

  const activePin = selectedPin ?? pins[0] ?? null

  return (
    <div
      style={{
        width: '100%',
        minWidth: 0,
        display: 'block',
        borderRadius: '16px',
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
          padding: '11px 14px',
          borderBottom: '1px solid rgba(255,255,255,0.1)',
          fontSize: '12px',
          color: '#E4E4E7',
          flexWrap: 'wrap',
        }}
      >
        <strong style={{ fontSize: '13px' }}>Mapa koncertov ({pins.length})</strong>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ width: 9, height: 9, borderRadius: 999, backgroundColor: '#E11D48' }} />
            Odohrané
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ width: 9, height: 9, borderRadius: 999, backgroundColor: '#4ADE80' }} />
            Budeme hrať
          </span>
        </div>
      </div>

      <div
        ref={mapContainerRef}
        style={{
          width: '100%',
          height: '280px',
          minHeight: '280px',
          position: 'relative',
          backgroundColor: '#111216',
        }}
      />

      {!mapReady && (
        <div style={{ padding: '8px 14px', fontSize: '12px', color: 'rgba(255,255,255,0.65)' }}>
          Inicializujem mapu…
        </div>
      )}

      {tileWarning && (
        <div style={{ padding: '8px 14px', fontSize: '12px', color: '#FCA5A5', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
          {tileWarning}
        </div>
      )}

      {activePin && (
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
            <strong style={{ color: '#FFFFFF' }}>{activePin.title}</strong>
            <div style={{ color: 'rgba(255,255,255,0.68)' }}>
              {activePin.location} · {new Date(activePin.eventDate).toLocaleDateString('sk-SK')}
            </div>
          </div>
          <span
            style={{
              fontSize: '11px',
              fontWeight: 700,
              color: activePin.isPlayed ? '#FDA4AF' : '#4ADE80',
              whiteSpace: 'nowrap',
            }}
          >
            {activePin.isPlayed ? 'Odohrané' : 'Budeme hrať'}
          </span>
        </div>
      )}
    </div>
  )
}
