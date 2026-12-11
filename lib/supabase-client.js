import { createBrowserClient } from "@supabase/ssr";

// Supabase mode turns on when both env values exist. Without them the app
// runs in local demo mode (JSON file store, no login) for trying it out.
export function isSupabaseMode() {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
}

export function supabaseBrowser() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
}
