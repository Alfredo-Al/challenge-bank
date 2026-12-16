import { FormEvent, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { api } from "../services/api";
import { tokenizeCard } from "../services/payment-provider";
import { cardBrand, formatCardNumber, formatExpiry, isValidExpiry, passesLuhn } from "./checkout-validation";
import mastercardLogo from "../assets/mastercard.svg";
import visaLogo from "../assets/visa.svg";

export function CheckoutPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const state = (location.state ?? JSON.parse(localStorage.getItem("checkout-selection") ?? "null")) as {
    productId?: string;
    quantity?: number;
  } | null;
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [brand, setBrand] = useState("");
  const [cardNumber, setCardNumber] = useState("");
  const [expiry, setExpiry] = useState("");
  const [modal, setModal] = useState<"terms" | "privacy" | null>(null);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    const form = new FormData(event.currentTarget);
    const cardNumber = String(form.get("cardNumber") ?? "");
    const expiry = String(form.get("expiry") ?? "");
    const cvv = String(form.get("cvv") ?? "");
    if (!passesLuhn(cardNumber)) {
      setError("El número de tarjeta no es válido.");
      return;
    }
    if (!isValidExpiry(expiry)) {
      setError("La fecha de vencimiento no es válida.");
      return;
    }
    if (!/^\d{3,4}$/.test(cvv)) {
      setError("El CVV no es válido.");
      return;
    }
    if (!form.get("acceptTerms") || !form.get("acceptPersonalData")) {
      setError("Debes aceptar los términos y el tratamiento de datos.");
      return;
    }
    setSaving(true);
    try {
      const acceptance = (await api.get("/payments/acceptance")).data;
      const providerCardToken = await tokenizeCard({ number: cardNumber.replace(/\D/g, ""), expMonth: expiry.slice(0, 2), expYear: expiry.slice(3), cvc: cvv, cardHolder: String(form.get("name") ?? "") });
      const customer = (
        await api.post("/customers", {
          name: form.get("name"),
          email: form.get("email"),
          phone: form.get("phone"),
        })
      ).data;
      const sale = (
        await api.post("/sales", {
          customerId: customer.id,
          productId: state!.productId,
          quantity: state!.quantity,
          idempotencyKey: crypto.randomUUID(),
          recipientName: form.get("name"),
          recipientPhone: form.get("phone"),
          address: form.get("address"),
          city: form.get("city"),
        })
      ).data;
      navigate("/summary", { state: { ...state, sale, providerCardToken, ...acceptance, customerEmail: form.get("email") } });
    } catch {
      setError("No pudimos crear la compra. Intenta nuevamente.");
    } finally {
      setSaving(false);
    }
  };
  if (!state?.productId)
    return (
      <div className="state">
        Tu selección expiró.{" "}
        <button className="link-button" onClick={() => navigate("/")}>
          Volver al producto
        </button>
      </div>
    );
  return (
    <section className="modal-backdrop checkout-backdrop" role="presentation" onClick={() => navigate("/")}>
      <div className="modal checkout-modal" role="dialog" aria-modal="true" aria-labelledby="checkout-title" onClick={(event) => event.stopPropagation()}>
        <button type="button" className="modal-close" aria-label="Cerrar" onClick={() => navigate("/")}>×</button>
        <p className="eyebrow">Paso 1 de 2</p>
        <h1 id="checkout-title">Datos de compra</h1>
        <form className="form" onSubmit={submit}>
        <h2>Cliente</h2>
        <label>
          Nombre
          <input required name="name" autoComplete="name" />
        </label>
        <label>
          Email
          <input required type="email" name="email" autoComplete="email" />
        </label>
        <label>
          Teléfono
          <input required name="phone" autoComplete="tel" />
        </label>
        <h2>Entrega</h2>
        <label>
          Dirección
          <input required name="address" autoComplete="street-address" />
        </label>
        <label>
          Ciudad
          <input required name="city" />
        </label>
        <h2>Tarjeta</h2>
        <label>
          <span className="card-number-label">
            <span>Número de tarjeta</span>
            {brand && (
              <img className="card-brand-logo" src={brand === "Visa" ? visaLogo : mastercardLogo} alt={brand} />
            )}
          </span>
          <input
            required
            name="cardNumber"
            value={cardNumber}
            inputMode="numeric"
            autoComplete="cc-number"
            maxLength={19}
            placeholder="•••• •••• •••• ••••"
            onChange={(event) => {
              const formatted = formatCardNumber(event.target.value);
              setCardNumber(formatted);
              setBrand(cardBrand(formatted));
            }}
          />
        </label>
        <div className="two-col">
          <label>
            Vencimiento
            <input
              required
              name="expiry"
              value={expiry}
              inputMode="numeric"
              maxLength={5}
              placeholder="MM/AA"
              autoComplete="cc-exp"
              onChange={(event) => setExpiry(formatExpiry(event.target.value))}
            />
          </label>
          <label>
            CVV
            <input
              required
              name="cvv"
              inputMode="numeric"
              maxLength={4}
              autoComplete="cc-csc"
            />
          </label>
        </div>
        <label className="checkbox-label"><input type="checkbox" name="acceptTerms" required /> Acepto los <button type="button" className="link-button" onClick={() => setModal("terms")}>términos y condiciones</button>.</label>
        <label className="checkbox-label"><input type="checkbox" name="acceptPersonalData" required /> Autorizo el <button type="button" className="link-button" onClick={() => setModal("privacy")}>tratamiento de mis datos personales</button>.</label>
        {error && <p className="error">{error}</p>}
        <button className="primary" disabled={saving} type="submit">
          {saving ? "Creando compra…" : "Revisar compra"}
        </button>
        </form>
      {modal && (
        <div className="modal-backdrop" role="presentation" onClick={() => setModal(null)}>
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title" onClick={(event) => event.stopPropagation()}>
            <button type="button" className="modal-close" aria-label="Cerrar" onClick={() => setModal(null)}>×</button>
            <h2 id="modal-title">{modal === "terms" ? "Términos y condiciones" : "Tratamiento de datos personales"}</h2>
            {modal === "terms" ? (
              <p>Al realizar esta compra confirmas que revisaste el producto, el precio, los costos de entrega y las condiciones de pago. La compra queda sujeta a la confirmación del pago y a la disponibilidad del inventario.</p>
            ) : (
              <p>Autorizas el uso de tus datos personales para gestionar la compra, procesar el pago, coordinar la entrega y atender solicitudes relacionadas con esta operación. No almacenamos los datos completos de tu tarjeta.</p>
            )}
            <button type="button" className="primary" onClick={() => setModal(null)}>Cerrar</button>
          </div>
        </div>
      )}
      </div>
    </section>
  );
}
