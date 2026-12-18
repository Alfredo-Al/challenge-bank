import { useEffect } from "react";
import { backToDetails, confirmPayment, refreshStatus } from "../features/checkout/checkoutSlice";
import { useAppDispatch, useAppSelector } from "../hooks";
import { formatCop } from "./format";

const timeOf = (iso: string) => new Intl.DateTimeFormat("es-CO", { timeStyle: "short" }).format(new Date(iso));

/** Step 3: server-computed amounts in a backdrop, with the payment button. */
export function SummaryPage() {
  const dispatch = useAppDispatch();
  const { sale, card, payment, submitting, error } = useAppSelector((state) => state.checkout);

  // After a refresh the sale may have expired meanwhile: the reducer moves it to its result.
  useEffect(() => {
    void dispatch(refreshStatus());
  }, [dispatch]);

  if (!sale) return null;
  const rows: Array<[string, string]> = [
    ["Producto", sale.productName],
    ["Precio unitario", formatCop(sale.unitPriceCop)],
    ["Cantidad", String(sale.quantity)],
    ["Subtotal", formatCop(sale.subtotalCop)],
    ["Tarifa base", formatCop(sale.baseFeeCop)],
    ["Entrega", formatCop(sale.deliveryFeeCop)],
  ];

  return (
    <section className="modal-backdrop summary-backdrop" role="presentation">
      <div className="modal summary-modal" role="dialog" aria-modal="true" aria-labelledby="summary-title">
        <p className="eyebrow">Paso 2 de 2</p>
        <h1 id="summary-title">Resumen de compra</h1>
        <div className="summary">
          {rows.map(([label, value]) => (
            <div key={label}>
              <span>{label}</span>
              <strong>{value}</strong>
            </div>
          ))}
          <hr />
          <div className="total">
            <span>Total</span>
            <strong>{formatCop(sale.totalCop)}</strong>
          </div>
          {card && (
            <p className="summary-note">
              Tarjeta {card.brand} •••• {card.last4}
            </p>
          )}
          <p className="summary-note">Reservamos tus unidades hasta las {timeOf(sale.reservationExpiresAt)}.</p>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          {payment ? (
            <button className="primary" disabled={submitting} onClick={() => void dispatch(confirmPayment())}>
              {submitting ? (
                <>
                  <span className="spinner" aria-hidden="true" />
                  Procesando…
                </>
              ) : (
                "Confirmar compra"
              )}
            </button>
          ) : (
            <>
              <p className="notice">Por seguridad no guardamos los datos de tu tarjeta. Vuelve a ingresarla para pagar; tu compra y tu reserva se mantienen.</p>
              <button className="primary" onClick={() => dispatch(backToDetails())}>
                Ingresar tarjeta
              </button>
            </>
          )}
          {payment && (
            <button className="link-button" disabled={submitting} onClick={() => dispatch(backToDetails())}>
              Editar datos
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
