export type Material = {
  id: string;
  name: string;
  category: string;
  unit: string;
  qty: number;
  min: number;
  cost: number;
  supplier: string;
  sku: string;
};

export type Supplier = {
  id: string;
  name: string;
  email: string;
  phone: string;
  notes: string;
};

export type RecipeLine = { id: string; materialId: string; qty: number };

export type Product = {
  id: string;
  name: string;
  sku: string;
  category: string;
  price: number;
  stock: number;
  labour: number;
  margin?: number;
  unitCost?: number;
  imagePath?: string;
  recipe: RecipeLine[];
};

export type SaleLine = {
  id: string;
  productId: string;
  name: string;
  qty: number;
  price: number;
  discount: number;
  refundedQty: number;
};

export type PaymentEntry = { method: string; amount: number };
export type RefundRecord = { id: string; lineId: string; date: string; qty: number; amount: number };

export type Sale = {
  id: string;
  date: string;
  receipt: string;
  customer: string;
  customerId?: string;
  payment: string;
  payments?: PaymentEntry[];
  discount: number;
  cashReceived?: number;
  cashChange?: number;
  lines: SaleLine[];
  total: number;
  cost: number;
  note?: string;
  refunds?: RefundRecord[];
  status?: 'paid' | 'partially-refunded' | 'refunded';
};

export type Customer = { id: string; name: string; email: string; phone: string; notes: string };
export type Expense = { id: string; date: string; category: string; description: string; amount: number };
export type Batch = { id: string; date: string; product: string; productId?: string; qty: number; cost: number };
export type Movement = {
  id: string;
  date: string;
  materialId: string;
  material: string;
  type: 'in' | 'out' | 'production' | 'sale' | 'refund';
  qty: number;
  reason: string;
  unitCost: number;
};

export type AppSettings = {
  language: 'en' | 'pt';
  currency: 'EUR';
  storeName: string;
  tagline: string;
  materialCategories: string[];
  productCategories: string[];
  paymentMethods: string[];
};

export type AppData = {
  materials: Material[];
  suppliers: Supplier[];
  products: Product[];
  sales: Sale[];
  customers: Customer[];
  expenses: Expense[];
  batches: Batch[];
  movements: Movement[];
  settings: AppSettings;
};

