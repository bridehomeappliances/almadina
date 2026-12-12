import { createServerClient } from "@supabase/ssr";
import { NextResponse } from "next/server";
import {
  SUPABASE_URL,
  SUPABASE_KEY,
  isDemoMode,
  isSetupIncomplete,
} from "./lib/supabase-config";

// Refreshes the Supabase session on every request and guards the app:
// signed-out visitors are sent to /login. Config resolves through
// lib/supabase-config (env vars override the built-in fallback), so a
// production deploy runs with authentication even without env vars.
// Demo mode (no login) is explicit opt-in only: NEXT_PUBLIC_DEMO_MODE=1.
// The /setup lock remains only if both env and fallback are absent.
export default async function proxy(request) {
  const url = SUPABASE_URL;
  const anonKey = SUPABASE_KEY;
  if (isDemoMode()) return NextResponse.next();
  if (isSetupIncomplete() || !url || !anonKey) {
    const path = request.nextUrl.pathname;
    if (path.startsWith("/api/")) {
      return NextResponse.json(
        {
          error:
            "Setup incomplete: Supabase env missing. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY, then redeploy.",
        },
        { status: 503 }
      );
    }
    if (path !== "/setup") {
      const setupUrl = request.nextUrl.clone();
      setupUrl.pathname = "/setup";
      return NextResponse.redirect(setupUrl);
    }
    return NextResponse.next();
  }

  let response = NextResponse.next({ request });
  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options)
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const path = request.nextUrl.pathname;
  const isLogin = path === "/login";
  if (path === "/setup") {
    const homeUrl = request.nextUrl.clone();
    homeUrl.pathname = user ? "/pos" : "/login";
    return NextResponse.redirect(homeUrl);
  }
  if (!user && path.startsWith("/api/")) {
    return NextResponse.json({ error: "Please sign in" }, { status: 401 });
  }
  if (!user && !isLogin) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    return NextResponse.redirect(loginUrl);
  }
  if (user && isLogin) {
    const homeUrl = request.nextUrl.clone();
    homeUrl.pathname = "/pos";
    return NextResponse.redirect(homeUrl);
  }
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|logo.png|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
