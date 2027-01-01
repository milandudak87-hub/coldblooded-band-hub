import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { geocodeEventLocation } from '../lib/geocodeEventLocation'
import { ConcertsMap, type ConcertMapPin } from './ConcertsMap'

type EventType = 'concert' | 'rehearsal' | 'studio' | 'other'

interface BandEventRow {
  id: string
  type: EventType
  title: string
  event_date: string
  location: string | null
  note: string | null
  lat: number | null
  lng: number | null
}

const EVENT_TYPE_LABELS: Record<EventType, string> = {
  concert: 'Koncert',
  rehearsal: 'Skúška',
  studio: 'Štúdio',
  other: 'Iné',
}

function toLocalDateInput(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function ConcertsPage() {
  const [events, setEvents] = useState<BandEventRow[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [errorText, setErrorText] = useState<string | null>(null)
  const [showPlayed, setShowPlayed] = useState(false)

  const [type, setType] = useState<EventType>('concert')
  const [title, setTitle] = useState('')
  const [dateInput, setDateInput] = useState(() => toLocalDateInput(new Date()))
  const [timeInput, setTimeInput] = useState('19:00')
  const [location, setLocation] = useState('')
  const [note, setNote] = useState('')

  const loadEvents = async () => {
    setErrorText(null)
    const { data, error } = await supabase
      .from('events')
      .select('id, type, title, event_date, location, note, lat, lng')
      .order('event_date', { ascending: true })

    if (error) {
      setErrorText(`Nepodarilo sa načítať kalendár: ${error.message}`)
      setLoading(false)
      return
    }

    setEvents((data ?? []) as BandEventRow[])
    setLoading(false)
  }

  useEffect(() => {
    void loadEvents()
  }, [])

  const { mapPins, upcomingEvents, playedConcerts } = useMemo(() => {
    const startOfToday = new Date()
    startOfToday.setHours(0, 0, 0, 0)

    const pins: ConcertMapPin[] = []
    const upcoming: BandEventRow[] = []
    const played: BandEventRow[] = []

    for (const ev of events) {
      const evDate = new Date(ev.event_date)
      const isPlayedConcert = ev.type === 'concert' && evDate < startOfToday

      if (ev.type === 'concert' && typeof ev.lat === 'number' && typeof ev.lng === 'number') {
        pins.push({
          id: ev.id,
          title: ev.title,
          location: ev.location || ev.title,
          eventDate: ev.event_date,
          lat: ev.lat,
          lng: ev.lng,
          isPlayed: isPlayedConcert,
        })
      }

      if (isPlayedConcert) {
        played.push(ev)
      } else {
        upcoming.push(ev)
      }
    }

    played.sort((a, b) => new Date(b.event_date).getTime() - new Date(a.event_date).getTime())

    return { mapPins: pins, upcomingEvents: upcoming, playedConcerts: played }
  }, [events])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const cleanTitle = title.trim()
    if (!cleanTitle || !dateInput || saving) return

    setSaving(true)
    setErrorText(null)

    try {
      const isoDate = new Date(`${dateInput}T${timeInput || '19:00'}:00`).toISOString()
      const cleanLocation = location.trim() || null
      const coords =
        type === 'concert' && cleanLocation
          ? await geocodeEventLocation(cleanLocation)
          : null

      const { error } = await supabase.from('events').insert({
        type,
        title: cleanTitle,
        event_date: isoDate,
        location: cleanLocation,
        note: note.trim() || null,
        lat: coords?.lat ?? null,
        lng: coords?.lng ?? null,
      })

      if (error) throw error

      setTitle('')
      setLocation('')
      setNote('')
      await loadEvents()
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Nepodarilo sa uložiť udalosť.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', padding: '14px' }}>
      <ConcertsMap pins={mapPins} />

      <form
        onSubmit={(e) => void handleSubmit(e)}
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
          padding: '14px',
          borderRadius: '14px',
          border: '1px solid rgba(255,255,255,0.14)',
          backgroundColor: 'rgba(18, 18, 22, 0.85)',
        }}
      >
        <div style={{ fontWeight: 700, fontSize: '15px' }}>+ Pridať koncert alebo udalosť</div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '6px' }}>
          {(Object.keys(EVENT_TYPE_LABELS) as EventType[]).map((key) => {
            const active = type === key
            return (
              <button
                key={key}
                type="button"
                onClick={() => setType(key)}
                style={{
                  padding: '8px 6px',
                  borderRadius: '8px',
                  fontSize: '12px',
                  fontWeight: 600,
                  color: '#FFFFFF',
                  cursor: 'pointer',
                  backgroundColor: active ? 'rgba(225, 29, 72, 0.25)' : 'rgba(255,255,255,0.05)',
                  border: active
                    ? '1px solid #E11D48'
                    : '1px solid rgba(255,255,255,0.14)',
                }}
              >
                {EVENT_TYPE_LABELS[key]}
              </button>
            )
          })}
        </div>

        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Názov (napr. Randal Club, Skúška v garáži)"
          required
          style={{
            height: '40px',
            borderRadius: '10px',
            border: '1px solid rgba(255,255,255,0.16)',
            backgroundColor: 'rgba(0,0,0,0.35)',
            color: '#FFFFFF',
            padding: '0 12px',
          }}
        />

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 130px', gap: '8px' }}>
          <input
            type="date"
            value={dateInput}
            onChange={(e) => setDateInput(e.target.value)}
            required
            style={{
              height: '40px',
              borderRadius: '10px',
              border: '1px solid rgba(255,255,255,0.16)',
              backgroundColor: 'rgba(0,0,0,0.35)',
              color: '#FFFFFF',
              padding: '0 12px',
            }}
          />
          <input
            type="time"
            value={timeInput}
            onChange={(e) => setTimeInput(e.target.value)}
            style={{
              height: '40px',
              borderRadius: '10px',
              border: '1px solid rgba(255,255,255,0.16)',
              backgroundColor: 'rgba(0,0,0,0.35)',
              color: '#FFFFFF',
              padding: '0 12px',
            }}
          />
        </div>

        <input
          type="text"
          value={location}
          onChange={(e) => setLocation(e.target.value)}
          placeholder="Miesto / mesto (napr. Trenčín, Klub Lúč)"
          style={{
            height: '40px',
            borderRadius: '10px',
            border: '1px solid rgba(255,255,255,0.16)',
            backgroundColor: 'rgba(0,0,0,0.35)',
            color: '#FFFFFF',
            padding: '0 12px',
          }}
        />

        <input
          type="text"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Poznámka (zvukovka, honorár, výbava)"
          style={{
            height: '40px',
            borderRadius: '10px',
            border: '1px solid rgba(255,255,255,0.16)',
            backgroundColor: 'rgba(0,0,0,0.35)',
            color: '#FFFFFF',
            padding: '0 12px',
          }}
        />

        <button
          type="submit"
          disabled={saving}
          style={{
            height: '42px',
            borderRadius: '10px',
            border: 'none',
            backgroundColor: '#E11D48',
            color: '#FFFFFF',
            fontWeight: 700,
            cursor: saving ? 'wait' : 'pointer',
          }}
        >
          {saving ? 'Ukladám…' : 'Uložiť do kalendára'}
        </button>

        {errorText && (
          <div style={{ fontSize: '13px', color: '#FCA5A5' }}>{errorText}</div>
        )}
      </form>

      <section style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <h2 style={{ fontSize: '16px', fontWeight: 700, margin: 0 }}>Kalendár kapely</h2>

        {loading ? (
          <div style={{ fontSize: '13px', color: 'rgba(255,255,255,0.65)' }}>Načítavam…</div>
        ) : upcomingEvents.length === 0 ? (
          <div style={{ fontSize: '13px', color: 'rgba(255,255,255,0.65)' }}>
            Zatiaľ žiadne nadchádzajúce koncerty ani udalosti.
          </div>
        ) : (
          upcomingEvents.map((ev) => (
            <div
              key={ev.id}
              style={{
                padding: '12px',
                borderRadius: '12px',
                border: '1px solid rgba(255,255,255,0.14)',
                backgroundColor: 'rgba(20, 20, 26, 0.85)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                <strong>{ev.title}</strong>
                <span style={{ fontSize: '12px', color: '#4ADE80' }}>
                  {EVENT_TYPE_LABELS[ev.type]}
                </span>
              </div>
              <div style={{ fontSize: '12px', color: 'rgba(255,255,255,0.72)', marginTop: '4px' }}>
                {new Date(ev.event_date).toLocaleString('sk-SK', {
                  day: '2-digit',
                  month: '2-digit',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
                {ev.location ? ` · ${ev.location}` : ''}
              </div>
              {ev.note && (
                <div style={{ fontSize: '12px', color: 'rgba(255,255,255,0.6)', marginTop: '4px' }}>
                  {ev.note}
                </div>
              )}
            </div>
          ))
        )}
      </section>

      <section
        style={{
          borderRadius: '12px',
          border: '1px solid rgba(255,255,255,0.14)',
          backgroundColor: 'rgba(18, 18, 22, 0.78)',
          padding: '12px',
        }}
      >
        <button
          type="button"
          onClick={() => setShowPlayed((v) => !v)}
          style={{
            width: '100%',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            background: 'none',
            border: 'none',
            color: '#FFFFFF',
            fontWeight: 700,
            fontSize: '14px',
            cursor: 'pointer',
            padding: 0,
          }}
        >
          <span>Odohrané koncerty ({playedConcerts.length})</span>
          <span style={{ fontSize: '12px', color: 'rgba(255,255,255,0.7)' }}>
            {showPlayed ? 'Skryť' : 'Zobraziť'}
          </span>
        </button>

        {showPlayed && (
          <div style={{ marginTop: '10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {playedConcerts.length === 0 ? (
              <div style={{ fontSize: '12px', color: 'rgba(255,255,255,0.6)' }}>
                Zatiaľ žiadne odohrané koncerty.
              </div>
            ) : (
              playedConcerts.map((ev) => (
                <div
                  key={ev.id}
                  style={{
                    padding: '10px 12px',
                    borderRadius: '10px',
                    border: '1px solid rgba(225, 29, 72, 0.45)',
                    backgroundColor: 'rgba(159, 18, 57, 0.2)',
                  }}
                >
                  <strong style={{ fontSize: '13px' }}>{ev.title}</strong>
                  <div style={{ fontSize: '12px', color: 'rgba(255,255,255,0.75)', marginTop: '3px' }}>
                    {new Date(ev.event_date).toLocaleDateString('sk-SK')}
                    {ev.location ? ` · ${ev.location}` : ''}
                  </div>
                  {ev.note && (
                    <div style={{ fontSize: '12px', color: 'rgba(255,255,255,0.65)', marginTop: '3px' }}>
                      {ev.note}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}
      </section>
    </div>
  )
}
