export const metadata = {
  title: "Al Madina — Setup incomplete",
};

export default function SetupPage() {
  return (
    <div className="login-wrap">
      <div className="card login-card" style={{ textAlign: "left" }}>
        <div style={{ textAlign: "center" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="Al Madina" className="login-logo" />
          <h1>Setup incomplete</h1>
          <p className="muted">Al Madina — Products &amp; POS</p>
        </div>
        <p>
          Authentication is not connected yet, so the system is locked. The
          Supabase environment variables are missing on this deployment.
        </p>
        <p>
          <strong>Fix (2 minutes):</strong>
        </p>
        <ol style={{ paddingLeft: 20, lineHeight: 1.7 }}>
          <li>
            Vercel → Project → Settings → Environment Variables mein ye do
            variables lagayein:
            <br />
            <code>NEXT_PUBLIC_SUPABASE_URL</code>
            <br />
            <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code>
          </li>
          <li>
            Values Supabase Dashboard → Project Settings → API se milti hain
            (Project URL + anon public key).
          </li>
          <li>Phir Redeploy karein — login page khud aa jayega.</li>
        </ol>
        <p className="muted">
          Env lagne ke baad admin email/password se sign in hoga. Bina env
          ke system kabhi bina login ke nahi khulta.
        </p>
      </div>
    </div>
  );
}
