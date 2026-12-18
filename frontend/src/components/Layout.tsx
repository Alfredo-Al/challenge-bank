import type { ReactNode } from "react";

export function Layout({ children }: { children: ReactNode }) {
  return (
    <>
      <header className="topbar">
        <a href="/" className="brand">
          Daily Goods
        </a>
        <span>Compra simple y segura</span>
      </header>
      <main className="page">{children}</main>
    </>
  );
}
