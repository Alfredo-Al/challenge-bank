import { Link, Outlet } from "react-router-dom";

export function Layout() {
  return (
    <>
      <header className="topbar">
        <Link to="/" className="brand">
          Daily Goods
        </Link>
        <span>Compra simple y segura</span>
      </header>
      <main className="page">
        <Outlet />
      </main>
    </>
  );
}
