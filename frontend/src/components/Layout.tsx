import type { ReactNode } from "react";

export function Layout({ children }: { children: ReactNode }) {
  return (
    <>
      <header className="topbar">
        <a href="/" className="brand" aria-label="Daily Goods">
          daily goods<span className="brand-dot">.</span>
        </a>
        <span className="tagline">Lo esencial de todos los días.</span>
      </header>
      <main className="page">{children}</main>
    </>
  );
}
