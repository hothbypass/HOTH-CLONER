/**
 * HOTH VENDAS — Store Manager
 *
 * Persiste produtos, variações, estoque e vendas em JSON local.
 * Arquivo: bot/data/store.json
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '../../data');
const STORE_FILE = path.resolve(DATA_DIR, 'store.json');

// ─── Types ────────────────────────────────────────────────────────────────────

export interface ProductVariation {
  id: string;
  name: string;          // ex: "1 Mês", "3 Meses"
  price: number;         // em centavos (R$ 1,50 = 150)
  stock: string[];       // links/códigos disponíveis para entrega
}

export interface Product {
  id: string;
  name: string;
  description: string;
  imageUrl?: string;
  category?: string;
  deliveryType?: 'auto' | 'manual'; // auto = entrega automática, manual = admin entrega
  variations: ProductVariation[];
  createdAt: string;
  createdBy: string;
  active: boolean;
  channelId?: string;
  messageId?: string;
}

export interface Sale {
  id: string;
  productId: string;
  variationId: string;
  productName: string;
  variationName: string;
  buyerId: string;       // Discord user ID
  buyerTag: string;      // Discord username
  price: number;         // centavos
  deliveredItem: string; // link/código entregue
  paymentId: string;     // ID do Mercado Pago
  status: 'pending' | 'paid' | 'delivered' | 'refunded';
  createdAt: string;
  paidAt?: string;
  deliveredAt?: string;
}

export interface PendingPayment {
  id: string;            // ID interno
  mpPaymentId?: string;  // ID do pagamento no Mercado Pago
  mpExternalRef: string; // external_reference para vincular webhook
  productId: string;
  variationId: string;
  buyerId: string;
  buyerTag: string;
  price: number;
  type?: 'product' | 'recarga'; // tipo do pagamento (default: product)
  qrCode?: string;       // PIX copia-e-cola
  qrCodeBase64?: string; // QR code imagem base64
  createdAt: string;
  expiresAt: string;     // PIX expira em 30min
}

export interface StoreConfig {
  salesChannelId: string;
  salesLogChannelId: string;
  deliveryChannelId: string;  // canal #entregas — embed público de entrega
  feedbackChannelId: string;  // canal #avaliacoes — link no botão
  buyerRoleId: string;
  footerText: string;
}

export interface StoreData {
  config: StoreConfig;
  products: Product[];
  sales: Sale[];
  pendingPayments: PendingPayment[];
}

// ─── Default ──────────────────────────────────────────────────────────────────

const DEFAULT_STORE: StoreData = {
  config: {
    salesChannelId: '',
    salesLogChannelId: '',
    deliveryChannelId: '',
    feedbackChannelId: '',
    buyerRoleId: '',
    footerText: 'HOTH VENDAS | Entrega Automática',
  },
  products: [],
  sales: [],
  pendingPayments: [],
};

// ─── File I/O ─────────────────────────────────────────────────────────────────

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
}

function readStore(): StoreData {
  ensureDataDir();
  if (!fs.existsSync(STORE_FILE)) {
    fs.writeFileSync(STORE_FILE, JSON.stringify(DEFAULT_STORE, null, 2));
    return { ...DEFAULT_STORE };
  }
  try {
    return JSON.parse(fs.readFileSync(STORE_FILE, 'utf-8'));
  } catch {
    return { ...DEFAULT_STORE };
  }
}

function writeStore(data: StoreData): void {
  ensureDataDir();
  fs.writeFileSync(STORE_FILE, JSON.stringify(data, null, 2));
}

// ─── Config ───────────────────────────────────────────────────────────────────

export function getConfig(): StoreConfig {
  const data = readStore();
  // Fallback para ENV se store não tiver os valores
  return {
    salesChannelId: data.config.salesChannelId || process.env.SALES_CHANNEL_ID || '',
    salesLogChannelId: data.config.salesLogChannelId || process.env.SALES_LOG_CHANNEL_ID || '',
    deliveryChannelId: data.config.deliveryChannelId || process.env.DELIVERY_CHANNEL_ID || '',
    feedbackChannelId: data.config.feedbackChannelId || process.env.FEEDBACK_CHANNEL_ID || '',
    buyerRoleId: data.config.buyerRoleId || process.env.BUYER_ROLE_ID || '',
    footerText: data.config.footerText || 'HOTH VENDAS | Entrega Automatica',
  };
}

export function updateConfig(partial: Partial<StoreConfig>): StoreConfig {
  const data = readStore();
  data.config = { ...data.config, ...partial };
  writeStore(data);
  return data.config;
}

// ─── Products CRUD ────────────────────────────────────────────────────────────

export function getAllProducts(): Product[] {
  return readStore().products.filter(p => p.active);
}

export function getProductById(id: string): Product | undefined {
  return readStore().products.find(p => p.id === id);
}

export function createProduct(product: Omit<Product, 'id' | 'createdAt' | 'active' | 'variations'>): Product {
  const data = readStore();
  const newProduct: Product = {
    ...product,
    id: generateId(),
    createdAt: new Date().toISOString(),
    active: true,
    variations: [],
  };
  data.products.push(newProduct);
  writeStore(data);
  return newProduct;
}

export function updateProduct(id: string, updates: Partial<Pick<Product, 'name' | 'description' | 'imageUrl' | 'category' | 'channelId' | 'messageId' | 'deliveryType'>>): Product | null {
  const data = readStore();
  const idx = data.products.findIndex(p => p.id === id);
  if (idx === -1) return null;
  data.products[idx] = { ...data.products[idx], ...updates };
  writeStore(data);
  return data.products[idx];
}

export function deleteProduct(id: string): boolean {
  const data = readStore();
  const idx = data.products.findIndex(p => p.id === id);
  if (idx === -1) return false;
  data.products[idx].active = false;
  writeStore(data);
  return true;
}

// ─── Variations ───────────────────────────────────────────────────────────────

export function addVariation(productId: string, variation: Omit<ProductVariation, 'id' | 'stock'>): ProductVariation | null {
  const data = readStore();
  const product = data.products.find(p => p.id === productId);
  if (!product) return null;
  const newVar: ProductVariation = {
    ...variation,
    id: generateId(),
    stock: [],
  };
  product.variations.push(newVar);
  writeStore(data);
  return newVar;
}

export function removeVariation(productId: string, variationId: string): boolean {
  const data = readStore();
  const product = data.products.find(p => p.id === productId);
  if (!product) return false;
  const idx = product.variations.findIndex(v => v.id === variationId);
  if (idx === -1) return false;
  product.variations.splice(idx, 1);
  writeStore(data);
  return true;
}

// ─── Stock ────────────────────────────────────────────────────────────────────

export function addStock(productId: string, variationId: string, items: string[]): number {
  const data = readStore();
  const product = data.products.find(p => p.id === productId);
  if (!product) return 0;
  const variation = product.variations.find(v => v.id === variationId);
  if (!variation) return 0;
  variation.stock.push(...items);
  writeStore(data);
  return variation.stock.length;
}

export function getStockCount(productId: string, variationId: string): number {
  const product = getProductById(productId);
  if (!product) return 0;
  const variation = product.variations.find(v => v.id === variationId);
  return variation?.stock.length ?? 0;
}

/** Pop one item from stock (FIFO) — returns the item or null */
export function popStockItem(productId: string, variationId: string): string | null {
  const data = readStore();
  const product = data.products.find(p => p.id === productId);
  if (!product) return null;
  const variation = product.variations.find(v => v.id === variationId);
  if (!variation || variation.stock.length === 0) return null;
  const item = variation.stock.shift()!;
  writeStore(data);
  return item;
}

// ─── Pending Payments ─────────────────────────────────────────────────────────

export function createPendingPayment(payment: Omit<PendingPayment, 'id' | 'createdAt' | 'expiresAt'>): PendingPayment {
  const data = readStore();
  const pending: PendingPayment = {
    ...payment,
    id: generateId(),
    createdAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(), // 30 min
  };
  data.pendingPayments.push(pending);
  writeStore(data);
  return pending;
}

export function findPendingByExternalRef(ref: string): PendingPayment | undefined {
  return readStore().pendingPayments.find(p => p.mpExternalRef === ref);
}

export function removePendingPayment(id: string): void {
  const data = readStore();
  data.pendingPayments = data.pendingPayments.filter(p => p.id !== id);
  writeStore(data);
}

/** Clean expired pending payments */
export function cleanExpiredPayments(): number {
  const data = readStore();
  const now = new Date().toISOString();
  const before = data.pendingPayments.length;
  data.pendingPayments = data.pendingPayments.filter(p => p.expiresAt > now);
  writeStore(data);
  return before - data.pendingPayments.length;
}

// ─── Sales ────────────────────────────────────────────────────────────────────

export function createSale(sale: Omit<Sale, 'id' | 'createdAt'>): Sale {
  const data = readStore();
  const newSale: Sale = {
    ...sale,
    id: generateId(),
    createdAt: new Date().toISOString(),
  };
  data.sales.push(newSale);
  writeStore(data);
  return newSale;
}

export function getSalesByUser(userId: string): Sale[] {
  return readStore().sales.filter(s => s.buyerId === userId);
}

export function getSalesStats(): { total: number; today: number; revenue: number; revenueToday: number } {
  const sales = readStore().sales.filter(s => s.status === 'delivered' || s.status === 'paid');
  const today = new Date().toISOString().slice(0, 10);
  const todaySales = sales.filter(s => s.createdAt.startsWith(today));
  return {
    total: sales.length,
    today: todaySales.length,
    revenue: sales.reduce((acc, s) => acc + s.price, 0),
    revenueToday: todaySales.reduce((acc, s) => acc + s.price, 0),
  };
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function generateId(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let id = '';
  for (let i = 0; i < 8; i++) id += chars[Math.floor(Math.random() * chars.length)];
  return id;
}

/** Format centavos to BRL string */
export function formatBRL(centavos: number): string {
  return `R$ ${(centavos / 100).toFixed(2).replace('.', ',')}`;
}

// ─── User Balance (Saldo) ─────────────────────────────────────────────────────

const BALANCE_FILE = path.resolve(DATA_DIR, 'balances.json');

interface BalanceData {
  [userId: string]: number; // centavos
}

function readBalances(): BalanceData {
  ensureDataDir();
  if (!fs.existsSync(BALANCE_FILE)) {
    fs.writeFileSync(BALANCE_FILE, '{}');
    return {};
  }
  try {
    return JSON.parse(fs.readFileSync(BALANCE_FILE, 'utf-8'));
  } catch {
    return {};
  }
}

function writeBalances(data: BalanceData): void {
  ensureDataDir();
  fs.writeFileSync(BALANCE_FILE, JSON.stringify(data, null, 2));
}

export function getBalance(userId: string): number {
  return readBalances()[userId] ?? 0;
}

export function addBalance(userId: string, amountCents: number): number {
  const data = readBalances();
  data[userId] = (data[userId] ?? 0) + amountCents;
  writeBalances(data);
  return data[userId];
}

export function subtractBalance(userId: string, amountCents: number): boolean {
  const data = readBalances();
  const current = data[userId] ?? 0;
  if (current < amountCents) return false;
  data[userId] = current - amountCents;
  writeBalances(data);
  return true;
}

export function setBalance(userId: string, amountCents: number): void {
  const data = readBalances();
  data[userId] = amountCents;
  writeBalances(data);
}

// ─── Coupons ──────────────────────────────────────────────────────────────────

const COUPONS_FILE = path.resolve(DATA_DIR, 'coupons.json');

export interface Coupon {
  code: string;
  discount: number;     // percentual (ex: 10 = 10%)
  productId?: string;   // se vazio, vale para todos
  maxUses: number;
  usedCount: number;
  active: boolean;
  createdBy: string;
  createdAt: string;
}

function readCoupons(): Coupon[] {
  ensureDataDir();
  if (!fs.existsSync(COUPONS_FILE)) {
    fs.writeFileSync(COUPONS_FILE, '[]');
    return [];
  }
  try {
    return JSON.parse(fs.readFileSync(COUPONS_FILE, 'utf-8'));
  } catch {
    return [];
  }
}

function writeCoupons(data: Coupon[]): void {
  ensureDataDir();
  fs.writeFileSync(COUPONS_FILE, JSON.stringify(data, null, 2));
}

export function getCoupons(): Coupon[] {
  return readCoupons().filter(c => c.active);
}

export function createCoupon(coupon: Omit<Coupon, 'usedCount' | 'active' | 'createdAt'>): Coupon {
  const data = readCoupons();
  const newCoupon: Coupon = {
    ...coupon,
    code: coupon.code.toUpperCase(),
    usedCount: 0,
    active: true,
    createdAt: new Date().toISOString(),
  };
  data.push(newCoupon);
  writeCoupons(data);
  return newCoupon;
}

export function useCoupon(code: string): boolean {
  const data = readCoupons();
  const coupon = data.find(c => c.code === code.toUpperCase() && c.active);
  if (!coupon) return false;
  coupon.usedCount++;
  if (coupon.maxUses > 0 && coupon.usedCount >= coupon.maxUses) {
    coupon.active = false;
  }
  writeCoupons(data);
  return true;
}

export function deleteCoupon(code: string): boolean {
  const data = readCoupons();
  const idx = data.findIndex(c => c.code === code.toUpperCase());
  if (idx === -1) return false;
  data[idx].active = false;
  writeCoupons(data);
  return true;
}

// ─── Anti-Fraud (Blocked Banks & Accounts) ────────────────────────────────────

const ANTIFRAUD_FILE = path.resolve(DATA_DIR, 'antifraud.json');

interface AntiFraudData {
  blockedBanks: string[];
  blockedAccounts: string[]; // email ou CPF
}

function readAntiFraud(): AntiFraudData {
  ensureDataDir();
  if (!fs.existsSync(ANTIFRAUD_FILE)) {
    const def: AntiFraudData = { blockedBanks: [], blockedAccounts: [] };
    fs.writeFileSync(ANTIFRAUD_FILE, JSON.stringify(def, null, 2));
    return def;
  }
  try {
    return JSON.parse(fs.readFileSync(ANTIFRAUD_FILE, 'utf-8'));
  } catch {
    return { blockedBanks: [], blockedAccounts: [] };
  }
}

function writeAntiFraud(data: AntiFraudData): void {
  ensureDataDir();
  fs.writeFileSync(ANTIFRAUD_FILE, JSON.stringify(data, null, 2));
}

export function getBlockedBanks(): string[] {
  return readAntiFraud().blockedBanks;
}

export function blockBank(bank: string): void {
  const data = readAntiFraud();
  if (!data.blockedBanks.includes(bank)) {
    data.blockedBanks.push(bank);
    writeAntiFraud(data);
  }
}

export function unblockBank(bank: string): void {
  const data = readAntiFraud();
  data.blockedBanks = data.blockedBanks.filter(b => b !== bank);
  writeAntiFraud(data);
}

export function getBlockedAccounts(): string[] {
  return readAntiFraud().blockedAccounts;
}

export function blockAccount(account: string): void {
  const data = readAntiFraud();
  if (!data.blockedAccounts.includes(account)) {
    data.blockedAccounts.push(account);
    writeAntiFraud(data);
  }
}

export function unblockAccount(account: string): void {
  const data = readAntiFraud();
  data.blockedAccounts = data.blockedAccounts.filter(a => a !== account);
  writeAntiFraud(data);
}

export function isPayerBlocked(payerEmail: string, payerBank?: string): boolean {
  const data = readAntiFraud();
  if (data.blockedAccounts.includes(payerEmail)) return true;
  if (payerBank && data.blockedBanks.includes(payerBank)) return true;
  return false;
}

// ─── Statistics ───────────────────────────────────────────────────────────────

export function getDetailedStats(): {
  totalSales: number;
  totalRevenue: number;
  todaySales: number;
  todayRevenue: number;
  weekSales: number;
  weekRevenue: number;
  topProducts: { name: string; count: number; revenue: number }[];
  topBuyers: { tag: string; count: number; spent: number }[];
} {
  const sales = readStore().sales.filter(s => s.status === 'delivered' || s.status === 'paid');
  const now = Date.now();
  const today = new Date().toISOString().slice(0, 10);
  const weekAgo = now - 7 * 24 * 60 * 60 * 1000;

  const todaySales = sales.filter(s => s.createdAt.startsWith(today));
  const weekSales = sales.filter(s => new Date(s.createdAt).getTime() > weekAgo);

  // Top products
  const productMap = new Map<string, { name: string; count: number; revenue: number }>();
  for (const s of sales) {
    const key = s.productName;
    const entry = productMap.get(key) ?? { name: key, count: 0, revenue: 0 };
    entry.count++;
    entry.revenue += s.price;
    productMap.set(key, entry);
  }
  const topProducts = [...productMap.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 5);

  // Top buyers
  const buyerMap = new Map<string, { tag: string; count: number; spent: number }>();
  for (const s of sales) {
    const key = s.buyerId;
    const entry = buyerMap.get(key) ?? { tag: s.buyerTag, count: 0, spent: 0 };
    entry.count++;
    entry.spent += s.price;
    buyerMap.set(key, entry);
  }
  const topBuyers = [...buyerMap.values()].sort((a, b) => b.spent - a.spent).slice(0, 5);

  return {
    totalSales: sales.length,
    totalRevenue: sales.reduce((a, s) => a + s.price, 0),
    todaySales: todaySales.length,
    todayRevenue: todaySales.reduce((a, s) => a + s.price, 0),
    weekSales: weekSales.length,
    weekRevenue: weekSales.reduce((a, s) => a + s.price, 0),
    topProducts,
    topBuyers,
  };
}
