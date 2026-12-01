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
    if (saved)
      void api
        .get(`/sales/${saved}/status`)
        .then((response) => setStatus(response.data.status))
        .catch(() => undefined);
  }, [state]);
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
