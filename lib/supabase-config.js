// Single source of truth for the Supabase connection (browser, server
// and proxy all resolve the config through here).
//
// Env vars win when BOTH are set:
//   NEXT_PUBLIC_SUPABASE_URL
//   NEXT_PUBLIC_SUPABASE_ANON_KEY        (legacy anon key), or
//   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (new publishable key)
//
// If env vars are missing, the built-in fallback below is used so the
// production deploy runs with authentication instead of locking on the
// /setup page. The publishable key is public by design — it is meant to
// ship in browser code; Row Level Security is what protects the data
// (only signed-in members can read/write). It is NOT a secret and it is
// NOT the service_role key, which must never appear in this app.
const FALLBACK_SUPABASE_URL = "https://fqogpszelqmvhmulkpwd.supabase.co";
const FALLBACK_SUPABASE_PUBLISHABLE_KEY =
  "sb_publishable_DbxSN7mI6UvjyGLiKXONJg_pVxwDTTf";

const envUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const envKey =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

// Use the env pair only when complete, so a half-set env can never mix
// one project's URL with another project's key.
const useEnv = Boolean(envUrl && envKey);

export const SUPABASE_URL = useEnv ? envUrl : FALLBACK_SUPABASE_URL;
export const SUPABASE_KEY = useEnv
  ? envKey
  : FALLBACK_SUPABASE_PUBLISHABLE_KEY;

// Demo mode (local JSON store, no login) is now explicit opt-in only:
// NEXT_PUBLIC_DEMO_MODE=1. Otherwise the app always runs in Supabase
// mode with authentication — env config if set, fallback config if not.
export function isDemoMode() {
  return process.env.NEXT_PUBLIC_DEMO_MODE === "1";
}

export function isSupabaseMode() {
  return !isDemoMode() && Boolean(SUPABASE_URL && SUPABASE_KEY);
}

// Kept for the production lock: setup is incomplete only if BOTH the
// env config and the built-in fallback are absent (and demo mode was
// not explicitly requested).
export function isSetupIncomplete() {
  return !isSupabaseMode() && !isDemoMode();
}
