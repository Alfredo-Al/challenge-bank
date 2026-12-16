import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { api } from "../services/api";

export function ResultPage() {
  const navigate = useNavigate();
  const { state } = useLocation();
  const [status, setStatus] = useState("PENDING");
  useEffect(() => {
    const saved =
      state?.sale?.saleId ??
      JSON.parse(localStorage.getItem("checkout-progress") ?? "null")?.saleId;
    if (!saved) return;
    let active = true;
    const checkStatus = () => api.get(`/sales/${saved}/status`).then((response) => {
      if (active) setStatus(response.data.status);
    }).catch(() => undefined);
    void checkStatus();
    const timer = window.setInterval(() => {
      if (status === "PENDING") void checkStatus();
    }, 5000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [state, status]);
  useEffect(() => {
    if (status === "APPROVED" || status === "DECLINED") {
      const timer = window.setTimeout(() => navigate("/"), 4000);
      return () => window.clearTimeout(timer);
    }
  }, [navigate, status]);
  return (
    <section className="narrow center">
      <div className="result-icon">{status === "APPROVED" ? "✓" : "…"}</div>
      <p className="eyebrow">Compra recibida</p>
      <h1>
        {status === "APPROVED"
          ? "Pago aprobado"
          : status === "DECLINED"
            ? "Pago rechazado"
            : "Tu pago está pendiente"}
      </h1>
      <p>Referencia: {state?.sale?.saleId ?? "guardada localmente"}</p>
      <Link className="primary inline" to="/">
        Volver al producto
      </Link>
    </section>
  );
}
