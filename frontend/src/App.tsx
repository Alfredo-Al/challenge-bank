import { Layout } from "./components/Layout";
import { useAppSelector } from "./hooks";
import { CheckoutPage } from "./pages/CheckoutPage";
import { ProductPage } from "./pages/ProductPage";
import { ResultPage } from "./pages/ResultPage";
import { SummaryPage } from "./pages/SummaryPage";

/** Product page → card/delivery modal → summary backdrop → final status → product page, driven by the checkout step. */
export function App() {
  const step = useAppSelector((state) => state.checkout.step);
  return (
    <Layout>
      {step === "result" ? (
        <ResultPage />
      ) : (
        <>
          <ProductPage />
          {step === "details" && <CheckoutPage />}
          {step === "summary" && <SummaryPage />}
        </>
      )}
    </Layout>
  );
}
