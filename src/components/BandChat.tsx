import { useEffect, useRef, useState, FormEvent } from 'react'
import { Send } from 'lucide-react'
import { supabase } from '../lib/supabase'
import type { Message, Profile } from '../types'

interface BandChatProps {
  currentUserId: string
  onNewMessage?: () => void
}

type ProfileRow = Profile & {
  display_name?: string | null
}

type MessageRow = Omit<Message, 'content'> & {
  body: string
}

function formatTime(isoDate: string): string {
  const date = new Date(isoDate)
  return date.toLocaleTimeString('sk-SK', {
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function BandChat({ currentUserId, onNewMessage }: BandChatProps) {
  const [messages, setMessages] = useState<MessageRow[]>([])
  const [profiles, setProfiles] = useState<Record<string, ProfileRow>>({})
  const [draft, setDraft] = useState('')
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const bottomRef = useRef<HTMLDivElement | null>(null)

  const scrollToBottom = () => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  useEffect(() => {
    let active = true

    const loadInitialData = async () => {
      setLoading(true)
      setError(null)

      const [{ data: profileRows, error: pErr }, { data: messageRows, error: mErr }] =
        await Promise.all([
          supabase.from('profiles').select('id, full_name, display_name, role'),
          supabase
            .from('messages')
            .select('id, user_id, body, created_at')
            .order('created_at', { ascending: true }),
        ])

      if (!active) return

      if (pErr || mErr) {
        const parts = [
          pErr ? `profiles (${pErr.code ?? 'err'}): ${pErr.message}` : null,
          mErr ? `messages (${mErr.code ?? 'err'}): ${mErr.message}` : null,
        ].filter(Boolean)
        setError(`Nepodarilo sa načítať históriu správ — ${parts.join(' | ')}`)
      }

      if (profileRows) {
        const map: Record<string, ProfileRow> = {}
        for (const p of profileRows as ProfileRow[]) {
          map[p.id] = p
        }
        setProfiles(map)
      }

      if (messageRows) {
        setMessages(messageRows as MessageRow[])
      }

      setLoading(false)
      setTimeout(scrollToBottom, 100)
    }

    loadInitialData()

    const channel = supabase
      .channel('band-hub-messages')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages' },
        (payload) => {
          const newMsg = payload.new as MessageRow
          setMessages((prev) => {
            if (prev.some((m) => m.id === newMsg.id)) return prev
            return [...prev, newMsg]
          })
          if (newMsg.user_id !== currentUserId) {
            onNewMessage?.()
          }
          setTimeout(scrollToBottom, 80)
        }
      )
      .subscribe()

    return () => {
      active = false
      supabase.removeChannel(channel)
    }
  }, [currentUserId, onNewMessage])

  const handleSend = async (e: FormEvent) => {
    e.preventDefault()
    const content = draft.trim()
    if (!content || sending) return

    setSending(true)
    setError(null)

    const { error: insertError } = await supabase.from('messages').insert({
      user_id: currentUserId,
      body: content,
    })

    if (insertError) {
      setError(
        `Správu sa nepodarilo odoslať (${insertError.code ?? 'err'}): ${insertError.message}`
      )
    } else {
      setDraft('')
    }

    setSending(false)
  }

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '16px',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
        }}
      >
        {loading && (
          <p style={{ textAlign: 'center', color: 'var(--text-secondary)', fontSize: '15px' }}>
            Načítavam správy...
          </p>
        )}

        {error && (
          <div
            style={{
              backgroundColor: 'rgba(220, 38, 38, 0.12)',
              border: '1px solid var(--accent-red)',
              borderRadius: '10px',
              padding: '10px 12px',
              fontSize: '14px',
              color: '#FFFFFF',
            }}
          >
            {error}
          </div>
        )}

        {!loading && messages.length === 0 && !error && (
          <p style={{ textAlign: 'center', color: 'var(--text-secondary)', fontSize: '15px' }}>
            Zatiaľ žiadne správy. Napíš prvú správu pre kapelu.
          </p>
        )}

        {messages.map((msg) => {
          const isMine = msg.user_id === currentUserId
          const sender = profiles[msg.user_id]
          const displayLabel = sender?.full_name || sender?.display_name || 'Člen kapely'
          const senderName = isMine ? 'Ty' : displayLabel

          return (
            <div
              key={msg.id}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: isMine ? 'flex-end' : 'flex-start',
              }}
            >
              <div
                style={{
                  maxWidth: '85%',
                  backgroundColor: isMine ? '#261214' : 'var(--bg-card)',
                  border: `1px solid ${isMine ? 'var(--accent-red)' : 'var(--border-subtle)'}`,
                  borderRadius: isMine ? '14px 14px 4px 14px' : '14px 14px 14px 4px',
                  padding: '10px 14px',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'baseline',
                    justifyContent: 'space-between',
                    gap: '12px',
                    marginBottom: '4px',
                  }}
                >
                  <span
                    style={{
                      fontSize: '13px',
                      fontWeight: 700,
                      color: isMine ? 'var(--accent-red)' : 'var(--text-secondary)',
                    }}
                  >
                    {senderName}
                    {!isMine && sender?.role ? ` · ${sender.role}` : ''}
                  </span>
                  <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                    {formatTime(msg.created_at)}
                  </span>
                </div>
                <div className="message-text">{msg.body}</div>
              </div>
            </div>
          )
        })}

        <div ref={bottomRef} />
      </div>

      <form
        onSubmit={handleSend}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          padding: '12px 16px',
          backgroundColor: 'var(--bg-elevated)',
          borderTop: '1px solid var(--border-subtle)',
        }}
      >
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Napíš správu kapele..."
          style={{
            flex: 1,
            backgroundColor: 'var(--bg-card)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '12px',
            padding: '12px 14px',
            fontSize: '16px',
            outline: 'none',
          }}
        />
        <button
          type="submit"
          disabled={!draft.trim() || sending}
          aria-label="Odoslať správu"
          style={{
            width: '48px',
            height: '48px',
            borderRadius: '12px',
            border: 'none',
            backgroundColor: 'var(--accent-red)',
            color: '#FFFFFF',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: !draft.trim() || sending ? 'not-allowed' : 'pointer',
            opacity: !draft.trim() || sending ? 0.5 : 1,
            flexShrink: 0,
          }}
        >
          <Send size={20} />
        </button>
      </form>
    </div>
  )
}
