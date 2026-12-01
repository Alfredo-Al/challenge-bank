import { FormEvent, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

export function CheckoutPage() {
  const location = useLocation(); const navigate = useNavigate();
  const state = location.state as { productId?: string; quantity?: number } | null;
  const [error, setError] = useState('');
  const submit = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); setError(''); navigate('/summary', { state }); };
  if (!state?.productId) return <div className="state">Tu selección expiró. <button className="link-button" onClick={() => navigate('/')}>Volver al producto</button></div>;
  return <section className="narrow"><p className="eyebrow">Paso 1 de 2</p><h1>Datos de compra</h1><form className="card form" onSubmit={submit}><h2>Cliente</h2><label>Nombre<input required name="name" autoComplete="name" /></label><label>Email<input required type="email" name="email" autoComplete="email" /></label><label>Teléfono<input required name="phone" autoComplete="tel" /></label><h2>Entrega</h2><label>Dirección<input required name="address" autoComplete="street-address" /></label><label>Ciudad<input required name="city" /></label><h2>Tarjeta</h2><p className="hint">La tarjeta se valida en este formulario y nunca se almacena ni se envía en texto plano al backend.</p><label>Número de tarjeta<input required inputMode="numeric" autoComplete="cc-number" maxLength={19} placeholder="•••• •••• •••• ••••" /></label><div className="two-col"><label>Vencimiento<input required placeholder="MM/AA" autoComplete="cc-exp" /></label><label>CVV<input required inputMode="numeric" maxLength={4} autoComplete="cc-csc" /></label></div>{error && <p className="error">{error}</p>}<button className="primary" type="submit">Revisar compra</button></form></section>;
}
