export interface Profile {
  id: string
  full_name: string
  role?: string | null
  avatar_url?: string | null
}

export interface Message {
  id: string
  user_id: string
  content: string
  created_at: string
}

export type AppTab = 'chat' | 'band'
