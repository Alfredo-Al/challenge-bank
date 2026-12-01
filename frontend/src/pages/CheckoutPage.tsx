import { FormEvent, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { api } from "../services/api";
import { getAcceptance, tokenizeCard } from "../services/wompi";
import mastercardLogo from "../assets/mastercard.svg";
import visaLogo from "../assets/visa.svg";

export function passesLuhn(value: string) {
  const digits = value.replace(/\D/g, "");
  let sum = 0;
  let alternate = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let digit = Number(digits[i]);
    if (alternate) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    alternate = !alternate;
  }
  return digits.length >= 12 && sum % 10 === 0;
}
export function cardBrand(value: string) {
  const digits = value.replace(/\D/g, "");
  if (/^4/.test(digits)) return "Visa";
  if (/^(5[1-5]|2[2-7])/.test(digits)) return "Mastercard";
  return "";
}
export function formatCardNumber(value: string) {
  return value
    .replace(/\D/g, "")
    .slice(0, 16)
    .replace(/(\d{4})(?=\d)/g, "$1 ");
}
export function formatExpiry(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 4);
  return digits.length > 2
    ? `${digits.slice(0, 2)}/${digits.slice(2)}`
    : digits;
}
export function isValidExpiry(value: string, now = new Date()) {
  const match = /^(0[1-9]|1[0-2])\/(\d{2})$/.exec(value);
  if (!match) return false;
  const expiryMonth = Number(match[1]);
  const expiryYear = 2000 + Number(match[2]);
  return (
    expiryYear > now.getFullYear() ||
    (expiryYear === now.getFullYear() && expiryMonth >= now.getMonth() + 1)
  );
}

export function CheckoutPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const state = location.state as {
    productId?: string;
    quantity?: number;
  } | null;
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [brand, setBrand] = useState("");
  const [cardNumber, setCardNumber] = useState("");
  const [expiry, setExpiry] = useState("");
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
      const acceptance = await getAcceptance();
      const wompiToken = await tokenizeCard({ number: cardNumber.replace(/\D/g, ""), expMonth: expiry.slice(0, 2), expYear: expiry.slice(3), cvc: cvv, cardHolder: String(form.get("name") ?? "") });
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
      navigate("/summary", { state: { ...state, sale, wompiToken, ...acceptance, customerEmail: form.get("email") } });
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
    <section className="narrow">
      <p className="eyebrow">Paso 1 de 2</p>
      <h1>Datos de compra</h1>
      <form className="card form" onSubmit={submit}>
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
        <label className="checkbox-label"><input type="checkbox" name="acceptTerms" required /> Acepto los <a href="#terms">términos y condiciones</a>.</label>
        <label className="checkbox-label"><input type="checkbox" name="acceptPersonalData" required /> Autorizo el tratamiento de mis datos personales.</label>
        {error && <p className="error">{error}</p>}
        <button className="primary" disabled={saving} type="submit">
          {saving ? "Creando compra…" : "Revisar compra"}
        </button>
      </form>
    </section>
  );
}
