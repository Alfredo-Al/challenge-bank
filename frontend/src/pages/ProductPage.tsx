import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import type { AppDispatch, RootState } from "../store";
import { fetchProducts } from "../features/products/productsSlice";
import productImage from "../assets/products/thermal-bottle.png";
import productDetailImage from "../assets/products/thermal-bottle-detail.png";
import productLifestyleImage from "../assets/products/thermal-bottle-lifestyle.png";

const money = (value: number) =>
  new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(value);

export function ProductPage() {
  const dispatch = useDispatch<AppDispatch>();
  const navigate = useNavigate();
  const { items, loading, error } = useSelector(
    (state: RootState) => state.products,
  );
  const [quantity, setQuantity] = useState(1);
  const [imageIndex, setImageIndex] = useState(0);
  const productImages = [productImage, productDetailImage, productLifestyleImage];
  useEffect(() => {
    void dispatch(fetchProducts());
  }, [dispatch]);
  const product = items[0];
  if (loading) return <div className="state">Cargando producto…</div>;
  if (error) return <div className="state error">{error}</div>;
  if (!product)
    return <div className="state">No hay productos disponibles.</div>;
  return (
    <section className="product-grid">
      <div className="product-gallery">
        <div className="product-image">
          <img src={productImages[imageIndex]} alt={`${product.name}, vista ${imageIndex + 1}`} />
          <button className="gallery-arrow gallery-prev" type="button" aria-label="Imagen anterior" onClick={() => setImageIndex((index) => (index - 1 + productImages.length) % productImages.length)}>‹</button>
          <button className="gallery-arrow gallery-next" type="button" aria-label="Siguiente imagen" onClick={() => setImageIndex((index) => (index + 1) % productImages.length)}>›</button>
        </div>
        <div className="gallery-dots" aria-label="Vistas del producto">
          {productImages.map((image, index) => <button key={image} type="button" className={index === imageIndex ? "gallery-dot active" : "gallery-dot"} aria-label={`Ver imagen ${index + 1}`} onClick={() => setImageIndex(index)} />)}
        </div>
      </div>
      <article className="card product-card">
        <p className="eyebrow">Producto destacado</p>
        <h1>{product.name}</h1>
        <p className="description">{product.description}</p>
        <strong className="price">{money(product.priceCop)}</strong>
        <p className="stock">{product.stockAvailable} unidades disponibles</p>
        <label htmlFor="quantity">Cantidad</label>
        <div className="quantity">
          <button
            onClick={() => setQuantity((value) => Math.max(1, value - 1))}
            aria-label="Disminuir cantidad"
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
          >
            +
          </button>
        </div>
        <button
          className="primary"
          onClick={() => {
            const selection = { productId: product.id, quantity };
            localStorage.setItem("checkout-selection", JSON.stringify(selection));
            navigate("/checkout", { state: selection });
          }}
        >
          Pay with credit card
        </button>
      </article>
    </section>
  );
}
