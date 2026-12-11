"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export default function Nav() {
  const path = usePathname();
  return (
    <nav className="nav" aria-label="Main">
      <Link href="/products" className={path === "/products" ? "active" : ""}>
        Products
      </Link>
      <Link href="/pos" className={path === "/pos" ? "active" : ""}>
        POS Billing
      </Link>
    </nav>
  );
}
