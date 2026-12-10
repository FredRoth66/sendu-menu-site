import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

// Browser-safe client (anon/publishable key). Null until env vars are set.
export const supabase =
  url && anonKey ? createClient(url, anonKey) : null;

/** Public reads (menu API). RLS + security-definer RPCs decide what's visible. */
export const supabasePublic = () =>
  createClient(url!, anonKey!, { auth: { persistSession: false } });

/** Server-only: order creation, Stripe webhook, webhook dispatch. Never import from client code. */
export const supabaseAdmin = () =>
  createClient(url!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
