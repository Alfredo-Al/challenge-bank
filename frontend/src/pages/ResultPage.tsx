import { Link } from 'react-router-dom';

export function ResultPage() { return <section className="narrow center"><div className="result-icon">✓</div><p className="eyebrow">Compra recibida</p><h1>Tu pago está pendiente</h1><p>Estamos verificando la transacción. Podrás consultar su estado con la referencia de compra.</p><Link className="primary inline" to="/">Volver al producto</Link></section>; }
