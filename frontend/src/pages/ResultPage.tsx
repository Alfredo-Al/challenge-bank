import { useEffect, useState } from "react";
import { checkoutClosed, refreshStatus } from "../features/checkout/checkoutSlice";
import { useAppDispatch, useAppSelector } from "../hooks";
import type { SaleStatus } from "../types";
import { formatCop } from "./format";

/** Bounded polling while the provider decides: 2s, 4s, 8s, then every 15s, up to MAX_CHECKS. */
export const MAX_CHECKS = 12;
export const checkDelay = (attempt: number) => (attempt === 0 ? 0 : Math.min(1000 * 2 ** attempt, 15000));

interface ReceiptCopy {
  title: string;
  message: string;
  tone: "approved" | "declined" | "pending" | "processing";
}

const COPY: Record<SaleStatus, ReceiptCopy & { icon: string }> = {
  APPROVED: { title: "Pago aprobado", message: "Tu compra fue procesada correctamente. Prepararemos tu envío.", tone: "approved", icon: "✓" },
  DECLINED: { title: "Pago rechazado", message: "Tu banco no aprobó el pago. No se realizó ningún cobro.", tone: "declined", icon: "!" },
  CANCELLED: { title: "Pago no completado", message: "El proveedor de pagos reportó un error. Puedes intentarlo de nuevo.", tone: "declined", icon: "!" },
  EXPIRED: { title: "Reserva vencida", message: "El tiempo para pagar terminó y liberamos las unidades. No se realizó ningún cobro.", tone: "declined", icon: "!" },
  PENDING: { title: "Pago pendiente", message: "Estamos confirmando tu pago con el banco.", tone: "pending", icon: "…" },
};

/** Shown while the status is still being checked; once the checks run out, the PENDING copy takes over. */
const PROCESSING: ReceiptCopy = {
  title: "Procesando tu pago",
  message: "Estamos esperando la respuesta del banco. Esto puede tardar unos segundos.",
  tone: "processing",
};

/** Step 4: final status of the transaction, then back to the product with refreshed stock. */
export function ResultPage() {
  const dispatch = useAppDispatch();
  const { sale, card, status } = useAppSelector((state) => state.checkout);
  const [checks, setChecks] = useState(0);
  const current = status ?? "PENDING";
  const waiting = current === "PENDING" && checks < MAX_CHECKS;

  useEffect(() => {
    if (!waiting || !sale) return;
    const timer = window.setTimeout(() => {
      void dispatch(refreshStatus()).finally(() => setChecks((count) => count + 1));
    }, checkDelay(checks));
    return () => window.clearTimeout(timer);
  }, [waiting, checks, sale, dispatch]);

  const copy = waiting ? PROCESSING : COPY[current];
  return (
    <section className="narrow receipt-page">
      <div className={`receipt receipt-${copy.tone}`} aria-busy={waiting}>
        <div className="receipt-header" role="status">
          <div className="result-icon" aria-hidden="true">
            {waiting ? <span className="spinner" /> : COPY[current].icon}
          </div>
          <p className="eyebrow">Comprobante de pago</p>
          <h1>{copy.title}</h1>
          <p className="receipt-message">{copy.message}</p>
        </div>
        <div className="receipt-amount">
          <span>Total de la compra</span>
          <strong>{sale ? formatCop(sale.totalCop) : "—"}</strong>
        </div>
        <div className="receipt-details">
          <div>
            <span>Producto</span>
            <strong>{sale?.productName ?? "—"}</strong>
          </div>
          <div>
            <span>Cantidad</span>
            <strong>{sale?.quantity ?? "—"}</strong>
          </div>
          <div>
            <span>Medio de pago</span>
            <strong>{card ? `${card.brand || "Tarjeta"} •••• ${card.last4}` : "Tarjeta de crédito"}</strong>
          </div>
          <div>
            <span>Referencia</span>
            <strong className="receipt-reference">{sale?.saleId ?? "—"}</strong>
          </div>
        </div>
        <div className="receipt-footer">
          {current === "PENDING" && !waiting && (
            <button className="link-button" onClick={() => setChecks(0)}>
              El banco aún no responde. Consultar de nuevo
            </button>
          )}
          <button className="primary" onClick={() => dispatch(checkoutClosed())}>
            Volver al producto
          </button>
          <p>Conserva esta referencia para consultar el estado de tu compra.</p>
        </div>
      </div>
    </section>
  );
}
