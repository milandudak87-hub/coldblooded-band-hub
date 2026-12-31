import { supabase } from './supabase'

const BUCKET = 'chat-attachments'
const MAX_SIZE_BYTES = 25 * 1024 * 1024 // 25 MB

export interface ChatAttachmentMeta {
  attachment_path: string
  attachment_name: string
  attachment_type: string
  attachment_size: number
}

export function formatFileSize(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} kB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export async function uploadChatAttachment(
  file: File,
  userId: string
): Promise<ChatAttachmentMeta> {
  if (file.size > MAX_SIZE_BYTES) {
    throw new Error('Súbor je príliš veľký (maximum je 25 MB).')
  }

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_')
  const id =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : Math.random().toString(36).slice(2, 10)
  const path = `${userId}/${Date.now()}-${id}-${safeName}`

  const { error } = await supabase.storage.from(BUCKET).upload(path, file, {
    contentType: file.type || 'application/octet-stream',
    upsert: false,
  })

  if (error) throw error

  return {
    attachment_path: path,
    attachment_name: file.name,
    attachment_type: file.type || 'application/octet-stream',
    attachment_size: file.size,
  }
}

export async function getAttachmentSignedUrl(path: string): Promise<string | null> {
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(path, 60 * 60) // platnosť 1 hodina

  if (error || !data?.signedUrl) return null
  return data.signedUrl
}
