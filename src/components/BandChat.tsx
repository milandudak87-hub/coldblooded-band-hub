import { useEffect, useRef, useState } from 'react'
import { Send } from 'lucide-react'
import { supabase } from '../lib/supabase'

interface BandChatProps {
  currentUserId: string
}

interface ChatMessage {
  id: string
  user_id: string
  body: string
  created_at: string
  sender_email?: string | null
  sender_name?: string | null
}

interface MemberProfile {
  name: string
  nameColor: string
  bubbleBg: string
  border: string
}

const MEMBER_PROFILES_BY_EMAIL: Record<string, MemberProfile> = {
  milandudak87: {
    name: 'Miňo (gitara)',
    nameColor: '#FB7185',
    bubbleBg: 'rgba(159, 18, 57, 0.36)',
    border: 'rgba(244, 63, 94, 0.55)',
  },
  'michal.ducky': {
    name: 'Michal (gitara)',
    nameColor: '#38BDF8',
    bubbleBg: 'rgba(14, 116, 144, 0.34)',
    border: 'rgba(56, 189, 248, 0.45)',
  },
  maslakmichal3481: {
    name: 'Miško (bicie)',
    nameColor: '#F59E0B',
    bubbleBg: 'rgba(146, 64, 14, 0.34)',
    border: 'rgba(245, 158, 11, 0.45)',
  },
}

const MEMBER_NAMES_BY_ID: Record<string, string> = {}

const MEMBER_PALETTE: MemberProfile[] = [
  {
    name: 'Člen kapely',
    nameColor: '#A855F7',
    bubbleBg: 'rgba(88, 28, 135, 0.34)',
    border: 'rgba(168, 85, 247, 0.45)',
  },
  {
    name: 'Člen kapely',
    nameColor: '#22C55E',
    bubbleBg: 'rgba(20, 83, 45, 0.34)',
    border: 'rgba(34, 197, 94, 0.45)',
  },
  {
    name: 'Člen kapely',
    nameColor: '#EC4899',
    bubbleBg: 'rgba(131, 24, 67, 0.34)',
    border: 'rgba(236, 72, 153, 0.45)',
  },
]

function hashUserId(userId: string): number {
  let hash = 0
  for (let i = 0; i < userId.length; i += 1) {
    hash = (hash * 31 + userId.charCodeAt(i)) >>> 0
  }
  return hash
}

function getEmailPrefix(email?: string | null): string {
  return (email ?? '').split('@')[0]?.trim().toLowerCase() ?? ''
}

function getMemberStyle(msg: ChatMessage, isMe: boolean) {
  const emailPrefix = getEmailPrefix(msg.sender_email)
  if (emailPrefix && MEMBER_PROFILES_BY_EMAIL[emailPrefix]) {
    const profile = MEMBER_PROFILES_BY_EMAIL[emailPrefix]
    return {
      nameColor: profile.nameColor,
      bubbleBg: profile.bubbleBg,
      border: profile.border,
    }
  }

  if (isMe) {
    return {
      nameColor: '#FB7185',
      bubbleBg: 'rgba(159, 18, 57, 0.36)',
      border: 'rgba(244, 63, 94, 0.55)',
    }
  }

  const palette = MEMBER_PALETTE[hashUserId(msg.user_id) % MEMBER_PALETTE.length]
  return {
    nameColor: palette.nameColor,
    bubbleBg: palette.bubbleBg,
    border: palette.border,
  }
}

function resolveMemberName(msg: ChatMessage, isMe: boolean): string {
  const emailPrefix = getEmailPrefix(msg.sender_email)
  if (emailPrefix && MEMBER_PROFILES_BY_EMAIL[emailPrefix]) {
    return MEMBER_PROFILES_BY_EMAIL[emailPrefix].name
  }
  if (MEMBER_NAMES_BY_ID[msg.user_id]) {
    return MEMBER_NAMES_BY_ID[msg.user_id]
  }
  if (msg.sender_name?.trim()) {
    return msg.sender_name.trim()
  }
  if (isMe) {
    return 'Miňo (gitara)'
  }
  return emailPrefix || 'Člen kapely'
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('sk-SK', {
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function BandChat({ currentUserId }: BandChatProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [errorText, setErrorText] = useState<string | null>(null)
  const bottomRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    let active = true

    const loadMessages = async () => {
      setErrorText(null)

      const primary = await supabase
        .from('messages')
        .select('id, user_id, body, created_at, sender_email, sender_name')
        .order('created_at', { ascending: true })
        .limit(120)

      if (!active) return

      if (!primary.error && primary.data) {
        setMessages(primary.data as ChatMessage[])
        return
      }

      // Fallback, pokud tabulka ještě nemá sloupce sender_email / sender_name
      const fallback = await supabase
        .from('messages')
        .select('*')
        .order('created_at', { ascending: true })
        .limit(120)

      if (!active) return

      if (fallback.error) {
        setErrorText(fallback.error.message)
        return
      }

      setMessages((fallback.data ?? []) as ChatMessage[])
    }

    loadMessages()

    const channel = supabase
      .channel('band-hub-chat-stream')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages' },
        (payload: { new: ChatMessage }) => {
          setMessages((prev) => {
            if (prev.some((m) => m.id === payload.new.id)) return prev
            return [...prev, payload.new]
          })
        }
      )
      .subscribe()

    return () => {
      active = false
      supabase.removeChannel(channel)
    }
  }, [])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages.length])

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault()
    const text = draft.trim()
    if (!text || sending) return

    setSending(true)
    setDraft('')
    setErrorText(null)

    const { data: authData } = await supabase.auth.getUser()
    const email = authData.user?.email ?? null
    const emailPrefix = getEmailPrefix(email)
    const mappedName =
      (emailPrefix && MEMBER_PROFILES_BY_EMAIL[emailPrefix]?.name) ||
      MEMBER_NAMES_BY_ID[currentUserId] ||
      (authData.user?.user_metadata?.full_name as string | undefined) ||
      (authData.user?.user_metadata?.name as string | undefined) ||
      null

    const insertRes = await supabase.from('messages').insert({
      user_id: currentUserId,
      body: text,
      sender_email: email,
      sender_name: mappedName,
    })

    if (insertRes.error) {
      await supabase.from('messages').insert({
        user_id: currentUserId,
        body: text,
      })
    }

    setSending(false)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div
        style={{
          flex: 1,
          minHeight: 0,
          overflowY: 'auto',
          padding: '14px',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
        }}
      >
        {errorText && (
          <div
            style={{
              backgroundColor: 'rgba(127, 29, 29, 0.75)',
              border: '1px solid rgba(248, 113, 113, 0.6)',
              borderRadius: '12px',
              padding: '10px 12px',
              fontSize: '13px',
            }}
          >
            Chyba načítání chatu: {errorText}
          </div>
        )}

        {messages.map((msg) => {
          const isMe = msg.user_id === currentUserId
          const style = getMemberStyle(msg, isMe)
          const label = resolveMemberName(msg, isMe)

          return (
            <div
              key={msg.id}
              style={{
                display: 'flex',
                justifyContent: isMe ? 'flex-end' : 'flex-start',
              }}
            >
              <div
                style={{
                  maxWidth: '78%',
                  backgroundColor: style.bubbleBg,
                  backdropFilter: 'blur(4px)',
                  WebkitBackdropFilter: 'blur(4px)',
                  border: `1px solid ${style.border}`,
                  borderRadius: '14px',
                  padding: '9px 12px',
                  boxShadow: '0 6px 18px rgba(0, 0, 0, 0.25)',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'baseline',
                    gap: '8px',
                    marginBottom: '3px',
                  }}
                >
                  <span style={{ fontSize: '12px', fontWeight: 800, color: style.nameColor }}>
                    {label}
                  </span>
                  <span style={{ fontSize: '11px', color: 'rgba(255,255,255,0.62)' }}>
                    {formatTime(msg.created_at)}
                  </span>
                </div>
                <div style={{ fontSize: '14px', lineHeight: 1.35, color: '#FFFFFF' }}>
                  {msg.body}
                </div>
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
          gap: '8px',
          padding: '10px 14px 12px',
          backgroundColor: 'rgba(16, 16, 20, 0.78)',
          backdropFilter: 'blur(8px)',
          WebkitBackdropFilter: 'blur(8px)',
          borderTop: '1px solid rgba(255,255,255,0.12)',
        }}
      >
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Napíš správu kapele..."
          style={{
            flex: 1,
            backgroundColor: 'rgba(28, 28, 34, 0.85)',
            border: '1px solid rgba(255,255,255,0.15)',
            borderRadius: '12px',
            padding: '11px 14px',
            color: '#FFFFFF',
            fontSize: '15px',
          }}
        />
        <button
          type="submit"
          disabled={sending || !draft.trim()}
          aria-label="Odoslať správu"
          style={{
            width: '46px',
            borderRadius: '12px',
            border: '1px solid rgba(244, 63, 94, 0.5)',
            backgroundColor: 'rgba(185, 28, 28, 0.85)',
            color: '#FFFFFF',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
          }}
        >
          <Send size={18} />
        </button>
      </form>
    </div>
  )
}
