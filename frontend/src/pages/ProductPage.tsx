import { useEffect, useState, type ReactNode } from "react";
import { checkoutStarted } from "../features/checkout/checkoutSlice";
import { fetchProducts } from "../features/products/productsSlice";
import { useAppDispatch, useAppSelector } from "../hooks";
import { formatCop } from "./format";
import bottle from "../assets/products/thermal-bottle.webp";
import bottleThumb from "../assets/products/thermal-bottle-thumb.webp";
import bottleDetail from "../assets/products/thermal-bottle-detail.webp";
import bottleDetailThumb from "../assets/products/thermal-bottle-detail-thumb.webp";
import bottleLifestyle from "../assets/products/thermal-bottle-lifestyle.webp";
import bottleLifestyleThumb from "../assets/products/thermal-bottle-lifestyle-thumb.webp";

/** WebP under 60 KB each; the gallery dots load 128×192 thumbnails, never the full image. */
const productImages = [
  { full: bottle, thumb: bottleThumb },
  { full: bottleDetail, thumb: bottleDetailThumb },
  { full: bottleLifestyle, thumb: bottleLifestyleThumb },
];

export function ProductPage() {
  const dispatch = useAppDispatch();
  const { items, loading, error } = useAppSelector((state) => state.products);
  const [quantity, setQuantity] = useState(1);
  const [imageIndex, setImageIndex] = useState(0);
  useEffect(() => {
    void dispatch(fetchProducts());
  }, [dispatch]);
  const product = items[0];
  if (loading) return <ProductSkeleton />;
  if (error) return <div className="state error">{error}</div>;
  if (!product)
    return <div className="state">No hay productos disponibles.</div>;
  const soldOut = product.stockAvailable <= 0;
  return (
    <section className="storefront">
      <div className="product-gallery">
        <div className="product-image">
          {/* The visible photo is the largest paint: loaded eagerly with high priority; its width/height reserve the space. */}
          <img src={productImages[imageIndex].full} alt={`${product.name}, vista ${imageIndex + 1}`} width={1024} height={1536} fetchPriority="high" decoding="async" />
          <button className="gallery-arrow gallery-prev" type="button" aria-label="Imagen anterior" onClick={() => setImageIndex((index) => (index - 1 + productImages.length) % productImages.length)}>‹</button>
          <button className="gallery-arrow gallery-next" type="button" aria-label="Siguiente imagen" onClick={() => setImageIndex((index) => (index + 1) % productImages.length)}>›</button>
        </div>
        <div className="gallery-dots" aria-label="Vistas del producto">
          {productImages.map((image, index) => (
            <button key={image.full} type="button" className={index === imageIndex ? "gallery-dot active" : "gallery-dot"} aria-label={`Ver imagen ${index + 1}`} aria-current={index === imageIndex} onClick={() => setImageIndex(index)}>
              <img src={image.thumb} alt="" width={64} height={96} loading="lazy" decoding="async" />
            </button>
          ))}
        </div>
      </div>
      <article className="product-info">
        <p className="eyebrow">Colección Essentials</p>
        <p className="headline">Hidratación de todos los días.</p>
        <h1>{product.name}</h1>
        <strong className="price">{formatCop(product.priceCop)}</strong>
        <p className={soldOut ? "stock sold-out" : "stock"} aria-live="polite">
          <span className="stock-dot" aria-hidden="true" />
          {soldOut ? "Agotado" : `${product.stockAvailable} unidades disponibles`}
        </p>
        <p className="description">{product.description}</p>
        <ul className="features">
          <li><ThermalIcon />Aislamiento térmico</li>
          <li><BottleIcon />Acero inoxidable · 750 ml</li>
          <li><ReuseIcon />Reutilizable</li>
        </ul>
        <div className="quantity-row">
          <label htmlFor="quantity">Cantidad</label>
          <div className="quantity">
            <button
              onClick={() => setQuantity((value) => Math.max(1, value - 1))}
              aria-label="Disminuir cantidad"
              disabled={quantity <= 1}
            >
              −
            </button>
            <output id="quantity">{quantity}</output>
            <button
              onClick={() =>
                setQuantity((value) =>
                  Math.min(product.stockAvailable, value + 1),
                )
              }
              aria-label="Aumentar cantidad"
              disabled={quantity >= product.stockAvailable}
            >
              +
            </button>
          </div>
        </div>
        <div className="purchase">
          <p className="subtotal" aria-live="polite">
            <span>Subtotal</span>
            <strong key={quantity}>{formatCop(product.priceCop * quantity)}</strong>
          </p>
          <button
            className="primary"
            onClick={() => dispatch(checkoutStarted({ productId: product.id, quantity }))}
          >
            <CardIcon />
            Pay with credit card
          </button>
        </div>
        <p className="secure-note">
          <LockIcon />
          Pago seguro con tarjeta. Entorno de pruebas: no se realizan cobros reales.
        </p>
      </article>
    </section>
  );
}

function ProductSkeleton() {
  return (
    <section className="storefront" aria-busy="true">
      <div className="skeleton skeleton-image" />
      <div className="product-info">
        <div className="skeleton skeleton-line" />
        <div className="skeleton skeleton-title" />
        <div className="skeleton skeleton-line" />
        <div className="skeleton skeleton-block" />
        <span className="sr-only">Cargando producto…</span>
      </div>
    </section>
  );
}

const Icon = ({ children }: { children: ReactNode }) => (
  <svg className="icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
);
const CardIcon = () => <Icon><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 10h18M7 15h4" /></Icon>;
const LockIcon = () => <Icon><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></Icon>;
const ThermalIcon = () => <Icon><path d="M10 14.5V5a2 2 0 1 1 4 0v9.5a4 4 0 1 1-4 0z" /><path d="M12 9v7" /></Icon>;
const BottleIcon = () => <Icon><path d="M10 3h4M10.5 3v3l-2 3v10a2 2 0 0 0 2 2h3a2 2 0 0 0 2-2V9l-2-3V3" /><path d="M8.5 13h7" /></Icon>;
const ReuseIcon = () => <Icon><path d="M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5" /></Icon>;
