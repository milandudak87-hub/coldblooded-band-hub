import { useEffect, useRef, useState } from 'react'
import {
  Send,
  Paperclip,
  X,
  FileText,
  Download,
  Music,
  Eye,
  Bell,
  BellRing,
  Smile,
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import { subscribeBandPush } from '../lib/pushNotifications'
import {
  uploadChatAttachment,
  getAttachmentSignedUrl,
  formatFileSize,
} from '../lib/chatAttachments'

interface BandChatProps {
  currentUserId: string
}

interface ChatMessage {
  id: string
  user_id: string
  body: string | null
  created_at: string
  sender_email?: string | null
  sender_name?: string | null
  attachment_path?: string | null
  attachment_name?: string | null
  attachment_type?: string | null
  attachment_size?: number | null
}

interface MessageReadRow {
  message_id: string
  user_id: string
  seen_at: string
}

interface MessageReactionRow {
  id: string
  message_id: string
  user_id: string
  emoji: string
}

interface MemberProfile {
  name: string
  shortName: string
  nameColor: string
  bubbleBg: string
  border: string
}

const QUICK_EMOJIS = ['👍', '❤️', '😂', '🔥', '🤘', '😮', '👏', '🎸']

const MEMBER_PROFILES_BY_ID: Record<string, MemberProfile> = {
  'ef147703-7091-4d10-91db-36f7d837e4e6': {
    name: 'Miňo (gitara)',
    shortName: 'Miňo',
    nameColor: '#FB7185',
    bubbleBg: 'rgba(159, 18, 57, 0.36)',
    border: 'rgba(244, 63, 94, 0.55)',
  },
  '20e8627b-e9a0-4115-8610-de04651cc1a3': {
    name: 'Michal (gitara)',
    shortName: 'Michal',
    nameColor: '#38BDF8',
    bubbleBg: 'rgba(14, 116, 144, 0.34)',
    border: 'rgba(56, 189, 248, 0.45)',
  },
  'fa16a922-9aca-4c4f-948b-67827c9100b9': {
    name: 'Miško (bicie)',
    shortName: 'Miško',
    nameColor: '#F59E0B',
    bubbleBg: 'rgba(146, 64, 14, 0.34)',
    border: 'rgba(245, 158, 11, 0.45)',
  },
}

const MEMBER_PROFILES_BY_EMAIL: Record<string, MemberProfile> = {
  milandudak87: MEMBER_PROFILES_BY_ID['ef147703-7091-4d10-91db-36f7d837e4e6'],
  'michal.ducky': MEMBER_PROFILES_BY_ID['20e8627b-e9a0-4115-8610-de04651cc1a3'],
  maslakmichal3481: MEMBER_PROFILES_BY_ID['fa16a922-9aca-4c4f-948b-67827c9100b9'],
}

const MEMBER_PALETTE: MemberProfile[] = [
  {
    name: 'Člen kapely',
    shortName: 'Člen',
    nameColor: '#A855F7',
    bubbleBg: 'rgba(88, 28, 135, 0.34)',
    border: 'rgba(168, 85, 247, 0.45)',
  },
  {
    name: 'Člen kapely',
    shortName: 'Člen',
    nameColor: '#22C55E',
    bubbleBg: 'rgba(20, 83, 45, 0.34)',
    border: 'rgba(34, 197, 94, 0.45)',
  },
  {
    name: 'Člen kapely',
    shortName: 'Člen',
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

function resolveMemberProfile(msg: ChatMessage, isMe: boolean): MemberProfile {
  if (MEMBER_PROFILES_BY_ID[msg.user_id]) {
    return MEMBER_PROFILES_BY_ID[msg.user_id]
  }

  const emailPrefix = getEmailPrefix(msg.sender_email)
  if (emailPrefix && MEMBER_PROFILES_BY_EMAIL[emailPrefix]) {
    return MEMBER_PROFILES_BY_EMAIL[emailPrefix]
  }

  const fallbackPalette = MEMBER_PALETTE[hashUserId(msg.user_id) % MEMBER_PALETTE.length]
  const name =
    msg.sender_name?.trim() ||
    emailPrefix ||
    (isMe ? 'Miňo (gitara)' : 'Člen kapely')
  const shortName = name.split(' ')[0] || 'Člen'

  if (isMe) {
    return {
      name,
      shortName,
      nameColor: '#FB7185',
      bubbleBg: 'rgba(159, 18, 57, 0.36)',
      border: 'rgba(244, 63, 94, 0.55)',
    }
  }

  return {
    name,
    shortName,
    nameColor: fallbackPalette.nameColor,
    bubbleBg: fallbackPalette.bubbleBg,
    border: fallbackPalette.border,
  }
}

function formatMessageDateTime(iso: string): string {
  const date = new Date(iso)
  const datePart = date.toLocaleDateString('sk-SK', {
    day: '2-digit',
    month: '2-digit',
    year: date.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined,
  })
  const timePart = date.toLocaleTimeString('sk-SK', {
    hour: '2-digit',
    minute: '2-digit',
  })
  return `${datePart} ${timePart}`
}

function formatSeenDateTime(iso: string): string {
  const date = new Date(iso)
  const now = new Date()
  const isSameDay = date.toDateString() === now.toDateString()
  const timePart = date.toLocaleTimeString('sk-SK', {
    hour: '2-digit',
    minute: '2-digit',
  })
  if (isSameDay) return timePart
  const datePart = date.toLocaleDateString('sk-SK', {
    day: '2-digit',
    month: '2-digit',
  })
  return `${datePart} ${timePart}`
}

function formatDayLabel(iso: string): string {
  const date = new Date(iso)
  const today = new Date()
  const yesterday = new Date()
  yesterday.setDate(today.getDate() - 1)

  if (date.toDateString() === today.toDateString()) return 'Dnes'
  if (date.toDateString() === yesterday.toDateString()) return 'Včera'

  return date.toLocaleDateString('sk-SK', {
    day: 'numeric',
    month: 'long',
    year: date.getFullYear() !== today.getFullYear() ? 'numeric' : undefined,
  })
}

function AttachmentView({ msg }: { msg: ChatMessage }) {
  const [url, setUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const path = msg.attachment_path
  useEffect(() => {
    if (!path) return
    let active = true
    setLoading(true)

    void getAttachmentSignedUrl(path).then((signed) => {
      if (!active) return
      setUrl(signed)
      setLoading(false)
    })

    return () => {
      active = false
    }
  }, [path])

  if (!path) return null

  const mime = (msg.attachment_type ?? '').toLowerCase()
  const name = msg.attachment_name ?? 'príloha'
  const sizeLabel = formatFileSize(msg.attachment_size)

  if (loading && !url) {
    return (
      <div style={{ marginTop: '6px', fontSize: '12px', color: 'rgba(255,255,255,0.7)' }}>
        Načítavam prílohu...
      </div>
    )
  }

  if (!url) {
    return (
      <div style={{ marginTop: '6px', fontSize: '12px', color: '#FCA5A5' }}>
        Prílohu {name} sa nepodarilo načítať.
      </div>
    )
  }

  if (mime.startsWith('image/')) {
    return (
      <a
        href={url}
        target="_blank"
        rel="noreferrer"
        onClick={(e) => e.stopPropagation()}
        style={{ display: 'block', marginTop: '6px' }}
      >
        <img
          src={url}
          alt={name}
          loading="lazy"
          style={{
            maxWidth: '100%',
            maxHeight: '280px',
            borderRadius: '10px',
            display: 'block',
            objectFit: 'cover',
            border: '1px solid rgba(255,255,255,0.16)',
          }}
        />
      </a>
    )
  }

  if (mime.startsWith('audio/')) {
    return (
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          marginTop: '6px',
          padding: '8px',
          borderRadius: '10px',
          backgroundColor: 'rgba(0, 0, 0, 0.28)',
          border: '1px solid rgba(255,255,255,0.14)',
          display: 'flex',
          flexDirection: 'column',
          gap: '6px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px' }}>
          <Music size={14} />
          <span style={{ fontWeight: 600, wordBreak: 'break-all' }}>{name}</span>
          {sizeLabel && (
            <span style={{ color: 'rgba(255,255,255,0.6)', flexShrink: 0 }}>({sizeLabel})</span>
          )}
        </div>
        <audio controls src={url} preload="metadata" style={{ width: '100%', height: '34px' }} />
      </div>
    )
  }

  return (
    <a
      href={url}
      download={name}
      target="_blank"
      rel="noreferrer"
      onClick={(e) => e.stopPropagation()}
      style={{
        marginTop: '6px',
        padding: '8px 10px',
        borderRadius: '10px',
        backgroundColor: 'rgba(0, 0, 0, 0.28)',
        border: '1px solid rgba(255,255,255,0.16)',
        color: '#FFFFFF',
        textDecoration: 'none',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '10px',
        fontSize: '12px',
      }}
    >
      <span style={{ display: 'flex', alignItems: 'center', gap: '7px', minWidth: 0 }}>
        <FileText size={15} style={{ flexShrink: 0 }} />
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {name}
        </span>
      </span>
      <span style={{ display: 'flex', alignItems: 'center', gap: '5px', flexShrink: 0 }}>
        {sizeLabel && <span style={{ color: 'rgba(255,255,255,0.65)' }}>{sizeLabel}</span>}
        <Download size={14} />
      </span>
    </a>
  )
}

export function BandChat({ currentUserId }: BandChatProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [readsByMessage, setReadsByMessage] = useState<Record<string, MessageReadRow[]>>({})
  const [reactionsByMessage, setReactionsByMessage] = useState<
    Record<string, MessageReactionRow[]>
  >({})
  const [reactionPickerMsgId, setReactionPickerMsgId] = useState<string | null>(null)
  const [showComposerEmoji, setShowComposerEmoji] = useState(false)
  const [expandedMessageId, setExpandedMessageId] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [sending, setSending] = useState(false)
  const [errorText, setErrorText] = useState<string | null>(null)
  const [pushEnabled, setPushEnabled] = useState<boolean>(
    typeof Notification !== 'undefined' && Notification.permission === 'granted'
  )
  const [pushBusy, setPushBusy] = useState(false)
  const [pushInfo, setPushInfo] = useState<string | null>(null)
  const bottomRef = useRef<HTMLDivElement | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const draftInputRef = useRef<HTMLInputElement | null>(null)
  const markedReadIdsRef = useRef<Set<string>>(new Set())

  const resolveShortNameByUserId = (userId: string): string => {
    if (MEMBER_PROFILES_BY_ID[userId]) {
      return MEMBER_PROFILES_BY_ID[userId].shortName
    }
    const msgWithUser = messages.find((m) => m.user_id === userId)
    if (msgWithUser) {
      return resolveMemberProfile(msgWithUser, userId === currentUserId).shortName
    }
    return `Člen (${userId.slice(0, 4)})`
  }

  useEffect(() => {
    let active = true

    const loadMessagesReadsAndReactions = async () => {
      setErrorText(null)

      const primary = await supabase
        .from('messages')
        .select(
          'id, user_id, body, created_at, sender_email, sender_name, attachment_path, attachment_name, attachment_type, attachment_size'
        )
        .order('created_at', { ascending: true })
        .limit(120)

      if (!active) return

      let loadedMessages: ChatMessage[] = []
      if (!primary.error && primary.data) {
        loadedMessages = primary.data as ChatMessage[]
      } else {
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
        loadedMessages = (fallback.data ?? []) as ChatMessage[]
      }

      setMessages(loadedMessages)

      const ids = loadedMessages.map((m) => m.id)
      if (ids.length === 0) return

      const [readsRes, reactionsRes] = await Promise.all([
        supabase
          .from('message_reads')
          .select('message_id, user_id, seen_at')
          .in('message_id', ids),
        supabase
          .from('message_reactions')
          .select('id, message_id, user_id, emoji')
          .in('message_id', ids),
      ])

      if (!active) return

      if (readsRes.error) {
        setErrorText(`Nepodarilo sa načítať prečítania: ${readsRes.error.message}`)
      } else {
        const groupedReads: Record<string, MessageReadRow[]> = {}
        for (const row of (readsRes.data ?? []) as MessageReadRow[]) {
          if (!groupedReads[row.message_id]) groupedReads[row.message_id] = []
          groupedReads[row.message_id].push(row)
          if (row.user_id === currentUserId) {
            markedReadIdsRef.current.add(row.message_id)
          }
        }
        setReadsByMessage(groupedReads)
      }

      if (!reactionsRes.error && reactionsRes.data) {
        const groupedReactions: Record<string, MessageReactionRow[]> = {}
        for (const row of reactionsRes.data as MessageReactionRow[]) {
          if (!groupedReactions[row.message_id]) groupedReactions[row.message_id] = []
          groupedReactions[row.message_id].push(row)
        }
        setReactionsByMessage(groupedReactions)
      }
    }

    void loadMessagesReadsAndReactions()

    const msgChannel = supabase
      .channel('band-hub-chat-stream')
      .on(
        'postgres_changes' as never,
        { event: 'INSERT', schema: 'public', table: 'messages' } as never,
        (rawPayload: unknown) => {
          const payload = rawPayload as { new?: ChatMessage }
          const nextMsg = payload.new
          if (!nextMsg?.id) return
          setMessages((prev) => {
            if (prev.some((m) => m.id === nextMsg.id)) return prev
            return [...prev, nextMsg]
          })
        }
      )
      .subscribe()

    const applyReadPayload = (rawPayload: unknown) => {
      const payload = rawPayload as { new?: MessageReadRow }
      const row = payload.new
      if (!row?.message_id || !row?.user_id) return
      setReadsByMessage((prev) => {
        const current = prev[row.message_id] ?? []
        const filtered = current.filter((r) => r.user_id !== row.user_id)
        return {
          ...prev,
          [row.message_id]: [...filtered, row],
        }
      })
    }

    const readsChannel = supabase
      .channel('band-hub-chat-reads')
      .on(
        'postgres_changes' as never,
        { event: 'INSERT', schema: 'public', table: 'message_reads' } as never,
        applyReadPayload
      )
      .on(
        'postgres_changes' as never,
        { event: 'UPDATE', schema: 'public', table: 'message_reads' } as never,
        applyReadPayload
      )
      .subscribe()

    const reactionsChannel = supabase
      .channel('band-hub-chat-reactions')
      .on(
        'postgres_changes' as never,
        { event: 'INSERT', schema: 'public', table: 'message_reactions' } as never,
        (rawPayload: unknown) => {
          const payload = rawPayload as { new?: MessageReactionRow }
          const row = payload.new
          if (!row?.id || !row?.message_id) return
          setReactionsByMessage((prev) => {
            const list = prev[row.message_id] ?? []
            if (list.some((r) => r.id === row.id)) return prev
            return { ...prev, [row.message_id]: [...list, row] }
          })
        }
      )
      .on(
        'postgres_changes' as never,
        { event: 'DELETE', schema: 'public', table: 'message_reactions' } as never,
        (rawPayload: unknown) => {
          const payload = rawPayload as { old?: { id?: string; message_id?: string } }
          const oldId = payload.old?.id
          if (!oldId) return
          setReactionsByMessage((prev) => {
            const next: Record<string, MessageReactionRow[]> = {}
            for (const [msgId, list] of Object.entries(prev)) {
              next[msgId] = list.filter((r) => r.id !== oldId)
            }
            return next
          })
        }
      )
      .subscribe()

    return () => {
      active = false
      void supabase.removeChannel(msgChannel)
      void supabase.removeChannel(readsChannel)
      void supabase.removeChannel(reactionsChannel)
    }
  }, [currentUserId])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages.length])

  useEffect(() => {
    const markVisibleAsRead = () => {
      if (document.hidden || messages.length === 0) return

      const unreadIds = messages
        .filter((m) => m.user_id !== currentUserId && !markedReadIdsRef.current.has(m.id))
        .map((m) => m.id)

      if (unreadIds.length === 0) return

      const nowIso = new Date().toISOString()
      unreadIds.forEach((id) => markedReadIdsRef.current.add(id))

      setReadsByMessage((prev) => {
        const next = { ...prev }
        for (const id of unreadIds) {
          const list = next[id] ?? []
          if (!list.some((r) => r.user_id === currentUserId)) {
            next[id] = [...list, { message_id: id, user_id: currentUserId, seen_at: nowIso }]
          }
        }
        return next
      })

      const rows = unreadIds.map((message_id) => ({
        message_id,
        user_id: currentUserId,
        seen_at: nowIso,
      }))

      void supabase
        .from('message_reads')
        .upsert(rows, { onConflict: 'message_id,user_id' })
        .then(({ error }) => {
          if (error) {
            unreadIds.forEach((id) => markedReadIdsRef.current.delete(id))
            setErrorText(`Nepodarilo sa uložiť prečítanie: ${error.message}`)
          }
        })
    }

    markVisibleAsRead()

    const onVisibility = () => {
      if (!document.hidden) markVisibleAsRead()
    }

    window.addEventListener('focus', markVisibleAsRead)
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      window.removeEventListener('focus', markVisibleAsRead)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [messages, currentUserId])

  const handleToggleReaction = async (messageId: string, emoji: string) => {
    setErrorText(null)
    const currentList = reactionsByMessage[messageId] ?? []
    const existing = currentList.find(
      (r) => r.user_id === currentUserId && r.emoji === emoji
    )

    if (existing) {
      setReactionsByMessage((prev) => ({
        ...prev,
        [messageId]: (prev[messageId] ?? []).filter((r) => r.id !== existing.id),
      }))
      const { error } = await supabase
        .from('message_reactions')
        .delete()
        .eq('id', existing.id)

      if (error) {
        setReactionsByMessage((prev) => ({
          ...prev,
          [messageId]: [...(prev[messageId] ?? []), existing],
        }))
        setErrorText(`Nepodarilo sa odobrať reakciu: ${error.message}`)
      }
      return
    }

    const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    const optimisticRow: MessageReactionRow = {
      id: tempId,
      message_id: messageId,
      user_id: currentUserId,
      emoji,
    }

    setReactionsByMessage((prev) => ({
      ...prev,
      [messageId]: [...(prev[messageId] ?? []), optimisticRow],
    }))

    const { data, error } = await supabase
      .from('message_reactions')
      .insert({
        message_id: messageId,
        user_id: currentUserId,
        emoji,
      })
      .select('id, message_id, user_id, emoji')
      .single()

    if (error) {
      setReactionsByMessage((prev) => ({
        ...prev,
        [messageId]: (prev[messageId] ?? []).filter((r) => r.id !== tempId),
      }))
      setErrorText(`Nepodarilo sa pridať reakciu: ${error.message}`)
      return
    }

    if (data) {
      setReactionsByMessage((prev) => ({
        ...prev,
        [messageId]: (prev[messageId] ?? []).map((r) =>
          r.id === tempId ? (data as MessageReactionRow) : r
        ),
      }))
    }
  }

  const handleInsertComposerEmoji = (emoji: string) => {
    const input = draftInputRef.current
    if (!input) {
      setDraft((prev) => `${prev}${emoji}`)
      return
    }

    const start = input.selectionStart ?? draft.length
    const end = input.selectionEnd ?? draft.length
    const next = `${draft.slice(0, start)}${emoji}${draft.slice(end)}`
    setDraft(next)

    requestAnimationFrame(() => {
      input.focus()
      const caret = start + emoji.length
      input.setSelectionRange(caret, caret)
    })
  }

  const handleEnablePush = async () => {
    if (!currentUserId || pushBusy) return
    setPushBusy(true)
    setErrorText(null)
    setPushInfo(null)
    try {
      const ok = await subscribeBandPush(currentUserId)
      setPushEnabled(ok)
      if (ok) {
        setPushInfo('Upozornenia sú zapnuté pre toto zariadenie.')
      } else {
        setErrorText('Upozornenia neboli povolené. Skontroluj nastavenia prehliadača/mobilu.')
      }
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Nepodarilo sa zapnúť upozornenia.')
    } finally {
      setPushBusy(false)
    }
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null
    if (!file) return
    if (file.size > 25 * 1024 * 1024) {
      setErrorText('Súbor je príliš veľký (maximum je 25 MB).')
      e.target.value = ''
      return
    }
    setErrorText(null)
    setSelectedFile(file)
  }

  const clearSelectedFile = () => {
    setSelectedFile(null)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault()
    const text = draft.trim()
    if ((!text && !selectedFile) || sending) return

    setSending(true)
    setErrorText(null)

    try {
      let attachmentMeta: {
        attachment_path: string
        attachment_name: string
        attachment_type: string
        attachment_size: number
      } | null = null

      if (selectedFile) {
        attachmentMeta = await uploadChatAttachment(selectedFile, currentUserId)
      }

      const { data: authData } = await supabase.auth.getUser()
      const email = authData.user?.email ?? null
      const emailPrefix = getEmailPrefix(email)
      const mappedName =
        MEMBER_PROFILES_BY_ID[currentUserId]?.name ||
        (emailPrefix && MEMBER_PROFILES_BY_EMAIL[emailPrefix]?.name) ||
        (authData.user?.user_metadata?.full_name as string | undefined) ||
        (authData.user?.user_metadata?.name as string | undefined) ||
        null

      const payload = {
        user_id: currentUserId,
        body: text || null,
        sender_email: email,
        sender_name: mappedName,
        ...(attachmentMeta ?? {}),
      }

      const insertRes = await supabase.from('messages').insert(payload)
      if (insertRes.error) {
        const fallbackRes = await supabase.from('messages').insert({
          user_id: currentUserId,
          body: text || (attachmentMeta ? attachmentMeta.attachment_name : ''),
          ...(attachmentMeta ?? {}),
        })
        if (fallbackRes.error) throw fallbackRes.error
      }

      setDraft('')
      setShowComposerEmoji(false)
      clearSelectedFile()
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Nepodarilo sa odoslať správu.')
    } finally {
      setSending(false)
    }
  }

  const canSend = Boolean(draft.trim() || selectedFile) && !sending

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          padding: '8px 14px',
          borderBottom: '1px solid rgba(255,255,255,0.12)',
          backgroundColor: 'rgba(16, 16, 20, 0.65)',
        }}
      >
        <span style={{ fontSize: '12px', color: 'rgba(255,255,255,0.75)' }}>
          {pushInfo ?? (pushEnabled ? 'Push upozornenia aktívne' : 'Upozornenia pri zavretej apke')}
        </span>
        <button
          type="button"
          disabled={pushBusy}
          onClick={() => void handleEnablePush()}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '6px 10px',
            borderRadius: '9px',
            border: pushEnabled
              ? '1px solid rgba(52, 211, 153, 0.55)'
              : '1px solid rgba(244, 63, 94, 0.6)',
            backgroundColor: pushEnabled
              ? 'rgba(16, 185, 129, 0.2)'
              : 'rgba(225, 29, 72, 0.28)',
            color: '#FFFFFF',
            fontSize: '12px',
            fontWeight: 700,
            cursor: pushBusy ? 'wait' : 'pointer',
            flexShrink: 0,
          }}
        >
          {pushEnabled ? <BellRing size={14} /> : <Bell size={14} />}
          {pushBusy ? 'Zapínam…' : pushEnabled ? 'Upozornenia zapnuté' : 'Zapnúť upozornenia'}
        </button>
      </div>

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
            {errorText}
          </div>
        )}

        {messages.map((msg, index) => {
          const prevMsg = messages[index - 1]
          const showDateSeparator =
            !prevMsg ||
            new Date(prevMsg.created_at).toDateString() !==
              new Date(msg.created_at).toDateString()

          const isMe = msg.user_id === currentUserId
          const profile = resolveMemberProfile(msg, isMe)
          const readers = (readsByMessage[msg.id] ?? []).filter(
            (r) => r.user_id !== msg.user_id
          )
          const reactions = reactionsByMessage[msg.id] ?? []
          const groupedReactions = reactions.reduce<
            Record<string, { count: number; mine: boolean; names: string[] }>
          >((acc, r) => {
            const current = acc[r.emoji] ?? { count: 0, mine: false, names: [] }
            current.count += 1
            if (r.user_id === currentUserId) current.mine = true
            current.names.push(resolveShortNameByUserId(r.user_id))
            acc[r.emoji] = current
            return acc
          }, {})
          const isExpanded = expandedMessageId === msg.id
          const isPickerOpen = reactionPickerMsgId === msg.id

          return (
            <div key={msg.id}>
              {showDateSeparator && (
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'center',
                    margin: '8px 0 6px',
                  }}
                >
                  <span
                    style={{
                      fontSize: '11px',
                      fontWeight: 700,
                      color: 'rgba(255,255,255,0.75)',
                      backgroundColor: 'rgba(20, 20, 26, 0.85)',
                      border: '1px solid rgba(255,255,255,0.14)',
                      borderRadius: '999px',
                      padding: '3px 10px',
                    }}
                  >
                    {formatDayLabel(msg.created_at)}
                  </span>
                </div>
              )}

              <div
                style={{
                  display: 'flex',
                  justifyContent: isMe ? 'flex-end' : 'flex-start',
                }}
              >
                <div
                  onClick={() =>
                    setExpandedMessageId((prev) => (prev === msg.id ? null : msg.id))
                  }
                  style={{
                    maxWidth: '78%',
                    backgroundColor: profile.bubbleBg,
                    backdropFilter: 'blur(4px)',
                    WebkitBackdropFilter: 'blur(4px)',
                    border: `1px solid ${profile.border}`,
                    borderRadius: '14px',
                    padding: '9px 12px',
                    boxShadow: '0 6px 18px rgba(0, 0, 0, 0.25)',
                    cursor: 'pointer',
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
                    <span style={{ fontSize: '12px', fontWeight: 800, color: profile.nameColor }}>
                      {profile.name}
                    </span>
                    <span style={{ fontSize: '11px', color: 'rgba(255,255,255,0.62)' }}>
                      {formatMessageDateTime(msg.created_at)}
                    </span>
                  </div>

                  {msg.body && (
                    <div style={{ fontSize: '14px', lineHeight: 1.35, color: '#FFFFFF' }}>
                      {msg.body}
                    </div>
                  )}

                  <AttachmentView msg={msg} />

                  <div
                    onClick={(e) => e.stopPropagation()}
                    style={{
                      marginTop: '7px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '5px',
                      flexWrap: 'wrap',
                    }}
                  >
                    {Object.entries(groupedReactions).map(([emoji, info]) => (
                      <button
                        key={emoji}
                        type="button"
                        title={info.names.join(', ')}
                        onClick={() => void handleToggleReaction(msg.id, emoji)}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          padding: '2px 7px',
                          borderRadius: '999px',
                          fontSize: '12px',
                          color: '#FFFFFF',
                          cursor: 'pointer',
                          backgroundColor: info.mine
                            ? 'rgba(225, 29, 72, 0.34)'
                            : 'rgba(0, 0, 0, 0.28)',
                          border: info.mine
                            ? '1px solid rgba(251, 113, 133, 0.75)'
                            : '1px solid rgba(255,255,255,0.16)',
                        }}
                      >
                        <span>{emoji}</span>
                        <span>{info.count}</span>
                      </button>
                    ))}

                    <button
                      type="button"
                      aria-label="Reagovať na správu"
                      onClick={() =>
                        setReactionPickerMsgId((prev) => (prev === msg.id ? null : msg.id))
                      }
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        width: '24px',
                        height: '24px',
                        borderRadius: '999px',
                        border: '1px solid rgba(255,255,255,0.16)',
                        backgroundColor: 'rgba(0, 0, 0, 0.25)',
                        color: 'rgba(255,255,255,0.82)',
                        cursor: 'pointer',
                      }}
                    >
                      <Smile size={13} />
                    </button>
                  </div>

                  {isPickerOpen && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      style={{
                        marginTop: '6px',
                        display: 'flex',
                        gap: '4px',
                        flexWrap: 'wrap',
                        padding: '6px',
                        borderRadius: '10px',
                        backgroundColor: 'rgba(12, 12, 16, 0.92)',
                        border: '1px solid rgba(255,255,255,0.16)',
                      }}
                    >
                      {QUICK_EMOJIS.map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => {
                            void handleToggleReaction(msg.id, emoji)
                            setReactionPickerMsgId(null)
                          }}
                          style={{
                            background: 'rgba(255,255,255,0.08)',
                            border: 'none',
                            borderRadius: '7px',
                            padding: '4px 6px',
                            fontSize: '16px',
                            lineHeight: 1,
                            cursor: 'pointer',
                          }}
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  )}

                  <div
                    style={{
                      marginTop: '5px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: isMe ? 'flex-end' : 'flex-start',
                      gap: '4px',
                      fontSize: '11px',
                      color: 'rgba(255,255,255,0.68)',
                    }}
                  >
                    <Eye size={12} />
                    {readers.length > 0 ? (
                      <span>
                        Videl: {readers.map((r) => resolveShortNameByUserId(r.user_id)).join(', ')}
                      </span>
                    ) : (
                      <span>Zatiaľ nikto</span>
                    )}
                  </div>

                  {isExpanded && readers.length > 0 && (
                    <div
                      style={{
                        marginTop: '5px',
                        paddingTop: '5px',
                        borderTop: '1px solid rgba(255,255,255,0.14)',
                        fontSize: '11px',
                        color: 'rgba(255,255,255,0.78)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '2px',
                      }}
                    >
                      {readers.map((r) => (
                        <div key={r.user_id}>
                          {resolveShortNameByUserId(r.user_id)} · {formatSeenDateTime(r.seen_at)}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )
        })}
        <div ref={bottomRef} />
      </div>

      <div
        style={{
          backgroundColor: 'rgba(16, 16, 20, 0.78)',
          backdropFilter: 'blur(8px)',
          WebkitBackdropFilter: 'blur(8px)',
          borderTop: '1px solid rgba(255,255,255,0.12)',
        }}
      >
        {showComposerEmoji && (
          <div
            style={{
              display: 'flex',
              gap: '6px',
              flexWrap: 'wrap',
              padding: '8px 14px 0',
            }}
          >
            {QUICK_EMOJIS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => handleInsertComposerEmoji(emoji)}
                style={{
                  background: 'rgba(255,255,255,0.08)',
                  border: '1px solid rgba(255,255,255,0.14)',
                  borderRadius: '8px',
                  padding: '5px 8px',
                  fontSize: '17px',
                  lineHeight: 1,
                  cursor: 'pointer',
                }}
              >
                {emoji}
              </button>
            ))}
          </div>
        )}

        {selectedFile && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              padding: '8px 14px 0',
              fontSize: '12px',
              color: '#E4E4E7',
            }}
          >
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              Príloha: <strong>{selectedFile.name}</strong> ({formatFileSize(selectedFile.size)})
            </span>
            <button
              type="button"
              onClick={clearSelectedFile}
              aria-label="Odstrániť prílohu"
              style={{
                background: 'none',
                border: 'none',
                color: '#E4E4E7',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
              }}
            >
              <X size={14} />
            </button>
          </div>
        )}

        <form
          onSubmit={(e) => void handleSend(e)}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '10px 14px',
          }}
        >
          <input
            ref={fileInputRef}
            type="file"
            onChange={handleFileChange}
            style={{ display: 'none' }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={sending}
            aria-label="Pridať prílohu"
            style={{
              width: '38px',
              height: '38px',
              borderRadius: '10px',
              border: '1px solid rgba(255,255,255,0.18)',
              backgroundColor: 'rgba(255,255,255,0.08)',
              color: '#FFFFFF',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: sending ? 'not-allowed' : 'pointer',
              flexShrink: 0,
            }}
          >
            <Paperclip size={17} />
          </button>

          <button
            type="button"
            onClick={() => setShowComposerEmoji((prev) => !prev)}
            disabled={sending}
            aria-label="Vložiť emoji"
            style={{
              width: '38px',
              height: '38px',
              borderRadius: '10px',
              border: showComposerEmoji
                ? '1px solid rgba(251, 113, 133, 0.7)'
                : '1px solid rgba(255,255,255,0.18)',
              backgroundColor: showComposerEmoji
                ? 'rgba(225, 29, 72, 0.25)'
                : 'rgba(255,255,255,0.08)',
              color: '#FFFFFF',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: sending ? 'not-allowed' : 'pointer',
              flexShrink: 0,
            }}
          >
            <Smile size={17} />
          </button>

          <input
            ref={draftInputRef}
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Napíš správu kapele…"
            disabled={sending}
            style={{
              flex: 1,
              minWidth: 0,
              height: '38px',
              borderRadius: '10px',
              border: '1px solid rgba(255,255,255,0.18)',
              backgroundColor: 'rgba(0,0,0,0.35)',
              color: '#FFFFFF',
              padding: '0 12px',
              fontSize: '14px',
              outline: 'none',
            }}
          />

          <button
            type="submit"
            disabled={!canSend}
            aria-label="Odoslať správu"
            style={{
              width: '38px',
              height: '38px',
              borderRadius: '10px',
              border: 'none',
              backgroundColor: canSend ? '#E11D48' : 'rgba(255,255,255,0.14)',
              color: '#FFFFFF',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: canSend ? 'pointer' : 'not-allowed',
              flexShrink: 0,
            }}
          >
            <Send size={17} />
          </button>
        </form>
      </div>
    </div>
  )
}
