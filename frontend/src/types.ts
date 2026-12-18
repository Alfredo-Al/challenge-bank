export interface Product {
  id: string;
  name: string;
  description: string;
  priceCop: number;
  stockAvailable: number;
  isActive: boolean;
}

export type SaleStatus = "PENDING" | "APPROVED" | "DECLINED" | "EXPIRED" | "CANCELLED";

/** What POST /sales returns: the server computes every amount. */
export interface SaleSummary {
  saleId: string;
  status: SaleStatus;
  productName: string;
  unitPriceCop: number;
  quantity: number;
  subtotalCop: number;
  baseFeeCop: number;
  deliveryFeeCop: number;
  totalCop: number;
  reservationExpiresAt: string;
}

export interface CustomerDetails {
  name: string;
  email: string;
  phone: string;
  address: string;
  city: string;
}

export type CardBrand = "Visa" | "Mastercard" | "";
