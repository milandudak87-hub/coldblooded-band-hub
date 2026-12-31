import { Component, type ReactNode, useCallback, useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { MessageSquare, Globe, LogOut } from 'lucide-react'
import { supabase } from './lib/supabase'
import { Login } from './components/Login'
import { BandChat } from './components/BandChat'
import { BandPublicSection } from './components/BandPublicSection'
import type { AppTab } from './types'

class ErrorBoundary extends Component<
  { children: ReactNode },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  render() {
    if (this.state.error) {
      return (
        <pre style={{ color: '#ff6b6b', padding: 16, whiteSpace: 'pre-wrap' }}>
          {this.state.error.message}
          {'\n'}
          {this.state.error.stack}
        </pre>
      )
    }
    return this.props.children
  }
}

function AppContent() {
  const [session, setSession] = useState<Session | null>(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<AppTab>('chat')
  const [unreadCount, setUnreadCount] = useState(0)

  useEffect(() => {
    supabase.auth
      .getSession()
      .then(({ data }) => {
        setSession(data.session)
        setAuthLoading(false)
      })
      .catch(() => {
        setAuthLoading(false)
      })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      setAuthLoading(false)
    })

    return () => subscription.unsubscribe()
  }, [])

  const handleNewMessage = useCallback(() => {
    if (activeTab !== 'chat') {
      setUnreadCount((prev) => prev + 1)
    }
  }, [activeTab])

  const openChat = () => {
    setActiveTab('chat')
    setUnreadCount(0)
  }

  const handleLogout = async () => {
    await supabase.auth.signOut()
  }

  if (authLoading) {
    return (
      <div
        style={{
          minHeight: '100dvh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--text-secondary)',
          fontSize: '16px',
        }}
      >
        Načítavam COLDBLOODED BAND HUB...
      </div>
    )
  }

  if (!session) {
    return <Login />
  }

  return (
    <div
      style={{
        height: '100dvh',
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: 'var(--bg-primary)',
        maxWidth: '900px',
        margin: '0 auto',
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
          <div style={{ fontSize: '17px', fontWeight: 800, letterSpacing: '0.08em' }}>
            COLDBLOODED
          </div>
          <div style={{ fontSize: '12px', color: 'var(--accent-red)', fontWeight: 700 }}>
            {activeTab === 'chat' ? 'SKUPINOVÝ CHAT' : 'VEREJNÁ SEKCIA'}
          </div>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            backgroundColor: 'var(--bg-card)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '10px',
            padding: '8px 12px',
            fontSize: '14px',
            cursor: 'pointer',
          }}
        >
          <LogOut size={16} />
          Odhlásiť
        </button>
      </header>

      <main style={{ flex: 1, overflow: 'hidden' }}>
        {activeTab === 'chat' ? (
          <BandChat currentUserId={session.user.id} onNewMessage={handleNewMessage} />
        ) : (
          <BandPublicSection />
        )}
      </main>

      <nav
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          backgroundColor: 'var(--bg-elevated)',
          borderTop: '1px solid var(--border-subtle)',
        }}
      >
        <button
          type="button"
          onClick={openChat}
          style={{
            position: 'relative',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            padding: '14px 12px',
            border: 'none',
            background: 'transparent',
            color: activeTab === 'chat' ? 'var(--accent-red)' : 'var(--text-secondary)',
            fontWeight: 700,
            fontSize: '15px',
            cursor: 'pointer',
          }}
        >
          <MessageSquare size={20} />
          Chat
          {unreadCount > 0 && (
            <span
              style={{
                backgroundColor: 'var(--accent-red)',
                color: '#FFFFFF',
                borderRadius: '999px',
                padding: '2px 7px',
                fontSize: '12px',
                fontWeight: 800,
              }}
            >
              {unreadCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('band')}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            padding: '14px 12px',
            border: 'none',
            background: 'transparent',
            color: activeTab === 'band' ? 'var(--accent-red)' : 'var(--text-secondary)',
            fontWeight: 700,
            fontSize: '15px',
            cursor: 'pointer',
          }}
        >
          <Globe size={20} />
          Kapela
        </button>
      </nav>
    </div>
  )
}

export function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  )
}

export default App
