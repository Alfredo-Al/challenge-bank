import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { api } from "../services/api";

export function ResultPage() {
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
  const sale = state?.sale;
  const statusLabel = status === "APPROVED" ? "Pago aprobado" : status === "DECLINED" ? "Pago rechazado" : "Pago pendiente";
  const statusIcon = status === "APPROVED" ? "✓" : status === "DECLINED" ? "!" : "…";
  const formattedTotal = sale?.totalCop?.toLocaleString("es-CO") ?? "—";
  return (
    <section className="narrow receipt-page">
      <div className={`receipt receipt-${status.toLowerCase()}`}>
        <div className="receipt-header">
          <div className="result-icon">{statusIcon}</div>
          <p className="eyebrow">Comprobante de pago</p>
          <h1>{statusLabel}</h1>
          <p className="receipt-message">{status === "APPROVED" ? "Tu compra fue procesada correctamente." : status === "DECLINED" ? "No fue posible completar el pago." : "Estamos confirmando tu pago."}</p>
        </div>
        <div className="receipt-amount">
          <span>Total de la compra</span>
          <strong>{formattedTotal} COP</strong>
        </div>
        <div className="receipt-details">
          <div><span>Producto</span><strong>{sale?.productName ?? "Compra"}</strong></div>
          <div><span>Cantidad</span><strong>{sale?.quantity ?? "—"}</strong></div>
          <div><span>Medio de pago</span><strong>Tarjeta de crédito</strong></div>
          <div><span>Referencia</span><strong className="receipt-reference">{sale?.saleId ?? "Guardada localmente"}</strong></div>
          <div><span>Fecha</span><strong>{new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeStyle: "short" }).format(new Date())}</strong></div>
        </div>
        <div className="receipt-footer">
          <Link className="primary" to="/">Volver al producto</Link>
          <p>Conserva esta referencia para consultar el estado de tu compra.</p>
        </div>
      </div>
    </section>
  );
}
