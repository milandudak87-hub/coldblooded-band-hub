import { useEffect, useRef } from 'react'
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

export function ConcertsMap({ pins }: { pins: ConcertMapPin[] }) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null)
  const mapInstanceRef = useRef<L.Map | null>(null)
  const markersLayerRef = useRef<L.LayerGroup | null>(null)
  const pinsRef = useRef<ConcertMapPin[]>(pins)
  pinsRef.current = pins

  const fitPins = (map: L.Map, layer: L.LayerGroup, currentPins: ConcertMapPin[]) => {
    layer.clearLayers()

    if (currentPins.length === 0) {
      map.setView(DEFAULT_CENTER, DEFAULT_ZOOM, { animate: false })
      return
    }

    const bounds: L.LatLngTuple[] = []

    for (const pin of currentPins) {
      const color = pin.isPlayed ? '#E11D48' : '#22C55E'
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
        `<div style="color:#111;min-width:150px;">
          <strong>${escapeHtml(pin.title)}</strong><br/>
          <span>${escapeHtml(pin.location)}</span><br/>
          <small>${escapeHtml(formattedDate)} · <b>${statusLabel}</b></small>
        </div>`
      )

      marker.addTo(layer)
      bounds.push([pin.lat, pin.lng])
    }

    if (bounds.length === 1) {
      map.setView(bounds[0], 11, { animate: false })
    } else {
      map.fitBounds(bounds, { padding: [32, 32], animate: false })
    }
  }

  useEffect(() => {
    const container = mapContainerRef.current
    if (!container) return

    let disposed = false
    let rafId = 0
    let timerFast = 0
    let timerSlow = 0

    const initOrSync = () => {
      if (disposed) return
      if (container.clientWidth === 0 || container.clientHeight === 0) return

      if (!mapInstanceRef.current) {
        const map = L.map(container, {
          center: DEFAULT_CENTER,
          zoom: DEFAULT_ZOOM,
          zoomControl: true,
        })

        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '&copy; OpenStreetMap',
          maxZoom: 18,
        }).addTo(map)

        const layer = L.layerGroup().addTo(map)
        mapInstanceRef.current = map
        markersLayerRef.current = layer
        fitPins(map, layer, pinsRef.current)
      }

      const map = mapInstanceRef.current
      if (!map) return

      window.cancelAnimationFrame(rafId)
      window.clearTimeout(timerFast)
      window.clearTimeout(timerSlow)

      rafId = window.requestAnimationFrame(() => {
        if (disposed) return
        map.invalidateSize({ animate: false })
      })
      timerFast = window.setTimeout(() => {
        if (disposed) return
        map.invalidateSize({ animate: false })
      }, 180)
      timerSlow = window.setTimeout(() => {
        if (disposed) return
        map.invalidateSize({ animate: false })
      }, 450)
    }

    initOrSync()

    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => initOrSync())
        : null

    resizeObserver?.observe(container)

    const onViewportChange = () => initOrSync()
    window.addEventListener('resize', onViewportChange)
    window.addEventListener('orientationchange', onViewportChange)

    return () => {
      disposed = true
      window.cancelAnimationFrame(rafId)
      window.clearTimeout(timerFast)
      window.clearTimeout(timerSlow)
      resizeObserver?.disconnect()
      window.removeEventListener('resize', onViewportChange)
      window.removeEventListener('orientationchange', onViewportChange)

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

    fitPins(map, layer, pins)
    const timer = window.setTimeout(() => {
      map.invalidateSize({ animate: false })
    }, 60)

    return () => window.clearTimeout(timer)
  }, [pins])

  return (
    <div
      style={{
        width: '100%',
        maxWidth: '100%',
        minWidth: 0,
        borderRadius: '14px',
        overflow: 'hidden',
        border: '1px solid rgba(255,255,255,0.14)',
        backgroundColor: '#121216',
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
        <strong style={{ fontSize: '13px' }}>Mapa koncertov</strong>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', whiteSpace: 'nowrap' }}>
            <span
              style={{
                width: '10px',
                height: '10px',
                borderRadius: '999px',
                backgroundColor: '#E11D48',
                display: 'inline-block',
              }}
            />
            Odohrané
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', whiteSpace: 'nowrap' }}>
            <span
              style={{
                width: '10px',
                height: '10px',
                borderRadius: '999px',
                backgroundColor: '#22C55E',
                display: 'inline-block',
              }}
            />
            Budeme hrať
          </span>
        </div>
      </div>

      <div
        ref={mapContainerRef}
        style={{
          height: '290px',
          minHeight: '290px',
          width: '100%',
          maxWidth: '100%',
          position: 'relative',
          overflow: 'hidden',
          filter: 'invert(92%) hue-rotate(180deg) brightness(95%) contrast(90%)',
        }}
      />
    </div>
  )
}
