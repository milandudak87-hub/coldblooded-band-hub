import { useEffect, useRef, useState } from 'react'
import { Home, MessageSquare, Wallet, Calendar, LogOut, Mail, Lock } from 'lucide-react'
import { supabase } from './lib/supabase'
import { BandHome, type AppTab as HomeTab } from './components/BandHome'
import { BandChat } from './components/BandChat'
import { BandFinances } from './components/BandFinances'
import { BandEvents } from './components/BandEvents'
import { BandRent } from './components/BandRent'

export type AppTab = HomeTab | 'rent'

const BAND_BG_LOGO_URL =
  'https://www.coldblooded.sk/user/documents/upload/IMG_20260517_202059.png'

interface IncomingToast {
  id: string
  body: string
}

interface RealtimeMessagePayload {
  new: {
    id?: string
    user_id?: string
    body?: string | null
    attachment_name?: string | null
  }
}

function playMessageBeep() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return
    const ctx = new AudioCtx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.value = 740
    gain.gain.value = 0.06
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + 0.12)
  } catch {
    // ignoruj ak prehliadač blokuje audio
  }
}

function BrandBackground() {
  return (
    <div
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 0,
        pointerEvents: 'none',
        backgroundColor: '#0A0A0C',
      }}
    >
      <div
        style={{
          position: 'absolute',
          inset: 0,
          backgroundImage: `url("${BAND_BG_LOGO_URL}")`,
          backgroundSize: 'min(92vw, 560px) auto',
          backgroundPosition: 'center 58%',
          backgroundRepeat: 'no-repeat',
          opacity: 0.52,
          filter: 'contrast(1.25) saturate(1.2)',
          WebkitMaskImage:
            'radial-gradient(ellipse 78% 58% at 50% 58%, #000 45%, transparent 96%)',
          maskImage:
            'radial-gradient(ellipse 78% 58% at 50% 58%, #000 45%, transparent 96%)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'linear-gradient(180deg, rgba(10,10,12,0.72) 0%, rgba(10,10,12,0.22) 55%, rgba(10,10,12,0.82) 100%)',
        }}
      />
    </div>
  )
}

export function App() {
  const [userId, setUserId] = useState<string | null>(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<AppTab>('home')
  const [unreadMessages, setUnreadMessages] = useState(0)
  const [toast, setToast] = useState<IncomingToast | null>(null)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [authError, setAuthError] = useState<string | null>(null)
  const [signingIn, setSigningIn] = useState(false)

  const activeTabRef = useRef<AppTab>('home')
  activeTabRef.current = activeTab

  useEffect(() => {
    let active = true

    supabase.auth.getSession().then(({ data }) => {
      if (!active) return
      setUserId(data.session?.user?.id ?? null)
      setAuthLoading(false)
    })

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return
      setUserId(session?.user?.id ?? null)
      setAuthLoading(false)
    })

    return () => {
      active = false
      subscription.subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (!userId) return

    const channel = supabase
      .channel('band-hub-messenger-alerts')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages' },
        (payload: RealtimeMessagePayload) => {
          const msg = payload.new
          if (!msg || msg.user_id === userId) return

          if (activeTabRef.current !== 'chat' || document.hidden) {
            const label =
              msg.body?.trim() ||
              (msg.attachment_name ? `Príloha: ${msg.attachment_name}` : 'Nová správa v chate kapely')

            setUnreadMessages((n) => n + 1)
            setToast({
              id: msg.id ?? String(Date.now()),
              body: label,
            })
            playMessageBeep()
          }
        },
      )
      .subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [userId])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 4500)
    return () => window.clearTimeout(timer)
  }, [toast])

  const openTab = (tab: AppTab) => {
    setActiveTab(tab)
    if (tab === 'chat') {
      setUnreadMessages(0)
      setToast(null)
    }
  }

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    if (signingIn) return
    setSigningIn(true)
    setAuthError(null)

    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) setAuthError(error.message)
    setSigningIn(false)
  }

  const handleLogout = async () => {
    await supabase.auth.signOut()
  }

  if (authLoading) {
    return (
      <div
        style={{
          position: 'relative',
          minHeight: '100dvh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--text-secondary)',
          backgroundColor: '#0A0A0C',
        }}
      >
        <BrandBackground />
        <span style={{ position: 'relative', zIndex: 1 }}>Načítavam...</span>
      </div>
    )
  }

  if (!userId) {
    return (
      <div
        style={{
          position: 'relative',
          minHeight: '100dvh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '20px',
          backgroundColor: '#0A0A0C',
          color: '#FFFFFF',
        }}
      >
        <BrandBackground />
        <form
          onSubmit={handleLogin}
          style={{
            position: 'relative',
            zIndex: 1,
            width: '100%',
            maxWidth: '390px',
            boxSizing: 'border-box',
            background:
              'linear-gradient(160deg, rgba(127, 29, 29, 0.26) 0%, rgba(18, 18, 22, 0.94) 52%)',
            backdropFilter: 'blur(12px)',
            WebkitBackdropFilter: 'blur(12px)',
            border: '1px solid rgba(239, 68, 68, 0.36)',
            borderRadius: '18px',
            padding: '24px 20px',
            display: 'flex',
            flexDirection: 'column',
            gap: '14px',
            boxShadow: '0 18px 42px rgba(0, 0, 0, 0.55)',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <div
              style={{
                fontSize: '11px',
                fontWeight: 800,
                letterSpacing: '0.14em',
                color: '#F87171',
                textTransform: 'uppercase',
              }}
            >
              Band Hub
            </div>
            <div style={{ fontSize: '24px', fontWeight: 900, letterSpacing: '0.04em' }}>
              COLDBLOODED
            </div>
            <div style={{ fontSize: '13px', color: 'rgba(255, 255, 255, 0.72)' }}>
              Prihlás sa do kapelného prehľadu.
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <label
              htmlFor="login-email"
              style={{ fontSize: '12px', fontWeight: 700, color: 'rgba(255, 255, 255, 0.85)' }}
            >
              E-mail
            </label>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <Mail
                size={16}
                color="rgba(255, 255, 255, 0.5)"
                style={{ position: 'absolute', left: '13px', pointerEvents: 'none' }}
              />
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="meno@domena.sk"
                required
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  backgroundColor: 'rgba(10, 10, 14, 0.9)',
                  color: '#FFFFFF',
                  caretColor: '#EF4444',
                  border: '1px solid rgba(255, 255, 255, 0.16)',
                  borderRadius: '12px',
                  padding: '12px 14px 12px 38px',
                  fontSize: '15px',
                  outline: 'none',
                }}
              />
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <label
              htmlFor="login-password"
              style={{ fontSize: '12px', fontWeight: 700, color: 'rgba(255, 255, 255, 0.85)' }}
            >
              Heslo
            </label>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <Lock
                size={16}
                color="rgba(255, 255, 255, 0.5)"
                style={{ position: 'absolute', left: '13px', pointerEvents: 'none' }}
              />
              <input
                id="login-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  backgroundColor: 'rgba(10, 10, 14, 0.9)',
                  color: '#FFFFFF',
                  caretColor: '#EF4444',
                  border: '1px solid rgba(255, 255, 255, 0.16)',
                  borderRadius: '12px',
                  padding: '12px 14px 12px 38px',
                  fontSize: '15px',
                  outline: 'none',
                }}
              />
            </div>
          </div>

          {authError && (
            <div
              style={{
                backgroundColor: 'rgba(127, 29, 29, 0.45)',
                border: '1px solid rgba(248, 113, 113, 0.55)',
                borderRadius: '10px',
                padding: '9px 12px',
                color: '#FCA5A5',
                fontSize: '13px',
              }}
            >
              {authError}
            </div>
          )}

          <button
            type="submit"
            disabled={signingIn}
            style={{
              marginTop: '4px',
              width: '100%',
              boxSizing: 'border-box',
              padding: '13px 16px',
              borderRadius: '12px',
              border: '1px solid rgba(248, 113, 113, 0.45)',
              background: 'linear-gradient(135deg, #DC2626 0%, #991B1B 100%)',
              color: '#FFFFFF',
              fontSize: '14.5px',
              fontWeight: 800,
              letterSpacing: '0.02em',
              cursor: signingIn ? 'wait' : 'pointer',
              opacity: signingIn ? 0.75 : 1,
              boxShadow: '0 8px 20px rgba(153, 27, 27, 0.38)',
            }}
          >
            {signingIn ? 'Prihlasujem...' : 'Prihlásiť sa'}
          </button>
        </form>
      </div>
    )
  }

  const headerSubtitle =
    activeTab === 'home'
      ? 'ÚVOD'
      : activeTab === 'chat'
        ? 'SKUPINOVÝ CHAT'
        : activeTab === 'finances'
          ? 'FINANCIE'
          : activeTab === 'rent'
            ? 'NÁJOM'
            : 'KONCERTY & KALENDÁR'

  const isChatTab = activeTab === 'chat'

  return (
    <div
      style={{
        position: 'relative',
        minHeight: '100dvh',
        height: isChatTab ? '100dvh' : 'auto',
        display: 'flex',
        flexDirection: 'column',
        color: '#FFFFFF',
        backgroundColor: '#0A0A0C',
      }}
    >
      <BrandBackground />

      <header
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 20,
          flexShrink: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '12px 16px',
          backgroundColor: 'rgba(20, 20, 23, 0.94)',
          backdropFilter: 'blur(10px)',
          WebkitBackdropFilter: 'blur(10px)',
          borderBottom: '1px solid var(--border-subtle)',
        }}
      >
        <div>
          <div style={{ fontWeight: 800, fontSize: '16px', letterSpacing: '0.04em' }}>
            COLDBLOODED
          </div>
          <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--accent-red)' }}>
            {headerSubtitle}
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleLogout()}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            backgroundColor: 'var(--bg-card)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '8px',
            padding: '7px 11px',
            color: '#FFFFFF',
            fontSize: '13px',
            cursor: 'pointer',
          }}
        >
          <LogOut size={15} />
          Odhlásiť
        </button>
      </header>

      {toast && (
        <button
          type="button"
          onClick={() => openTab('chat')}
          style={{
            position: 'fixed',
            top: '68px',
            left: '12px',
            right: '12px',
            zIndex: 50,
            backgroundColor: '#18181B',
            border: '1px solid var(--accent-red)',
            borderRadius: '14px',
            padding: '12px 14px',
            color: '#FFFFFF',
            textAlign: 'left',
            boxShadow: '0 10px 28px rgba(0,0,0,0.45)',
            cursor: 'pointer',
          }}
        >
          <div style={{ fontSize: '11px', fontWeight: 800, color: 'var(--accent-red)' }}>
            NOVÁ SPRÁVA · CHAT
          </div>
          <div
            style={{
              fontSize: '14px',
              marginTop: '2px',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {toast.body}
          </div>
        </button>
      )}

      <main
        style={{
          position: 'relative',
          zIndex: 1,
          flex: 1,
          minHeight: 0,
          boxSizing: 'border-box',
          overflow: isChatTab ? 'hidden' : 'visible',
          paddingBottom: isChatTab
            ? 'calc(64px + env(safe-area-inset-bottom, 0px))'
            : '74px',
        }}
      >
        {activeTab === 'home' && (
          <BandHome onNavigate={openTab} unreadMessages={unreadMessages} />
        )}
        {activeTab === 'chat' && <BandChat currentUserId={userId} />}
        {activeTab === 'finances' && <BandFinances currentUserId={userId} />}
        {activeTab === 'events' && <BandEvents currentUserId={userId} />}
        {activeTab === 'rent' && <BandRent currentUserId={userId} />}
      </main>

      <nav
        style={{
          position: 'fixed',
          left: 0,
          right: 0,
          bottom: 0,
          zIndex: 20,
          display: 'grid',
          gridTemplateColumns: 'repeat(4, 1fr)',
          paddingBottom: 'env(safe-area-inset-bottom, 0px)',
          backgroundColor: 'rgba(20, 20, 23, 0.95)',
          backdropFilter: 'blur(10px)',
          WebkitBackdropFilter: 'blur(10px)',
          borderTop: '1px solid var(--border-subtle)',
        }}
      >
        <button
          type="button"
          onClick={() => openTab('home')}
          style={{
            padding: '10px 4px',
            border: 'none',
            background: 'transparent',
            color: activeTab === 'home' ? 'var(--accent-red)' : 'var(--text-secondary)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '3px',
            fontSize: '11px',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          <Home size={17} />
          Úvod
        </button>

        <button
          type="button"
          onClick={() => openTab('chat')}
          style={{
            position: 'relative',
            padding: '10px 4px',
            border: 'none',
            background: 'transparent',
            color: activeTab === 'chat' ? 'var(--accent-red)' : 'var(--text-secondary)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '3px',
            fontSize: '11px',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          <MessageSquare size={17} />
          Chat
          {unreadMessages > 0 && (
            <span
              style={{
                position: 'absolute',
                top: '5px',
                right: '18%',
                backgroundColor: 'var(--accent-red)',
                color: '#FFFFFF',
                borderRadius: '999px',
                padding: '0 5px',
                fontSize: '10px',
                fontWeight: 800,
                lineHeight: '16px',
              }}
            >
              {unreadMessages}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => openTab('finances')}
          style={{
            padding: '10px 4px',
            border: 'none',
            background: 'transparent',
            color: activeTab === 'finances' ? 'var(--accent-red)' : 'var(--text-secondary)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '3px',
            fontSize: '11px',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          <Wallet size={17} />
          Financie
        </button>

        <button
          type="button"
          onClick={() => openTab('events')}
          style={{
            padding: '10px 4px',
            border: 'none',
            background: 'transparent',
            color: activeTab === 'events' ? 'var(--accent-red)' : 'var(--text-secondary)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '3px',
            fontSize: '11px',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          <Calendar size={17} />
          Koncerty
        </button>
      </nav>
    </div>
  )
}

export default App
