import "./globals.css";
import Nav from "@/components/Nav";
import AuthButton from "@/components/AuthButton";

export const metadata = {
  title: "Al Madina — Products & POS",
  description: "Al Madina billing system: manage products and make bills.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <header className="topbar no-print">
          <div className="topbar-inner">
            <div className="brand">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/logo.png" alt="Al Madina" className="brand-logo" />
              <span className="brand-text">
                Al Madina
                <small>Products &amp; POS</small>
              </span>
            </div>
            <Nav />
            <AuthButton />
          </div>
        </header>
        <main className="page">{children}</main>
      </body>
    </html>
  );
}
