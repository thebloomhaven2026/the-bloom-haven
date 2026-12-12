import { useEffect, useMemo, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent, ReactNode } from 'react';
import { parse as parseJSON5 } from 'json5';
import {
  AlertTriangle, ArrowDownToLine, ArrowUpFromLine, Boxes, CalendarDays, Check, ChevronDown,
  ChevronLeft, ChevronRight, CircleDollarSign, ClipboardList, Download, FileUp, Flower2,
  Languages, Leaf, Minus, PackageCheck, Plus, Printer, Search, Settings, ShoppingBag,
  ShoppingCart, Sprout, Trash2, TrendingUp, Users, Wallet, X
} from 'lucide-react';
import type { AppData, AppSettings, Batch, Customer, Expense, Material, Movement, PaymentEntry, Product, RecipeLine, Sale, SaleLine, Supplier } from './types';
import { PRODUCT_IMAGE_BUCKET, supabase } from './supabase';

const KEY = 'tbh_manager_v2';
const LEGACY_KEY = 'terrarium_db';
const DEFAULT_SETTINGS: AppSettings = {
  language: 'en', currency: 'EUR', storeName: 'THE BLOOM HAVEN', tagline: 'BOTANICAL LIVING',
  materialCategories: ['Plants', 'Glass', 'Substrate', 'Decoration', 'Packaging', 'Other'],
  productCategories: ['Closed terrarium', 'Open terrarium', 'Mini terrarium', 'Plant', 'Soil', 'Glass', 'Accessory', 'Other'],
  paymentMethods: ['Cash', 'Card', 'Bank transfer', 'Other']
};
const EMPTY: AppData = { materials: [], suppliers: [], products: [], sales: [], customers: [], expenses: [], batches: [], movements: [], settings: DEFAULT_SETTINGS };
type Lang = 'en' | 'pt';
type Page = 'dashboard' | 'inventory' | 'sales' | 'production' | 'customers' | 'finance' | 'settings';
type Modal = '' | 'material' | 'product' | 'supplier' | 'customer' | 'expense' | 'production' | 'stock' | 'sale-detail' | 'receipt' | 'import';
type Range = 'today' | 'week' | 'month' | 'year' | 'all';
type CartLine = { productId: string; qty: number; discount: number; discountType: 'percent' | 'amount' };

const uid = () => globalThis.crypto?.randomUUID?.() || ('id-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8));
const num = (v: unknown, fallback = 0) => Number.isFinite(Number(v)) ? Number(v) : fallback;
const str = (v: unknown, fallback = '') => typeof v === 'string' ? v : fallback;
const isCashPayment = (method: string) => /cash|dinheiro/i.test(method);
const today = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
const freshSettings = (): AppSettings => ({ ...DEFAULT_SETTINGS, materialCategories: [...DEFAULT_SETTINGS.materialCategories], productCategories: [...DEFAULT_SETTINGS.productCategories], paymentMethods: [...DEFAULT_SETTINGS.paymentMethods] });
const baseData = (): AppData => ({ ...EMPTY, materials: [], suppliers: [], products: [], sales: [], customers: [], expenses: [], batches: [], movements: [], settings: freshSettings() });

function normalize(raw: any): AppData {
  const d = raw && typeof raw === 'object' ? raw : {};
  const products: Product[] = (Array.isArray(d.products) ? d.products : []).map((p: any) => ({
    id: str(p.id, uid()), name: str(p.name, 'Untitled product'), sku: str(p.sku), category: str(p.category, str(p.productType, 'Other')),
    price: num(p.price), stock: num(p.stock), labour: num(p.labour), margin: Number.isFinite(Number(p.margin)) ? num(p.margin) : undefined, unitCost: p.unitCost == null || p.unitCost === '' ? undefined : num(p.unitCost),
    imagePath: str(p.imagePath) || undefined,
    recipe: (Array.isArray(p.recipe) ? p.recipe : []).map((r: any) => ({ id: str(r.id, uid()), materialId: str(r.materialId || r.id), qty: num(r.qty) }))
  }));
  return {
    ...baseData(),
    materials: (Array.isArray(d.materials) ? d.materials : []).map((m: any) => ({
      id: str(m.id, uid()), name: str(m.name, 'Untitled material'), category: str(m.category, str(m.cat, 'Other')), unit: str(m.unit, 'unit'),
      qty: num(m.qty), min: num(m.min), cost: num(m.cost, num(m.unitCost)), supplier: str(m.supplier), sku: str(m.sku)
    })),
    suppliers: (Array.isArray(d.suppliers) ? d.suppliers : []).map((s: any) => ({ id: str(s.id, uid()), name: str(s.name, 'Supplier'), email: str(s.email), phone: str(s.phone), notes: str(s.notes, str(s.contact)) })),
    products,
    sales: (Array.isArray(d.sales) ? d.sales : []).map((s: any) => ({
      id: str(s.id, uid()), date: str(s.date, new Date().toISOString()), receipt: str(s.receipt, str(s.receiptNo, 'LEGACY-' + String(s.id || 'SALE').slice(-8))),
      customer: str(s.customer, 'Walk-in'), customerId: str(s.customerId), payment: str(s.payment, 'Not recorded'),
      payments: Array.isArray(s.payments) ? s.payments.map((p: any) => ({ method: str(p.method, 'Other'), amount: num(p.amount) })) : undefined,
      discount: num(s.discount), cashReceived: Number.isFinite(Number(s.cashReceived)) ? num(s.cashReceived) : undefined, cashChange: num(s.cashChange, num(s.change)), lines: (Array.isArray(s.lines) ? s.lines : [{ productId: str(s.productId), name: str(s.product, 'Legacy item'), qty: num(s.qty, 1), price: num(s.price) }]).map((l: any) => ({
        id: str(l.id, uid()), productId: str(l.productId), name: str(l.name, 'Item'), qty: num(l.qty, 1), price: num(l.price), discount: num(l.discount), refundedQty: num(l.refundedQty)
      })), total: num(s.total), cost: num(s.cost), note: str(s.note), refunds: Array.isArray(s.refunds) ? s.refunds : [], status: s.status || 'paid'
    })),
    customers: (Array.isArray(d.customers) ? d.customers : []).map((c: any) => ({ id: str(c.id, uid()), name: str(c.name, 'Customer'), email: str(c.email), phone: str(c.phone), notes: str(c.notes) })),
    expenses: (Array.isArray(d.expenses) ? d.expenses : []).map((e: any) => ({ id: str(e.id, uid()), date: str(e.date, today()), category: str(e.category, 'General'), description: str(e.description), amount: num(e.amount) })),
    batches: (Array.isArray(d.batches) ? d.batches : Array.isArray(d.productionHistory) ? d.productionHistory : []).map((b: any) => ({ id: str(b.id, uid()), date: str(b.date, new Date().toISOString()), product: str(b.product, 'Terrarium'), productId: str(b.productId), qty: num(b.qty), cost: num(b.cost) })),
    movements: (Array.isArray(d.movements) ? d.movements : []).map((m: any) => ({ id: str(m.id, uid()), date: str(m.date, new Date().toISOString()), materialId: str(m.materialId), material: str(m.material), type: m.type || 'in', qty: num(m.qty), reason: str(m.reason), unitCost: num(m.unitCost) })),
    settings: { ...freshSettings(), ...(d.settings || {}), language: d.settings?.language === 'pt' || d.language === 'pt' ? 'pt' : 'en', currency: 'EUR',
      materialCategories: Array.isArray(d.settings?.materialCategories) ? d.settings.materialCategories : freshSettings().materialCategories,
      productCategories: Array.isArray(d.settings?.productCategories) ? d.settings.productCategories : freshSettings().productCategories,
      paymentMethods: Array.isArray(d.settings?.paymentMethods) ? d.settings.paymentMethods : freshSettings().paymentMethods }
  };
}

function legacyDataFromHtml(source: string): any {
  const marker = /\bconst\s+starterData\s*=\s*/.exec(source);
  if (!marker) throw new Error('No starterData object was found');
  const start = marker.index + marker[0].length;
  const stack: string[] = [];
  let quote = '';
  let escaped = false;
  let lineComment = false;
  let blockComment = false;
  for (let i = start; i < source.length; i += 1) {
    const ch = source[i];
    const next = source[i + 1];
    if (lineComment) { if (ch === '\n') lineComment = false; continue; }
    if (blockComment) { if (ch === '*' && next === '/') { blockComment = false; i += 1; } continue; }
    if (quote) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === quote) quote = '';
      continue;
    }
    if (ch === '/' && next === '/') { lineComment = true; i += 1; continue; }
    if (ch === '/' && next === '*') { blockComment = true; i += 1; continue; }
    if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
    if (ch === '{' || ch === '[') stack.push(ch);
    else if (ch === '}' || ch === ']') {
      const expected = ch === '}' ? '{' : '[';
      if (stack.pop() !== expected) throw new Error('Invalid legacy data object');
      if (!stack.length) return parseJSON5(source.slice(start, i + 1));
    }
  }
  throw new Error('Incomplete legacy data object');
}

function loadData(): AppData {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved) return normalize(JSON.parse(saved));
    const legacy = localStorage.getItem(LEGACY_KEY);
    if (legacy) { const migrated = normalize(JSON.parse(legacy)); localStorage.setItem(KEY, JSON.stringify(migrated)); return migrated; }
  } catch (error) { console.error('Could not load local business data', error); }
  return baseData();
}

const copy = {
  en: { dashboard: 'Dashboard', inventory: 'Stock', sales: 'Sales', production: 'Production', customers: 'Customers', finance: 'Finance', settings: 'Settings',
    welcome: 'A calmer way to grow your botanical business.', today: 'Today', week: '7 days', month: 'This month', year: 'This year', all: 'All time', revenue: 'Sales',
    grossProfit: 'Gross profit', result: 'Net result', stockValue: 'Material value', lowStock: 'Low stock', recentSales: 'Recent sales', quickActions: 'Quick actions',
    addMaterial: 'Add material', addProduct: 'Add product', recordProduction: 'Record production', allInventory: 'Inventory overview', materials: 'Materials', terrariums: 'Products',
    search: 'Search...', item: 'Item', category: 'Category', stock: 'Stock', unitCost: 'Unit cost', status: 'Status', actions: 'Actions', inStock: 'In stock', reorder: 'Reorder', out: 'Out of stock',
    add: 'Add', save: 'Save', cancel: 'Cancel', name: 'Name', quantity: 'Quantity', unit: 'Unit', minimum: 'Minimum stock', cost: 'Cost (€)', supplier: 'Supplier', sku: 'SKU',
    price: 'Selling price (€)', margin: 'Margin (%)', recipe: 'Recipe', labour: 'Labour cost (€)', selectMaterial: 'Select material', qtyUsed: 'Quantity per unit', adjust: 'Stock movement', direction: 'Movement', entry: 'Stock in', exit: 'Stock out', reason: 'Reason',
    product: 'Product', customer: 'Customer', payment: 'Payment', discount: 'Discount', total: 'Total', completeSale: 'Complete sale', cart: 'Basket', emptyCart: 'Your basket is empty',
    noItems: 'No records yet', batchQty: 'Units to produce', produce: 'Produce batch', expenses: 'Expenses', addExpense: 'Add expense', description: 'Description', amount: 'Amount (€)', date: 'Date',
    customerBook: 'Customer book', email: 'Email', phone: 'Phone', notes: 'Notes', import: 'Import backup', export: 'Export backup', language: 'Language',
    backup: 'Your records are saved in this browser and synced to your Supabase account. Export a backup regularly.', searchItems: 'Search items', addCustomer: 'Add customer', salesHistory: 'Sales history', expensesTitle: 'Business expenses', batchHistory: 'Production batches',
    chooseProduct: 'Choose a product', walkIn: 'Walk-in customer', remove: 'Remove', saved: 'Saved locally', suppliers: 'Suppliers', movements: 'Stock history', productStock: 'Products',
    lineDiscount: 'Item discount', orderDiscount: 'Order discount', addPayment: 'Add payment method', amountPaid: 'Cash received', change: 'Change due', split: 'Split payment', note: 'Order note',
    receipt: 'Receipt', printReceipt: 'Print receipt', refundUnit: 'Refund one unit', refund: 'Refund', searchSales: 'Search sales or receipts', noSales: 'No sales in this period',
    settingsTitle: 'Store preferences', storeName: 'Store name', tagline: 'Tagline', paymentMethods: 'Payment methods', materialCategories: 'Material categories', productCategories: 'Product categories',
    restore: 'Restore backup', confirmImport: 'Replace local data with this backup?', importWarning: 'A safety copy of your current data will be saved before replacing it.', financialSummary: 'Financial summary',
    taxNote: 'Tax is not calculated until you configure the applicable rules for your business.', netSales: 'Net sales', productCosts: 'Product costs', purchases: 'Purchases', lastPurchase: 'Last purchase',
    edit: 'Edit', delete: 'Delete', low: 'Low', noLow: 'No low-stock items. Nice work!', performance: 'Sales performance', actualData: 'Based on recorded sales', addSupplier: 'Add supplier',
    deleteBlocked: 'This material is used in a product recipe. Remove it from the recipe first.', insufficient: 'There is not enough stock to complete this action.', savedBackup: 'Backup imported. Previous data remains in the safety copy.',
    stockReason: 'Restock, damage, correction...', categoryAll: 'All categories', quickProduct: 'Product search', selectCustomer: 'Select a customer', customProduct: 'Custom product',
    reports: 'Reports', exportCsv: 'Export CSV', settingsSaved: 'Settings saved', receiptFor: 'Thank you for growing with us.', addImage: 'Add image', replaceImage: 'Replace image', removeImage: 'Remove image', imageTypes: 'JPG, PNG, WebP or AVIF · up to 5 MB', cashFlow: 'Cash movement', cashChange: 'Change returned', netCashIn: 'Net added to cash', cashFlowHint: 'Cash received minus change returned', purchaseCost: 'Unit purchase cost (€)', materialCost: 'Materials per unit', totalUnitCost: 'Total cost per unit', suggestedPrice: 'Suggested price', useSuggestedPrice: 'Use suggested price', profitPerUnit: 'Profit per unit at current price', currentMargin: 'Current margin', lastRecordedCost: 'Last recorded unit cost', pricingGuide: 'Suggested price uses the target margin as a percentage of the selling price.' },
  pt: { dashboard: 'Painel', inventory: 'Estoque', sales: 'Vendas', production: 'Produção', customers: 'Clientes', finance: 'Financeiro', settings: 'Configurações',
    welcome: 'Uma forma mais tranquila de cultivar seu negócio botânico.', today: 'Hoje', week: '7 dias', month: 'Este mês', year: 'Este ano', all: 'Todo o período', revenue: 'Vendas',
    grossProfit: 'Lucro bruto', result: 'Resultado líquido', stockValue: 'Valor dos insumos', lowStock: 'Estoque baixo', recentSales: 'Vendas recentes', quickActions: 'Ações rápidas',
    addMaterial: 'Adicionar insumo', addProduct: 'Adicionar produto', recordProduction: 'Registrar produção', allInventory: 'Visão do estoque', materials: 'Insumos', terrariums: 'Produtos',
    search: 'Buscar...', item: 'Item', category: 'Categoria', stock: 'Estoque', unitCost: 'Custo unitário', status: 'Situação', actions: 'Ações', inStock: 'Em estoque', reorder: 'Repor', out: 'Sem estoque',
    add: 'Adicionar', save: 'Salvar', cancel: 'Cancelar', name: 'Nome', quantity: 'Quantidade', unit: 'Unidade', minimum: 'Estoque mínimo', cost: 'Custo (€)', supplier: 'Fornecedor', sku: 'SKU',
    price: 'Preço de venda (€)', margin: 'Margem (%)', recipe: 'Receita', labour: 'Mão de obra (€)', selectMaterial: 'Selecione o insumo', qtyUsed: 'Quantidade por unidade', adjust: 'Movimentação', direction: 'Movimentação', entry: 'Entrada', exit: 'Saída', reason: 'Motivo',
    product: 'Produto', customer: 'Cliente', payment: 'Pagamento', discount: 'Desconto', total: 'Total', completeSale: 'Finalizar venda', cart: 'Carrinho', emptyCart: 'Seu carrinho está vazio',
    noItems: 'Nenhum registro ainda', batchQty: 'Unidades para produzir', produce: 'Produzir lote', expenses: 'Despesas', addExpense: 'Adicionar despesa', description: 'Descrição', amount: 'Valor (€)', date: 'Data',
    customerBook: 'Cadastro de clientes', email: 'E-mail', phone: 'Telefone', notes: 'Observações', import: 'Importar backup', export: 'Exportar backup', language: 'Idioma',
    backup: 'Seus registros ficam salvos neste navegador e sincronizados com sua conta Supabase. Exporte um backup regularmente.', searchItems: 'Buscar itens', addCustomer: 'Adicionar cliente', salesHistory: 'Histórico de vendas', expensesTitle: 'Despesas do negócio', batchHistory: 'Lotes de produção',
    chooseProduct: 'Escolha um produto', walkIn: 'Cliente avulso', remove: 'Remover', saved: 'Salvo localmente', suppliers: 'Fornecedores', movements: 'Histórico do estoque', productStock: 'Produtos',
    lineDiscount: 'Desconto no item', orderDiscount: 'Desconto no pedido', addPayment: 'Adicionar forma de pagamento', amountPaid: 'Valor recebido', change: 'Troco', split: 'Dividir pagamento', note: 'Observação do pedido',
    receipt: 'Comprovante', printReceipt: 'Imprimir comprovante', refundUnit: 'Devolver uma unidade', refund: 'Devolução', searchSales: 'Buscar venda ou comprovante', noSales: 'Nenhuma venda neste período',
    settingsTitle: 'Preferências da loja', storeName: 'Nome da loja', tagline: 'Assinatura da marca', paymentMethods: 'Formas de pagamento', materialCategories: 'Categorias de insumos', productCategories: 'Categorias de produtos',
    restore: 'Restaurar backup', confirmImport: 'Substituir os dados locais por este backup?', importWarning: 'Uma cópia de segurança dos dados atuais será salva antes da substituição.', financialSummary: 'Resumo financeiro',
    taxNote: 'Impostos não são calculados até você configurar as regras aplicáveis ao seu negócio.', netSales: 'Vendas líquidas', productCosts: 'Custos dos produtos', purchases: 'Compras', lastPurchase: 'Última compra',
    edit: 'Editar', delete: 'Excluir', low: 'Baixo', noLow: 'Nenhum item com estoque baixo. Muito bem!', performance: 'Desempenho de vendas', actualData: 'Com base nas vendas registradas', addSupplier: 'Adicionar fornecedor',
    deleteBlocked: 'Este insumo está em uma receita. Remova-o da receita antes.', insufficient: 'Não há estoque suficiente para concluir esta ação.', savedBackup: 'Backup importado. Os dados anteriores estão na cópia de segurança.',
    stockReason: 'Reposição, dano, correção...', categoryAll: 'Todas as categorias', quickProduct: 'Buscar produto', selectCustomer: 'Selecione um cliente', customProduct: 'Produto avulso',
    reports: 'Relatórios', exportCsv: 'Exportar CSV', settingsSaved: 'Configurações salvas', receiptFor: 'Obrigado por cultivar com a gente.', addImage: 'Adicionar imagem', replaceImage: 'Trocar imagem', removeImage: 'Remover imagem', imageTypes: 'JPG, PNG, WebP ou AVIF · até 5 MB', cashFlow: 'Movimentação do caixa', cashChange: 'Troco devolvido', netCashIn: 'Entrada líquida no caixa', cashFlowHint: 'Valor recebido em dinheiro menos o troco', purchaseCost: 'Custo de compra por unidade (€)', materialCost: 'Custo dos insumos por unidade', totalUnitCost: 'Custo total por unidade', suggestedPrice: 'Preço sugerido', useSuggestedPrice: 'Usar preço sugerido', profitPerUnit: 'Lucro por unidade no preço atual', currentMargin: 'Margem atual', lastRecordedCost: 'Último custo unitário registrado', pricingGuide: 'O preço sugerido considera a margem desejada como percentual do preço de venda.' }
};

type Copy = typeof copy.en;
const money = (value: number, lang: Lang = 'en') => new Intl.NumberFormat(lang === 'pt' ? 'pt-PT' : 'en-IE', { style: 'currency', currency: 'EUR' }).format(Number.isFinite(value) ? value : 0);
const dateLabel = (value: string, lang: Lang) => new Intl.DateTimeFormat(lang === 'pt' ? 'pt-PT' : 'en-IE', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(value));
const safeNumber = (form: FormData, key: string, fallback = 0) => num(form.get(key), fallback);
const saleRefunds = (sale: Sale) => (sale.refunds || []).reduce((sum, item) => sum + num(item.amount), 0);
const netSale = (sale: Sale) => Math.max(0, sale.total - saleRefunds(sale));
const periodStart = (range: Range) => {
  const d = new Date(); d.setHours(0, 0, 0, 0);
  if (range === 'today') return d;
  if (range === 'week') { d.setDate(d.getDate() - 6); return d; }
  if (range === 'month') { d.setDate(1); return d; }
  if (range === 'year') { d.setMonth(0, 1); return d; }
  return new Date(0);
};
const inRange = (value: string, range: Range) => new Date(value) >= periodStart(range);

function ModalShell({ title, onClose, children, wide = false }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  return <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <section className={'modal' + (wide ? ' modal-wide' : '')} role="dialog" aria-modal="true" aria-label={title}>
      <div className="modal-heading"><div><span className="eyebrow">THE BLOOM HAVEN</span><h2>{title}</h2></div><button className="icon-button" onClick={onClose} aria-label="Close"><X size={18}/></button></div>
      {children}
    </section>
  </div>;
}

function Field({ label, name, type = 'text', value, defaultValue, required = false, step, min, max, placeholder }: { label: string; name: string; type?: string; value?: string | number; defaultValue?: string | number; required?: boolean; step?: string; min?: string; max?: string; placeholder?: string }) {
  return <label className="field"><span>{label}</span><input name={name} type={type} value={value} defaultValue={defaultValue} required={required} step={step} min={min} max={max} placeholder={placeholder}/></label>;
}

export default function App() {
  const [data, setData] = useState<AppData>(loadData);
  const initialParams = new URLSearchParams(window.location.search);
  const [page, setPage] = useState<Page>(initialParams.get('page') === 'sales' ? 'sales' : 'dashboard');
  const [lang, setLang] = useState<Lang>(() => data.settings.language);
  const [range, setRange] = useState<Range>('month');
  const [inventoryTab, setInventoryTab] = useState<'materials' | 'products' | 'production' | 'produced' | 'suppliers' | 'movements'>('materials');
  const [salesTab, setSalesTab] = useState<'checkout' | 'history'>(initialParams.get('tab') === 'history' ? 'history' : 'checkout');
  const [query, setQuery] = useState('');
  const [inventoryStatus, setInventoryStatus] = useState<'all' | 'available' | 'low' | 'empty'>('all');
  const [productionProductId, setProductionProductId] = useState('');
  const [productionQty, setProductionQty] = useState(1);
  const [salesQuery, setSalesQuery] = useState('');
  const [category, setCategory] = useState('');
  const [toast, setToast] = useState('');
  const [modal, setModal] = useState<Modal>('');
  const [editing, setEditing] = useState<any>(null);
  const [selectedSaleId, setSelectedSaleId] = useState('');
  const [lastReceiptId, setLastReceiptId] = useState('');
  const [mobileMenu, setMobileMenu] = useState(false);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [orderDiscount, setOrderDiscount] = useState(0);
  const [orderDiscountType, setOrderDiscountType] = useState<'percent' | 'amount'>('amount');
  const [customerId, setCustomerId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState(data.settings.paymentMethods[0] || 'Cash');
  const [splitPayments, setSplitPayments] = useState<PaymentEntry[] | null>(null);
  const [cashReceived, setCashReceived] = useState('');
  const [orderNote, setOrderNote] = useState('');
  const [draftRecipe, setDraftRecipe] = useState<RecipeLine[]>([]);
  const [productPricingDraft, setProductPricingDraft] = useState({ price: '0', margin: '50', labour: '0', unitCost: '0' });
  const [pendingImport, setPendingImport] = useState<AppData | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [authUser, setAuthUser] = useState<{ id: string; email?: string } | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudReady, setCloudReady] = useState(false);
  const [cloudStatus, setCloudStatus] = useState<'syncing' | 'synced' | 'error' | ''>('');
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authMessage, setAuthMessage] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const cloudReadyRef = useRef(false);
  const authUserRef = useRef<string | null>(null);
  const [productImageUrls, setProductImageUrls] = useState<Record<string, string>>({});
  const [productImageFile, setProductImageFile] = useState<File | null>(null);
  const [productImagePreview, setProductImagePreview] = useState('');
  const [removeProductImage, setRemoveProductImage] = useState(false);
  const [productImageBusy, setProductImageBusy] = useState(false);
  const productImageRef = useRef<HTMLInputElement>(null);
  const t: Copy = copy[lang];

  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(data)); }
    catch (error) { console.error('Could not save local business data', error); setToast('Could not save. Export a backup and clear space in this browser.'); }
  }, [data]);
  useEffect(() => {
    let active = true;
    let generation = 0;
    const subscription = supabase.auth.onAuthStateChange((_event, session) => {
      const currentUserId = session?.user.id || null;
      setAuthReady(true);
      setAuthUser(session?.user || null);
      const previousUserId = authUserRef.current;
      authUserRef.current = currentUserId;
      if (!currentUserId) {
        generation += 1;
        cloudReadyRef.current = false;
        setCloudReady(false);
        setCloudStatus('');
        return;
      }
      if (currentUserId === previousUserId && cloudReadyRef.current) return;
      const request = ++generation;
      cloudReadyRef.current = false;
      setCloudReady(false);
      setCloudStatus('syncing');
      window.setTimeout(() => {
        void (async () => {
          try {
            const { data: row, error } = await supabase.from('business_data').select('payload').eq('user_id', currentUserId).maybeSingle();
            if (error) throw error;
            if (!active || request !== generation) return;
            if (row?.payload) {
              const localSnapshot = localStorage.getItem(KEY) || localStorage.getItem(LEGACY_KEY);
              if (localSnapshot && !localStorage.getItem('tbh_manager_v2_pre_supabase')) localStorage.setItem('tbh_manager_v2_pre_supabase', localSnapshot);
              const remoteData = normalize(row.payload);
              setData(remoteData);
              setLang(remoteData.settings.language);
            } else {
              const localData = loadData();
              const { error: saveError } = await supabase.from('business_data').upsert({ user_id: currentUserId, payload: localData, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
              if (saveError) throw saveError;
            }
            if (!active || request !== generation) return;
            cloudReadyRef.current = true;
            setCloudReady(true);
            setCloudStatus('synced');
          } catch (error) {
            console.error('Supabase sync failed', error);
            if (active && request === generation) { cloudReadyRef.current = false; setCloudReady(false); setCloudStatus('error'); }
          }
        })();
      }, 0);
    });
    return () => { active = false; subscription.data.subscription.unsubscribe(); };
  }, []);
  useEffect(() => {
    if (!authUser || !cloudReady) return;
    const timer = window.setTimeout(() => {
      setCloudStatus('syncing');
      void (async () => {
        try {
          const { error } = await supabase.from('business_data').upsert({ user_id: authUser.id, payload: data, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
          setCloudStatus(error ? 'error' : 'synced');
        } catch { setCloudStatus('error'); }
      })();
    }, 800);
    return () => window.clearTimeout(timer);
  }, [data, authUser, cloudReady]);
  const productImagePaths = data.products.map((product) => `${product.id}:${product.imagePath || ''}`).join('|');
  useEffect(() => {
    let active = true;
    const refreshSignedImages = async () => {
      if (!authUser) { setProductImageUrls({}); return; }
      const entries = await Promise.all(data.products.filter((product) => product.imagePath).map(async (product) => {
        const { data: signed, error } = await supabase.storage.from(PRODUCT_IMAGE_BUCKET).createSignedUrl(product.imagePath!, 3600);
        if (error) { console.error('Could not load product image', error); return [product.id, ''] as const; }
        return [product.id, signed.signedUrl] as const;
      }));
      if (active) setProductImageUrls(Object.fromEntries(entries.filter(([, url]) => url)));
    };
    void refreshSignedImages();
    const interval = window.setInterval(() => { void refreshSignedImages(); }, 55 * 60 * 1000);
    return () => { active = false; window.clearInterval(interval); };
  }, [authUser?.id, productImagePaths]);
  useEffect(() => {
    if (modal === 'product' && editing?.imagePath && !productImageFile && !removeProductImage && productImageUrls[editing.id]) setProductImagePreview(productImageUrls[editing.id]);
  }, [modal, editing, productImageFile, removeProductImage, productImageUrls]);
  useEffect(() => () => { if (productImagePreview.startsWith('blob:')) URL.revokeObjectURL(productImagePreview); }, [productImagePreview]);
  useEffect(() => {
    const syncOtherTab = (event: StorageEvent) => {
      if (event.key !== KEY || !event.newValue) return;
      try { setData(normalize(JSON.parse(event.newValue))); } catch (error) { console.error('Could not sync data from another tab', error); }
    };
    window.addEventListener('storage', syncOtherTab);
    return () => window.removeEventListener('storage', syncOtherTab);
  }, []);
  useEffect(() => {
    const close = () => closeModal();
    window.addEventListener('close-manager-modal', close);
    return () => window.removeEventListener('close-manager-modal', close);
  }, [modal]);
  useEffect(() => { if (!toast) return; const timer = window.setTimeout(() => setToast(''), 3000); return () => window.clearTimeout(timer); }, [toast]);

  const notify = (message: string) => setToast(message);
  const lowMaterials = data.materials.filter((m) => m.qty <= m.min);
  const salesInRange = data.sales.filter((s) => inRange(s.date, range));
  const revenue = salesInRange.reduce((sum, sale) => sum + netSale(sale), 0);
  const cogs = salesInRange.reduce((sum, sale) => {
    const soldQty = sale.lines.reduce((a, line) => a + line.qty, 0);
    const refundedQty = sale.lines.reduce((a, line) => a + num(line.refundedQty), 0);
    return sum + (soldQty ? sale.cost * (soldQty - refundedQty) / soldQty : sale.cost);
  }, 0);
  const expenses = data.expenses.filter((e) => inRange(e.date, range)).reduce((sum, e) => sum + e.amount, 0);
  const profit = revenue - cogs - expenses;
  const stockValue = data.materials.reduce((sum, m) => sum + m.qty * m.cost, 0);
  const cashTotals = salesInRange.reduce((totals, sale) => {
    const cashPayments = (sale.payments || []).filter((payment) => isCashPayment(payment.method));
    const allocatedCash = cashPayments.reduce((sum, payment) => sum + payment.amount, 0);
    const cashReceivedAmount = sale.cashReceived ?? (cashPayments.length ? allocatedCash : isCashPayment(sale.payment) ? sale.total : 0);
    const cashChangeAmount = sale.cashChange ?? Math.max(0, cashReceivedAmount - allocatedCash);
    const refunded = saleRefunds(sale) * (sale.total > 0 ? allocatedCash / sale.total : 0);
    return { received: totals.received + cashReceivedAmount, change: totals.change + cashChangeAmount, net: totals.net + allocatedCash - refunded };
  }, { received: 0, change: 0, net: 0 });
  const filteredMaterials = data.materials.filter((m) => (m.name + ' ' + m.category + ' ' + m.sku).toLowerCase().includes(query.toLowerCase()) && (!category || m.category === category) && (inventoryStatus === 'all' || (inventoryStatus === 'empty' ? m.qty <= 0 : inventoryStatus === 'low' ? m.qty > 0 && m.qty <= m.min : m.qty > m.min)));
  const filteredProducts = data.products.filter((p) => (p.name + ' ' + p.category + ' ' + p.sku).toLowerCase().includes(query.toLowerCase()) && (!category || p.category === category) && (inventoryStatus === 'all' || (inventoryStatus === 'empty' ? p.stock <= 0 : p.stock > 0)));
  const productionProducts = data.products.filter((p) => p.recipe.length > 0);
  const productionProduct = productionProducts.find((p) => p.id === productionProductId) || productionProducts[0];
  const productionNeeds = (productionProduct?.recipe || []).map((r) => { const material = data.materials.find((m) => m.id === r.materialId); const required = r.qty * productionQty; return { material, required, remaining: (material?.qty || 0) - required }; });
  const productionReady = !!productionProduct && productionProduct.recipe.length > 0 && productionNeeds.every((need) => need.material && need.remaining >= 0);
  const productionEstimate = productionNeeds.reduce((sum, need) => sum + (need.material?.cost || 0) * need.required, 0) + (productionProduct?.labour || 0) * productionQty;
  const productRecipeMaterialCost = draftRecipe.reduce((sum, line) => sum + (data.materials.find((material) => material.id === line.materialId)?.cost || 0) * line.qty, 0);
  const productHasRecipe = draftRecipe.some((line) => line.materialId && line.qty > 0);
  const productUnitCostPreview = (productHasRecipe ? productRecipeMaterialCost : num(productPricingDraft.unitCost)) + num(productPricingDraft.labour);
  const targetMargin = Math.max(0, Math.min(95, num(productPricingDraft.margin, 50)));
  const suggestedProductPrice = targetMargin < 100 ? productUnitCostPreview / (1 - targetMargin / 100) : 0;
  const currentProductProfit = num(productPricingDraft.price) - productUnitCostPreview;
  const currentProductMargin = num(productPricingDraft.price) > 0 ? currentProductProfit / num(productPricingDraft.price) * 100 : 0;
  const productsForSale = data.products.filter((p) => (p.name + ' ' + p.category + ' ' + p.sku).toLowerCase().includes(query.toLowerCase()) && (!category || p.category === category));
  const selectedSale = data.sales.find((s) => s.id === selectedSaleId);
  const lastReceipt = data.sales.find((s) => s.id === lastReceiptId);

  const updateData = (fn: (current: AppData) => AppData) => setData((current) => fn(current));
  const closeModal = () => { setModal(''); setEditing(null); setDraftRecipe([]); setProductImageFile(null); setProductImagePreview(''); setRemoveProductImage(false); setProductImageBusy(false); };
  const openForm = (which: Modal, item: any = null) => {
    setEditing(item);
    if (which === 'product') { setDraftRecipe(item?.recipe?.map((r: RecipeLine) => ({ ...r })) || []); setProductPricingDraft({ price: String(item?.price ?? 0), margin: String(item?.margin ?? 50), labour: String(item?.labour ?? 0), unitCost: String(Number.isFinite(item?.unitCost) ? item.unitCost : 0) }); setProductImageFile(null); setRemoveProductImage(false); setProductImagePreview(item?.imagePath ? productImageUrls[item.id] || '' : ''); }
    setModal(which);
  };
  const navigate = (next: Page) => { setPage(next); setQuery(''); setCategory(''); setMobileMenu(false); };
  const openSales = (tab: 'checkout' | 'history' = 'checkout') => { setSalesTab(tab); navigate('sales'); };
  const menu: { id: Page; label: string; icon: typeof Leaf }[] = [
    { id: 'dashboard', label: t.dashboard, icon: TrendingUp },
    ...(page !== 'sales' ? [{ id: 'inventory' as const, label: t.inventory, icon: Boxes }] : []),
    { id: 'customers', label: t.customers, icon: Users }, { id: 'finance', label: t.finance, icon: Wallet }
  ];

  const kpi = (label: string, value: string, sub: string, Icon: typeof Leaf, tone = '') => <article className={'kpi-card ' + tone} key={label}>
    <div className="kpi-icon"><Icon size={18}/></div><div className="kpi-label">{label}</div><strong>{value}</strong><small>{sub}</small>
  </article>;
  const addMaterial = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    const material: Material = { id: editing?.id || uid(), name: str(f.get('name')), category: str(f.get('category'), 'Other'), unit: str(f.get('unit'), 'unit'), qty: safeNumber(f, 'qty'), min: safeNumber(f, 'min'), cost: safeNumber(f, 'cost'), supplier: str(f.get('supplier')), sku: str(f.get('sku')) };
    updateData((d) => ({ ...d, materials: editing ? d.materials.map((m) => m.id === material.id ? material : m) : [material, ...d.materials] })); closeModal(); notify(t.saved);
  };
  const selectProductImage = (file?: File) => {
    if (!file) return;
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];
    if (!allowed.includes(file.type) || file.size > 5 * 1024 * 1024) { notify(lang === 'pt' ? 'Escolha JPG, PNG, WebP ou AVIF de até 5 MB.' : 'Choose a JPG, PNG, WebP or AVIF image up to 5 MB.'); return; }
    if (productImagePreview.startsWith('blob:')) URL.revokeObjectURL(productImagePreview);
    setProductImageFile(file); setProductImagePreview(URL.createObjectURL(file)); setRemoveProductImage(false);
  };
  const addProduct = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    setProductImageBusy(true);
    const priorImagePath = editing?.imagePath;
    let imagePath = removeProductImage ? undefined : priorImagePath;
    try {
      const productId = editing?.id || uid();
      if (productImageFile) {
        if (!authUser) throw new Error('Sign in before uploading product images.');
        const extension: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/avif': 'avif' };
        imagePath = `${authUser.id}/${productId}/${uid()}.${extension[productImageFile.type]}`;
        const { error } = await supabase.storage.from(PRODUCT_IMAGE_BUCKET).upload(imagePath, productImageFile, { contentType: productImageFile.type, cacheControl: '3600', upsert: false });
        if (error) throw error;
      }
      const product: Product = { id: productId, name: str(f.get('name')), sku: str(f.get('sku')), category: str(f.get('category'), 'Other'), price: safeNumber(f, 'price'), stock: safeNumber(f, 'stock'), labour: safeNumber(f, 'labour'), margin: safeNumber(f, 'margin', editing?.margin ?? 50), unitCost: productUnitCostPreview, imagePath, recipe: draftRecipe.filter((r) => r.materialId && r.qty > 0) };
      updateData((d) => ({ ...d, products: editing ? d.products.map((p) => p.id === product.id ? product : p) : [product, ...d.products] }));
      closeModal(); notify(t.saved);
      if (priorImagePath && priorImagePath !== imagePath) void supabase.storage.from(PRODUCT_IMAGE_BUCKET).remove([priorImagePath]);
    } catch (error) { console.error('Could not save product image', error); notify(lang === 'pt' ? 'Não foi possível salvar o produto ou enviar a imagem.' : 'Could not save the product or upload its image.'); }
    finally { setProductImageBusy(false); }
  };
  const addSupplier = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    const supplier: Supplier = { id: editing?.id || uid(), name: str(f.get('name')), email: str(f.get('email')), phone: str(f.get('phone')), notes: str(f.get('notes')) };
    updateData((d) => ({ ...d, suppliers: editing ? d.suppliers.map((s) => s.id === supplier.id ? supplier : s) : [supplier, ...d.suppliers] })); closeModal(); notify(t.saved);
  };
  const addCustomer = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    const customer: Customer = { id: editing?.id || uid(), name: str(f.get('name')), email: str(f.get('email')), phone: str(f.get('phone')), notes: str(f.get('notes')) };
    updateData((d) => ({ ...d, customers: editing ? d.customers.map((c) => c.id === customer.id ? customer : c) : [customer, ...d.customers] })); if (!editing) setCustomerId(customer.id); closeModal(); notify(t.saved);
  };
  const addExpense = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    const expense: Expense = { id: editing?.id || uid(), date: str(f.get('date'), today()), category: str(f.get('category'), 'General'), description: str(f.get('description')), amount: safeNumber(f, 'amount') };
    updateData((d) => ({ ...d, expenses: editing ? d.expenses.map((x) => x.id === expense.id ? expense : x) : [expense, ...d.expenses] })); closeModal(); notify(t.saved);
  };
  const recordMovement = (materialId: string, qty: number, type: 'in' | 'out', reason: string) => {
    const material = data.materials.find((m) => m.id === materialId); if (!material || qty <= 0) return;
    if (type === 'out' && material.qty < qty) { notify(t.insufficient); return; }
    const movement: Movement = { id: uid(), date: new Date().toISOString(), materialId, material: material.name, type, qty, reason, unitCost: material.cost };
    updateData((d) => ({ ...d, materials: d.materials.map((m) => m.id === materialId ? { ...m, qty: Math.max(0, m.qty + (type === 'in' ? qty : -qty)) } : m), movements: [movement, ...d.movements] }));
    closeModal(); notify(t.saved);
  };
  const deleteMaterial = (material: Material) => {
    if (data.products.some((p) => p.recipe.some((r) => r.materialId === material.id))) { notify(t.deleteBlocked); return; }
    if (!window.confirm((lang === 'pt' ? 'Excluir o insumo ' : 'Delete material ') + material.name + '?')) return;
    updateData((d) => ({ ...d, materials: d.materials.filter((m) => m.id !== material.id) })); notify(t.saved);
  };
  const deleteProduct = (product: Product) => {
    if (!window.confirm((lang === 'pt' ? 'Excluir o produto ' : 'Delete product ') + product.name + '?')) return;
      updateData((d) => ({ ...d, products: d.products.filter((p) => p.id !== product.id) }));
      if (product.imagePath) void supabase.storage.from(PRODUCT_IMAGE_BUCKET).remove([product.imagePath]);
      notify(t.saved);
  };
  const addToCart = (product: Product) => {
    if (product.stock < 1) return;
    setCart((current) => {
      const line = current.find((x) => x.productId === product.id);
      if (line) return current.map((x) => x.productId === product.id ? { ...x, qty: Math.min(product.stock, x.qty + 1) } : x);
      return [...current, { productId: product.id, qty: 1, discount: 0, discountType: 'percent' }];
    });
  };
  const cartDetails = cart.map((line) => ({ line, product: data.products.find((p) => p.id === line.productId) })).filter((x): x is { line: CartLine; product: Product } => Boolean(x.product));
  const lineBase = (line: CartLine, product: Product) => product.price * line.qty;
  const lineDiscount = (line: CartLine, product: Product) => Math.min(lineBase(line, product), line.discountType === 'percent' ? lineBase(line, product) * Math.max(0, Math.min(100, line.discount)) / 100 : Math.max(0, line.discount));
  const subtotal = cartDetails.reduce((sum, x) => sum + lineBase(x.line, x.product) - lineDiscount(x.line, x.product), 0);
  const orderDiscountValue = Math.min(subtotal, orderDiscountType === 'percent' ? subtotal * Math.max(0, Math.min(100, orderDiscount)) / 100 : Math.max(0, orderDiscount));
  const saleTotal = Math.max(0, subtotal - orderDiscountValue);
  const updateCartLine = (productId: string, patch: Partial<CartLine>) => setCart((current) => current.map((x) => x.productId === productId ? { ...x, ...patch } : x));
  const startSplit = () => { setSplitPayments([{ method: paymentMethod, amount: saleTotal / 2 }, { method: data.settings.paymentMethods[1] || paymentMethod, amount: saleTotal / 2 }]); setCashReceived(''); };
  const addSplitRow = () => setSplitPayments((current) => [...(current || []), { method: data.settings.paymentMethods[0] || 'Cash', amount: 0 }]);
  const finalizeSale = () => {
    if (!cartDetails.length) return;
    if (cartDetails.some(({ line, product }) => line.qty > product.stock)) { notify(t.insufficient); return; }
    let payments: PaymentEntry[];
    if (splitPayments?.length) {
      payments = splitPayments.filter((p) => p.amount > 0);
      const paid = payments.reduce((sum, p) => sum + p.amount, 0);
      if (Math.abs(paid - saleTotal) > 0.01) { notify(lang === 'pt' ? 'As formas de pagamento precisam somar o total.' : 'Payment methods must add up to the total.'); return; }
      const cashAllocated = payments.filter((p) => isCashPayment(p.method)).reduce((sum, p) => sum + p.amount, 0);
      if (cashAllocated > 0 && cashReceived && num(cashReceived) < cashAllocated) { notify(lang === 'pt' ? 'O valor recebido em dinheiro é menor que a parte em dinheiro.' : 'Cash received is below the cash portion.'); return; }
    } else {
      if (isCashPayment(paymentMethod) && cashReceived && num(cashReceived) < saleTotal) { notify(lang === 'pt' ? 'O valor recebido é menor que o total.' : 'Cash received is below the total.'); return; }
      payments = [{ method: paymentMethod, amount: saleTotal }];
    }
    const cashAllocated = payments.filter((p) => isCashPayment(p.method)).reduce((sum, p) => sum + p.amount, 0);
    const actualCashReceived = cashAllocated > 0 ? (cashReceived ? num(cashReceived) : cashAllocated) : 0;
    const cashChangeAmount = Math.max(0, actualCashReceived - cashAllocated);
    const selectedCustomer = data.customers.find((c) => c.id === customerId);
    const lineDiscountTotal = cartDetails.reduce((sum, x) => sum + lineDiscount(x.line, x.product), 0);
    const cost = cartDetails.reduce((sum, x) => {
      const unitCost = Number.isFinite(x.product.unitCost) ? num(x.product.unitCost) : x.product.labour + x.product.recipe.reduce((acc, r) => acc + (data.materials.find((m) => m.id === r.materialId)?.cost || 0) * r.qty, 0);
      return sum + unitCost * x.line.qty;
    }, 0);
    const sale: Sale = {
      id: uid(), date: new Date().toISOString(), receipt: 'TBH-' + Date.now().toString().slice(-7), customer: selectedCustomer?.name || 'Walk-in', customerId: selectedCustomer?.id,
      payment: payments.map((p) => p.method).join(' + '), payments, discount: lineDiscountTotal + orderDiscountValue, cashReceived: cashAllocated > 0 ? actualCashReceived : undefined, cashChange: cashAllocated > 0 ? cashChangeAmount : undefined,
      lines: cartDetails.map(({ line, product }) => ({ id: uid(), productId: product.id, name: product.name, qty: line.qty, price: product.price, discount: lineDiscount(line, product), refundedQty: 0 })),
      total: saleTotal, cost, note: orderNote.trim(), refunds: [], status: 'paid'
    };
    updateData((d) => ({ ...d, products: d.products.map((p) => { const sold = cartDetails.find((x) => x.product.id === p.id); return sold ? { ...p, stock: p.stock - sold.line.qty } : p; }), sales: [sale, ...d.sales] }));
    setLastReceiptId(sale.id); setCart([]); setOrderDiscount(0); setSplitPayments(null); setCashReceived(''); setOrderNote(''); setCustomerId(''); setSalesTab('history'); setModal('receipt'); notify(t.saved);
  };
  const refundOne = (sale: Sale, line: SaleLine) => {
    if (num(line.refundedQty) >= line.qty) return;
    if (!window.confirm((lang === 'pt' ? 'Registrar devolução de 1 unidade de ' : 'Refund 1 unit of ') + line.name + '?')) return;
    const gross = sale.lines.reduce((sum, item) => sum + item.price * item.qty - num(item.discount), 0);
    const lineGross = Math.max(0, line.price * line.qty - num(line.discount));
    const perUnitRefund = line.qty ? (gross ? (lineGross * (sale.total / gross)) / line.qty : line.price) : line.price;
    const record = { id: uid(), lineId: line.id, date: new Date().toISOString(), qty: 1, amount: perUnitRefund };
    const newRefundCount = sale.lines.reduce((sum, item) => sum + num(item.refundedQty) + (item.id === line.id ? 1 : 0), 0);
    const totalQty = sale.lines.reduce((sum, item) => sum + item.qty, 0);
    updateData((d) => ({
      ...d,
      sales: d.sales.map((s) => s.id === sale.id ? { ...s, lines: s.lines.map((l) => l.id === line.id ? { ...l, refundedQty: num(l.refundedQty) + 1 } : l), refunds: [...(s.refunds || []), record], status: newRefundCount >= totalQty ? 'refunded' : 'partially-refunded' } : s),
      products: d.products.map((p) => p.id === line.productId ? { ...p, stock: p.stock + 1 } : p)
    }));
    notify(t.saved);
  };
  const produceBatch = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = new FormData(e.currentTarget); const product = data.products.find((p) => p.id === f.get('productId')); const qty = Math.floor(safeNumber(f, 'qty'));
    if (!product || qty < 1) return;
    const required = product.recipe.map((r) => ({ recipe: r, material: data.materials.find((m) => m.id === r.materialId), qty: r.qty * qty }));
    if (required.some((x) => !x.material || x.material.qty < x.qty)) { notify(t.insufficient); return; }
    const materialCost = required.reduce((sum, x) => sum + num(x.material?.cost) * x.qty, 0); const totalCost = materialCost + product.labour * qty; const unitCost = totalCost / qty;
    const batch: Batch = { id: uid(), date: new Date().toISOString(), product: product.name, productId: product.id, qty, cost: totalCost };
    const moves: Movement[] = required.filter((x) => x.material).map((x) => ({ id: uid(), date: new Date().toISOString(), materialId: x.material!.id, material: x.material!.name, type: 'production', qty: x.qty, reason: (lang === 'pt' ? 'Produção de ' : 'Production of ') + product.name, unitCost: x.material!.cost }));
    updateData((d) => ({ ...d, materials: d.materials.map((m) => { const use = required.find((x) => x.material?.id === m.id); return use ? { ...m, qty: m.qty - use.qty } : m; }), products: d.products.map((p) => p.id === product.id ? { ...p, stock: p.stock + qty, unitCost } : p), batches: [batch, ...d.batches], movements: [...moves, ...d.movements] }));
    closeModal(); notify(t.saved);
  };
  const exportBackup = () => {
    const blob = new Blob([JSON.stringify({ version: 3, exportedAt: new Date().toISOString(), data }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = 'the-bloom-haven-backup-' + today() + '.json'; a.click(); URL.revokeObjectURL(url);
  };
  const readImport = (file?: File) => {
    if (!file) return;
    const reader = new FileReader(); reader.onload = () => {
      try {
        const source = String(reader.result);
        const parsed = /<html|<!doctype\s+html/i.test(source) ? legacyDataFromHtml(source) : JSON.parse(source);
        const candidate = parsed.data || parsed;
        if (!candidate || !Array.isArray(candidate.materials) || !Array.isArray(candidate.products) || !Array.isArray(candidate.sales)) throw new Error('Invalid format');
        setPendingImport(normalize(candidate)); setModal('import');
      }
      catch { notify(lang === 'pt' ? 'Arquivo de backup inválido.' : 'Invalid backup file.'); }
    }; reader.readAsText(file); if (fileRef.current) fileRef.current.value = '';
  };
  const confirmImport = () => {
    if (!pendingImport) return;
    try { localStorage.setItem('tbh_manager_v2_before_import', JSON.stringify(data)); } catch (error) { console.error(error); }
    setData(pendingImport); setLang(pendingImport.settings.language); setPendingImport(null); closeModal(); notify(t.savedBackup);
  };
  const saveSettings = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    const settings: AppSettings = { ...data.settings, storeName: str(f.get('storeName'), DEFAULT_SETTINGS.storeName), tagline: str(f.get('tagline'), DEFAULT_SETTINGS.tagline), language: str(f.get('language'), lang) === 'pt' ? 'pt' : 'en', currency: 'EUR',
      paymentMethods: str(f.get('paymentMethods')).split(',').map((x) => x.trim()).filter(Boolean), materialCategories: str(f.get('materialCategories')).split(',').map((x) => x.trim()).filter(Boolean), productCategories: str(f.get('productCategories')).split(',').map((x) => x.trim()).filter(Boolean) };
    updateData((d) => ({ ...d, settings })); setLang(settings.language); setPaymentMethod(settings.paymentMethods[0] || 'Cash'); notify(t.settingsSaved);
  };
  const exportCsv = () => {
    const rows = [['Date', 'Receipt', 'Customer', 'Items', 'Payments', 'Gross total', 'Refunds', 'Net total'], ...salesInRange.map((s) => [dateLabel(s.date, lang), s.receipt, s.customer, String(s.lines.reduce((a, l) => a + l.qty, 0)), s.payment, s.total.toFixed(2), saleRefunds(s).toFixed(2), netSale(s).toFixed(2)])];
    const csv = rows.map((row) => row.map((cell) => '"' + String(cell).replace(/"/g, '""') + '"').join(',')).join('\r\n'); const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); const a = document.createElement('a'); a.href = url; a.download = 'the-bloom-haven-sales-' + today() + '.csv'; a.click(); URL.revokeObjectURL(url);
  };
  const submitAuth = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); setAuthBusy(true); setAuthMessage('');
    try {
      if (authMode === 'signup') {
        const { data: result, error } = await supabase.auth.signUp({ email: authEmail.trim(), password: authPassword, options: { emailRedirectTo: window.location.href } });
        if (error) throw error;
        setAuthMessage(result.session ? (lang === 'pt' ? 'Conta criada. Seus dados locais serão sincronizados.' : 'Account created. Your local records will sync.') : (lang === 'pt' ? 'Conta criada. Confirme seu e-mail pelo link enviado para entrar.' : 'Account created. Confirm your email using the link we sent, then sign in.'));
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: authEmail.trim(), password: authPassword });
        if (error) throw error;
      }
    } catch (error) {
      setAuthMessage(error instanceof Error ? error.message : (lang === 'pt' ? 'Não foi possível autenticar.' : 'Could not sign in.'));
    } finally { setAuthBusy(false); }
  };
  const signOut = async () => { await supabase.auth.signOut(); };

  const periodOptions: { id: Range; label: string }[] = [{ id: 'today', label: t.today }, { id: 'week', label: t.week }, { id: 'month', label: t.month }, { id: 'year', label: t.year }, { id: 'all', label: t.all }];
  const periodSelect = <select className="period-select" value={range} onChange={(e) => setRange(e.target.value as Range)} aria-label={lang === 'pt' ? 'Período' : 'Date range'}>{periodOptions.map((x) => <option value={x.id} key={x.id}>{x.label}</option>)}</select>;
  const barData = useMemo(() => Array.from({ length: 7 }, (_, index) => {
    const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (6 - index)); const key = d.toISOString().slice(0, 10);
    const total = data.sales.filter((s) => s.date.slice(0, 10) === key).reduce((sum, s) => sum + netSale(s), 0);
    return { key, total, day: new Intl.DateTimeFormat(lang === 'pt' ? 'pt-PT' : 'en-IE', { weekday: 'short' }).format(d).slice(0, 2) };
  }), [data.sales, lang]);
  const maxBar = Math.max(1, ...barData.map((x) => x.total));
  const bestProducts = useMemo(() => {
    const totals = new Map<string, { name: string; qty: number; revenue: number }>();
    salesInRange.forEach((s) => s.lines.forEach((line) => { const existing = totals.get(line.productId) || { name: line.name, qty: 0, revenue: 0 }; existing.qty += Math.max(0, line.qty - num(line.refundedQty)); existing.revenue += Math.max(0, line.price * (line.qty - num(line.refundedQty)) - num(line.discount)); totals.set(line.productId, existing); }));
    return Array.from(totals.values()).sort((a, b) => b.qty - a.qty).slice(0, 4);
  }, [salesInRange]);

  const receiptModal = lastReceipt && <ModalShell title={t.receipt} onClose={() => { closeModal(); setLastReceiptId(''); }}>
    <ReceiptView sale={lastReceipt} settings={data.settings} lang={lang} t={t}/>
    <div className="modal-actions"><button className="button secondary" onClick={() => { closeModal(); setLastReceiptId(''); }}>{t.cancel}</button><button className="button primary" onClick={() => window.print()}><Printer size={16}/>{t.printReceipt}</button></div>
  </ModalShell>;

  if (!authReady || (authUser && !cloudReady && cloudStatus !== 'error')) return <div className="auth-screen"><div className="auth-card"><img src={import.meta.env.BASE_URL + 'brand/logo.jpg'} alt="The Bloom Haven"/><p>{lang === 'pt' ? 'Conectando ao seu espaço seguro…' : 'Connecting to your secure workspace…'}</p></div></div>;
  if (!authUser) return <div className="auth-screen"><div className="auth-card">
    <button className="auth-language" onClick={() => setLang((value) => value === 'pt' ? 'en' : 'pt')}>{lang === 'pt' ? 'English' : 'Português'}</button>
    <img src={import.meta.env.BASE_URL + 'brand/logo.jpg'} alt="The Bloom Haven · Botanical Living"/>
    <span className="eyebrow">{lang === 'pt' ? 'ESPAÇO DE GESTÃO' : 'BUSINESS WORKSPACE'}</span>
    <h1>{lang === 'pt' ? 'Entre para continuar' : 'Sign in to continue'}</h1>
    <p>{lang === 'pt' ? 'Sua conta mantém estoque, vendas e registros sincronizados com segurança.' : 'Your account securely syncs stock, sales and business records.'}</p>
    <form onSubmit={submitAuth}>
      <label className="field"><span>{lang === 'pt' ? 'E-mail' : 'Email'}</span><input type="email" autoComplete="email" required value={authEmail} onChange={(e) => setAuthEmail(e.target.value)}/></label>
      <label className="field"><span>{lang === 'pt' ? 'Senha' : 'Password'}</span><input type="password" autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'} minLength={8} required value={authPassword} onChange={(e) => setAuthPassword(e.target.value)}/></label>
      <button className="button primary auth-submit" disabled={authBusy}>{authBusy ? (lang === 'pt' ? 'Aguarde…' : 'Please wait…') : authMode === 'signup' ? (lang === 'pt' ? 'Criar conta' : 'Create account') : (lang === 'pt' ? 'Entrar e sincronizar' : 'Sign in and sync')}</button>
    </form>
    {authMessage && <p className="auth-message" role="status">{authMessage}</p>}
    <button className="auth-toggle" onClick={() => { setAuthMode((mode) => mode === 'signin' ? 'signup' : 'signin'); setAuthMessage(''); }}>{authMode === 'signin' ? (lang === 'pt' ? 'Primeiro acesso? Criar conta' : 'New here? Create an account') : (lang === 'pt' ? 'Já tem conta? Entrar' : 'Already have an account? Sign in')}</button>
    <small>{lang === 'pt' ? 'Ao entrar pela primeira vez, o aplicativo salva uma cópia local e envia seus dados atuais para a conta.' : 'On first sign-in, the app keeps a local safety copy and uploads your current records to this account.'}</small>
  </div></div>;

  return <div className="app-shell">
    <header className="brand-header">
      <a className="brand-logo" href="#dashboard" onClick={(e) => { e.preventDefault(); navigate('dashboard'); }} aria-label="The Bloom Haven home"><img src={import.meta.env.BASE_URL + 'brand/logo.jpg'} alt="The Bloom Haven · Botanical Living"/></a>
      <div className="brand-header-copy"><span className="eyebrow">BOTANICAL BUSINESS STUDIO</span><h1>{data.settings.storeName || 'THE BLOOM HAVEN'}</h1><p>{t.welcome}</p></div>
      <div className="header-actions"><span className={'cloud-status ' + (cloudStatus === 'error' ? 'error' : '')} title={authUser.email || ''}><i/>{cloudStatus === 'syncing' ? (lang === 'pt' ? 'Sincronizando' : 'Syncing') : cloudStatus === 'error' ? (lang === 'pt' ? 'Falha na nuvem' : 'Cloud error') : (lang === 'pt' ? 'Sincronizado' : 'Synced')}</span><button className="language-switch" onClick={() => { const next = lang === 'en' ? 'pt' : 'en'; setLang(next); updateData((d) => ({ ...d, settings: { ...d.settings, language: next } })); }}><Languages size={16}/>{lang.toUpperCase()}</button><button className="settings-shortcut" onClick={() => navigate('settings')} title={t.settings}><Settings size={15}/><span>{t.settings}</span></button><button className="signout-button" onClick={signOut} title={lang === 'pt' ? 'Sair' : 'Sign out'}><X size={15}/></button></div>
    </header>
    {page !== 'dashboard' && <nav className={'main-nav' + (mobileMenu ? ' nav-open' : '')} aria-label="Main navigation">
      <button className="nav-mobile-toggle" onClick={() => setMobileMenu((v) => !v)}><span>{t[page]}</span><ChevronDown size={16}/></button>
      <div className="nav-links">{menu.map(({ id, label, icon: Icon }) => <button key={id} className={'nav-link' + (page === id ? ' active' : '')} onClick={() => navigate(id)}><Icon size={16}/><span>{label}</span>{id === 'inventory' && lowMaterials.length > 0 && <em>{lowMaterials.length}</em>}</button>)}</div>
      <span className="local-indicator"><i/> {lang === 'pt' ? 'SINCRONIZAÇÃO COM SUPABASE ATIVA' : 'SUPABASE SYNC ACTIVE'}</span>
    </nav>}
    <main className="main-content">
      <div className="page-heading"><div><span className="eyebrow">{data.settings.tagline}</span><h2>{t[page]}</h2></div>{page !== 'settings' && <div className="heading-tools">{(page === 'dashboard' || page === 'finance') && periodSelect}{page === 'sales' && <button className="button secondary" onClick={exportCsv}><Download size={15}/>{t.exportCsv}</button>}</div>}</div>

      {page === 'dashboard' && <>
        <section className="destination-grid" aria-label={lang === 'pt' ? 'Acesso rápido' : 'Quick access'}>
          <button className="destination-card destination-stock" onClick={() => navigate('inventory')}><span className="destination-icon"><Boxes size={25}/></span><span className="eyebrow">{lang === 'pt' ? 'INSUMOS E PRODUTOS' : 'MATERIALS & PRODUCTS'}</span><strong>{lang === 'pt' ? 'Estoque' : 'Stock'}</strong><span>{lang === 'pt' ? 'Consulte materiais, produtos prontos, receitas e produção.' : 'Manage materials, finished products, recipes and production.'}</span><i>{lang === 'pt' ? 'Abrir estoque →' : 'Open stock →'}</i></button>
          <button className="destination-card destination-sales" onClick={() => openSales()}><span className="destination-icon"><ShoppingCart size={25}/></span><span className="eyebrow">{lang === 'pt' ? 'CAIXA E PEDIDOS' : 'CHECKOUT & ORDERS'}</span><strong>{lang === 'pt' ? 'Vendas' : 'Sales'}</strong><span>{lang === 'pt' ? 'Registre pedidos, pagamentos, descontos e consulte comprovantes.' : 'Record orders, payments and discounts, then review receipts.'}</span><i>{lang === 'pt' ? 'Abrir vendas →' : 'Open sales →'}</i></button>
        </section>
        <section className="welcome-card"><div><span className="eyebrow">{t.actualData}</span><h3>{t.welcome}</h3><p>{new Intl.DateTimeFormat(lang === 'pt' ? 'pt-PT' : 'en-IE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date())}</p></div><button className="button primary" onClick={() => openSales()}><ShoppingCart size={16}/>{lang === 'pt' ? 'Abrir vendas' : 'Open sales'}</button></section>
        <div className="kpi-grid">{kpi(t.revenue, money(revenue, lang), periodOptions.find((x) => x.id === range)?.label || '', CircleDollarSign)}{kpi(t.grossProfit, money(revenue - cogs, lang), lang === 'pt' ? 'Vendas menos custo dos produtos' : 'Sales less product costs', TrendingUp)}{kpi(t.result, money(profit, lang), lang === 'pt' ? 'Após despesas registradas' : 'After recorded expenses', Wallet)}{kpi(t.stockValue, money(stockValue, lang), data.materials.length + ' ' + t.materials.toLowerCase(), Boxes)}{kpi(t.lowStock, String(lowMaterials.length), t.lowStock, AlertTriangle, lowMaterials.length ? 'warning' : '')}</div>
        <div className="dashboard-grid"><section className="panel sales-chart-panel"><div className="panel-heading"><div><span className="eyebrow">{t.performance}</span><h3>{t.week}</h3></div><span className="chart-total">{money(barData.reduce((sum, x) => sum + x.total, 0), lang)}</span></div>{barData.some((x) => x.total > 0) ? <div className="sales-chart">{barData.map((x) => <div className="chart-column" key={x.key}><div className="chart-value">{x.total ? money(x.total, lang) : ''}</div><div className="chart-track"><i style={{ height: Math.max(x.total ? 8 : 0, x.total / maxBar * 100) + '%' }}/></div><small>{x.day}</small></div>)}</div> : <EmptyState text={lang === 'pt' ? 'As vendas aparecerão aqui quando forem registradas.' : 'Sales will appear here once they are recorded.'}/>}</section>
          <section className="panel"><div className="panel-heading"><div><span className="eyebrow">{t.lowStock}</span><h3>{lang === 'pt' ? 'Atenção ao estoque' : 'Stock attention'}</h3></div><button className="quiet-link" onClick={() => { navigate('inventory'); setInventoryTab('materials'); }}>{t.inventory} <ChevronRight size={14}/></button></div>{lowMaterials.length ? lowMaterials.slice(0, 5).map((m) => <div className="compact-row" key={m.id}><span className="round-icon"><Leaf size={15}/></span><div className="row-main"><b>{m.name}</b><small>{m.qty} {m.unit} · {t.minimum.toLowerCase()} {m.min}</small></div><span className="status warn">{t.reorder}</span></div>) : <EmptyState text={t.noLow}/>}</section>
        </div>
        <div className="dashboard-grid lower-grid"><section className="panel"><div className="panel-heading"><div><span className="eyebrow">{t.recentSales}</span><h3>{lang === 'pt' ? 'Últimas transações' : 'Latest transactions'}</h3></div><button className="quiet-link" onClick={() => openSales('history')}>{t.salesHistory} <ChevronRight size={14}/></button></div><SalesTable sales={data.sales.slice(0, 5)} lang={lang} onSelect={(sale) => { setSelectedSaleId(sale.id); setModal('sale-detail'); }}/></section>
          <section className="panel"><div className="panel-heading"><div><span className="eyebrow">{t.reports}</span><h3>{lang === 'pt' ? 'Mais vendidos' : 'Best sellers'}</h3></div></div>{bestProducts.length ? bestProducts.map((p, index) => <div className="compact-row" key={p.name}><span className="rank">0{index + 1}</span><div className="row-main"><b>{p.name}</b><small>{p.qty} {lang === 'pt' ? 'unidades' : 'units'}</small></div><strong>{money(p.revenue, lang)}</strong></div>) : <EmptyState text={lang === 'pt' ? 'Nenhuma venda registrada no período.' : 'No sales recorded in this period.'}/>}</section>
        </div>
        <div className="quick-actions"><button onClick={() => openSales()}><ShoppingCart/><span>{lang === 'pt' ? 'Nova venda' : 'New sale'}</span></button><button onClick={() => openForm('material')}><Plus/><span>{t.addMaterial}</span></button><button onClick={() => openForm('product')}><Flower2/><span>{t.addProduct}</span></button><button onClick={() => openForm('production')}><PackageCheck/><span>{t.recordProduction}</span></button></div>
      </>}

      {page === 'inventory' && <>
        <div className="section-toolbar inventory-toolbar"><div className="segmented-tabs">{(['materials', 'products', 'production', 'produced', 'suppliers', 'movements'] as const).map((id) => <button key={id} className={inventoryTab === id ? 'selected' : ''} onClick={() => { setInventoryTab(id); setQuery(''); setCategory(''); setInventoryStatus('all'); }}>{id === 'materials' ? t.materials : id === 'products' ? t.productStock : id === 'production' ? t.production : id === 'produced' ? (lang === 'pt' ? 'Produzidos' : 'Produced') : id === 'suppliers' ? t.suppliers : t.movements}</button>)}</div>
          <div className="toolbar-actions">{['materials', 'products', 'suppliers'].includes(inventoryTab) && <label className="search-box"><Search size={16}/><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t.searchItems}/></label>}{['materials', 'products'].includes(inventoryTab) && <><select className="inventory-filter" value={category} onChange={(e) => setCategory(e.target.value)}><option value="">{t.categoryAll}</option>{(inventoryTab === 'materials' ? data.settings.materialCategories : data.settings.productCategories).map((c) => <option key={c}>{c}</option>)}</select><select className="inventory-filter" value={inventoryStatus} onChange={(e) => setInventoryStatus(e.target.value as typeof inventoryStatus)}><option value="all">{lang === 'pt' ? 'Todas as situações' : 'All statuses'}</option><option value="available">{lang === 'pt' ? 'Em estoque' : 'In stock'}</option>{inventoryTab === 'materials' && <option value="low">{lang === 'pt' ? 'Estoque baixo' : 'Low stock'}</option>}<option value="empty">{lang === 'pt' ? 'Sem estoque' : 'Out of stock'}</option></select></>}{inventoryTab === 'materials' && <button className="button primary" onClick={() => openForm('material')}><Plus size={16}/>{t.addMaterial}</button>}{inventoryTab === 'products' && <button className="button primary" onClick={() => openForm('product')}><Plus size={16}/>{t.addProduct}</button>}{inventoryTab === 'suppliers' && <button className="button primary" onClick={() => openForm('supplier')}><Plus size={16}/>{t.addSupplier}</button>}</div>
        </div>
        {inventoryTab === 'materials' && <section className="panel table-panel"><div className="panel-heading"><div><span className="eyebrow">{t.materials}</span><h3>{filteredMaterials.length} {t.materials.toLowerCase()}</h3></div><span className="soft-tag">{money(stockValue, lang)}</span></div><MaterialTable items={filteredMaterials} lang={lang} t={t} onStock={(m) => openForm('stock', m)} onEdit={(m) => openForm('material', m)} onDelete={deleteMaterial}/>{!filteredMaterials.length && <EmptyState text={t.noItems}/>}</section>}
        {inventoryTab === 'products' && <section className="panel table-panel"><div className="panel-heading"><div><span className="eyebrow">{t.productStock}</span><h3>{filteredProducts.length} {t.terrariums.toLowerCase()}</h3></div></div><ProductTable items={filteredProducts} lang={lang} t={t} imageUrls={productImageUrls} onEdit={(p) => openForm('product', p)} onDelete={deleteProduct}/>{!filteredProducts.length && <EmptyState text={t.noItems}/>}</section>}
        {inventoryTab === 'production' && <>
          <section className="production-intro panel"><div className="intro-icon"><Sprout size={24}/></div><div><span className="eyebrow">{lang === 'pt' ? 'RECEITAS E PRODUÇÃO' : 'RECIPES & PRODUCTION'}</span><h3>{lang === 'pt' ? 'Produza com base no estoque disponível.' : 'Plan production from available stock.'}</h3><p>{lang === 'pt' ? 'Registre um lote para consumir insumos e aumentar os produtos prontos.' : 'Record a batch to consume materials and increase finished stock.'}</p></div></section>
          <section className="panel production-plan"><div className="panel-heading"><div><span className="eyebrow">{lang === 'pt' ? 'PLANEJAR LOTE' : 'PLAN A BATCH'}</span><h3>{lang === 'pt' ? 'Prévia de consumo e saldo' : 'Material use and balance preview'}</h3></div><PackageCheck size={20}/></div><div className="production-plan-controls"><label className="field"><span>{t.product}</span><select value={productionProduct?.id || ''} onChange={(e) => setProductionProductId(e.target.value)}><option value="">{t.chooseProduct}</option>{productionProducts.map((p) => <option value={p.id} key={p.id}>{p.name} · {p.stock} {lang === 'pt' ? 'prontos' : 'ready'}</option>)}</select></label><label className="field"><span>{t.batchQty}</span><input type="number" min="1" step="1" value={productionQty} onChange={(e) => setProductionQty(Math.max(1, Math.floor(num(e.target.value, 1))))}/></label></div>{productionProduct ? <><div className="table-wrap"><table><thead><tr><th>{t.item}</th><th>{lang === 'pt' ? 'Necessário' : 'Needed'}</th><th>{lang === 'pt' ? 'Disponível' : 'Available'}</th><th>{lang === 'pt' ? 'Após lote' : 'After batch'}</th><th>{t.status}</th></tr></thead><tbody>{productionNeeds.map((need, index) => <tr key={productionProduct.recipe[index].id}><td><b>{need.material?.name || (lang === 'pt' ? 'Insumo removido' : 'Missing material')}</b></td><td>{need.required} {need.material?.unit}</td><td>{need.material?.qty || 0} {need.material?.unit}</td><td>{need.remaining} {need.material?.unit}</td><td><span className={'status ' + (need.material && need.remaining >= 0 ? 'good' : 'warn')}>{need.material && need.remaining >= 0 ? t.inStock : t.insufficient}</span></td></tr>)}</tbody></table></div><div className="production-plan-footer"><span>{lang === 'pt' ? 'Custo estimado do lote' : 'Estimated batch cost'} <strong>{money(productionEstimate, lang)}</strong></span><span>{lang === 'pt' ? 'Estoque pronto após produção' : 'Finished stock after production'} <strong>{productionProduct.stock + productionQty}</strong></span><button className="button primary" disabled={!productionReady} onClick={() => openForm('production', { id: productionProduct.id, qty: productionQty })}><Check size={16}/>{lang === 'pt' ? 'Revisar produção' : 'Review batch'}</button></div>{!productionReady && <p className="notice"><AlertTriangle size={16}/>{productionProduct.recipe.length ? t.insufficient : (lang === 'pt' ? 'Adicione insumos à receita deste produto antes de produzir.' : 'Add materials to this product recipe before producing.')}</p>}</> : <EmptyState text={t.noItems}/>}</section>
          <div className="production-grid"><section className="panel"><div className="panel-heading"><div><span className="eyebrow">{t.recipe}</span><h3>{t.terrariums}</h3></div><button className="button secondary" onClick={() => openForm('product')}><Plus size={15}/>{t.addProduct}</button></div>{productionProducts.length ? productionProducts.map((p) => <div className="recipe-card" key={p.id}><div className="recipe-title">{productImageUrls[p.id] ? <img className="product-thumb" src={productImageUrls[p.id]} alt=""/> : <span className="product-art"><Flower2 size={20}/></span>}<div className="row-main"><b>{p.name}</b><small>{p.recipe.length} {lang === 'pt' ? 'componentes' : 'components'} · {p.stock} {lang === 'pt' ? 'prontos' : 'ready'}</small></div><button className="icon-button" onClick={() => openForm('product', p)}>{t.edit}</button></div>{p.recipe.length ? <div className="recipe-ingredients">{p.recipe.map((r) => { const material = data.materials.find((m) => m.id === r.materialId); return <span key={r.id}>{material?.name || (lang === 'pt' ? 'Insumo removido' : 'Missing material')} · {r.qty} {material?.unit || ''}</span>; })}</div> : <p className="muted-copy">{lang === 'pt' ? 'Adicione insumos à receita para calcular o custo e controlar o consumo.' : 'Add materials to the recipe to calculate cost and track consumption.'}</p>}</div>) : <EmptyState text={t.noItems}/>}</section>
            <section className="panel"><div className="panel-heading"><div><span className="eyebrow">{t.batchHistory}</span><h3>{data.batches.length} {lang === 'pt' ? 'lotes registrados' : 'batches recorded'}</h3></div></div>{data.batches.slice(0, 8).map((b) => <div className="compact-row" key={b.id}><span className="round-icon"><PackageCheck size={15}/></span><div className="row-main"><b>{b.product}</b><small>{dateLabel(b.date, lang)} · {b.qty} {lang === 'pt' ? 'unidades' : 'units'}</small></div><strong>{money(b.cost, lang)}</strong></div>)}{!data.batches.length && <EmptyState text={t.noItems}/>}</section></div>
        </>}
        {inventoryTab === 'produced' && <><div className="kpi-grid">{kpi(lang === 'pt' ? 'Unidades produzidas' : 'Units produced', String(data.batches.reduce((n, b) => n + b.qty, 0)), t.batchHistory, PackageCheck)}{kpi(lang === 'pt' ? 'Custo dos lotes' : 'Batch costs', money(data.batches.reduce((n, b) => n + b.cost, 0), lang), t.batchHistory, CircleDollarSign)}{kpi(lang === 'pt' ? 'Produtos prontos' : 'Finished units', String(productionProducts.reduce((n, p) => n + p.stock, 0)), t.productStock, Boxes)}{kpi(lang === 'pt' ? 'Valor potencial' : 'Potential sales', money(productionProducts.reduce((n, p) => n + p.stock * p.price, 0), lang), t.productStock, TrendingUp)}</div><section className="panel table-panel"><div className="panel-heading"><div><span className="eyebrow">{t.productStock}</span><h3>{lang === 'pt' ? 'Produtos prontos para venda' : 'Finished goods ready for sale'}</h3></div><button className="quiet-link" onClick={() => openSales()}>{t.sales} <ChevronRight size={14}/></button></div><ProductTable items={productionProducts} lang={lang} t={t} imageUrls={productImageUrls} onEdit={(p) => openForm('product', p)} onDelete={deleteProduct}/></section><section className="panel"><div className="panel-heading"><div><span className="eyebrow">{t.batchHistory}</span><h3>{data.batches.length}</h3></div></div>{data.batches.map((b) => <div className="compact-row" key={b.id}><span className="round-icon"><PackageCheck size={15}/></span><div className="row-main"><b>{b.product}</b><small>{dateLabel(b.date, lang)} · {b.qty} {lang === 'pt' ? 'unidades' : 'units'}</small></div><strong>{money(b.cost, lang)}</strong></div>)}{!data.batches.length && <EmptyState text={t.noItems}/>}</section></>}
        {inventoryTab === 'suppliers' && <section className="panel"><div className="panel-heading"><div><span className="eyebrow">{t.suppliers}</span><h3>{data.suppliers.length} {t.suppliers.toLowerCase()}</h3></div></div>{data.suppliers.filter((s) => (s.name + ' ' + s.email + ' ' + s.phone).toLowerCase().includes(query.toLowerCase())).map((s) => <div className="list-row" key={s.id}><span className="round-icon"><Leaf size={16}/></span><div className="row-main"><b>{s.name}</b><small>{s.email} {s.phone ? '· ' + s.phone : ''}</small></div><span className="supplier-materials">{data.materials.filter((m) => m.supplier === s.name).length} {t.materials.toLowerCase()}</span><div className="row-actions"><button className="icon-button" onClick={() => openForm('supplier', s)}>{t.edit}</button><button className="icon-button danger-icon" onClick={() => updateData((d) => ({ ...d, suppliers: d.suppliers.filter((x) => x.id !== s.id) }))}><Trash2 size={15}/></button></div></div>)}{!data.suppliers.length && <EmptyState text={t.noItems}/>}</section>}
        {inventoryTab === 'movements' && <section className="panel table-panel"><div className="panel-heading"><div><span className="eyebrow">{t.movements}</span><h3>{data.movements.length} {lang === 'pt' ? 'movimentações' : 'movements'}</h3></div></div><MovementTable movements={data.movements} lang={lang}/>{!data.movements.length && <EmptyState text={t.noItems}/>}</section>}
      </>}

      {page === 'sales' && <>
        <div className="section-toolbar sales-toolbar"><div className="segmented-tabs"><button className={salesTab === 'checkout' ? 'selected' : ''} onClick={() => setSalesTab('checkout')}><ShoppingCart size={15}/>{lang === 'pt' ? 'Nova venda' : 'New sale'}</button><button className={salesTab === 'history' ? 'selected' : ''} onClick={() => setSalesTab('history')}><ClipboardList size={15}/>{t.salesHistory}<span className="tab-count">{data.sales.length}</span></button></div>{salesTab === 'history' && <label className="search-box"><Search size={16}/><input value={salesQuery} onChange={(e) => setSalesQuery(e.target.value)} placeholder={t.searchSales}/></label>}</div>
        {salesTab === 'checkout' && <div className="pos-layout"><section className="pos-catalog panel"><div className="panel-heading"><div><span className="eyebrow">{t.chooseProduct}</span><h3>{data.products.length} {t.terrariums.toLowerCase()}</h3></div><label className="search-box"><Search size={16}/><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t.quickProduct}/></label></div><div className="category-pills"><button className={!category ? 'active' : ''} onClick={() => setCategory('')}>{t.categoryAll}</button>{data.settings.productCategories.map((c) => <button className={category === c ? 'active' : ''} key={c} onClick={() => setCategory(category === c ? '' : c)}>{c}</button>)}</div><div className="pos-product-grid">{productsForSale.map((p) => <button className="pos-product" key={p.id} disabled={p.stock < 1} onClick={() => addToCart(p)}>{productImageUrls[p.id] ? <img className="pos-product-image" src={productImageUrls[p.id]} alt=""/> : <span className="product-art"><Flower2 size={21}/></span>}<span className="pos-product-name">{p.name}</span><span className="pos-product-meta">{p.stock} {lang === 'pt' ? 'disponível' : 'available'}</span><strong>{money(p.price, lang)}</strong><Plus className="pos-add" size={17}/></button>)}</div>{!productsForSale.length && <EmptyState text={t.noItems}/>}</section>
          <section className="cart-panel panel"><div className="panel-heading"><div><span className="eyebrow">{t.cart}</span><h3>{cartDetails.reduce((sum, x) => sum + x.line.qty, 0)} {lang === 'pt' ? 'itens' : 'items'}</h3></div><button className="quiet-link" onClick={() => setCart([])} disabled={!cart.length}>{t.remove} <X size={14}/></button></div>
            <div className="cart-lines">{cartDetails.length ? cartDetails.map(({ line, product }) => <div className="cart-item" key={product.id}><div className="cart-item-top"><div><b>{product.name}</b><small>{money(product.price, lang)} · {product.stock} {lang === 'pt' ? 'em estoque' : 'in stock'}</small></div><button className="icon-button danger-icon" onClick={() => setCart((items) => items.filter((x) => x.productId !== product.id))} aria-label={t.remove}><X size={15}/></button></div><div className="cart-item-bottom"><div className="quantity-stepper"><button onClick={() => updateCartLine(product.id, { qty: Math.max(1, line.qty - 1) })} aria-label="Decrease quantity"><Minus size={13}/></button><span>{line.qty}</span><button onClick={() => updateCartLine(product.id, { qty: Math.min(product.stock, line.qty + 1) })} aria-label="Increase quantity"><Plus size={13}/></button></div><div className="item-discount"><select value={line.discountType} onChange={(e) => updateCartLine(product.id, { discountType: e.target.value as CartLine['discountType'] })} aria-label={t.lineDiscount}><option value="percent">%</option><option value="amount">€</option></select><input aria-label={t.lineDiscount} type="number" min="0" step="0.01" value={line.discount} onChange={(e) => updateCartLine(product.id, { discount: num(e.target.value) })}/></div><strong>{money(lineBase(line, product) - lineDiscount(line, product), lang)}</strong></div></div>) : <EmptyState text={t.emptyCart}/>}</div>
            <div className="checkout-fields"><label className="field"><span>{t.customer}</span><div className="inline-select"><select value={customerId} onChange={(e) => setCustomerId(e.target.value)}><option value="">{t.walkIn}</option>{data.customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select><button className="small-icon" type="button" onClick={() => openForm('customer')} title={t.addCustomer}><Plus size={15}/></button></div></label>
              <label className="field"><span>{t.note}</span><input value={orderNote} onChange={(e) => setOrderNote(e.target.value)} placeholder={lang === 'pt' ? 'Detalhes úteis para este pedido' : 'Details for this order'}/></label>
              <div className="order-discount"><span>{t.orderDiscount}</span><div><select value={orderDiscountType} onChange={(e) => setOrderDiscountType(e.target.value as 'percent' | 'amount')}><option value="amount">€</option><option value="percent">%</option></select><input type="number" min="0" step="0.01" value={orderDiscount} onChange={(e) => setOrderDiscount(num(e.target.value))}/></div></div>
              <div className="totals"><div><span>{lang === 'pt' ? 'Subtotal' : 'Subtotal'}</span><span>{money(subtotal, lang)}</span></div>{orderDiscountValue > 0 && <div className="discount-row"><span>{t.orderDiscount}</span><span>−{money(orderDiscountValue, lang)}</span></div>}<div className="grand-total"><span>{t.total}</span><strong>{money(saleTotal, lang)}</strong></div><small>{t.taxNote}</small></div>
              {splitPayments ? <div className="payment-splits"><div className="split-heading"><b>{t.split}</b><button className="quiet-link" onClick={() => setSplitPayments(null)}>{t.cancel}</button></div>{splitPayments.map((p, index) => <div className="split-row" key={index}><select value={p.method} onChange={(e) => setSplitPayments((rows) => rows?.map((x, i) => i === index ? { ...x, method: e.target.value } : x) || null)}>{data.settings.paymentMethods.map((method) => <option key={method}>{method}</option>)}</select><input type="number" min="0" step="0.01" value={p.amount} onChange={(e) => setSplitPayments((rows) => rows?.map((x, i) => i === index ? { ...x, amount: num(e.target.value) } : x) || null)}/><button className="small-icon" onClick={() => setSplitPayments((rows) => { const next = (rows || []).filter((_, i) => i !== index); return next.length ? next : null; })}><X size={14}/></button></div>)}{splitPayments.some((p) => isCashPayment(p.method)) && <label className="field"><span>{t.amountPaid} · {lang === 'pt' ? 'dinheiro' : 'cash'}</span><input type="number" min={splitPayments.filter((p) => isCashPayment(p.method)).reduce((sum, p) => sum + p.amount, 0)} step="0.01" value={cashReceived} onChange={(e) => setCashReceived(e.target.value)} placeholder={money(splitPayments.filter((p) => isCashPayment(p.method)).reduce((sum, p) => sum + p.amount, 0), lang)}/><small className="change-note">{t.change}: {money(Math.max(0, num(cashReceived) - splitPayments.filter((p) => isCashPayment(p.method)).reduce((sum, p) => sum + p.amount, 0)), lang)}</small></label>}<button className="text-action" onClick={addSplitRow}><Plus size={14}/>{t.addPayment}</button><small>{lang === 'pt' ? 'Pago: ' : 'Paid: '}{money(splitPayments.reduce((sum, x) => sum + x.amount, 0), lang)} / {money(saleTotal, lang)}</small></div> : <div className="payment-choice"><label className="field"><span>{t.payment}</span><select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>{data.settings.paymentMethods.map((method) => <option key={method}>{method}</option>)}</select></label>{isCashPayment(paymentMethod) && <label className="field"><span>{t.amountPaid}</span><input type="number" min={saleTotal} step="0.01" value={cashReceived} onChange={(e) => setCashReceived(e.target.value)} placeholder={money(saleTotal, lang)}/>{cashReceived && num(cashReceived) >= saleTotal && <small className="change-note">{t.change}: {money(num(cashReceived) - saleTotal, lang)}</small>}</label>}<button className="text-action" onClick={startSplit} disabled={saleTotal <= 0}><Plus size={14}/>{t.split}</button></div>}
              <button className="button primary full-width checkout-button" disabled={!cartDetails.length} onClick={finalizeSale}><Check size={17}/>{t.completeSale}<strong>{money(saleTotal, lang)}</strong></button>
            </div>
          </section>
        </div>}
        {salesTab === 'history' && <section className="panel table-panel"><div className="panel-heading"><div><span className="eyebrow">{t.salesHistory}</span><h3>{data.sales.length} {lang === 'pt' ? 'transações' : 'transactions'}</h3></div></div><SalesTable sales={data.sales.filter((s) => (s.receipt + ' ' + s.customer + ' ' + s.lines.map((l) => l.name).join(' ')).toLowerCase().includes(salesQuery.toLowerCase()))} lang={lang} onSelect={(sale) => { setSelectedSaleId(sale.id); setModal('sale-detail'); }}/></section>}
      </>}

      {page === 'production' && <>
        <section className="production-intro panel"><div className="intro-icon"><Sprout size={24}/></div><div><span className="eyebrow">{lang === 'pt' ? 'RECEITAS E LOTES' : 'RECIPES & BATCHES'}</span><h3>{lang === 'pt' ? 'Planeje com precisão, produza com tranquilidade.' : 'Plan precisely. Produce calmly.'}</h3><p>{lang === 'pt' ? 'A produção consome insumos e aumenta o estoque de produtos prontos.' : 'Production consumes materials and increases finished stock.'}</p></div><button className="button primary" onClick={() => openForm('production')} disabled={!productionProducts.length}><Plus size={16}/>{t.recordProduction}</button></section>
        <div className="production-grid"><section className="panel"><div className="panel-heading"><div><span className="eyebrow">{t.recipe}</span><h3>{t.terrariums}</h3></div><button className="button secondary" onClick={() => openForm('product')}><Plus size={15}/>{t.addProduct}</button></div>{productionProducts.length ? productionProducts.map((p) => <div className="recipe-card" key={p.id}><div className="recipe-title">{productImageUrls[p.id] ? <img className="product-thumb" src={productImageUrls[p.id]} alt=""/> : <span className="product-art"><Flower2 size={20}/></span>}<div className="row-main"><b>{p.name}</b><small>{p.recipe.length} {lang === 'pt' ? 'componentes' : 'components'} · {p.stock} {lang === 'pt' ? 'prontos' : 'ready'}</small></div><button className="icon-button" onClick={() => openForm('product', p)}>{t.edit}</button></div>{p.recipe.length ? <div className="recipe-ingredients">{p.recipe.map((r) => { const material = data.materials.find((m) => m.id === r.materialId); return <span key={r.id}>{material?.name || (lang === 'pt' ? 'Insumo removido' : 'Missing material')} · {r.qty} {material?.unit || ''}</span>; })}</div> : <p className="muted-copy">{lang === 'pt' ? 'Adicione insumos à receita para calcular o custo e controlar o consumo.' : 'Add materials to the recipe to calculate cost and track consumption.'}</p>}</div>) : <EmptyState text={t.noItems}/>}</section>
          <section className="panel"><div className="panel-heading"><div><span className="eyebrow">{t.batchHistory}</span><h3>{data.batches.length} {lang === 'pt' ? 'lotes registrados' : 'batches recorded'}</h3></div></div>{data.batches.slice(0, 8).map((b) => <div className="compact-row" key={b.id}><span className="round-icon"><PackageCheck size={15}/></span><div className="row-main"><b>{b.product}</b><small>{dateLabel(b.date, lang)} · {b.qty} {lang === 'pt' ? 'unidades' : 'units'}</small></div><strong>{money(b.cost, lang)}</strong></div>)}{!data.batches.length && <EmptyState text={t.noItems}/>}</section></div>
      </>}

      {page === 'customers' && <>
        <div className="section-toolbar"><p className="muted-copy">{lang === 'pt' ? 'Histórico de compras e contato de cada cliente.' : 'Purchase history and contact details for every customer.'}</p><div className="toolbar-actions"><label className="search-box"><Search size={16}/><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t.search}/></label><button className="button primary" onClick={() => openForm('customer')}><Plus size={16}/>{t.addCustomer}</button></div></div>
        <section className="panel customer-list">{data.customers.filter((c) => (c.name + ' ' + c.email + ' ' + c.phone).toLowerCase().includes(query.toLowerCase())).map((c) => { const purchases = data.sales.filter((s) => s.customerId === c.id || s.customer === c.name); const spent = purchases.reduce((sum, s) => sum + netSale(s), 0); const last = purchases.sort((a, b) => b.date.localeCompare(a.date))[0]; return <article className="customer-card" key={c.id}><span className="customer-avatar">{c.name.slice(0, 1).toUpperCase()}</span><div className="customer-main"><b>{c.name}</b><small>{c.email || '—'}{c.phone ? ' · ' + c.phone : ''}</small>{c.notes && <p>{c.notes}</p>}</div><div className="customer-stat"><small>{t.purchases}</small><b>{purchases.length}</b></div><div className="customer-stat"><small>{lang === 'pt' ? 'Total comprado' : 'Total spent'}</small><b>{money(spent, lang)}</b></div><div className="customer-stat last-stat"><small>{t.lastPurchase}</small><b>{last ? dateLabel(last.date, lang) : '—'}</b></div><button className="icon-button" onClick={() => openForm('customer', c)}>{t.edit}</button></article>; })}{!data.customers.length && <EmptyState text={t.noItems}/>}</section>
      </>}

      {page === 'finance' && <>
        <div className="kpi-grid finance-kpis">{kpi(t.netSales, money(revenue, lang), periodOptions.find((x) => x.id === range)?.label || '', CircleDollarSign)}{kpi(t.productCosts, money(cogs, lang), lang === 'pt' ? 'Custo registrado na produção ou venda' : 'Cost saved at production or sale', Boxes)}{kpi(t.expenses, money(expenses, lang), lang === 'pt' ? 'Despesas registradas' : 'Recorded expenses', Wallet)}{kpi(t.result, money(profit, lang), lang === 'pt' ? 'Vendas líquidas menos custos e despesas' : 'Net sales less product costs and expenses', TrendingUp)}</div>
        <section className="panel cash-flow-panel"><div className="panel-heading"><div><span className="eyebrow">{t.cashFlow}</span><h3>{t.cashFlowHint}</h3></div><Wallet size={19}/></div><div className="cash-flow-grid"><div><small>{t.amountPaid}</small><strong>{money(cashTotals.received, lang)}</strong></div><div><small>{t.cashChange}</small><strong>{money(cashTotals.change, lang)}</strong></div><div className="cash-net"><small>{t.netCashIn}</small><strong>{money(cashTotals.net, lang)}</strong></div></div></section>
        <div className="section-toolbar"><p className="muted-copy">{t.taxNote}</p><div className="toolbar-actions"><button className="button secondary" onClick={exportCsv}><Download size={15}/>{t.exportCsv}</button><button className="button primary" onClick={() => openForm('expense')}><Plus size={16}/>{t.addExpense}</button></div></div>
        <section className="panel table-panel"><div className="panel-heading"><div><span className="eyebrow">{t.expensesTitle}</span><h3>{data.expenses.filter((x) => inRange(x.date, range)).length} {t.expenses.toLowerCase()}</h3></div><strong>{money(expenses, lang)}</strong></div><ExpenseTable expenses={data.expenses.filter((x) => inRange(x.date, range))} lang={lang} onEdit={(x) => openForm('expense', x)} onDelete={(x) => { if (window.confirm((lang === 'pt' ? 'Excluir despesa ' : 'Delete expense ') + x.description + '?')) updateData((d) => ({ ...d, expenses: d.expenses.filter((e) => e.id !== x.id) })); }}/>{!data.expenses.length && <EmptyState text={t.noItems}/>}</section>
      </>}

      {page === 'settings' && <>
        <section className="settings-layout"><div className="panel settings-brand-panel"><span className="eyebrow">THE BLOOM HAVEN</span><img src={import.meta.env.BASE_URL + 'brand/logo.jpg'} alt="The Bloom Haven Botanical Living logo"/><p>{lang === 'pt' ? 'Marca oficial usada no cabeçalho e nos comprovantes.' : 'Official mark used in the header and receipts.'}</p></div>
          <form className="panel settings-form" onSubmit={saveSettings}><div className="panel-heading"><div><span className="eyebrow">{t.settingsTitle}</span><h3>{lang === 'pt' ? 'Preferências da loja' : 'Store preferences'}</h3></div></div><div className="form-grid"><Field label={t.storeName} name="storeName" defaultValue={data.settings.storeName}/><Field label={t.tagline} name="tagline" defaultValue={data.settings.tagline}/><label className="field"><span>{t.language}</span><select name="language" defaultValue={lang}><option value="en">English</option><option value="pt">Português</option></select></label><Field label={lang === 'pt' ? 'Moeda' : 'Currency'} name="currency" value="EUR"/><label className="field full-field"><span>{t.paymentMethods}</span><input name="paymentMethods" defaultValue={data.settings.paymentMethods.join(', ')} placeholder="Cash, Card, Bank transfer"/></label><label className="field full-field"><span>{t.materialCategories}</span><input name="materialCategories" defaultValue={data.settings.materialCategories.join(', ')}/></label><label className="field full-field"><span>{t.productCategories}</span><input name="productCategories" defaultValue={data.settings.productCategories.join(', ')}/></label></div><div className="notice"><AlertTriangle size={16}/><p>{t.taxNote}</p></div><div className="form-actions"><button className="button primary"><Check size={16}/>{t.save}</button></div></form></section>
        <section className="panel backup-panel"><div className="panel-heading"><div><span className="eyebrow">{lang === 'pt' ? 'SEGURANÇA DOS DADOS' : 'DATA SAFETY'}</span><h3>{lang === 'pt' ? 'Backup e restauração' : 'Backup and restore'}</h3></div></div><p>{t.backup}</p><p className="muted-copy">{lang === 'pt' ? 'Você também pode selecionar o HTML antigo do Terrarium Manager para importar os dados iniciais dele. Registros guardados somente no armazenamento local desse arquivo não podem ser lidos pelo site; exporte-os no HTML antigo antes de importar.' : 'You can also select the old Terrarium Manager HTML to import its starter records. Records saved only in that file’s browser storage cannot be read by this site; export them from the old HTML first.'}</p><div className="backup-actions"><button className="button secondary" onClick={exportBackup}><Download size={16}/>{t.export}</button><button className="button outline" onClick={() => fileRef.current?.click()}><FileUp size={16}/>{t.import}</button><input ref={fileRef} hidden type="file" accept="application/json,.json,text/html,.html" onChange={(e: ChangeEvent<HTMLInputElement>) => readImport(e.target.files?.[0])}/></div></section>
      </>}
    </main>
    <footer className="page-footer"><span>THE BLOOM HAVEN · BOTANICAL LIVING</span><span>{lang === 'pt' ? 'GESTÃO LOCAL · SEUS DADOS FICAM NO NAVEGADOR' : 'LOCAL MANAGER · YOUR DATA STAYS IN THIS BROWSER'}</span></footer>
    {toast && <div className="toast" role="status"><Check size={15}/>{toast}</div>}

    {modal === 'material' && <ModalShell title={editing ? t.edit + ' ' + t.materials.toLowerCase() : t.addMaterial} onClose={closeModal}><form className="form-grid" onSubmit={addMaterial}><Field label={t.name} name="name" required defaultValue={editing?.name}/><Field label={t.sku} name="sku" defaultValue={editing?.sku}/><label className="field"><span>{t.category}</span><select name="category" defaultValue={editing?.category || data.settings.materialCategories[0]}>{data.settings.materialCategories.map((c) => <option key={c}>{c}</option>)}</select></label><Field label={t.unit} name="unit" defaultValue={editing?.unit || 'unit'}/><Field label={t.quantity} name="qty" type="number" min="0" step="0.01" defaultValue={editing?.qty || 0}/><Field label={t.minimum} name="min" type="number" min="0" step="0.01" defaultValue={editing?.min || 0}/><Field label={t.cost} name="cost" type="number" min="0" step="0.01" defaultValue={editing?.cost || 0}/><label className="field"><span>{t.supplier}</span><select name="supplier" defaultValue={editing?.supplier || ''}><option value="">—</option>{data.suppliers.map((s) => <option key={s.id}>{s.name}</option>)}</select></label><ModalActions t={t}/></form></ModalShell>}
    {modal === 'product' && <ModalShell title={editing ? t.edit + ' ' + t.product.toLowerCase() : t.addProduct} onClose={closeModal} wide><form className="form-grid" onSubmit={addProduct}><Field label={t.name} name="name" required defaultValue={editing?.name}/><Field label={t.sku} name="sku" defaultValue={editing?.sku}/><label className="field"><span>{t.category}</span><input name="category" list="product-category-options" defaultValue={editing?.category || 'Other'} placeholder={lang === 'pt' ? 'Ex.: Planta, Terra, Vidro' : 'e.g. Plant, Soil, Glass'}/><datalist id="product-category-options">{data.settings.productCategories.map((c) => <option key={c} value={c}/>)}</datalist></label><label className="field"><span>{t.price}</span><input name="price" type="number" min="0" step="0.01" value={productPricingDraft.price} onChange={(e) => setProductPricingDraft((draft) => ({ ...draft, price: e.target.value }))}/></label><Field label={t.productStock} name="stock" type="number" min="0" step="1" defaultValue={editing?.stock || 0}/><label className="field"><span>{t.margin}</span><input name="margin" type="number" min="1" max="95" step="1" value={productPricingDraft.margin} onChange={(e) => setProductPricingDraft((draft) => ({ ...draft, margin: e.target.value }))}/></label><label className="field"><span>{t.labour}</span><input name="labour" type="number" min="0" step="0.01" value={productPricingDraft.labour} onChange={(e) => setProductPricingDraft((draft) => ({ ...draft, labour: e.target.value }))}/></label>{!productHasRecipe && <label className="field"><span>{t.purchaseCost}</span><input name="unitCost" type="number" min="0" step="0.01" value={productPricingDraft.unitCost} onChange={(e) => setProductPricingDraft((draft) => ({ ...draft, unitCost: e.target.value }))}/></label>}<div className="pricing-summary full-field"><div className="pricing-summary-heading"><div><span className="eyebrow">{lang === 'pt' ? 'CUSTOS E PREÇO' : 'COST & PRICING'}</span><p>{t.pricingGuide}</p></div><button className="button secondary small-button" type="button" onClick={() => setProductPricingDraft((draft) => ({ ...draft, price: suggestedProductPrice.toFixed(2) }))}>{t.useSuggestedPrice}</button></div><div className="pricing-metrics"><div><small>{productHasRecipe ? t.materialCost : t.purchaseCost}</small><strong>{money(productHasRecipe ? productRecipeMaterialCost : num(productPricingDraft.unitCost), lang)}</strong></div><div><small>{t.labour}</small><strong>{money(num(productPricingDraft.labour), lang)}</strong></div><div className="metric-total"><small>{t.totalUnitCost}</small><strong>{money(productUnitCostPreview, lang)}</strong></div><div><small>{t.suggestedPrice}</small><strong>{money(suggestedProductPrice, lang)}</strong></div><div><small>{t.profitPerUnit}</small><strong className={currentProductProfit < 0 ? 'negative' : ''}>{money(currentProductProfit, lang)}</strong></div><div><small>{t.currentMargin}</small><strong>{currentProductMargin.toFixed(1)}%</strong></div>{editing && productHasRecipe && Number.isFinite(editing.unitCost) && <div><small>{t.lastRecordedCost}</small><strong>{money(editing.unitCost, lang)}</strong></div>}</div></div><div className="image-editor full-field"><span className="field-label">{lang === 'pt' ? 'Foto do produto' : 'Product photo'}</span><div className="image-editor-content">{productImagePreview ? <img src={productImagePreview} alt={lang === 'pt' ? 'Prévia do produto' : 'Product preview'}/> : <span className="image-placeholder"><Flower2 size={24}/></span>}<div><p>{t.imageTypes}</p><button className="button secondary small-button" type="button" onClick={() => productImageRef.current?.click()}>{productImagePreview ? t.replaceImage : t.addImage}</button>{productImagePreview && <button className="text-action" type="button" onClick={() => { if (productImagePreview.startsWith('blob:')) URL.revokeObjectURL(productImagePreview); setProductImageFile(null); setProductImagePreview(''); setRemoveProductImage(true); }}>{t.removeImage}</button>}</div></div><input ref={productImageRef} hidden type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={(e) => { selectProductImage(e.target.files?.[0]); e.currentTarget.value = ''; }}/></div><div className="recipe-editor full-field"><div className="recipe-editor-heading"><div><span className="eyebrow">{t.recipe}</span><b>{lang === 'pt' ? 'Insumos por unidade' : 'Materials per unit'}</b></div><button className="button secondary small-button" type="button" onClick={() => setDraftRecipe((rows) => [...rows, { id: uid(), materialId: data.materials[0]?.id || '', qty: 1 }])}><Plus size={14}/>{lang === 'pt' ? 'Adicionar insumo' : 'Add material'}</button></div>{draftRecipe.length ? draftRecipe.map((line, index) => { const material = data.materials.find((m) => m.id === line.materialId); return <div className="recipe-line-wrap" key={line.id}><div className="recipe-editor-row"><select value={line.materialId} onChange={(e) => setDraftRecipe((rows) => rows.map((r, i) => i === index ? { ...r, materialId: e.target.value } : r))}><option value="">{t.selectMaterial}</option>{data.materials.map((m) => <option value={m.id} key={m.id}>{m.name} · {m.unit} · {money(m.cost, lang)}/{m.unit}</option>)}</select><input type="number" min="0.01" step="0.01" aria-label={t.qtyUsed} value={line.qty} onChange={(e) => setDraftRecipe((rows) => rows.map((r, i) => i === index ? { ...r, qty: num(e.target.value) } : r))}/><button type="button" className="small-icon danger-icon" onClick={() => setDraftRecipe((rows) => rows.filter((_, i) => i !== index))}><Trash2 size={15}/></button></div><small className="recipe-line-cost">{material?.name || (lang === 'pt' ? 'Selecione um insumo' : 'Select a material')} · {line.qty} {material?.unit || ''} × {money(material?.cost || 0, lang)} = <b>{money((material?.cost || 0) * line.qty, lang)}</b></small></div>; }) : <p className="muted-copy">{lang === 'pt' ? 'Nenhum insumo na receita. Você pode adicionar depois.' : 'No recipe materials yet. You can add them later.'}</p>}</div><div className="modal-actions full-field"><button type="button" className="button secondary" disabled={productImageBusy} onClick={closeModal}>{t.cancel}</button><button className="button primary" type="submit" disabled={productImageBusy}><Check size={15}/>{productImageBusy ? (lang === 'pt' ? 'Enviando…' : 'Uploading…') : t.save}</button></div></form></ModalShell>}
    {modal === 'supplier' && <ModalShell title={editing ? t.edit + ' ' + t.suppliers.toLowerCase() : t.addSupplier} onClose={closeModal}><form className="form-grid" onSubmit={addSupplier}><Field label={t.name} name="name" required defaultValue={editing?.name}/><Field label={t.email} name="email" type="email" defaultValue={editing?.email}/><Field label={t.phone} name="phone" defaultValue={editing?.phone}/><label className="field full-field"><span>{t.notes}</span><textarea name="notes" rows={3} defaultValue={editing?.notes}/></label><ModalActions t={t}/></form></ModalShell>}
    {modal === 'customer' && <ModalShell title={editing ? t.edit + ' ' + t.customers.toLowerCase() : t.addCustomer} onClose={closeModal}><form className="form-grid" onSubmit={addCustomer}><Field label={t.name} name="name" required defaultValue={editing?.name}/><Field label={t.email} name="email" type="email" defaultValue={editing?.email}/><Field label={t.phone} name="phone" defaultValue={editing?.phone}/><label className="field full-field"><span>{t.notes}</span><textarea name="notes" rows={3} defaultValue={editing?.notes}/></label><ModalActions t={t}/></form></ModalShell>}
    {modal === 'expense' && <ModalShell title={editing ? t.edit + ' ' + t.expenses.toLowerCase() : t.addExpense} onClose={closeModal}><form className="form-grid" onSubmit={addExpense}><Field label={t.date} name="date" type="date" defaultValue={editing?.date || today()}/><Field label={t.category} name="category" defaultValue={editing?.category || 'General'}/><label className="field full-field"><span>{t.description}</span><input name="description" required defaultValue={editing?.description}/></label><Field label={t.amount} name="amount" type="number" min="0" step="0.01" required defaultValue={editing?.amount || 0}/><ModalActions t={t}/></form></ModalShell>}
    {modal === 'production' && <ModalShell title={t.recordProduction} onClose={closeModal}><form className="form-grid" onSubmit={produceBatch}><label className="field full-field"><span>{t.product}</span><select name="productId" required defaultValue={editing?.id || data.products[0]?.id}>{data.products.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.stock} {lang === 'pt' ? 'prontos' : 'ready'}</option>)}</select></label><Field label={t.batchQty} name="qty" type="number" min="1" step="1" required defaultValue={editing?.qty || 1}/><div className="form-note full-field">{lang === 'pt' ? 'O sistema verifica os insumos, registra o custo do lote e atualiza o estoque.' : 'The app checks materials, records batch cost and updates stock.'}</div><ModalActions t={t} submitLabel={t.produce}/></form></ModalShell>}
    {modal === 'stock' && editing && <ModalShell title={t.adjust} onClose={closeModal}><form className="form-grid" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); recordMovement(editing.id, safeNumber(f, 'qty'), str(f.get('type')) as 'in' | 'out', str(f.get('reason'))); }}><div className="movement-target full-field"><span className="round-icon"><Leaf size={16}/></span><div><b>{editing.name}</b><small>{editing.qty} {editing.unit} {lang === 'pt' ? 'em estoque' : 'in stock'}</small></div></div><label className="field"><span>{t.direction}</span><select name="type"><option value="in">{t.entry}</option><option value="out">{t.exit}</option></select></label><Field label={t.quantity} name="qty" type="number" min="0.01" step="0.01" required defaultValue="1"/><label className="field full-field"><span>{t.reason}</span><input name="reason" required placeholder={t.stockReason}/></label><ModalActions t={t}/></form></ModalShell>}
    {modal === 'sale-detail' && selectedSale && <ModalShell title={t.receipt + ' · ' + selectedSale.receipt} onClose={closeModal} wide><ReceiptView sale={selectedSale} settings={data.settings} lang={lang} t={t}/><div className="refund-list">{selectedSale.lines.map((line) => <div className="refund-line" key={line.id}><span>{line.name} · {line.qty - num(line.refundedQty)}/{line.qty}</span>{num(line.refundedQty) < line.qty && <button className="button outline small-button" onClick={() => refundOne(selectedSale, line)}>{t.refundUnit}</button>}</div>)}</div><div className="modal-actions"><button className="button secondary" onClick={() => window.print()}><Printer size={15}/>{t.printReceipt}</button><button className="button primary" onClick={closeModal}>{t.cancel}</button></div></ModalShell>}
    {modal === 'receipt' && receiptModal}
    {modal === 'import' && <ModalShell title={t.restore} onClose={() => { closeModal(); setPendingImport(null); }}><div className="confirm-copy"><AlertTriangle size={22}/><h3>{t.confirmImport}</h3><p>{t.importWarning}</p></div><div className="modal-actions"><button className="button secondary" onClick={() => { closeModal(); setPendingImport(null); }}>{t.cancel}</button><button className="button primary" onClick={confirmImport}>{t.restore}</button></div></ModalShell>}
  </div>;
}

function ModalActions({ t, submitLabel }: { t: Copy; submitLabel?: string }) { return <div className="modal-actions full-field"><button type="button" className="button secondary" onClick={() => window.dispatchEvent(new CustomEvent('close-manager-modal'))}>{t.cancel}</button><button className="button primary" type="submit"><Check size={15}/>{submitLabel || t.save}</button></div>; }

function EmptyState({ text }: { text: string }) { return <div className="empty-state"><span className="empty-flower"><Flower2 size={22}/></span><p>{text}</p></div>; }

function SortHeader({ label, active, direction, onClick }: { label: string; active: boolean; direction: 'asc' | 'desc'; onClick: () => void }) {
  return <th aria-sort={active ? direction === 'asc' ? 'ascending' : 'descending' : 'none'}><button type="button" className="sort-head" onClick={onClick}><span>{label}</span><span className="sort-indicator" aria-hidden="true">{active ? direction === 'asc' ? '↑' : '↓' : '↕'}</span></button></th>;
}

function MaterialTable({ items, lang, t, onStock, onEdit, onDelete }: { items: Material[]; lang: Lang; t: Copy; onStock: (m: Material) => void; onEdit: (m: Material) => void; onDelete: (m: Material) => void }) {
  const [sort, setSort] = useState<{ key: keyof Material | 'status'; direction: 'asc' | 'desc' }>({ key: 'name', direction: 'asc' });
  const sortedItems = useMemo(() => [...items].sort((a, b) => {
    const statusRank = (item: Material) => item.qty <= 0 ? 0 : item.qty <= item.min ? 1 : 2;
    const left = sort.key === 'status' ? statusRank(a) : a[sort.key]; const right = sort.key === 'status' ? statusRank(b) : b[sort.key];
    const result = typeof left === 'number' && typeof right === 'number' ? left - right : String(left ?? '').localeCompare(String(right ?? ''), lang === 'pt' ? 'pt' : 'en', { numeric: true, sensitivity: 'base' });
    return sort.direction === 'asc' ? result : -result;
  }), [items, sort, lang]);
  const orderBy = (key: keyof Material | 'status') => setSort((current) => ({ key, direction: current.key === key && current.direction === 'asc' ? 'desc' : 'asc' }));
  return <div className="table-wrap"><table><thead><tr><SortHeader label={t.item} active={sort.key === 'name'} direction={sort.direction} onClick={() => orderBy('name')}/><SortHeader label={t.category} active={sort.key === 'category'} direction={sort.direction} onClick={() => orderBy('category')}/><SortHeader label={t.supplier} active={sort.key === 'supplier'} direction={sort.direction} onClick={() => orderBy('supplier')}/><SortHeader label={t.stock} active={sort.key === 'qty'} direction={sort.direction} onClick={() => orderBy('qty')}/><SortHeader label={t.unitCost} active={sort.key === 'cost'} direction={sort.direction} onClick={() => orderBy('cost')}/><SortHeader label={t.status} active={sort.key === 'status'} direction={sort.direction} onClick={() => orderBy('status')}/><th>{t.actions}</th></tr></thead><tbody>{sortedItems.map((m) => <tr key={m.id}><td><b>{m.name}</b><small>{m.sku || '—'}</small></td><td>{m.category}</td><td>{m.supplier || '—'}</td><td>{m.qty} {m.unit}<small>{lang === 'pt' ? 'mín. ' : 'min. '}{m.min} {m.unit}</small></td><td>{money(m.cost, lang)}</td><td><span className={'status ' + (m.qty <= m.min ? 'warn' : 'good')}>{m.qty <= m.min ? t.reorder : t.inStock}</span></td><td><div className="row-actions"><button className="icon-button" title={t.adjust} onClick={() => onStock(m)}><ArrowDownToLine size={15}/><ArrowUpFromLine size={15}/></button><button className="icon-button" title={t.edit} onClick={() => onEdit(m)}><Settings size={15}/></button><button className="icon-button danger-icon" title={t.delete} onClick={() => onDelete(m)}><Trash2 size={15}/></button></div></td></tr>)}</tbody></table></div>;
}

function ProductTable({ items, lang, t, onEdit, onDelete, imageUrls }: { items: Product[]; lang: Lang; t: Copy; onEdit: (p: Product) => void; onDelete: (p: Product) => void; imageUrls: Record<string, string> }) {
  const [sort, setSort] = useState<{ key: keyof Product | 'recipeCount'; direction: 'asc' | 'desc' }>({ key: 'name', direction: 'asc' });
  const sortedItems = useMemo(() => [...items].sort((a, b) => {
    const left = sort.key === 'recipeCount' ? a.recipe.length : sort.key === 'margin' ? num(a.margin, -1) : a[sort.key]; const right = sort.key === 'recipeCount' ? b.recipe.length : sort.key === 'margin' ? num(b.margin, -1) : b[sort.key];
    const result = typeof left === 'number' && typeof right === 'number' ? left - right : String(left ?? '').localeCompare(String(right ?? ''), lang === 'pt' ? 'pt' : 'en', { numeric: true, sensitivity: 'base' });
    return sort.direction === 'asc' ? result : -result;
  }), [items, sort, lang]);
  const orderBy = (key: keyof Product | 'recipeCount') => setSort((current) => ({ key, direction: current.key === key && current.direction === 'asc' ? 'desc' : 'asc' }));
  return <div className="table-wrap"><table><thead><tr><SortHeader label={t.item} active={sort.key === 'name'} direction={sort.direction} onClick={() => orderBy('name')}/><SortHeader label={t.category} active={sort.key === 'category'} direction={sort.direction} onClick={() => orderBy('category')}/><SortHeader label={t.sku} active={sort.key === 'sku'} direction={sort.direction} onClick={() => orderBy('sku')}/><SortHeader label={t.stock} active={sort.key === 'stock'} direction={sort.direction} onClick={() => orderBy('stock')}/><SortHeader label={t.price} active={sort.key === 'price'} direction={sort.direction} onClick={() => orderBy('price')}/><SortHeader label={t.margin} active={sort.key === 'margin'} direction={sort.direction} onClick={() => orderBy('margin')}/><SortHeader label={t.recipe} active={sort.key === 'recipeCount'} direction={sort.direction} onClick={() => orderBy('recipeCount')}/><th>{t.actions}</th></tr></thead><tbody>{sortedItems.map((p) => <tr key={p.id}><td><div className="product-table-item">{imageUrls[p.id] ? <img src={imageUrls[p.id]} alt=""/> : <span className="product-thumb-empty"><Flower2 size={16}/></span>}<b>{p.name}</b></div></td><td>{p.category}</td><td>{p.sku || '—'}</td><td><span className={'status ' + (p.stock ? 'good' : 'warn')}>{p.stock || t.out}</span></td><td>{money(p.price, lang)}</td><td>{p.margin == null ? '—' : p.margin + '%'}</td><td>{p.recipe.length} {lang === 'pt' ? 'insumos' : 'materials'}</td><td><div className="row-actions"><button className="icon-button" title={t.edit} onClick={() => onEdit(p)}><Settings size={15}/></button><button className="icon-button danger-icon" title={t.delete} onClick={() => onDelete(p)}><Trash2 size={15}/></button></div></td></tr>)}</tbody></table></div>;
}

function MovementTable({ movements, lang }: { movements: Movement[]; lang: Lang }) {
  const labels: Record<string, string> = lang === 'pt' ? { in: 'Entrada', out: 'Saída', production: 'Produção', sale: 'Venda', refund: 'Devolução' } : { in: 'Stock in', out: 'Stock out', production: 'Production', sale: 'Sale', refund: 'Refund' };
  return <div className="table-wrap"><table><thead><tr><th>{lang === 'pt' ? 'Data' : 'Date'}</th><th>{lang === 'pt' ? 'Insumo' : 'Material'}</th><th>{lang === 'pt' ? 'Tipo' : 'Type'}</th><th>{lang === 'pt' ? 'Quantidade' : 'Quantity'}</th><th>{lang === 'pt' ? 'Motivo' : 'Reason'}</th><th>{lang === 'pt' ? 'Custo unitário' : 'Unit cost'}</th></tr></thead><tbody>{movements.map((m) => <tr key={m.id}><td>{dateLabel(m.date, lang)}</td><td><b>{m.material}</b></td><td>{labels[m.type] || m.type}</td><td>{m.type === 'in' ? '+' : '−'}{m.qty}</td><td>{m.reason || '—'}</td><td>{money(m.unitCost, lang)}</td></tr>)}</tbody></table></div>;
}

function SalesTable({ sales, lang, onSelect }: { sales: Sale[]; lang: Lang; onSelect: (sale: Sale) => void }) {
  const t = copy[lang];
  if (!sales.length) return <EmptyState text={t.noSales}/>;
  return <div className="table-wrap"><table><thead><tr><th>{t.receipt}</th><th>{t.customer}</th><th>{lang === 'pt' ? 'Itens' : 'Items'}</th><th>{t.date}</th><th>{t.payment}</th><th className="align-right">{t.total}</th></tr></thead><tbody>{sales.map((s) => <tr className="click-row" key={s.id} onClick={() => onSelect(s)}><td><b>{s.receipt}</b>{s.status && s.status !== 'paid' && <small className="refund-tag">{s.status === 'refunded' ? t.refund : lang === 'pt' ? 'Parcialmente devolvida' : 'Partially refunded'}</small>}</td><td>{s.customer}</td><td>{s.lines.reduce((sum, line) => sum + Math.max(0, line.qty - num(line.refundedQty)), 0)}</td><td>{dateLabel(s.date, lang)}</td><td>{s.payment}</td><td className="align-right">{money(netSale(s), lang)}</td></tr>)}</tbody></table></div>;
}

function ExpenseTable({ expenses, lang, onEdit, onDelete }: { expenses: Expense[]; lang: Lang; onEdit: (e: Expense) => void; onDelete: (e: Expense) => void }) {
  const t = copy[lang];
  if (!expenses.length) return null;
  return <div className="table-wrap"><table><thead><tr><th>{t.date}</th><th>{t.description}</th><th>{t.category}</th><th className="align-right">{t.amount}</th><th>{t.actions}</th></tr></thead><tbody>{expenses.map((e) => <tr key={e.id}><td>{dateLabel(e.date, lang)}</td><td><b>{e.description}</b></td><td>{e.category}</td><td className="align-right">{money(e.amount, lang)}</td><td><div className="row-actions"><button className="icon-button" onClick={() => onEdit(e)}><Settings size={15}/></button><button className="icon-button danger-icon" onClick={() => onDelete(e)}><Trash2 size={15}/></button></div></td></tr>)}</tbody></table></div>;
}

function ReceiptView({ sale, settings, lang, t }: { sale: Sale; settings: AppSettings; lang: Lang; t: Copy }) {
  return <div className="receipt-paper"><img src={import.meta.env.BASE_URL + 'brand/logo.jpg'} alt="The Bloom Haven"/><p className="receipt-meta">{dateLabel(sale.date, lang)} · {sale.receipt}</p><div className="receipt-divider"/>{sale.lines.map((line) => <div className="receipt-line" key={line.id}><span>{line.qty} × {line.name}</span><strong>{money(line.price * line.qty, lang)}</strong></div>)}{sale.discount > 0 && <div className="receipt-line muted"><span>{t.discount}</span><strong>−{money(sale.discount, lang)}</strong></div>}<div className="receipt-divider"/><div className="receipt-line receipt-total"><span>{t.total}</span><strong>{money(sale.total, lang)}</strong></div><div className="receipt-meta">{t.customer}: {sale.customer}<br/>{t.payment}: {sale.payment}</div>{sale.cashReceived != null && <div className="receipt-meta">{t.amountPaid}: {money(sale.cashReceived, lang)}<br/>{t.change}: {money(sale.cashChange || 0, lang)}</div>}{sale.note && <p className="receipt-meta">{t.note}: {sale.note}</p>}<p className="receipt-thanks">{t.receiptFor}</p><small className="receipt-tagline">{settings.tagline}</small></div>;
}

