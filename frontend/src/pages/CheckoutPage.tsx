import { type ChangeEvent, type FormEvent, useEffect, useState } from "react";
import mastercardLogo from "../assets/mastercard.svg";
import visaLogo from "../assets/visa.svg";
import { checkoutClosed, detailsChanged, submitDetails } from "../features/checkout/checkoutSlice";
import { useAppDispatch, useAppSelector } from "../hooks";
import { tokenizeCard } from "../services/payment-provider";
import type { CustomerDetails } from "../types";
import { cardBrand, cardError, formatCardNumber, formatExpiry } from "./checkout-validation";

const DETAIL_FIELDS: ReadonlyArray<{ name: keyof CustomerDetails; label: string; type?: string; autoComplete?: string }> = [
  { name: "name", label: "Nombre", autoComplete: "name" },
  { name: "email", label: "Email", type: "email", autoComplete: "email" },
  { name: "phone", label: "Teléfono", type: "tel", autoComplete: "tel" },
  { name: "address", label: "Dirección", autoComplete: "street-address" },
  { name: "city", label: "Ciudad", autoComplete: "address-level2" },
];
const isDetailField = (name: string): name is keyof CustomerDetails => DETAIL_FIELDS.some((field) => field.name === name);

const TERMS_ERROR = "Debes aceptar los términos y el tratamiento de datos.";
const TOKENIZE_ERROR = "No pudimos validar la tarjeta con el proveedor. Revisa los datos e intenta de nuevo.";

type PolicyDialog = "terms" | "privacy";

/** Step 2: card and delivery data in a modal over the product. Card fields live only in this component. */
export function CheckoutPage() {
  const dispatch = useAppDispatch();
  const { details, submitting, error } = useAppSelector((state) => state.checkout);
  const [cardNumber, setCardNumber] = useState("");
  const [expiry, setExpiry] = useState("");
  const [cvc, setCvc] = useState("");
  const [formError, setFormError] = useState("");
  const [tokenizing, setTokenizing] = useState(false);
  const [policy, setPolicy] = useState<PolicyDialog | null>(null);
  const brand = cardBrand(cardNumber);
  const busy = tokenizing || submitting;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (policy) setPolicy(null);
      else dispatch(checkoutClosed());
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [policy, dispatch]);

  // Delivery fields are saved as the customer types, so a refresh never loses them. Card fields are not.
  const onDetailChange = (event: ChangeEvent<HTMLFormElement>) => {
    const field = event.target;
    if (field instanceof HTMLInputElement && isDetailField(field.name)) dispatch(detailsChanged({ [field.name]: field.value }));
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const problem = cardError({ number: cardNumber, expiry, cvc }) ?? (form.get("acceptTerms") && form.get("acceptPersonalData") ? null : TERMS_ERROR);
    setFormError(problem ?? "");
    if (problem) return;

    const digits = cardNumber.replace(/\D/g, "");
    setTokenizing(true);
    let providerCardToken: string;
    try {
      providerCardToken = await tokenizeCard({ number: digits, expMonth: expiry.slice(0, 2), expYear: expiry.slice(3), cvc, cardHolder: details.name });
    } catch {
      setFormError(TOKENIZE_ERROR);
      return;
    } finally {
      setTokenizing(false);
    }
    setCardNumber("");
    setCvc("");
    void dispatch(submitDetails({ providerCardToken, card: { brand, last4: digits.slice(-4) } }));
  };

  return (
    <section className="modal-backdrop checkout-backdrop" role="presentation" onClick={() => dispatch(checkoutClosed())}>
      <div className="modal checkout-modal" role="dialog" aria-modal="true" aria-labelledby="checkout-title" onClick={(event) => event.stopPropagation()}>
        <button type="button" className="modal-close" aria-label="Cerrar" onClick={() => dispatch(checkoutClosed())}>
          ×
        </button>
        <p className="eyebrow">Paso 1 de 2</p>
        <h1 id="checkout-title">Datos de compra</h1>
        <form className="form" onSubmit={(event) => void submit(event)} onChange={onDetailChange}>
          <h2>Cliente y entrega</h2>
          {DETAIL_FIELDS.map((field, index) => (
            <label key={field.name}>
              {field.label}
              <input required name={field.name} type={field.type ?? "text"} autoComplete={field.autoComplete} defaultValue={details[field.name]} autoFocus={index === 0} />
            </label>
          ))}
          <h2>Tarjeta</h2>
          <label>
            <span className="card-number-label">
              <span>Número de tarjeta</span>
              {brand && <img className="card-brand-logo" src={brand === "Visa" ? visaLogo : mastercardLogo} alt={brand} width={40} height={24} />}
            </span>
            <input
              required
              value={cardNumber}
              inputMode="numeric"
              autoComplete="cc-number"
              maxLength={19}
              placeholder="•••• •••• •••• ••••"
              onChange={(event) => setCardNumber(formatCardNumber(event.target.value))}
            />
          </label>
          <div className="two-col">
            <label>
              Vencimiento
              <input required value={expiry} inputMode="numeric" maxLength={5} placeholder="MM/AA" autoComplete="cc-exp" onChange={(event) => setExpiry(formatExpiry(event.target.value))} />
            </label>
            <label>
              CVV
              <input required value={cvc} inputMode="numeric" maxLength={4} autoComplete="cc-csc" onChange={(event) => setCvc(event.target.value.replace(/\D/g, ""))} />
            </label>
          </div>
          <label className="checkbox-label">
            <input type="checkbox" name="acceptTerms" required /> Acepto los{" "}
            <button type="button" className="link-button" onClick={() => setPolicy("terms")}>
              términos y condiciones
            </button>
            .
          </label>
          <label className="checkbox-label">
            <input type="checkbox" name="acceptPersonalData" required /> Autorizo el{" "}
            <button type="button" className="link-button" onClick={() => setPolicy("privacy")}>
              tratamiento de mis datos personales
            </button>
            .
          </label>
          {(formError || error) && (
            <p className="error" role="alert">
              {formError || error}
            </p>
          )}
          <button className="primary" disabled={busy} type="submit">
            {busy ? "Creando compra…" : "Revisar compra"}
          </button>
        </form>
        {policy && <PolicyModal policy={policy} onClose={() => setPolicy(null)} />}
      </div>
    </section>
  );
}

function PolicyModal({ policy, onClose }: { policy: PolicyDialog; onClose: () => void }) {
  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="policy-title" onClick={(event) => event.stopPropagation()}>
        <button type="button" className="modal-close" aria-label="Cerrar" onClick={onClose}>
          ×
        </button>
        <h2 id="policy-title">{policy === "terms" ? "Términos y condiciones" : "Tratamiento de datos personales"}</h2>
        {policy === "terms" ? (
          <p>Al realizar esta compra confirmas que revisaste el producto, el precio, los costos de entrega y las condiciones de pago. La compra queda sujeta a la confirmación del pago y a la disponibilidad del inventario.</p>
        ) : (
          <p>Autorizas el uso de tus datos personales para gestionar la compra, procesar el pago, coordinar la entrega y atender solicitudes relacionadas con esta operación. No almacenamos los datos completos de tu tarjeta.</p>
        )}
        <button type="button" className="primary" onClick={onClose}>
          Cerrar
        </button>
      </div>
    </div>
  );
}
