import {
  Component,
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
  type FormEvent,
  type ReactNode,
} from 'react'
import type { Session } from '@supabase/supabase-js'
import { Home, MessageSquare, Wallet, Calendar, Package, LogOut } from 'lucide-react'
import { supabase } from './lib/supabase'
import { BandHome, type AppTab } from './components/BandHome'
import { BandChat } from './components/BandChat'
import { ConcertsPage } from './components/ConcertsPage'
import { BandFinances } from './components/BandFinances'
import { BandRent } from './components/BandRent'
import { BandMerch } from './components/BandMerch'
import { BandConcertSales } from './components/BandConcertSales'

const LOGO_URL =
  'https://www.coldblooded.sk/user/documents/upload/IMG_20260517_202059.png'

const APP_BACKGROUND_STYLE: CSSProperties = {
  color: '#fff',
  backgroundColor: '#09090b',
  position: 'relative',
}

const LOGO_WATERMARK_STYLE: CSSProperties = {
  position: 'fixed',
  inset: 0,
  pointerEvents: 'none',
  zIndex: 0,
  backgroundImage: `radial-gradient(circle at center, rgba(9, 9, 11, 0.12) 25%, rgba(9, 9, 11, 0.96) 85%), url("${LOGO_URL}")`,
  backgroundRepeat: 'no-repeat',
  backgroundPosition: 'center center',
  backgroundSize: 'min(82vw, 520px)',
  opacity: 0.18,
  filter: 'contrast(1.06) saturate(1.1)',
}

interface ErrorBoundaryState {
  error: Error | null
}

class TabErrorBoundary extends Component<
  { children: ReactNode; resetKey: string },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { error: null }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error }
  }

  componentDidUpdate(prevProps: { resetKey: string }) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.error) {
      this.setState({ error: null })
    }
  }

  render() {
    if (this.state.error) {
      return (
        <div
          style={{
            margin: '16px',
            padding: '16px',
            borderRadius: '14px',
            backgroundColor: 'rgba(127, 29, 29, 0.28)',
            border: '1px solid rgba(239, 68, 68, 0.55)',
            color: '#FECACA',
            fontSize: '13px',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
          }}
        >
          <div style={{ fontWeight: 800, color: '#fff' }}>Chyba v zobrazení záložky</div>
          <div style={{ fontFamily: 'monospace', wordBreak: 'break-word' }}>
            {this.state.error.message}
          </div>
          <button
            type="button"
            onClick={() => this.setState({ error: null })}
            style={{
              alignSelf: 'flex-start',
              padding: '7px 12px',
              borderRadius: '9px',
              border: '1px solid rgba(255,255,255,0.2)',
              backgroundColor: 'rgba(0,0,0,0.35)',
              color: '#fff',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Skúsiť znova
          </button>
        </div>
      )
    }
    return this.props.children
  }
}

export function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<AppTab>('home')
  const [unreadMessages, setUnreadMessages] = useState(0)

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [authError, setAuthError] = useState<string | null>(null)
  const [authBusy, setAuthBusy] = useState(false)

  useEffect(() => {
    let active = true

    void supabase.auth.getSession().then(({ data }) => {
      if (!active) return
      setSession(data.session)
      setLoading(false)
    })

    const { data: sub } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return
      setSession(nextSession)
      setLoading(false)
    })

    return () => {
      active = false
      sub.subscription.unsubscribe()
    }
  }, [])

  const currentUserId = session?.user?.id ?? ''

  useEffect(() => {
    if (!currentUserId) return

    let active = true

    const loadUnread = async () => {
      const { data: msgs } = await supabase
        .from('messages')
        .select('id, user_id')
        .order('created_at', { ascending: false })
        .limit(60)

      if (!active || !msgs) return
      const others = msgs.filter((m: { id: string; user_id: string }) => m.user_id !== currentUserId)
      if (others.length === 0) {
        setUnreadMessages(0)
        return
      }

      const { data: reads } = await supabase
        .from('message_reads')
        .select('message_id')
        .eq('user_id', currentUserId)
        .in('message_id', others.map((m: { id: string }) => m.id))

      if (!active) return
      const readSet = new Set((reads ?? []).map((r: { message_id: string }) => r.message_id))
      setUnreadMessages(others.filter((m: { id: string }) => !readSet.has(m.id)).length)
    }

    void loadUnread()

    const channel = supabase
      .channel('band-hub-unread-badge')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages' },
        () => void loadUnread(),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'message_reads' },
        () => void loadUnread(),
      )
      .subscribe()

    return () => {
      active = false
      void supabase.removeChannel(channel)
    }
  }, [currentUserId, activeTab])

  const tabTitle = useMemo(() => {
    switch (activeTab) {
      case 'chat':
        return 'CHAT KAPELY'
      case 'finances':
        return 'FINANCIE'
      case 'events':
        return 'KONCERTY'
      case 'merch':
        return 'SKLAD / MERCH'
      case 'sales':
        return 'PREDAJ / KONCERT'
      case 'rent':
        return 'NÁJOM'
      default:
        return 'ÚVOD'
    }
  }, [activeTab])

  const handleSignIn = async (e: FormEvent) => {
    e.preventDefault()
    setAuthError(null)
    setAuthBusy(true)
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      })
      if (error) setAuthError(error.message)
    } finally {
      setAuthBusy(false)
    }
  }

  const handleSignOut = async () => {
    await supabase.auth.signOut()
    setActiveTab('home')
  }

  if (loading) {
    return (
      <div
        style={{
          ...APP_BACKGROUND_STYLE,
          minHeight: '100dvh',
          display: 'grid',
          placeItems: 'center',
        }}
      >
        <div style={LOGO_WATERMARK_STYLE} aria-hidden="true" />
        <span style={{ position: 'relative', zIndex: 1 }}>Načítavam…</span>
      </div>
    )
  }

  if (!session) {
    return (
      <div
        style={{
          ...APP_BACKGROUND_STYLE,
          minHeight: '100dvh',
          display: 'grid',
          placeItems: 'center',
          padding: '16px',
        }}
      >
        <div style={LOGO_WATERMARK_STYLE} aria-hidden="true" />
        <form
          onSubmit={(e) => void handleSignIn(e)}
          style={{
            position: 'relative',
            zIndex: 1,
            width: '100%',
            maxWidth: '380px',
            backgroundColor: 'rgba(18, 18, 22, 0.9)',
            border: '1px solid rgba(255,255,255,0.14)',
            borderRadius: '16px',
            padding: '20px',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
            color: '#fff',
          }}
        >
          <div style={{ fontWeight: 900, fontSize: '20px' }}>COLDBLOODED</div>
          {authError && <div style={{ color: '#F87171', fontSize: '13px' }}>{authError}</div>}
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="E-mail"
            style={{ padding: '10px 12px', borderRadius: '10px', border: '1px solid #333', background: '#111', color: '#fff' }}
          />
          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Heslo"
            style={{ padding: '10px 12px', borderRadius: '10px', border: '1px solid #333', background: '#111', color: '#fff' }}
          />
          <button
            type="submit"
            disabled={authBusy}
            style={{ padding: '11px', borderRadius: '10px', border: 'none', background: '#E11D48', color: '#fff', fontWeight: 800, cursor: 'pointer' }}
          >
            {authBusy ? 'Prihlasujem…' : 'Prihlásiť sa'}
          </button>
        </form>
      </div>
    )
  }

  return (
    <div
      style={{
        ...APP_BACKGROUND_STYLE,
        display: 'flex',
        flexDirection: 'column',
        height: '100dvh',
        overflowX: 'clip',
      }}
    >
      <div style={LOGO_WATERMARK_STYLE} aria-hidden="true" />

      <header
        style={{
          position: 'relative',
          zIndex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '10px 16px',
          borderBottom: '1px solid rgba(255,255,255,0.12)',
          backgroundColor: 'rgba(14, 14, 18, 0.88)',
          flexShrink: 0,
        }}
      >
        <div>
          <div style={{ fontWeight: 900, fontSize: '15px', letterSpacing: '0.06em' }}>COLDBLOODED</div>
          <div style={{ fontSize: '11px', color: 'rgba(255,255,255,0.68)' }}>{tabTitle}</div>
        </div>
        <button
          type="button"
          onClick={() => void handleSignOut()}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '6px 10px',
            borderRadius: '9px',
            border: '1px solid rgba(255,255,255,0.16)',
            background: 'rgba(255,255,255,0.06)',
            color: '#fff',
            fontSize: '12px',
            cursor: 'pointer',
          }}
        >
          <LogOut size={14} />
          Odhlásiť
        </button>
      </header>

      <main
        style={{
          position: 'relative',
          zIndex: 1,
          flex: 1,
          minHeight: 0,
          minWidth: 0,
          overflowY: 'auto',
          overflowX: 'clip',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <TabErrorBoundary resetKey={activeTab}>
          {activeTab === 'home' && (
            <BandHome
              onNavigate={(tab) => {
                setActiveTab(tab)
                if (tab === 'chat') setUnreadMessages(0)
              }}
              unreadMessages={unreadMessages}
            />
          )}
          {activeTab === 'chat' && <BandChat currentUserId={currentUserId} />}
          {activeTab === 'finances' && <BandFinances currentUserId={currentUserId} />}
          {activeTab === 'events' && <ConcertsPage />}
          {activeTab === 'merch' && <BandMerch currentUserId={currentUserId} />}
          {activeTab === 'sales' && (
            <BandConcertSales
              currentUserId={currentUserId}
              onGoToFinances={() => setActiveTab('finances')}
            />
          )}
          {activeTab === 'rent' && <BandRent currentUserId={currentUserId} />}
        </TabErrorBoundary>
      </main>

      <nav
        style={{
          position: 'relative',
          zIndex: 1,
          display: 'grid',
          gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
          borderTop: '1px solid rgba(255,255,255,0.12)',
          backgroundColor: 'rgba(14, 14, 18, 0.94)',
          flexShrink: 0,
        }}
      >
        <button
          type="button"
          onClick={() => setActiveTab('home')}
          style={{ padding: '10px 2px', background: 'none', border: 'none', color: activeTab === 'home' ? '#EF4444' : '#fff', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '3px', fontSize: '10px', cursor: 'pointer', minWidth: 0 }}
        >
          <Home size={18} />
          Úvod
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveTab('chat')
            setUnreadMessages(0)
          }}
          style={{ padding: '10px 2px', background: 'none', border: 'none', color: activeTab === 'chat' ? '#EF4444' : '#fff', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '3px', fontSize: '10px', cursor: 'pointer', minWidth: 0 }}
        >
          <MessageSquare size={18} />
          Chat{unreadMessages > 0 ? ` (${unreadMessages})` : ''}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('finances')}
          style={{ padding: '10px 2px', background: 'none', border: 'none', color: activeTab === 'finances' ? '#EF4444' : '#fff', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '3px', fontSize: '10px', cursor: 'pointer', minWidth: 0 }}
        >
          <Wallet size={18} />
          Financie
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('events')}
          style={{ padding: '10px 2px', background: 'none', border: 'none', color: activeTab === 'events' ? '#EF4444' : '#fff', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '3px', fontSize: '10px', cursor: 'pointer', minWidth: 0 }}
        >
          <Calendar size={18} />
          Koncerty
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('merch')}
          style={{ padding: '10px 2px', background: 'none', border: 'none', color: activeTab === 'merch' ? '#EF4444' : '#fff', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '3px', fontSize: '10px', cursor: 'pointer', minWidth: 0 }}
        >
          <Package size={18} />
          Sklad
        </button>
      </nav>
    </div>
  )
}

export default App
