import { createClient } from '@supabase/supabase-js'

const FALLBACK_SUPABASE_URL = 'https://kzmdrbncwnqqmqiyomij.supabase.co'

const rawUrl = (import.meta.env.VITE_SUPABASE_URL ?? '').trim()
const supabaseUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl : FALLBACK_SUPABASE_URL

const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim()

if (!/^https?:\/\//i.test(rawUrl)) {
  console.warn('Neplatné alebo chýbajúce VITE_SUPABASE_URL, používam predvolenú URL.')
}

if (!supabaseAnonKey) {
  console.warn('Chýba VITE_SUPABASE_ANON_KEY. Nastav ho v prostredí hostingu (napr. Vercel/Netlify).')
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
  },
  realtime: {
    params: {
      eventsPerSecond: 10,
    },
  },
})
