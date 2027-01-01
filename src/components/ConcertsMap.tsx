import { useEffect, useRef } from 'react'
import L from 'leaflet'

export interface ConcertMapPin {
  id: string
  title: string
  location: string
  eventDate: string
  lat: number
  lng: number
  isPlayed: boolean
}

export function ConcertsMap({ pins }: { pins: ConcertMapPin[] }) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null)
  const mapInstanceRef = useRef<L.Map | null>(null)
  const markersLayerRef = useRef<L.LayerGroup | null>(null)

  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return

    const map = L.map(mapContainerRef.current, {
      center: [48.669, 19.699],
      zoom: 7,
      zoomControl: true,
    })

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 18,
    }).addTo(map)

    const layer = L.layerGroup().addTo(map)
    mapInstanceRef.current = map
    markersLayerRef.current = layer

    return () => {
      map.remove()
      mapInstanceRef.current = null
      markersLayerRef.current = null
    }
  }, [])

  useEffect(() => {
    const map = mapInstanceRef.current
    const layer = markersLayerRef.current
    if (!map || !layer) return

    layer.clearLayers()

    if (pins.length === 0) {
      map.setView([48.669, 19.699], 7)
      return
    }

    const bounds: L.LatLngTuple[] = []

    for (const pin of pins) {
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
          <strong>${pin.title}</strong><br/>
          <span>${pin.location}</span><br/>
          <small>${formattedDate} · <b>${statusLabel}</b></small>
        </div>`
      )

      marker.addTo(layer)
      bounds.push([pin.lat, pin.lng])
    }

    if (bounds.length === 1) {
      map.setView(bounds[0], 11)
    } else {
      map.fitBounds(bounds, { padding: [32, 32] })
    }
  }, [pins])

  return (
    <div
      style={{
        borderRadius: '14px',
        overflow: 'hidden',
        border: '1px solid rgba(255,255,255,0.14)',
        backgroundColor: '#121216',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          padding: '10px 14px',
          borderBottom: '1px solid rgba(255,255,255,0.1)',
          fontSize: '12px',
          color: '#E4E4E7',
          flexWrap: 'wrap',
        }}
      >
        <strong style={{ fontSize: '13px' }}>Mapa koncertov</strong>
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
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
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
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
          width: '100%',
          filter: 'invert(92%) hue-rotate(180deg) brightness(95%) contrast(90%)',
        }}
      />
    </div>
  )
}
