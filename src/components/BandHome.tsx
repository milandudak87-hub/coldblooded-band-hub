import { useEffect, useState } from 'react'
import { Calendar, MessageSquare, Wallet, ArrowRight, MapPin, Home, Download } from 'lucide-react'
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

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const CARD_BG = 'rgba(18, 18, 22, 0.68)'
const CARD_BORDER = '1px solid rgba(255, 255, 255, 0.14)'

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

export function BandHome({ onNavigate, unreadMessages }: BandHomeProps) {
  const [balance, setBalance] = useState<number | null>(null)
  const [nextEvent, setNextEvent] = useState<NextEvent | null>(null)
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null)
  const [isInstalled, setIsInstalled] = useState(false)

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

    void loadSummary()

    const channel = supabase
      .channel('band-hub-home-summary')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'band_transactions' },
        () => void loadSummary(),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'band_events' },
        () => void loadSummary(),
      )
      .subscribe()

    return () => {
      active = false
      void supabase.removeChannel(channel)
    }
  }, [])

  const handleInstallClick = async () => {
    if (!installPrompt) return
    await installPrompt.prompt()
    await installPrompt.userChoice
    setInstallPrompt(null)
  }

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        overflowY: 'auto',
        padding: '16px',
        gap: '12px',
      }}
    >
      <div
        style={{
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

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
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
            border:
              unreadMessages > 0 ? '1px solid rgba(239, 68, 68, 0.5)' : CARD_BORDER,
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

      <button
        type="button"
        onClick={() => onNavigate('rent')}
        style={{
          textAlign: 'left',
          backgroundColor: CARD_BG,
          border: CARD_BORDER,
          borderRadius: '14px',
          padding: '13px 15px',
          color: '#FFFFFF',
          cursor: 'pointer',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '12px',
          boxShadow: '0 6px 18px rgba(0, 0, 0, 0.25)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
          <span
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '10px',
              backgroundColor: 'rgba(239, 68, 68, 0.14)',
              border: '1px solid rgba(239, 68, 68, 0.3)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Home size={17} color="#EF4444" />
          </span>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 700, fontSize: '14.5px' }}>Nájom (rok / mesiace)</div>
            <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '1px' }}>
              100 € / mesiac · 33,33 € podiel
            </div>
          </div>
        </div>
        <ArrowRight size={16} color="var(--text-secondary)" style={{ flexShrink: 0 }} />
      </button>

      <button
        type="button"
        onClick={() => onNavigate('events')}
        style={{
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
    </div>
  )
}
