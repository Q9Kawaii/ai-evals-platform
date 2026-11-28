import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

/** null until Supabase env vars are set (Phase 5). Guests can still use the app. */
export const supabase: SupabaseClient | null = url && anonKey ? createClient(url, anonKey) : null
