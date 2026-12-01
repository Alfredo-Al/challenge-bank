import { Link, Outlet } from "react-router-dom";

export function Layout() {
  return (
    <>
      <header className="topbar">
        <Link to="/" className="brand">
          Demo Store
        </Link>
        <span>Compra simple y segura</span>
      </header>
      <main className="page">
        <Outlet />
      </main>
    </>
  );
}
