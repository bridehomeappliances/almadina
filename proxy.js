import { createServerClient } from "@supabase/ssr";
import { NextResponse } from "next/server";

// Refreshes the Supabase session on every request and guards the app:
// in Supabase mode, signed-out visitors are sent to /login.
// Demo mode (no Supabase env, no login) is allowed ONLY in local
// development or with NEXT_PUBLIC_DEMO_MODE=1. A production deploy
// without Supabase env never opens without authentication: every page
// goes to /setup and every API returns 503 until the env is set.
export default async function proxy(request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    const demoAllowed =
      process.env.NODE_ENV !== "production" ||
      process.env.NEXT_PUBLIC_DEMO_MODE === "1";
    if (demoAllowed) return NextResponse.next();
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
