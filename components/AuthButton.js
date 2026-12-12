"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { isSupabaseMode, isSetupIncomplete, supabaseBrowser } from "@/lib/supabase-client";

export default function AuthButton() {
  const router = useRouter();
  const [email, setEmail] = useState(null);

  useEffect(() => {
    if (!isSupabaseMode()) return;
    const supabase = supabaseBrowser();
    supabase.auth.getUser().then(({ data }) => setEmail(data.user?.email ?? null));
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setEmail(session?.user?.email ?? null);
    });
    return () => subscription.unsubscribe();
  }, []);

  if (!isSupabaseMode()) {
    return (
      <span className="demo-chip">
        {isSetupIncomplete() ? "Setup incomplete" : "Demo mode"}
      </span>
    );
  }
  if (!email) return null;

  async function logout() {
    const supabase = supabaseBrowser();
    await supabase.auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  return (
    <span className="auth-box">
      <span className="auth-email">{email}</span>
      <button className="btn ghost small" onClick={logout}>
        Logout
      </button>
    </span>
  );
}
