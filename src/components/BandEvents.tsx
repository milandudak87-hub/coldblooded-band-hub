import { useEffect, useState, type FormEvent } from 'react'
import { Calendar, MapPin, Plus, Trash2 } from 'lucide-react'
import { supabase } from '../lib/supabase'

interface BandEventsProps {
  currentUserId: string
}

type EventKind = 'gig' | 'rehearsal' | 'studio' | 'other'

interface BandEvent {
  id: string
  user_id: string
  kind: EventKind
  title: string
  starts_at: string
  location: string | null
  note: string | null
  created_at: string
}

const CARD_BG = 'var(--bg-card, rgba(20, 20, 23, 0.92))'
const ELEVATED_BG = 'var(--bg-elevated, rgba(24, 24, 28, 0.96))'
const BORDER_STYLE = '1px solid var(--border-subtle, rgba(255, 255, 255, 0.14))'

const KIND_CONFIG: Record<EventKind, { label: string; color: string }> = {
  gig: { label: 'Koncert', color: 'var(--accent-red, #DC2626)' },
  rehearsal: { label: 'Skúška', color: '#3B82F6' },
  studio: { label: 'Štúdio', color: '#A855F7' },
  other: { label: 'Iné', color: '#22C55E' },
}

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('sk-SK', {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function BandEvents({ currentUserId }: BandEventsProps) {
  const [events, setEvents] = useState<BandEvent[]>([])
  const [kind, setKind] = useState<EventKind>('gig')
  const [title, setTitle] = useState('')
  const [datePart, setDatePart] = useState('')
  const [timePart, setTimePart] = useState('19:00')
  const [location, setLocation] = useState('')
  const [note, setNote] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const loadEvents = async () => {
    const { data, error: err } = await supabase
      .from('band_events')
      .select('id, user_id, kind, title, starts_at, location, note, created_at')
      .order('starts_at', { ascending: true })

    if (err) {
      setError(`Nepodarilo sa načítať kalendár (${err.code ?? 'err'}): ${err.message}`)
    } else if (data) {
      setEvents(data as BandEvent[])
    }
    setLoading(false)
  }

  useEffect(() => {
    void loadEvents()

    const channel = supabase
      .channel('band-hub-events')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'band_events' },
        () => {
          void loadEvents()
        }
      )
      .subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [])

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (saving) return

    const cleanTitle = title.trim()
    if (!cleanTitle) {
      setError('Zadaj názov koncertu alebo udalosti.')
      return
    }
    if (!datePart) {
      setError('Vyber dátum udalosti.')
      return
    }

    const isoStart = new Date(`${datePart}T${timePart || '00:00'}:00`).toISOString()

    setSaving(true)
    setError(null)

    const { error: insertErr } = await supabase.from('band_events').insert({
      user_id: currentUserId,
      kind,
      title: cleanTitle,
      starts_at: isoStart,
      location: location.trim() || null,
      note: note.trim() || null,
    })

    if (insertErr) {
      setError(`Udalosť sa nepodarilo uložiť: ${insertErr.message}`)
    } else {
      setTitle('')
      setLocation('')
      setNote('')
      await loadEvents()
    }

    setSaving(false)
  }

  const handleDelete = async (id: string) => {
    const { error: delErr } = await supabase
      .from('band_events')
      .delete()
      .eq('id', id)
      .eq('user_id', currentUserId)

    if (delErr) {
      setError(`Nepodarilo sa zmazať udalosť: ${delErr.message}`)
    } else {
      setEvents((prev) => prev.filter((item) => item.id !== id))
    }
  }

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        overflowY: 'auto',
        padding: '16px',
        gap: '14px',
      }}
    >
      <form
        onSubmit={handleSubmit}
        style={{
          backgroundColor: CARD_BG,
          border: BORDER_STYLE,
          borderRadius: '14px',
          padding: '14px',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700 }}>
          <Plus size={17} color="var(--accent-red, #DC2626)" />
          <span>Pridať koncert alebo udalosť</span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '6px' }}>
          {(Object.keys(KIND_CONFIG) as EventKind[]).map((key) => {
            const active = kind === key
            return (
              <button
                key={key}
                type="button"
                onClick={() => setKind(key)}
                style={{
                  padding: '8px 6px',
                  borderRadius: '9px',
                  border: `1px solid ${active ? KIND_CONFIG[key].color : 'rgba(255, 255, 255, 0.14)'}`,
                  backgroundColor: active ? ELEVATED_BG : 'rgba(16, 16, 19, 0.88)',
                  color: '#FFFFFF',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {KIND_CONFIG[key].label}
              </button>
            )
          })}
        </div>

        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Názov (napr. Randal Club, Skúška v garáži)"
          style={{
            backgroundColor: ELEVATED_BG,
            border: BORDER_STYLE,
            borderRadius: '10px',
            padding: '10px 12px',
            fontSize: '15px',
            color: '#FFFFFF',
            outline: 'none',
          }}
        />

        <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: '8px' }}>
          <input
            type="date"
            value={datePart}
            onChange={(e) => setDatePart(e.target.value)}
            style={{
              backgroundColor: ELEVATED_BG,
              border: BORDER_STYLE,
              borderRadius: '10px',
              padding: '10px 12px',
              fontSize: '14px',
              color: '#FFFFFF',
              outline: 'none',
            }}
          />
          <input
            type="time"
            value={timePart}
            onChange={(e) => setTimePart(e.target.value)}
            style={{
              backgroundColor: ELEVATED_BG,
              border: BORDER_STYLE,
              borderRadius: '10px',
              padding: '10px 12px',
              fontSize: '14px',
              color: '#FFFFFF',
              outline: 'none',
            }}
          />
        </div>

        <input
          type="text"
          value={location}
          onChange={(e) => setLocation(e.target.value)}
          placeholder="Miesto / mesto (voliteľné)"
          style={{
            backgroundColor: ELEVATED_BG,
            border: BORDER_STYLE,
            borderRadius: '10px',
            padding: '10px 12px',
            fontSize: '14px',
            color: '#FFFFFF',
            outline: 'none',
          }}
        />

        <input
          type="text"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Poznámka (zvukovka, honorár, výbava)"
          style={{
            backgroundColor: ELEVATED_BG,
            border: BORDER_STYLE,
            borderRadius: '10px',
            padding: '10px 12px',
            fontSize: '14px',
            color: '#FFFFFF',
            outline: 'none',
          }}
        />

        <button
          type="submit"
          disabled={saving}
          style={{
            padding: '11px',
            borderRadius: '10px',
            border: 'none',
            backgroundColor: 'var(--accent-red, #DC2626)',
            color: '#FFFFFF',
            fontWeight: 700,
            cursor: saving ? 'not-allowed' : 'pointer',
            opacity: saving ? 0.65 : 1,
          }}
        >
          {saving ? 'Ukladám...' : 'Uložiť do kalendára'}
        </button>
      </form>

      {error && (
        <div
          style={{
            backgroundColor: 'rgba(220, 38, 38, 0.16)',
            border: '1px solid var(--accent-red, #DC2626)',
            borderRadius: '10px',
            padding: '10px 12px',
            fontSize: '13px',
            color: '#FFFFFF',
          }}
        >
          {error}
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-secondary)' }}>
          Kalendár kapely
        </div>

        {loading && (
          <p style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>Načítavam udalosti...</p>
        )}

        {!loading && events.length === 0 && (
          <p style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>
            Zatiaľ žiadne koncerty ani udalosti.
          </p>
        )}

        {events.map((ev) => {
          const cfg = KIND_CONFIG[ev.kind] ?? KIND_CONFIG.other
          return (
            <div
              key={ev.id}
              style={{
                backgroundColor: CARD_BG,
                border: BORDER_STYLE,
                borderRadius: '12px',
                padding: '12px 14px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                gap: '10px',
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <span
                    style={{
                      fontSize: '11px',
                      fontWeight: 800,
                      padding: '2px 8px',
                      borderRadius: '999px',
                      backgroundColor: ELEVATED_BG,
                      color: cfg.color,
                      border: `1px solid ${cfg.color}`,
                    }}
                  >
                    {cfg.label}
                  </span>
                  <span style={{ fontWeight: 700, fontSize: '15px' }}>{ev.title}</span>
                </div>

                <div
                  style={{
                    fontSize: '12px',
                    color: 'var(--text-secondary)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    flexWrap: 'wrap',
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    <Calendar size={13} />
                    {formatDateTime(ev.starts_at)}
                  </span>
                  {ev.location && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <MapPin size={13} />
                      {ev.location}
                    </span>
                  )}
                </div>

                {ev.note && (
                  <div style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>{ev.note}</div>
                )}
              </div>

              {ev.user_id === currentUserId && (
                <button
                  type="button"
                  onClick={() => void handleDelete(ev.id)}
                  title="Zmazať udalosť"
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: 'var(--text-secondary)',
                    cursor: 'pointer',
                    padding: '4px',
                  }}
                >
                  <Trash2 size={16} />
                </button>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
