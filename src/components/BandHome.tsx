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

interface TxRow {
  amount: number | string | null
  type?: string | null
}

function formatEur(value: number): string {
  return value.toLocaleString('sk-SK', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

function formatEventDate(iso: string): string {
  return new Date(iso).toLocaleString('sk-SK', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function eventKindLabel(kind: NextEvent['kind']): string {
  if (kind === 'gig') return 'KONCERT'
  if (kind === 'rehearsal') return 'SKÚŠKA'
  if (kind === 'studio') return 'ŠTÚDIO'
  return 'INÉ'
}

const GLASS_CARD_STYLE = {
  backgroundColor: 'rgba(14, 14, 18, 0.44)',
  backdropFilter: 'blur(3.5px)',
  WebkitBackdropFilter: 'blur(3.5px)',
  border: '1px solid rgba(255, 255, 255, 0.14)',
  boxShadow: '0 8px 24px rgba(0, 0, 0, 0.25)',
} as const

async function loadBalanceFromSupabase(): Promise<number | null> {
  const candidates = ['band_transactions', 'transactions', 'band_finances']

  for (const table of candidates) {
    const res = await supabase.from(table).select('amount, type')
    if (!res.error && res.data) {
      const rows = res.data as TxRow[]
      return rows.reduce((sum, row) => {
        const amt = Number(row.amount) || 0
        if (row.type === 'expense' || row.type === 'out') return sum - amt
        if (row.type === 'income' || row.type === 'in') return sum + amt
        return sum + amt
      }, 0)
    }
  }

  return null
}

async function loadNextEventFromSupabase(): Promise<NextEvent | null> {
  const nowIso = new Date().toISOString()
  const candidates = ['band_events', 'events']

  for (const table of candidates) {
    const res = await supabase
      .from(table)
      .select('id, kind, title, starts_at, location')
      .gte('starts_at', nowIso)
      .order('starts_at', { ascending: true })
      .limit(1)

    if (!res.error && res.data) {
      return res.data.length > 0 ? (res.data[0] as NextEvent) : null
    }
  }

  return null
}

export function BandHome({ onNavigate, unreadMessages }: BandHomeProps) {
  const [balance, setBalance] = useState<number | null>(null)
  const [nextEvent, setNextEvent] = useState<NextEvent | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true

    const loadSummary = async () => {
      setLoading(true)

      const [nextBalance, upcoming] = await Promise.all([
        loadBalanceFromSupabase(),
        loadNextEventFromSupabase(),
      ])

      if (!active) return

      setBalance(nextBalance)
      setNextEvent(upcoming)
      setLoading(false)
    }

    loadSummary()

    const channel = supabase
      .channel('band-hub-home-summary')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'band_transactions' },
        () => {
          loadSummary()
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'transactions' },
        () => {
          loadSummary()
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'band_events' },
        () => {
          loadSummary()
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'events' },
        () => {
          loadSummary()
        }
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
        height: '100%',
        overflowY: 'auto',
        padding: '16px',
        display: 'flex',
        flexDirection: 'column',
        gap: '14px',
      }}
    >
      <div
        style={{
          ...GLASS_CARD_STYLE,
          borderRadius: '16px',
          padding: '18px',
        }}
      >
        <div
          style={{
            fontSize: '12px',
            fontWeight: 700,
            color: 'var(--accent-red)',
            letterSpacing: '0.06em',
          }}
        >
          COLDBLOODED HUB
        </div>
        <h1 style={{ margin: '6px 0 4px', fontSize: '22px', fontWeight: 800 }}>
          Kapelový prehľad
        </h1>
        <p style={{ margin: 0, fontSize: '14px', color: 'rgba(255, 255, 255, 0.82)' }}>
          Kasa, najbližší termín, nájom a tímový chat na jednom mieste.
        </p>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '12px',
        }}
      >
        <button
          type="button"
          onClick={() => onNavigate('finances')}
          style={{
            ...GLASS_CARD_STYLE,
            textAlign: 'left',
            borderRadius: '16px',
            padding: '16px',
            cursor: 'pointer',
            color: '#FFFFFF',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '12px', color: 'rgba(255, 255, 255, 0.76)', fontWeight: 700 }}>
              STAV KASY
            </span>
            <Wallet size={17} color="var(--accent-red)" />
          </div>
          <div style={{ marginTop: '10px', fontSize: '24px', fontWeight: 800 }}>
            {loading ? '...' : balance === null ? '—' : `${formatEur(balance)} €`}
          </div>
          <div
            style={{
              marginTop: '10px',
              fontSize: '12px',
              color: 'rgba(255, 255, 255, 0.76)',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
            }}
          >
            Otvoriť financie <ArrowRight size={13} />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('events')}
          style={{
            ...GLASS_CARD_STYLE,
            textAlign: 'left',
            borderRadius: '16px',
            padding: '16px',
            cursor: 'pointer',
            color: '#FFFFFF',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '12px', color: 'rgba(255, 255, 255, 0.76)', fontWeight: 700 }}>
              NAJBLIŽŠÍ TERMÍN
            </span>
            <Calendar size={17} color="var(--accent-red)" />
          </div>
          {loading ? (
            <div style={{ marginTop: '10px', fontSize: '15px', color: 'rgba(255, 255, 255, 0.76)' }}>
              Načítavam...
            </div>
          ) : nextEvent ? (
            <>
              <div style={{ marginTop: '8px', fontSize: '16px', fontWeight: 800 }}>
                {nextEvent.title}
              </div>
              <div style={{ marginTop: '4px', fontSize: '12px', color: 'var(--accent-red)', fontWeight: 700 }}>
                {eventKindLabel(nextEvent.kind)} · {formatEventDate(nextEvent.starts_at)}
              </div>
              {nextEvent.location && (
                <div
                  style={{
                    marginTop: '4px',
                    fontSize: '12px',
                    color: 'rgba(255, 255, 255, 0.76)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                  }}
                >
                  <MapPin size={12} />
                  {nextEvent.location}
                </div>
              )}
            </>
          ) : (
            <div style={{ marginTop: '10px', fontSize: '14px', color: 'rgba(255, 255, 255, 0.76)' }}>
              Žiadny nadchádzajúci termín
            </div>
          )}
        </button>
      </div>

      <button
        type="button"
        onClick={() => onNavigate('rent')}
        style={{
          ...GLASS_CARD_STYLE,
          textAlign: 'left',
          borderRadius: '14px',
          padding: '13px 15px',
          color: '#FFFFFF',
          cursor: 'pointer',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <div>
          <div style={{ fontWeight: 800, fontSize: '14px' }}>Nájom (rok / mesiace)</div>
          <div style={{ fontSize: '12px', color: 'rgba(255, 255, 255, 0.78)' }}>
            Prehľad platieb za skúšobňu
          </div>
        </div>
        <ArrowRight size={16} color="rgba(255, 255, 255, 0.75)" />
      </button>

      <button
        type="button"
        onClick={() => onNavigate('chat')}
        style={{
          ...GLASS_CARD_STYLE,
          borderRadius: '16px',
          padding: '15px 16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          color: '#FFFFFF',
          cursor: 'pointer',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <MessageSquare size={20} color="var(--accent-red)" />
          <div style={{ textAlign: 'left' }}>
            <div style={{ fontWeight: 700, fontSize: '15px' }}>Skupinový chat kapely</div>
            <div style={{ fontSize: '12px', color: 'rgba(255, 255, 255, 0.78)' }}>
              {unreadMessages > 0
                ? `${unreadMessages} nových neprečítaných správ`
                : 'Všetky správy prečítané'}
            </div>
          </div>
        </div>
        <ArrowRight size={18} color="rgba(255, 255, 255, 0.76)" />
      </button>
    </div>
  )
}
