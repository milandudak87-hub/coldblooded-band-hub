
import { useCallback, useEffect, useRef, useState } from 'react'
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
const OSM_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'

export function ConcertsMap({ pins }: { pins: ConcertMapPin[] }) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null)
  const mapInstanceRef = useRef<L.Map | null>(null)
  const markersLayerRef = useRef<L.LayerGroup | null>(null)
  const markerByIdRef = useRef>(new Map())
  const pinsRef = useRef<ConcertMapPin[]>(pins)
  pinsRef.current = pins

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [tileWarning, setTileWarning] = useState<string | null>(null)
  const [mapReady, setMapReady] = useState(false)

  const fitToPins = useCallback((map: L.Map, currentPins: ConcertMapPin[]) => {
    if (currentPins.length === 0) {
      map.setView(DEFAULT_CENTER, DEFAULT_ZOOM, { animate: false })
      return
    }

    const bounds: L.LatLngTuple[] = currentPins.map((p) => [p.lat, p.lng])
    if (bounds.length === 1) {
      map.setView(bounds[0], 11, { animate: false })
    } else {
      map.fitBounds(bounds, {
        paddingTopLeft: [36, 72],
        paddingBottomRight: [36, 36],
        maxZoom: 10,
        animate: false,
      })
    }
  }, [])

  const renderPins = useCallback(
    (map: L.Map, layer: L.LayerGroup, currentPins: ConcertMapPin[], focusId: string | null) => {
      layer.clearLayers()
      markerByIdRef.current.clear()

      if (currentPins.length === 0) {
        map.setView(DEFAULT_CENTER, DEFAULT_ZOOM, { animate: false })
        return
      }

      for (const pin of currentPins) {
        const isSelected = focusId === pin.id
        const color = pin.isPlayed ? '#E11D48' : '#4ADE80'
        const statusLabel = pin.isPlayed ? 'Odohrané' : 'Budeme hrať'

        const marker = L.circleMarker([pin.lat, pin.lng], {
          radius: isSelected ? 10 : 8.5,
          color: '#FFFFFF',
          weight: isSelected ? 2.5 : 2,
          fillColor: color,
          fillOpacity: 0.95,
        })

        const formattedDate = new Date(pin.eventDate).toLocaleDateString('sk-SK')
        marker.bindPopup(
          `<div style="color:#F4F4F5;background:#111216;padding:2px 4px;min-width:160px;font-family:system-ui,sans-serif;line-height:1.45;">
            <strong style="color:#FFFFFF;font-size:13px;">${escapeHtml(pin.title)}</strong><br/>
            <span style="color:#D4D4D8;font-size:12px;">${escapeHtml(pin.location)}</span><br/>
            <small style="color:#FDA4AF;font-size:11px;">${escapeHtml(formattedDate)} · <b>${statusLabel}</b></small>
          </div>`,
          { className: 'coldblooded-popup', closeButton: true }
        )

        marker.on('click', () => {
          setSelectedId(pin.id)
        })

        marker.addTo(layer)
        markerByIdRef.current.set(pin.id, marker)
      }

      fitToPins(map, currentPins)
    },
    [fitToPins]
  )

  useEffect(() => {
    const container = mapContainerRef.current
    if (!container) return

    let disposed = false
    let rafId = 0
    let errorCount = 0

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

      const layer = L.tileLayer(OSM_TILE_URL, {
        attribution: '&copy; OpenStreetMap',
        maxZoom: 19,
      })

      layer.on('tileerror', () => {
        if (disposed) return
        errorCount += 1
        if (errorCount >= 6) {
          setTileWarning('Dlaždice mapy sa nepodarilo načítať (skontroluj pripojenie alebo CSP).')
        }
      })

      layer.addTo(map)

      const markers = L.layerGroup().addTo(map)
      mapInstanceRef.current = map
      markersLayerRef.current = markers

      const initialPins = pinsRef.current
      const initialId = initialPins[0]?.id ?? null
      setSelectedId((prev) => prev ?? initialId)
      renderPins(map, markers, initialPins, initialId)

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
        markerByIdRef.current.clear()
      }
    }
  }, [renderPins])

  useEffect(() => {
    const map = mapInstanceRef.current
    const layer = markersLayerRef.current
    if (!map || !layer) return

    const activeId = selectedId ?? pins[0]?.id ?? null
    renderPins(map, layer, pins, activeId)
    map.invalidateSize({ animate: false })
  }, [pins, selectedId, renderPins])

  const handleSelectPin = (pin: ConcertMapPin) => {
    setSelectedId(pin.id)
    const map = mapInstanceRef.current
    const marker = markerByIdRef.current.get(pin.id)
    if (map && marker) {
      map.panTo([pin.lat, pin.lng], { animate: true })
      marker.openPopup()
    }
  }

  const handleCenter = () => {
    const map = mapInstanceRef.current
    if (!map) return
    fitToPins(map, pins)
  }

  const activePin = pins.find((p) => p.id === selectedId) ?? pins[0] ?? null

  return (
    <div
      className="coldblooded-leaflet"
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
      <style>{`
        .coldblooded-leaflet .leaflet-container {
          background: #08080a;
          font-family: system-ui, -apple-system, sans-serif;
        }
        .coldblooded-leaflet .leaflet-tile-pane {
          filter: grayscale(100%) invert(96%) contrast(135%) brightness(78%);
        }
        .coldblooded-leaflet .leaflet-control-zoom a {
          background: rgba(15, 15, 19, 0.92);
          color: #FFFFFF;
          border-color: rgba(255, 255, 255, 0.16);
        }
        .coldblooded-leaflet .leaflet-control-attribution {
          background: rgba(10, 10, 12, 0.82);
          color: rgba(255, 255, 255, 0.65);
        }
        .coldblooded-leaflet .leaflet-control-attribution a {
          color: rgba(255, 255, 255, 0.85);
        }
        .coldblooded-leaflet .coldblooded-popup .leaflet-popup-content-wrapper,
        .coldblooded-leaflet .coldblooded-popup .leaflet-popup-tip {
          background: #111216;
          color: #F4F4F5;
          border: 1px solid rgba(255, 255, 255, 0.16);
          box-shadow: 0 12px 28px rgba(0, 0, 0, 0.65);
        }
        .coldblooded-leaflet .coldblooded-popup .leaflet-popup-close-button {
          color: rgba(255, 255, 255, 0.72);
        }
      `}</style>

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
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <strong style={{ fontSize: '13px' }}>Mapa koncertov ({pins.length})</strong>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ width: 9, height: 9, borderRadius: 999, backgroundColor: '#E11D48' }} />
            Odohrané
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ width: 9, height: 9, borderRadius: 999, backgroundColor: '#4ADE80' }} />
            Budeme hrať
          </span>
        </div>

        <button
          type="button"
          onClick={handleCenter}
          style={{
            padding: '5px 10px',
            borderRadius: '8px',
            border: '1px solid rgba(255,255,255,0.16)',
            backgroundColor: 'rgba(255,255,255,0.06)',
            color: '#FFFFFF',
            fontSize: '11px',
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          Vycentrovať
        </button>
      </div>

      <div
        ref={mapContainerRef}
        style={{
          width: '100%',
          height: '300px',
          minHeight: '300px',
          position: 'relative',
          backgroundColor: '#08080a',
        }}
      />

      {!mapReady && (
        <div style={{ padding: '8px 14px', fontSize: '12px', color: 'rgba(255,255,255,0.65)' }}>
          Inicializujem mapu…
        </div>
      )}

      {tileWarning && (
        <div
          style={{
            padding: '8px 14px',
            fontSize: '12px',
            color: '#FCA5A5',
            borderTop: '1px solid rgba(255,255,255,0.08)',
          }}
        >
          {tileWarning}
        </div>
      )}

      {activePin && (
        <div
          style={{
            padding: '10px 14px',
            borderTop: '1px solid rgba(255,255,255,0.1)',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
          }}
        >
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

          {pins.length > 1 && (
            <div style={{ display: 'flex', gap: '6px', overflowX: 'auto', paddingBottom: '2px' }}>
              {pins.map((pin) => {
                const isSelected = activePin.id === pin.id
                return (
                  <button
                    key={pin.id}
                    type="button"
                    onClick={() => handleSelectPin(pin)}
                    style={{
                      flexShrink: 0,
                      padding: '5px 9px',
                      borderRadius: '999px',
                      border: isSelected
                        ? '1px solid rgba(225,29,72,0.75)'
                        : '1px solid rgba(255,255,255,0.12)',
                      backgroundColor: isSelected
                        ? 'rgba(225,29,72,0.22)'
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
      )}
    </div>
  )
}
