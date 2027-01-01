import { useEffect, useMemo, useState } from 'react'
import {
  Calendar,
  MessageSquare,
  Wallet,
  ArrowRight,
  MapPin,
  Home,
  Package,
  ShoppingBag,
  Download,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
} from 'lucide-react'
import { supabase } from '../lib/supabase'

export type AppTab = 'home' | 'chat' | 'finances' | 'events' | 'rent' | 'merch' | 'sales'

interface BandHomeProps {
  onNavigate: (tab: AppTab) => void
  unreadMessages: number
}

type EventKind = 'gig' | 'rehearsal' | 'studio' | 'other'
type EventType = 'concert' | 'rehearsal' | 'studio' | 'other'

interface BandEvent {
  id: string
  kind: EventKind
  title: string
  starts_at: string
  location: string | null
  note: string | null
}

interface LastSaleSummary {
  event_title: string
  total_pieces: number
  total_eur: number
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const CARD_BG = 'rgba(18, 18, 22, 0.68)'
const CARD_BORDER = '1px solid rgba(255, 255, 255, 0.14)'

const WEEKDAYS = ['Po', 'Ut', 'St', 'Št', 'Pi', 'So', 'Ne']
const MONTHS_SK = [
  'Január', 'Február', 'Marec', 'Apríl', 'Máj', 'Jún',
  'Júl', 'August', 'September', 'Október', 'November', 'December',
]

const KIND_LABELS: Record<EventKind, string> = {
  gig: 'Koncert',
  rehearsal: 'Skúška',
  studio: 'Štúdio',
  other: 'Udalosť',
}

const KIND_COLORS: Record<EventKind, { bg: string; border: string; dot: string }> = {
  gig: {
    bg: 'rgba(239, 68, 68, 0.24)',
    border: 'rgba(239, 68, 68, 0.55)',
    dot: '#EF4444',
  },
  rehearsal: {
    bg: 'rgba(245, 158, 11, 0.22)',
    border: 'rgba(245, 158, 11, 0.52)',
    dot: '#F59E0B',
  },
  studio: {
    bg: 'rgba(59, 130, 246, 0.22)',
    border: 'rgba(59, 130, 246, 0.52)',
    dot: '#3B82F6',
  },
  other: {
    bg: 'rgba(34, 197, 94, 0.20)',
    border: 'rgba(34, 197, 94, 0.48)',
    dot: '#22C55E',
  },
}

function mapTypeToKind(type: string): EventKind {
  if (type === 'concert' || type === 'gig') return 'gig'
  if (type === 'rehearsal') return 'rehearsal'
  if (type === 'studio') return 'studio'
  return 'other'
}

function formatEur(value: number): string {
  return value.toLocaleString('sk-SK', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

function formatEventDate(iso: string): string {
  return new Date(iso).toLocaleString('sk-SK', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function formatTimeOnly(iso: string): string {
  return new Date(iso).toLocaleTimeString('sk-SK', {
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function BandHome({ onNavigate, unreadMessages }: BandHomeProps) {
  const today = new Date()

  const [balance, setBalance] = useState<number | null>(null)
  const [merchPieces, setMerchPieces] = useState<number | null>(null)
  const [merchLowCount, setMerchLowCount] = useState<number>(0)
  const [lastSale, setLastSale] = useState<LastSaleSummary | null>(null)
  const [nextEvent, setNextEvent] = useState<BandEvent | null>(null)
  const [monthEvents, setMonthEvents] = useState<BandEvent[]>([])
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null)
  const [isInstalled, setIsInstalled] = useState(false)

  const [viewYear, setViewYear] = useState(today.getFullYear())
  const [viewMonth, setViewMonth] = useState(today.getMonth())
  const [selectedDay, setSelectedDay] = useState<number>(today.getDate())

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true
    setIsInstalled(standalone)

    const onBeforeInstall = (e: Event) => {
      e.preventDefault()
      setInstallPrompt(e as BeforeInstallPromptEvent)
    }

    const onAppInstalled = () => {
      setIsInstalled(true)
      setInstallPrompt(null)
    }

    window.addEventListener('beforeinstallprompt', onBeforeInstall)
    window.addEventListener('appinstalled', onAppInstalled)

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall)
      window.removeEventListener('appinstalled', onAppInstalled)
    }
  }, [])

  useEffect(() => {
    let active = true

    const monthStart = new Date(viewYear, viewMonth, 1, 0, 0, 0, 0).toISOString()
    const monthEnd = new Date(viewYear, viewMonth + 1, 0, 23, 59, 59, 999).toISOString()

    const loadSummary = async () => {
      const nowIso = new Date().toISOString()

      const [
        { data: txRows },
        { data: evRows, error: evErr },
        { data: merchRows },
        { data: saleRows },
      ] = await Promise.all([
        supabase.from('band_transactions').select('type, amount'),
        supabase
          .from('events')
          .select('*')
          .order('event_date', { ascending: true }),
        supabase.from('merch_items').select('stock_qty, min_stock'),
        supabase
          .from('concert_sales')
          .select('event_title, total_pieces, total_eur')
          .order('created_at', { ascending: false })
          .limit(1),
      ])

      if (!active) return

      if (txRows) {
        let sum = 0
        for (const row of txRows as Array<{ type: string; amount: number | string }>) {
          const val = Number(row.amount) || 0
          sum += row.type === 'income' ? val : -val
        }
        setBalance(sum)
      }

      if (merchRows) {
        let pieces = 0
        let low = 0
        for (const m of merchRows as Array<{ stock_qty: number | string; min_stock: number | string }>) {
          const qty = Number(m.stock_qty) || 0
          const min = Number(m.min_stock) || 0
          pieces += qty
          if (qty <= min) low += 1
        }
        setMerchPieces(pieces)
        setMerchLowCount(low)
      }

      if (saleRows && saleRows.length > 0) {
        const s = saleRows[0] as {
          event_title: string
          total_pieces: number | string
          total_eur: number | string
        }
        setLastSale({
          event_title: s.event_title,
          total_pieces: Number(s.total_pieces) || 0,
          total_eur: Number(s.total_eur) || 0,
        })
      } else {
        setLastSale(null)
      }

      let normalizedEvents: BandEvent[] = []

      if (!evErr && evRows) {
        normalizedEvents = (
          evRows as Array<{
            id: string
            type?: EventType | string
            kind?: EventKind | string
            title: string
            event_date?: string
            starts_at?: string
            location?: string | null
            note?: string | null
            notes?: string | null
            description?: string | null
          }>
        ).map((r) => ({
          id: r.id,
          kind: mapTypeToKind(r.type ?? r.kind ?? 'other'),
          title: r.title,
          starts_at: r.event_date ?? r.starts_at ?? nowIso,
          location: r.location ?? null,
          note: r.note ?? r.notes ?? r.description ?? null,
        }))
      } else {
        const { data: legacyRows } = await supabase
          .from('band_events')
          .select('*')
          .order('starts_at', { ascending: true })
        if (!active) return
        normalizedEvents = ((legacyRows as Array<Record<string, unknown>>) ?? []).map((r) => ({
          id: String(r.id ?? ''),
          kind: mapTypeToKind(String(r.kind ?? r.type ?? 'other')),
          title: String(r.title ?? ''),
          starts_at: String(r.starts_at ?? r.event_date ?? nowIso),
          location: (r.location as string | null) ?? null,
          note: ((r.note ?? r.notes ?? r.description) as string | null) ?? null,
        }))
      }

      const upcoming = normalizedEvents.filter((ev) => ev.starts_at >= nowIso)
      setNextEvent(upcoming[0] ?? null)
      setMonthEvents(
        normalizedEvents.filter((ev) => ev.starts_at >= monthStart && ev.starts_at <= monthEnd),
      )
    }

    void loadSummary()

    const channel = supabase
      .channel(`band-hub-home-summary-${viewYear}-${viewMonth}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'band_transactions' },
        () => void loadSummary(),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'events' },
        () => void loadSummary(),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'band_events' },
        () => void loadSummary(),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'merch_items' },
        () => void loadSummary(),
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'concert_sales' },
        () => void loadSummary(),
      )
      .subscribe()

    return () => {
      active = false
      void supabase.removeChannel(channel)
    }
  }, [viewYear, viewMonth])

  const { leadingBlanks, daysInMonth, eventsByDay } = useMemo(() => {
    const firstWeekday = new Date(viewYear, viewMonth, 1).getDay()
    const leading = (firstWeekday + 6) % 7
    const days = new Date(viewYear, viewMonth + 1, 0).getDate()

    const map: Record<number, BandEvent[]> = {}
    for (const ev of monthEvents) {
      const d = new Date(ev.starts_at).getDate()
      map[d] = map[d] ? [...map[d], ev] : [ev]
    }

    return { leadingBlanks: leading, daysInMonth: days, eventsByDay: map }
  }, [monthEvents, viewYear, viewMonth])

  const handleInstallClick = async () => {
    if (!installPrompt) return
    await installPrompt.prompt()
    await installPrompt.userChoice
    setInstallPrompt(null)
  }

  const shiftMonth = (delta: -1 | 1) => {
    const nextDate = new Date(viewYear, viewMonth + delta, 1)
    const nextY = nextDate.getFullYear()
    const nextM = nextDate.getMonth()
    setViewYear(nextY)
    setViewMonth(nextM)
    if (nextY === today.getFullYear() && nextM === today.getMonth()) {
      setSelectedDay(today.getDate())
    } else {
      setSelectedDay(1)
    }
  }

  const selectedEvents = eventsByDay[selectedDay] ?? []
  const nowMs = Date.now()

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        flex: 1,
        minHeight: 0,
        height: '100%',
        overflowY: 'auto',
        overflowX: 'hidden',
        WebkitOverflowScrolling: 'touch',
        touchAction: 'pan-y',
        padding: '16px',
        paddingBottom: '96px',
        gap: '12px',
      }}
    >
      {/* 1. Vitajte */}
      <div
        style={{
          flexShrink: 0,
          background:
            'linear-gradient(135deg, rgba(127, 29, 29, 0.28) 0%, rgba(18, 18, 22, 0.78) 60%)',
          border: '1px solid rgba(239, 68, 68, 0.34)',
          borderRadius: '16px',
          padding: '18px',
          display: 'flex',
          flexDirection: 'column',
          gap: '6px',
          boxShadow: '0 10px 28px rgba(0, 0, 0, 0.35)',
        }}
      >
        <div
          style={{
            fontSize: '11px',
            fontWeight: 800,
            letterSpacing: '0.12em',
            color: 'var(--accent-red, #EF4444)',
            textTransform: 'uppercase',
          }}
        >
          Vitajte v Band Hub
        </div>
        <div style={{ fontSize: '25px', fontWeight: 900, letterSpacing: '0.03em' }}>
          COLDBLOODED
        </div>
        <div style={{ fontSize: '13.5px', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
          Rýchly prehľad kasy, najbližšieho termínu a komunikácie kapely.
        </div>

        {!isInstalled && installPrompt && (
          <button
            type="button"
            onClick={() => void handleInstallClick()}
            style={{
              marginTop: '8px',
              width: '100%',
              padding: '10px 14px',
              borderRadius: '12px',
              border: '1px solid rgba(239, 68, 68, 0.5)',
              backgroundColor: 'rgba(127, 29, 29, 0.42)',
              color: '#FFFFFF',
              fontWeight: 700,
              fontSize: '13px',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
            }}
          >
            <Download size={15} />
            Nainštalovať COLDBLOODED na plochu
          </button>
        )}
      </div>

      {/* 2. Kalendár / plánovač */}
      <button
        type="button"
        onClick={() => onNavigate('events')}
        style={{
          flexShrink: 0,
          textAlign: 'left',
          backgroundColor: CARD_BG,
          border: CARD_BORDER,
          borderRadius: '14px',
          padding: '15px 16px',
          color: '#FFFFFF',
          cursor: 'pointer',
          display: 'flex',
          flexDirection: 'column',
          gap: '7px',
          boxShadow: '0 6px 18px rgba(0, 0, 0, 0.25)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span
              style={{
                width: '30px',
                height: '30px',
                borderRadius: '9px',
                backgroundColor: 'rgba(239, 68, 68, 0.14)',
                border: '1px solid rgba(239, 68, 68, 0.3)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Calendar size={16} color="#EF4444" />
            </span>
            <span style={{ fontWeight: 700, fontSize: '14px' }}>Koncerty a kalendár</span>
          </div>
          <ArrowRight size={16} color="var(--text-secondary)" />
        </div>

        {nextEvent ? (
          <>
            <div style={{ fontSize: '17px', fontWeight: 800, marginTop: '2px' }}>
              {KIND_LABELS[nextEvent.kind]}: {nextEvent.title}
            </div>
            <div
              style={{
                fontSize: '13px',
                color: 'var(--text-secondary)',
                display: 'flex',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '10px',
              }}
            >
              <span>{formatEventDate(nextEvent.starts_at)}</span>
              {nextEvent.location ? (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <MapPin size={13} />
                  {nextEvent.location}
                </span>
              ) : null}
            </div>
          </>
        ) : (
          <div style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
            Zatiaľ nie je naplánovaná žiadna udalosť. Klikni a pridaj koncert alebo skúšku.
          </div>
        )}
      </button>

      <section
        style={{
          flexShrink: 0,
          backgroundColor: CARD_BG,
          border: CARD_BORDER,
          borderRadius: '14px',
          overflow: 'hidden',
          boxShadow: '0 8px 22px rgba(0, 0, 0, 0.28)',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '11px 14px',
            background:
              'linear-gradient(90deg, rgba(127, 29, 29, 0.55) 0%, rgba(18, 18, 22, 0.9) 100%)',
            borderBottom: '1px solid rgba(255, 255, 255, 0.12)',
          }}
        >
          <div>
            <div
              style={{
                fontSize: '10px',
                fontWeight: 800,
                letterSpacing: '0.12em',
                textTransform: 'uppercase',
                color: '#F87171',
              }}
            >
              Mesačný plánovač
            </div>
            <div style={{ fontSize: '16px', fontWeight: 800, color: '#FFFFFF' }}>
              {MONTHS_SK[viewMonth]} {viewYear}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <button
              type="button"
              aria-label="Predchádzajúci mesiac"
              onClick={() => shiftMonth(-1)}
              style={{
                width: '30px',
                height: '30px',
                borderRadius: '8px',
                border: '1px solid rgba(255, 255, 255, 0.18)',
                backgroundColor: 'rgba(0, 0, 0, 0.35)',
                color: '#FFFFFF',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              aria-label="Ďalší mesiac"
              onClick={() => shiftMonth(1)}
              style={{
                width: '30px',
                height: '30px',
                borderRadius: '8px',
                border: '1px solid rgba(255, 255, 255, 0.18)',
                backgroundColor: 'rgba(0, 0, 0, 0.35)',
                color: '#FFFFFF',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
            backgroundColor: 'rgba(127, 29, 29, 0.72)',
            borderBottom: '1px solid rgba(255, 255, 255, 0.12)',
          }}
        >
          {WEEKDAYS.map((day, idx) => (
            <div
              key={day}
              style={{
                padding: '6px 2px',
                textAlign: 'center',
                fontSize: '11px',
                fontWeight: 800,
                letterSpacing: '0.06em',
                textTransform: 'uppercase',
                color: '#FFFFFF',
                borderRight: idx < 6 ? '1px solid rgba(255, 255, 255, 0.12)' : 'none',
              }}
            >
              {day}
            </div>
          ))}
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
            backgroundColor: 'rgba(10, 10, 13, 0.55)',
          }}
        >
          {Array.from({ length: leadingBlanks }).map((_, i) => (
            <div
              key={`blank-${i}`}
              style={{
                minHeight: '54px',
                backgroundColor: 'rgba(255, 255, 255, 0.02)',
                borderRight: '1px solid rgba(255, 255, 255, 0.08)',
                borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
              }}
            />
          ))}

          {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((day) => {
            const dayEvents = eventsByDay[day] ?? []
            const isToday =
              viewYear === today.getFullYear() &&
              viewMonth === today.getMonth() &&
              day === today.getDate()
            const isSelected = selectedDay === day

            return (
              <button
                key={day}
                type="button"
                onClick={() => setSelectedDay(day)}
                style={{
                  minHeight: '54px',
                  padding: '4px',
                  textAlign: 'left',
                  color: '#FFFFFF',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '3px',
                  backgroundColor: isSelected ? 'rgba(127, 29, 29, 0.32)' : 'transparent',
                  border: 'none',
                  borderRight: '1px solid rgba(255, 255, 255, 0.08)',
                  borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
                  boxShadow: isSelected ? 'inset 0 0 0 1px rgba(239, 68, 68, 0.6)' : 'none',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span
                    style={{
                      minWidth: '18px',
                      height: '18px',
                      padding: '0 3px',
                      borderRadius: '4px',
                      fontSize: '10.5px',
                      fontWeight: 800,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: isToday ? '#EF4444' : 'rgba(255, 255, 255, 0.1)',
                      color: '#FFFFFF',
                    }}
                  >
                    {day}
                  </span>

                  {dayEvents.length > 0 && (
                    <span style={{ display: 'inline-flex', gap: '2px' }}>
                      {dayEvents.slice(0, 3).map((ev) => (
                        <span
                          key={ev.id}
                          style={{
                            width: '5px',
                            height: '5px',
                            borderRadius: '999px',
                            backgroundColor: KIND_COLORS[ev.kind].dot,
                          }}
                        />
                      ))}
                    </span>
                  )}
                </div>

                {dayEvents.slice(0, 1).map((ev) => {
                  const palette = KIND_COLORS[ev.kind]
                  return (
                    <div
                      key={ev.id}
                      style={{
                        fontSize: '9.5px',
                        fontWeight: 700,
                        lineHeight: 1.15,
                        padding: '2px 4px',
                        borderRadius: '4px',
                        backgroundColor: palette.bg,
                        border: `1px solid ${palette.border}`,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {ev.title}
                    </div>
                  )
                })}
              </button>
            )
          })}
        </div>

        <div
          style={{
            padding: '10px 14px',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
            backgroundColor: 'rgba(0, 0, 0, 0.25)',
          }}
        >
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '10px',
              fontSize: '11px',
              color: 'var(--text-secondary)',
            }}
          >
            {(['gig', 'rehearsal', 'studio', 'other'] as EventKind[]).map((k) => (
              <span key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                <span
                  style={{
                    width: '8px',
                    height: '8px',
                    borderRadius: '2px',
                    backgroundColor: KIND_COLORS[k].dot,
                  }}
                />
                {KIND_LABELS[k]}
              </span>
            ))}
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            <div style={{ fontSize: '12.5px', color: '#FFFFFF', fontWeight: 700 }}>
              <span style={{ color: '#F87171' }}>
                {selectedDay}. {MONTHS_SK[viewMonth]} {viewYear}
              </span>
              <span style={{ color: 'var(--text-secondary)', fontWeight: 600, marginLeft: '6px' }}>
                · {selectedEvents.length}{' '}
                {selectedEvents.length === 1
                  ? 'udalosť'
                  : selectedEvents.length >= 2 && selectedEvents.length <= 4
                    ? 'udalosti'
                    : 'udalostí'}
              </span>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('events')}
              style={{
                background: 'none',
                border: 'none',
                color: '#F87171',
                fontSize: '12px',
                fontWeight: 700,
                cursor: 'pointer',
                flexShrink: 0,
              }}
            >
              Spravovať
            </button>
          </div>

          {selectedEvents.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {selectedEvents.map((ev) => {
                const palette = KIND_COLORS[ev.kind]
                const isPast = new Date(ev.starts_at).getTime() < nowMs

                return (
                  <div
                    key={ev.id}
                    style={{
                      backgroundColor: 'rgba(18, 18, 24, 0.85)',
                      border: '1px solid rgba(255, 255, 255, 0.1)',
                      borderLeft: `3px solid ${palette.dot}`,
                      borderRadius: '10px',
                      padding: '9px 11px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '4px',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '8px',
                        flexWrap: 'wrap',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
                        <span
                          style={{
                            fontSize: '10.5px',
                            fontWeight: 800,
                            padding: '2px 7px',
                            borderRadius: '999px',
                            backgroundColor: palette.bg,
                            border: `1px solid ${palette.border}`,
                            color: '#FFFFFF',
                          }}
                        >
                          {KIND_LABELS[ev.kind]}
                        </span>
                        <span style={{ fontSize: '13.5px', fontWeight: 800, color: '#FFFFFF' }}>
                          {ev.title}
                        </span>
                      </div>

                      <span
                        style={{
                          fontSize: '10.5px',
                          fontWeight: 700,
                          color: isPast ? '#FCA5A5' : '#86EFAC',
                        }}
                      >
                        {isPast ? 'Odohrané' : 'Budeme hrať'}
                      </span>
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: '10px',
                        fontSize: '11.5px',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <Clock size={12} />
                        {formatEventDate(ev.starts_at)} ({formatTimeOnly(ev.starts_at)})
                      </span>
                      {ev.location ? (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#E4E4E7' }}>
                          <MapPin size={12} />
                          {ev.location}
                        </span>
                      ) : null}
                    </div>

                    {ev.note ? (
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: '5px',
                          fontSize: '11.5px',
                          color: '#D4D4D8',
                          marginTop: '2px',
                        }}
                      >
                        <FileText size={12} style={{ flexShrink: 0, marginTop: '2px', color: '#A1A1AA' }} />
                        <span>{ev.note}</span>
                      </div>
                    ) : null}
                  </div>
                )
              })}
            </div>
          ) : (
            <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
              Žiadne naplánované termíny pre tento deň.
            </div>
          )}
        </div>
      </section>

      {/* 3. Predaj na koncerte */}
      <button
        type="button"
        onClick={() => onNavigate('sales')}
        style={{
          flexShrink: 0,
          textAlign: 'left',
          background:
            'linear-gradient(135deg, rgba(153, 27, 27, 0.34) 0%, rgba(18, 18, 22, 0.88) 70%)',
          border: '1px solid rgba(239, 68, 68, 0.5)',
          borderRadius: '14px',
          padding: '14px 16px',
          color: '#FFFFFF',
          cursor: 'pointer',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '10px',
          boxShadow: '0 8px 22px rgba(0, 0, 0, 0.3)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '11px', minWidth: 0 }}>
          <span
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '10px',
              backgroundColor: 'rgba(239, 68, 68, 0.2)',
              border: '1px solid rgba(239, 68, 68, 0.45)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <ShoppingBag size={17} color="#EF4444" />
          </span>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 800, fontSize: '14.5px' }}>Predaj / Koncert</div>
            <div
              style={{
                fontSize: '11.5px',
                color: 'var(--text-secondary)',
                marginTop: '1px',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {lastSale
                ? `Posledná uzávierka: ${lastSale.event_title} · ${lastSale.total_pieces} ks · ${formatEur(lastSale.total_eur)}`
                : 'Odpis merchu po kategóriách a uzávierka do kasy'}
            </div>
          </div>
        </div>
        <ArrowRight size={16} color="#F87171" style={{ flexShrink: 0 }} />
      </button>

      {/* 4. Nájom a Sklad */}
      <div
        style={{
          flexShrink: 0,
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: '10px',
        }}
      >
        <button
          type="button"
          onClick={() => onNavigate('rent')}
          style={{
            textAlign: 'left',
            backgroundColor: CARD_BG,
            border: CARD_BORDER,
            borderRadius: '14px',
            padding: '13px 14px',
            color: '#FFFFFF',
            cursor: 'pointer',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '8px',
            boxShadow: '0 6px 18px rgba(0, 0, 0, 0.25)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
            <span
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '9px',
                backgroundColor: 'rgba(239, 68, 68, 0.14)',
                border: '1px solid rgba(239, 68, 68, 0.3)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Home size={16} color="#EF4444" />
            </span>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: '13.5px' }}>Nájom</div>
              <div style={{ fontSize: '11px', color: 'var(--text-secondary)', marginTop: '1px' }}>
                100 € / mes.
              </div>
            </div>
          </div>
          <ArrowRight size={15} color="var(--text-secondary)" style={{ flexShrink: 0 }} />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('merch')}
          style={{
            textAlign: 'left',
            backgroundColor: CARD_BG,
            border: merchLowCount > 0 ? '1px solid rgba(239, 68, 68, 0.45)' : CARD_BORDER,
            borderRadius: '14px',
            padding: '13px 14px',
            color: '#FFFFFF',
            cursor: 'pointer',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '8px',
            boxShadow: '0 6px 18px rgba(0, 0, 0, 0.25)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
            <span
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '9px',
                backgroundColor: 'rgba(239, 68, 68, 0.14)',
                border: '1px solid rgba(239, 68, 68, 0.3)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Package size={16} color="#EF4444" />
            </span>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: '13.5px' }}>Sklad / Merch</div>
              <div style={{ fontSize: '11px', color: merchLowCount > 0 ? '#FCA5A5' : 'var(--text-secondary)', marginTop: '1px' }}>
                {merchPieces === null ? '...' : `${merchPieces} ks`}
                {merchLowCount > 0 ? ` · ${merchLowCount} nízky` : ''}
              </div>
            </div>
          </div>
          <ArrowRight size={15} color="var(--text-secondary)" style={{ flexShrink: 0 }} />
        </button>
      </div>

      {/* 5. Kasa a chat */}
      <div
        style={{
          flexShrink: 0,
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: '10px',
        }}
      >
        <button
          type="button"
          onClick={() => onNavigate('finances')}
          style={{
            textAlign: 'left',
            backgroundColor: CARD_BG,
            border: CARD_BORDER,
            borderRadius: '14px',
            padding: '14px',
            color: '#FFFFFF',
            cursor: 'pointer',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
            boxShadow: '0 6px 18px rgba(0, 0, 0, 0.25)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span
              style={{
                width: '30px',
                height: '30px',
                borderRadius: '9px',
                backgroundColor: 'rgba(34, 197, 94, 0.14)',
                border: '1px solid rgba(34, 197, 94, 0.3)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Wallet size={16} color="#22C55E" />
            </span>
            <ArrowRight size={15} color="var(--text-secondary)" />
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px' }}>
            Kapelná kasa
          </div>
          <div
            style={{
              fontSize: '19px',
              fontWeight: 800,
              color: balance !== null && balance < 0 ? '#F87171' : '#FFFFFF',
            }}
          >
            {balance === null ? '...' : formatEur(balance)}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('chat')}
          style={{
            textAlign: 'left',
            backgroundColor: CARD_BG,
            border: unreadMessages > 0 ? '1px solid rgba(239, 68, 68, 0.5)' : CARD_BORDER,
            borderRadius: '14px',
            padding: '14px',
            color: '#FFFFFF',
            cursor: 'pointer',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
            boxShadow: '0 6px 18px rgba(0, 0, 0, 0.25)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span
              style={{
                width: '30px',
                height: '30px',
                borderRadius: '9px',
                backgroundColor: 'rgba(239, 68, 68, 0.15)',
                border: '1px solid rgba(239, 68, 68, 0.32)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <MessageSquare size={16} color="#EF4444" />
            </span>
            {unreadMessages > 0 ? (
              <span
                style={{
                  backgroundColor: '#EF4444',
                  color: '#FFFFFF',
                  fontSize: '11px',
                  fontWeight: 800,
                  borderRadius: '999px',
                  padding: '2px 7px',
                }}
              >
                {unreadMessages}
              </span>
            ) : (
              <ArrowRight size={15} color="var(--text-secondary)" />
            )}
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px' }}>
            Chat kapely
          </div>
          <div style={{ fontSize: '16px', fontWeight: 800 }}>
            {unreadMessages > 0 ? `${unreadMessages} nové` : 'Otvoriť chat'}
          </div>
        </button>
      </div>
    </div>
  )
}
