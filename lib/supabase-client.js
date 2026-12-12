import { createBrowserClient } from "@supabase/ssr";

// Supabase mode turns on when both env values exist. Without them the app
// can run in local demo mode (JSON file store, no login) ONLY for local
// development, or when NEXT_PUBLIC_DEMO_MODE=1 is set explicitly.
// A production deploy without Supabase env is "setup incomplete": the app
// blocks access with a setup page instead of silently opening without
// authentication.
export function isSupabaseMode() {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
}

export function isDemoMode() {
  if (isSupabaseMode()) return false;
  return (
    process.env.NODE_ENV !== "production" ||
    process.env.NEXT_PUBLIC_DEMO_MODE === "1"
  );
}

export function isSetupIncomplete() {
  return !isSupabaseMode() && !isDemoMode();
}

export function supabaseBrowser() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
}
