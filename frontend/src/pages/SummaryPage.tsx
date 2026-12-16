import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { api } from "../services/api";

export function SummaryPage() {
  const navigate = useNavigate();
  const { state } = useLocation();
  const sale = state?.sale;
  const providerCardToken = state?.providerCardToken;
  const acceptanceToken = state?.acceptanceToken;
  const personalDataAuthToken = state?.personalDataAuthToken;
  const customerEmail = state?.customerEmail;
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (sale?.saleId)
      localStorage.setItem(
        "checkout-progress",
        JSON.stringify({ saleId: sale.saleId }),
      );
  }, [sale]);
  if (!sale) return <div className="state">No hay una compra activa.</div>;
  const confirm = async () => {
    setProcessing(true);
    setError("");
    try {
      await api.post("/payments/process", {
        saleId: sale.saleId,
        outcome: import.meta.env.VITE_PAYMENT_PROVIDER === "MOCK" ? (import.meta.env.VITE_MOCK_PAYMENT_OUTCOME ?? "PENDING") : undefined,
        providerCardToken,
        acceptanceToken,
        personalDataAuthToken,
        customerEmail,
      });
      navigate("/result", { state });
    } catch {
      setError("No pudimos procesar la transacción.");
    } finally {
      setProcessing(false);
    }
  };
  return (
    <section className="modal-backdrop summary-backdrop" role="presentation">
      <div className="modal summary-modal" role="dialog" aria-modal="true" aria-labelledby="summary-title">
      <p className="eyebrow">Paso 2 de 2</p>
      <h1 id="summary-title">Resumen de compra</h1>
      <div className="summary">
        <div>
          <span>Producto</span>
          <strong>{sale.productName}</strong>
        </div>
        <div>
          <span>Precio unitario</span>
          <strong>{sale.unitPriceCop.toLocaleString("es-CO")} COP</strong>
        </div>
        <div>
          <span>Cantidad</span>
          <strong>{sale.quantity}</strong>
        </div>
        <div>
          <span>Subtotal</span>
          <strong>{sale.subtotalCop.toLocaleString("es-CO")} COP</strong>
        </div>
        <div>
          <span>Tarifa base</span>
          <strong>{sale.baseFeeCop.toLocaleString("es-CO")} COP</strong>
        </div>
        <div>
          <span>Entrega</span>
          <strong>{sale.deliveryFeeCop.toLocaleString("es-CO")} COP</strong>
        </div>
        <hr />
        <div className="total">
          <span>Total</span>
          <strong>{sale.totalCop.toLocaleString("es-CO")} COP</strong>
        </div>
        {error && <p className="error">{error}</p>}
        <button
          className="primary"
          disabled={processing}
          onClick={() => void confirm()}
        >
          {processing ? "Procesando…" : "Confirmar compra"}
        </button>
      </div>
      </div>
    </section>
  );
}
