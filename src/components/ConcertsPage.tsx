import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Check, Trash2, X } from 'lucide-react'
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
  created_by?: string | null
}

interface ConcertsPageProps {
  currentUserId?: string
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

export function ConcertsPage({ currentUserId }: ConcertsPageProps) {
  const [events, setEvents] = useState<BandEventRow[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [errorText, setErrorText] = useState<string | null>(null)
  const [showPlayed, setShowPlayed] = useState(false)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)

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
      .select('id, type, title, event_date, location, note, lat, lng, created_by')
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

  const resolveUserId = async (): Promise<string | null> => {
    if (currentUserId) return currentUserId
    const { data } = await supabase.auth.getUser()
    return data.user?.id ?? null
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const cleanTitle = title.trim()
    if (!cleanTitle || !dateInput || saving) return

    setSaving(true)
    setErrorText(null)

    try {
      const parsedLocal = new Date(`${dateInput}T${timeInput || '19:00'}:00`)
      if (Number.isNaN(parsedLocal.getTime())) {
        throw new Error('Neplatný dátum alebo čas.')
      }
      const isoDate = parsedLocal.toISOString()
      const cleanLocation = location.trim() || null

      let coords: { lat: number; lng: number } | null = null
      if (type === 'concert' && cleanLocation) {
        try {
          coords = await geocodeEventLocation(cleanLocation)
        } catch {
          coords = null
        }
      }

      const userId = await resolveUserId()
      const payload: Record<string, unknown> = {
        type,
        title: cleanTitle,
        event_date: isoDate,
        location: cleanLocation,
        note: note.trim() || null,
        lat: coords?.lat ?? null,
        lng: coords?.lng ?? null,
      }
      if (userId) {
        payload.created_by = userId
      }

      const { error } = await supabase.from('events').insert(payload)

      if (error) {
        throw new Error(`${error.code ? `[${error.code}] ` : ''}${error.message}`)
      }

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

  const handleDelete = async (id: string) => {
    if (deletingId) return
    setDeletingId(id)
    setErrorText(null)

    try {
      const { error } = await supabase.from('events').delete().eq('id', id)
      if (error) {
        throw new Error(`${error.code ? `[${error.code}] ` : ''}${error.message}`)
      }
      setEvents((prev) => prev.filter((ev) => ev.id !== id))
      setConfirmDeleteId(null)
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Nepodarilo sa vymazať udalosť.')
    } finally {
      setDeletingId(null)
    }
  }

  const renderEventCard = (ev: BandEventRow, isPlayed: boolean) => {
    const isConfirming = confirmDeleteId === ev.id

    return (
      <div
        key={ev.id}
        style={{
          padding: '12px',
          borderRadius: isPlayed ? '10px' : '12px',
          border: isPlayed
            ? '1px solid rgba(225, 29, 72, 0.45)'
            : '1px solid rgba(255,255,255,0.14)',
          backgroundColor: isPlayed
            ? 'rgba(159, 18, 57, 0.2)'
            : 'rgba(20, 20, 26, 0.85)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          gap: '10px',
        }}
      >
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
            <strong style={{ fontSize: isPlayed ? '13px' : '15px' }}>{ev.title}</strong>
            {!isPlayed && (
              <span style={{ fontSize: '12px', color: '#4ADE80', whiteSpace: 'nowrap' }}>
                {EVENT_TYPE_LABELS[ev.type]}
              </span>
            )}
          </div>
          <div style={{ fontSize: '12px', color: 'rgba(255,255,255,0.72)', marginTop: '4px' }}>
            {isPlayed
              ? new Date(ev.event_date).toLocaleDateString('sk-SK')
              : new Date(ev.event_date).toLocaleString('sk-SK', {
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

        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
          {isConfirming ? (
            <>
              <button
                type="button"
                disabled={deletingId === ev.id}
                onClick={() => void handleDelete(ev.id)}
                title="Potvrdiť vymazanie"
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '8px',
                  border: '1px solid #EF4444',
                  backgroundColor: 'rgba(220, 38, 38, 0.28)',
                  color: '#FCA5A5',
                  display: 'grid',
                  placeItems: 'center',
                  cursor: 'pointer',
                }}
              >
                <Check size={14} />
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                title="Zrušiť"
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '8px',
                  border: '1px solid rgba(255,255,255,0.18)',
                  backgroundColor: 'rgba(255,255,255,0.06)',
                  color: '#FFFFFF',
                  display: 'grid',
                  placeItems: 'center',
                  cursor: 'pointer',
                }}
              >
                <X size={14} />
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDeleteId(ev.id)}
              title="Vymazať udalosť"
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                border: '1px solid rgba(239, 68, 68, 0.35)',
                backgroundColor: 'rgba(239, 68, 68, 0.12)',
                color: '#FCA5A5',
                display: 'grid',
                placeItems: 'center',
                cursor: 'pointer',
              }}
            >
              <Trash2 size={14} />
            </button>
          )}
        </div>
      </div>
    )
  }

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '16px',
        padding: '14px',
        width: '100%',
        maxWidth: '100%',
        minWidth: 0,
        overflowX: 'hidden',
        boxSizing: 'border-box',
      }}
    >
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
          minWidth: 0,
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
            minWidth: 0,
          }}
        />

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 130px', gap: '8px', minWidth: 0 }}>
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
              minWidth: 0,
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
              minWidth: 0,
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
            minWidth: 0,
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
            minWidth: 0,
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
          <div style={{ fontSize: '13px', color: '#FCA5A5', wordBreak: 'break-word' }}>
            {errorText}
          </div>
        )}
      </form>

      <section style={{ display: 'flex', flexDirection: 'column', gap: '8px', minWidth: 0 }}>
        <h2 style={{ fontSize: '16px', fontWeight: 700, margin: 0 }}>Kalendár kapely</h2>

        {loading ? (
          <div style={{ fontSize: '13px', color: 'rgba(255,255,255,0.65)' }}>Načítavam…</div>
        ) : upcomingEvents.length === 0 ? (
          <div style={{ fontSize: '13px', color: 'rgba(255,255,255,0.65)' }}>
            Zatiaľ žiadne nadchádzajúce koncerty ani udalosti.
          </div>
        ) : (
          upcomingEvents.map((ev) => renderEventCard(ev, false))
        )}
      </section>

      <section
        style={{
          borderRadius: '12px',
          border: '1px solid rgba(255,255,255,0.14)',
          backgroundColor: 'rgba(18, 18, 22, 0.78)',
          padding: '12px',
          minWidth: 0,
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
              playedConcerts.map((ev) => renderEventCard(ev, true))
            )}
          </div>
        )}
      </section>
    </div>
  )
}
