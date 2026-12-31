import { useEffect, useState } from 'react'
import { MessageSquare, Wallet, Users, LogOut } from 'lucide-react'
import { supabase } from './lib/supabase'
import { BandChat } from './components/BandChat'
import { BandFinances } from './components/BandFinances'

type ActiveTab = 'chat' | 'finances' | 'band'

export function App() {
  const [userId, setUserId] = useState<string | null>(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<ActiveTab>('chat')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [authError, setAuthError] = useState<string | null>(null)
  const [signingIn, setSigningIn] = useState(false)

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
          height: '100dvh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: 'var(--bg-main)',
          color: 'var(--text-secondary)',
        }}
      >
        Načítavam...
      </div>
    )
  }

  if (!userId) {
    return (
      <div
        style={{
          minHeight: '100dvh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '16px',
          backgroundColor: 'var(--bg-main)',
        }}
      >
        <form
          onSubmit={handleLogin}
          style={{
            width: '100%',
            maxWidth: '380px',
            backgroundColor: 'var(--bg-card)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '14px',
            padding: '20px',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
          }}
        >
          <div style={{ fontWeight: 800, fontSize: '18px' }}>COLDBLOODED</div>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="E-mail"
            required
            style={{
              backgroundColor: 'var(--bg-elevated)',
              border: '1px solid var(--border-subtle)',
              borderRadius: '10px',
              padding: '11px 12px',
              fontSize: '15px',
            }}
          />
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Heslo"
            required
            style={{
              backgroundColor: 'var(--bg-elevated)',
              border: '1px solid var(--border-subtle)',
              borderRadius: '10px',
              padding: '11px 12px',
              fontSize: '15px',
            }}
          />
          {authError && (
            <div style={{ color: 'var(--accent-red)', fontSize: '13px' }}>{authError}</div>
          )}
          <button
            type="submit"
            disabled={signingIn}
            style={{
              padding: '12px',
              borderRadius: '10px',
              border: 'none',
              backgroundColor: 'var(--accent-red)',
              color: '#FFFFFF',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            {signingIn ? 'Prihlasujem...' : 'Prihlásiť sa'}
          </button>
        </form>
      </div>
    )
  }

  const headerSubtitle =
    activeTab === 'chat'
      ? 'SKUPINOVÝ CHAT'
      : activeTab === 'finances'
        ? 'FINANCIE'
        : 'KAPELA'

  return (
    <div
      style={{
        height: '100dvh',
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: 'var(--bg-main)',
        color: '#FFFFFF',
      }}
    >
      <header
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '12px 16px',
          backgroundColor: 'var(--bg-elevated)',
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
          onClick={handleLogout}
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

      <main style={{ flex: 1, minHeight: 0, overflow: 'hidden' }}>
        {activeTab === 'chat' && <BandChat currentUserId={userId} />}
        {activeTab === 'finances' && <BandFinances currentUserId={userId} />}
        {activeTab === 'band' && (
          <div style={{ padding: '16px', color: 'var(--text-secondary)' }}>
            Sekcia Kapela je aktívna.
          </div>
        )}
      </main>

      <nav
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr 1fr',
          backgroundColor: 'var(--bg-elevated)',
          borderTop: '1px solid var(--border-subtle)',
        }}
      >
        <button
          type="button"
          onClick={() => setActiveTab('chat')}
          style={{
            padding: '11px 8px',
            border: 'none',
            background: 'transparent',
            color: activeTab === 'chat' ? 'var(--accent-red)' : 'var(--text-secondary)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          <MessageSquare size={17} />
          Chat
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('finances')}
          style={{
            padding: '11px 8px',
            border: 'none',
            background: 'transparent',
            color: activeTab === 'finances' ? 'var(--accent-red)' : 'var(--text-secondary)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          <Wallet size={17} />
          Financie
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('band')}
          style={{
            padding: '11px 8px',
            border: 'none',
            background: 'transparent',
            color: activeTab === 'band' ? 'var(--accent-red)' : 'var(--text-secondary)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          <Users size={17} />
          Kapela
        </button>
      </nav>
    </div>
  )
}

export default App
