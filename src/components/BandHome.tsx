import { useEffect, useState } from 'react'
import { Calendar, MessageSquare, Wallet, ArrowRight, MapPin } from 'lucide-react'
import { supabase } from '../lib/supabase'

export type AppTab = 'home' | 'chat' | 'finances' | 'events' | 'rent'

interface BandHomeProps {
  onNavigate: (tab: AppTab) => void
  unreadMessages: number
}

interface NextEvent {
  id: string
  kind: 'gig' | 'rehearsal' | 'studio' | 'other'
  title: string
  starts_at: string
  location: string | null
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

const KIND_LABELS: Record<NextEvent['kind'], string> = {
  gig: 'Koncert',
  rehearsal: 'Skúška',
  studio: 'Štúdio',
  other: 'Udalosť',
}

const GLASS_CARD_STYLE = {
  backgroundColor: 'rgba(14, 14, 18, 0.34)',
  backdropFilter: 'blur(3px)',
  WebkitBackdropFilter: 'blur(3px)',
  border: '1px solid rgba(255, 255, 255, 0.14)',
  boxShadow: '0 8px 24px rgba(0, 0, 0, 0.25)',
} as const

export function BandHome({ onNavigate, unreadMessages }: BandHomeProps) {
  const [balance, setBalance] = useState<number | null>(null)
  const [nextEvent, setNextEvent] = useState<NextEvent | null>(null)

  useEffect(() => {
    let active = true

    const loadSummary = async () => {
      const [{ data: txRows }, { data: eventRows }] = await Promise.all([
        supabase.from('band_transactions').select('type, amount'),
        supabase
          .from('band_events')
          .select('id, kind, title, starts_at, location')
          .gte('starts_at', new Date().toISOString())
          .order('starts_at', { ascending: true })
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

      if (eventRows && eventRows.length > 0) {
        setNextEvent(eventRows[0] as NextEvent)
      } else {
        setNextEvent(null)
      }
    }

    loadSummary()

    const channel = supabase
      .channel('band-hub-home-summary')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'band_transactions' },
        () => loadSummary()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'band_events' },
        () => loadSummary()
      )
      .subscribe()

    return () => {
      active = false
      supabase.removeChannel(channel)
    }
  }, [])

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        overflowY: 'auto',
        padding: '14px',
        gap: '10px',
      }}
    >
      <div
        style={{
          ...GLASS_CARD_STYLE,
          borderRadius: '16px',
          padding: '14px 16px',
          display: 'flex',
          flexDirection: 'column',
          gap: '4px',
        }}
      >
        <div
          style={{
            fontSize: '11px',
            fontWeight: 700,
            letterSpacing: '0.08em',
            color: 'var(--accent-red)',
            textTransform: 'uppercase',
          }}
        >
          Vitajte v Band Hub
        </div>
        <div style={{ fontSize: '22px', fontWeight: 800, textShadow: '0 2px 10px rgba(0,0,0,0.8)' }}>
          COLDBLOODED
        </div>
        <div style={{ fontSize: '13px', color: 'rgba(255,255,255,0.82)' }}>
          Rýchly prehľad kasy, najbližšieho termínu a komunikácie kapely.
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
        <button
          type="button"
          onClick={() => onNavigate('finances')}
          style={{
            ...GLASS_CARD_STYLE,
            textAlign: 'left',
            borderRadius: '14px',
            padding: '12px 14px',
            color: '#FFFFFF',
            cursor: 'pointer',
            display: 'flex',
            flexDirection: 'column',
            gap: '5px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Wallet size={17} color="#22C55E" />
            <ArrowRight size={15} color="rgba(255,255,255,0.75)" />
          </div>
          <div style={{ fontSize: '12px', color: 'rgba(255,255,255,0.78)' }}>Kapelná kasa</div>
          <div style={{ fontSize: '18px', fontWeight: 800, textShadow: '0 2px 8px rgba(0,0,0,0.85)' }}>
            {balance === null ? '...' : formatEur(balance)}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('chat')}
          style={{
            ...GLASS_CARD_STYLE,
            textAlign: 'left',
            borderRadius: '14px',
            padding: '12px 14px',
            color: '#FFFFFF',
            cursor: 'pointer',
            display: 'flex',
            flexDirection: 'column',
            gap: '5px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <MessageSquare size={17} color="var(--accent-red)" />
            {unreadMessages > 0 ? (
              <span
                style={{
                  backgroundColor: 'var(--accent-red)',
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
              <ArrowRight size={15} color="rgba(255,255,255,0.75)" />
            )}
          </div>
          <div style={{ fontSize: '12px', color: 'rgba(255,255,255,0.78)' }}>Chat kapely</div>
          <div style={{ fontSize: '16px', fontWeight: 800, textShadow: '0 2px 8px rgba(0,0,0,0.85)' }}>
            {unreadMessages > 0 ? `${unreadMessages} nové` : 'Otvoriť chat'}
          </div>
        </button>
      </div>

      <button
        type="button"
        onClick={() => onNavigate('events')}
        style={{
          ...GLASS_CARD_STYLE,
          textAlign: 'left',
          borderRadius: '14px',
          padding: '13px 15px',
          color: '#FFFFFF',
          cursor: 'pointer',
          display: 'flex',
          flexDirection: 'column',
          gap: '6px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Calendar size={17} color="var(--accent-red)" />
            <span style={{ fontWeight: 700, fontSize: '14px' }}>Koncerty a kalendár</span>
          </div>
          <ArrowRight size={16} color="rgba(255,255,255,0.75)" />
        </div>

        {nextEvent ? (
          <>
            <div style={{ fontSize: '16px', fontWeight: 800, textShadow: '0 2px 8px rgba(0,0,0,0.85)' }}>
              {KIND_LABELS[nextEvent.kind]}: {nextEvent.title}
            </div>
            <div style={{ fontSize: '12px', color: 'rgba(255,255,255,0.82)' }}>
              {formatEventDate(nextEvent.starts_at)}
              {nextEvent.location ? (
                <span style={{ marginLeft: '10px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <MapPin size={13} />
                  {nextEvent.location}
                </span>
              ) : null}
            </div>
          </>
        ) : (
          <div style={{ fontSize: '12px', color: 'rgba(255,255,255,0.8)' }}>
            Zatiaľ nie je naplánovaná žiadna udalosť. Klikni a pridaj koncert alebo skúšku.
          </div>
        )}
      </button>
    </div>
  )
}
