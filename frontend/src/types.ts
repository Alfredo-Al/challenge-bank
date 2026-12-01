export interface Product {
  id: string;
  name: string;
  description: string;
  priceCop: number;
  stockAvailable: number;
  isActive: boolean;
}
export interface CheckoutDraft {
  productId: string;
  quantity: number;
  customerId?: string;
  saleId?: string;
}
