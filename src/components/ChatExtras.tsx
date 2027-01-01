import { useState } from 'react'
import { Smile, Paperclip, X, FileText } from 'lucide-react'
import { supabase } from '../lib/supabase'

export const QUICK_EMOJIS = ['👍', '❤️', '😂', '🔥', '🤘', '😮']

export interface ReactionRow {
  id: string
  message_id: string
  user_id: string
  emoji: string
}

export interface UploadedAttachment {
  url: string
  name: string
  type: string
}

export async function uploadChatAttachment(
  file: File,
  userId: string,
): Promise<UploadedAttachment> {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_')
  const path = `${userId}/${Date.now()}-${safeName}`

  const { error } = await supabase.storage
    .from('chat-attachments')
    .upload(path, file, { upsert: false })

  if (error) throw error

  const { data } = supabase.storage.from('chat-attachments').getPublicUrl(path)
  return {
    url: data.publicUrl,
    name: file.name,
    type: file.type || 'application/octet-stream',
  }
}

export function EmojiPickerBar({
  onSelect,
  onClose,
}: {
  onSelect: (emoji: string) => void
  onClose: () => void
}) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '6px',
        padding: '8px 10px',
        borderRadius: '12px',
        backgroundColor: '#141418',
        border: '1px solid rgba(255,255,255,0.14)',
        marginBottom: '8px',
        flexWrap: 'wrap',
      }}
    >
      {QUICK_EMOJIS.map((emoji) => (
        <button
          key={emoji}
          type="button"
          onClick={() => {
            onSelect(emoji)
            onClose()
          }}
          style={{
            background: 'rgba(255,255,255,0.06)',
            border: '1px solid rgba(255,255,255,0.1)',
            borderRadius: '8px',
            padding: '5px 8px',
            fontSize: '18px',
            lineHeight: 1,
            cursor: 'pointer',
          }}
        >
          {emoji}
        </button>
      ))}
    </div>
  )
}

export function MessageReactions({
  messageId,
  currentUserId,
  reactions,
  onToggle,
}: {
  messageId: string
  currentUserId: string
  reactions: ReactionRow[]
  onToggle: (messageId: string, emoji: string) => void
}) {
  const [showPicker, setShowPicker] = useState(false)

  const grouped = reactions.reduce<Record<string, { count: number; mine: boolean }>>(
    (acc, r) => {
      if (r.message_id !== messageId) return acc
      const current = acc[r.emoji] ?? { count: 0, mine: false }
      current.count += 1
      if (r.user_id === currentUserId) current.mine = true
      acc[r.emoji] = current
      return acc
    },
    {},
  )

  return (
    <div style={{ marginTop: '6px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
        {Object.entries(grouped).map(([emoji, info]) => (
          <button
            key={emoji}
            type="button"
            onClick={() => onToggle(messageId, emoji)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              padding: '2px 7px',
              borderRadius: '999px',
              fontSize: '12px',
              cursor: 'pointer',
              color: '#fff',
              backgroundColor: info.mine ? 'rgba(225, 29, 72, 0.26)' : 'rgba(255,255,255,0.08)',
              border: info.mine
                ? '1px solid rgba(225, 29, 72, 0.7)'
                : '1px solid rgba(255,255,255,0.14)',
            }}
          >
            <span>{emoji}</span>
            <span>{info.count}</span>
          </button>
        ))}

        <button
          type="button"
          onClick={() => setShowPicker((v) => !v)}
          aria-label="Pridať reakciu"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '26px',
            height: '26px',
            borderRadius: '999px',
            border: '1px solid rgba(255,255,255,0.12)',
            background: 'rgba(255,255,255,0.05)',
            color: 'rgba(255,255,255,0.75)',
            cursor: 'pointer',
          }}
        >
          <Smile size={14} />
        </button>
      </div>

      {showPicker && (
        <div style={{ marginTop: '6px' }}>
          <EmojiPickerBar
            onSelect={(emoji) => onToggle(messageId, emoji)}
            onClose={() => setShowPicker(false)}
          />
        </div>
      )}
    </div>
  )
}

export function AttachmentPreview({
  url,
  name,
  type,
}: {
  url?: string | null
  name?: string | null
  type?: string | null
}) {
  if (!url) return null

  if (type?.startsWith('image/')) {
    return (
      <a href={url} target="_blank" rel="noreferrer" style={{ display: 'block', marginTop: '6px' }}>
        <img
          src={url}
          alt={name || 'Príloha'}
          style={{
            maxWidth: '240px',
            maxHeight: '220px',
            borderRadius: '10px',
            objectFit: 'cover',
            border: '1px solid rgba(255,255,255,0.14)',
          }}
        />
      </a>
    )
  }

  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '6px',
        marginTop: '6px',
        padding: '6px 10px',
        borderRadius: '9px',
        background: 'rgba(255,255,255,0.08)',
        border: '1px solid rgba(255,255,255,0.14)',
        color: '#fff',
        fontSize: '12px',
        textDecoration: 'none',
      }}
    >
      <FileText size={14} />
      <span>{name || 'Stiahnuť prílohu'}</span>
    </a>
  )
}

export function ComposerToolbar({
  file,
  onFileChange,
  onPickEmoji,
}: {
  file: File | null
  onFileChange: (file: File | null) => void
  onPickEmoji: (emoji: string) => void
}) {
  const [open, setOpen] = useState(false)

  return (
    <div>
      {open && (
        <EmojiPickerBar
          onSelect={onPickEmoji}
          onClose={() => setOpen(false)}
        />
      )}

      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            padding: '5px 8px',
            borderRadius: '8px',
            border: '1px solid rgba(255,255,255,0.14)',
            background: 'rgba(255,255,255,0.06)',
            color: '#fff',
            fontSize: '12px',
            cursor: 'pointer',
          }}
        >
          <Smile size={14} />
          Emoji
        </button>

        <label
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            padding: '5px 8px',
            borderRadius: '8px',
            border: '1px solid rgba(255,255,255,0.14)',
            background: 'rgba(255,255,255,0.06)',
            color: '#fff',
            fontSize: '12px',
            cursor: 'pointer',
          }}
        >
          <Paperclip size={14} />
          Príloha
          <input
            type="file"
            accept="image/*,audio/*,.pdf,.doc,.docx,.txt"
            style={{ display: 'none' }}
            onChange={(e) => onFileChange(e.target.files?.[0] ?? null)}
          />
        </label>

        {file && (
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '11px',
              color: 'rgba(255,255,255,0.8)',
              background: 'rgba(225,29,72,0.2)',
              padding: '3px 8px',
              borderRadius: '999px',
            }}
          >
            {file.name}
            <button
              type="button"
              onClick={() => onFileChange(null)}
              style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', padding: 0 }}
            >
              <X size={12} />
            </button>
          </span>
        )}
      </div>
    </div>
  )
}
