import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

export { isSupabaseMode, isDemoMode, isSetupIncomplete } from "./supabase-client";
import { isSetupIncomplete } from "./supabase-client";

// Defense in depth: in production without Supabase env, API routes refuse
// instead of falling back to the open demo store. (The proxy also blocks.)
export function setupGuard() {
  if (!isSetupIncomplete()) return null;
  return {
    status: 503,
    body: {
      error:
        "Setup incomplete: Supabase env missing. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY, then redeploy.",
    },
  };
}

export async function supabaseServer() {
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // Called from a Server Component render; the proxy refreshes
            // the session cookie instead.
          }
        },
      },
    }
  );
}

// Returns { supabase, user } for a signed-in member, or { error } with a
// ready-to-return { status, body } when access must be refused.
export async function requireMember() {
  const supabase = await supabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { error: { status: 401, body: { error: "Please sign in" } } };
  }
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id")
    .eq("id", user.id)
    .maybeSingle();
  if (profileError) {
    return {
      error: {
        status: 500,
        body: { error: `Could not verify your account: ${profileError.message}` },
      },
    };
  }
  if (!profile) {
    return {
      error: {
        status: 403,
        body: { error: "Your account is not activated. Ask the admin to add your profile." },
      },
    };
  }
  return { supabase, user };
}
