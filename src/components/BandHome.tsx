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

const CARD_BG = 'rgba(20, 20, 23, 0.62)'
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
        gap: '14px',
      }}
    >
      <div
        style={{
          backgroundColor: CARD_BG,
          backdropFilter: 'blur(6px)',
          WebkitBackdropFilter: 'blur(6px)',
          border: CARD_BORDER,
          borderRadius: '16px',
          padding: '18px',
          display: 'flex',
          flexDirection: 'column',
          gap: '6px',
        }}
      >
        <div
          style={{
            fontSize: '12px',
            fontWeight: 700,
            letterSpacing: '0.08em',
            color: 'var(--accent-red)',
            textTransform: 'uppercase',
          }}
        >
          Vitajte v Band Hub
        </div>
        <div style={{ fontSize: '24px', fontWeight: 800 }}>COLDBLOODED</div>
        <div style={{ fontSize: '14px', color: 'var(--text-secondary)' }}>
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
              backgroundColor: 'rgba(127, 29, 29, 0.35)',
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
            backdropFilter: 'blur(6px)',
            WebkitBackdropFilter: 'blur(6px)',
            border: CARD_BORDER,
            borderRadius: '14px',
            padding: '14px',
            color: '#FFFFFF',
            cursor: 'pointer',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Wallet size={18} color="#22C55E" />
            <ArrowRight size={15} color="var(--text-secondary)" />
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Kapelná kasa</div>
          <div style={{ fontSize: '18px', fontWeight: 800 }}>
            {balance === null ? '...' : formatEur(balance)}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('chat')}
          style={{
            textAlign: 'left',
            backgroundColor: CARD_BG,
            backdropFilter: 'blur(6px)',
            WebkitBackdropFilter: 'blur(6px)',
            border: CARD_BORDER,
            borderRadius: '14px',
            padding: '14px',
            color: '#FFFFFF',
            cursor: 'pointer',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <MessageSquare size={18} color="var(--accent-red)" />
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
              <ArrowRight size={15} color="var(--text-secondary)" />
            )}
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Chat kapely</div>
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
          backdropFilter: 'blur(6px)',
          WebkitBackdropFilter: 'blur(6px)',
          border: CARD_BORDER,
          borderRadius: '14px',
          padding: '14px 16px',
          color: '#FFFFFF',
          cursor: 'pointer',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <Home size={18} color="var(--accent-red)" />
          <div>
            <div style={{ fontWeight: 700, fontSize: '14px' }}>Nájom (rok / mesiace)</div>
            <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
              100 € / mesiac · 33,33 € podiel
            </div>
          </div>
        </div>
        <ArrowRight size={16} color="var(--text-secondary)" />
      </button>

      <button
        type="button"
        onClick={() => onNavigate('events')}
        style={{
          textAlign: 'left',
          backgroundColor: CARD_BG,
          backdropFilter: 'blur(6px)',
          WebkitBackdropFilter: 'blur(6px)',
          border: CARD_BORDER,
          borderRadius: '14px',
          padding: '16px',
          color: '#FFFFFF',
          cursor: 'pointer',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Calendar size={18} color="var(--accent-red)" />
            <span style={{ fontWeight: 700, fontSize: '14px' }}>Koncerty a kalendár</span>
          </div>
          <ArrowRight size={16} color="var(--text-secondary)" />
        </div>

        {nextEvent ? (
          <>
            <div style={{ fontSize: '17px', fontWeight: 800 }}>
              {KIND_LABELS[nextEvent.kind]}: {nextEvent.title}
            </div>
            <div style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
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
          <div style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
            Zatiaľ nie je naplánovaná žiadna udalosť. Klikni a pridaj koncert alebo skúšku.
          </div>
        )}
      </button>
    </div>
  )
}
