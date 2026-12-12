import { useEffect, useState } from 'react';
import {
  Database,
  Lock,
  LogOut,
  Package,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  ShoppingBag,
  Trash2,
  Users,
} from 'lucide-react';
import type {
  CustomerProfile,
  Order,
  Product,
  ProductCategory,
  ProductStatus,
} from '../types.ts';
import { apiRequest, formatINR } from '../lib/api.ts';

interface SupabaseStatus {
  configured: boolean;
  connected: boolean;
  schemaReady: boolean;
  urlPreview: string;
  lastSyncedAt: string | null;
  error?: string;
}

interface AdminProductsBootstrap {
  products: Product[];
  customers: CustomerProfile[];
  orders: Order[];
  supabaseStatus?: SupabaseStatus;
}

const CATEGORIES: ProductCategory[] = [
  'Religious Idols & Statues',
  'Backpacks & Travel Bags',
  'Baby Pillows & Care',
  'Home & Kitchen',
  'Lifestyle Accessories',
  'General Merchandise',
];

const STUDIO_IMAGES = [
  { label: 'Religious Idol', url: '/src/assets/images/cat_religious_idol_1797061600249.jpg' },
  { label: 'Travel Backpack', url: '/src/assets/images/cat_travel_backpack_1797061599316.jpg' },
  { label: 'Baby Pillow', url: '/src/assets/images/cat_baby_pillow_1797061600347.jpg' },
  { label: 'Home & Kitchen', url: '/src/assets/images/cat_home_kitchen_1797061601126.jpg' },
  { label: 'Lifestyle Accessories', url: '/src/assets/images/cat_lifestyle_accessories_1797061601908.jpg' },
  { label: 'Sinchi Hero Studio', url: '/src/assets/images/hero_sinchi_collection_1797061599974.jpg' },
];

function createEmptyProductDraft(): Partial<Product> {
  return {
    sku: `SNC-${Math.floor(1000 + Math.random() * 9000)}`,
    name: '',
    brand: 'Sinchi Global',
    category: 'General Merchandise',
    subcategory: 'Standard',
    description: '',
    images: [STUDIO_IMAGES[0].url],
    videoUrl: '',
    mrp: 1999,
    sellingPrice: 1299,
    purchasePrice: 650,
    gstRate: 18,
    hsnCode: '9999',
    stockQuantity: 25,
    lowStockThreshold: 8,
    weightKg: 0.8,
    dimensionsCm: '24 × 18 × 12 cm',
    colors: ['Black'],
    sizes: ['Standard'],
    warranty: '1 Year Sinchi Warranty',
    returnPolicy: '7-day easy replacement',
    status: 'Active',
    featured: true,
    bestseller: false,
    newArrival: true,
    marketplaces: ['sinchi.shop'],
  };
}

interface AdminDashboardProps {
  onStorefrontChanged: () => void;
}

export function AdminDashboard({ onStorefrontChanged }: AdminDashboardProps) {
  const [adminToken, setAdminToken] = useState<string | null>(() =>
    typeof window !== 'undefined' ? sessionStorage.getItem('sinchi_admin_token') : null,
  );
  const [activeTab, setActiveTab] = useState<'products' | 'customers' | 'orders'>('products');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [authError, setAuthError] = useState('');

  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<CustomerProfile[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [supabaseStatus, setSupabaseStatus] = useState<SupabaseStatus | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState('');

  // Product Form State (defaults to Add New Product directly on screen)
  const [editingId, setEditingId] = useState<string | null>(null);
  const [productForm, setProductForm] = useState<Partial<Product>>(() => createEmptyProductDraft());

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  }

  useEffect(() => {
    if (adminToken) {
      fetchProducts(adminToken);
    }
  }, []);

  async function fetchProducts(token: string) {
    setLoadingData(true);
    try {
      const res = await apiRequest<AdminProductsBootstrap>('/api/admin/bootstrap', {}, token);
      setProducts(res.products);
      setCustomers(res.customers || []);
      setOrders(res.orders || []);
      setSupabaseStatus(res.supabaseStatus || null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load admin data';
      if (msg.toLowerCase().includes('auth')) {
        sessionStorage.removeItem('sinchi_admin_token');
        setAdminToken(null);
      }
      showToast(msg);
    } finally {
      setLoadingData(false);
    }
  }

  async function handleLoginAdmin(e: React.FormEvent) {
    e.preventDefault();
    setAuthError('');
    if (!emailInput.trim() || !emailInput.includes('@')) {
      setAuthError('Enter your administrator email address.');
      return;
    }
    try {
      const res = await apiRequest<{ token: string }>('/api/admin/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: emailInput.trim(), password: passwordInput }),
      });
      sessionStorage.setItem('sinchi_admin_token', res.token);
      setAdminToken(res.token);
      setPasswordInput('');
      fetchProducts(res.token);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Invalid admin email or password');
    }
  }

  async function handleSaveProduct(e: React.FormEvent) {
    e.preventDefault();
    if (!adminToken) return;
    setSaving(true);
    try {
      if (editingId) {
        await apiRequest(
          `/api/admin/products/${editingId}`,
          { method: 'PUT', body: JSON.stringify(productForm) },
          adminToken,
        );
        showToast('Product updated on sinchi.shop');
      } else {
        await apiRequest(
          '/api/admin/products',
          { method: 'POST', body: JSON.stringify(productForm) },
          adminToken,
        );
        showToast('New product published to sinchi.shop');
      }
      setEditingId(null);
      setProductForm(createEmptyProductDraft());
      await fetchProducts(adminToken);
      onStorefrontChanged();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save product');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleProductStatus(p: Product, nextStatus: ProductStatus) {
    if (!adminToken) return;
    await apiRequest(
      `/api/admin/products/${p.id}/status`,
      { method: 'PATCH', body: JSON.stringify({ status: nextStatus }) },
      adminToken,
    );
    showToast(`${p.sku} marked ${nextStatus}`);
    await fetchProducts(adminToken);
    onStorefrontChanged();
  }

  async function handleDeleteProduct(p: Product) {
    if (!adminToken) return;
    await apiRequest(`/api/admin/products/${p.id}`, { method: 'DELETE' }, adminToken);
    if (editingId === p.id) {
      setEditingId(null);
      setProductForm(createEmptyProductDraft());
    }
    showToast(`Deleted ${p.name}`);
    await fetchProducts(adminToken);
    onStorefrontChanged();
  }

  // ---------------- LOGIN VIEW (PRE-CONFIGURED CREDENTIALS) ----------------

  if (!adminToken) {
    return (
      <section className="max-w-md mx-auto px-4 py-16">
        <div className="border border-neutral-200 p-8 space-y-6 bg-white">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-neutral-500">
              <Lock className="w-3.5 h-3.5" />
              <span>Sinchi Global Enterprises · /time/admin</span>
            </div>
            <h1 className="text-2xl font-editorial font-semibold text-neutral-950">
              Admin Sign In
            </h1>
            <p className="text-xs text-neutral-500">
              Enter your administrator email and password to manage products, inventory, and customer data.
            </p>
          </div>

          <form onSubmit={handleLoginAdmin} className="space-y-4">
            <div className="space-y-1">
              <label className="text-xs font-medium text-neutral-700">Admin Email</label>
              <input
                required
                type="text"
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="shivraj@92929292@gmail.com"
                className="w-full border border-neutral-200 px-3.5 py-2.5 text-sm focus:outline-none focus:border-neutral-950"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-neutral-700">Password</label>
              <input
                required
                type="password"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="Password"
                className="w-full border border-neutral-200 px-3.5 py-2.5 text-sm focus:outline-none focus:border-neutral-950"
              />
            </div>
            {authError && <p className="text-xs text-red-700">{authError}</p>}
            <button
              type="submit"
              className="w-full py-3 bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 cursor-pointer"
            >
              Sign In to Admin Panel
            </button>
          </form>
        </div>
      </section>
    );
  }

  // ---------------- SIMPLE ADD PRODUCT ADMIN PANEL ----------------

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-neutral-200 pb-5">
        <div>
          <div className="text-xs text-neutral-500">Sinchi Global Enterprises · /time/admin</div>
          <h1 className="text-3xl font-editorial font-semibold text-neutral-950">
            Add & Manage Products
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-2 border border-neutral-200 text-[11px] font-medium text-neutral-700 bg-neutral-50">
            <Database className="w-3.5 h-3.5" />
            <span>
              {supabaseStatus?.schemaReady
                ? 'Supabase Connected'
                : 'Supabase Sync Pending'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => adminToken && fetchProducts(adminToken)}
            className="inline-flex items-center gap-1.5 px-3 py-2 border border-neutral-200 text-xs font-medium text-neutral-700 hover:border-neutral-950 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => {
              sessionStorage.removeItem('sinchi_admin_token');
              setAdminToken(null);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 border border-neutral-200 text-xs font-medium text-neutral-700 hover:border-neutral-950 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {supabaseStatus && !supabaseStatus.schemaReady && (
        <div className="border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950">
          <strong>Supabase Notice:</strong> {supabaseStatus.error || 'Connect SUPABASE_SECRET_KEY in Vercel Environment Variables to persist customer & product writes in Postgres.'}
        </div>
      )}

      {/* CLEAN ADMIN SECTION TABS */}
      <div className="flex flex-wrap gap-2 border-b border-neutral-200 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('products')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold border cursor-pointer ${
            activeTab === 'products'
              ? 'bg-neutral-950 text-white border-neutral-950'
              : 'bg-white text-neutral-700 border-neutral-200 hover:border-neutral-950'
          }`}
        >
          <Package className="w-3.5 h-3.5" />
          <span>Products ({products.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('customers')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold border cursor-pointer ${
            activeTab === 'customers'
              ? 'bg-neutral-950 text-white border-neutral-950'
              : 'bg-white text-neutral-700 border-neutral-200 hover:border-neutral-950'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>Users / Customers ({customers.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('orders')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold border cursor-pointer ${
            activeTab === 'orders'
              ? 'bg-neutral-950 text-white border-neutral-950'
              : 'bg-white text-neutral-700 border-neutral-200 hover:border-neutral-950'
          }`}
        >
          <ShoppingBag className="w-3.5 h-3.5" />
          <span>Orders ({orders.length})</span>
        </button>
      </div>

      {toast && (
        <div className="bg-neutral-950 text-white px-4 py-2.5 text-xs font-medium flex items-center justify-between">
          <span>{toast}</span>
          <button type="button" onClick={() => setToast('')} className="text-neutral-400 hover:text-white cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {activeTab === 'products' && (
      <>
      {/* ADD / EDIT PRODUCT FORM */}
      <form onSubmit={handleSaveProduct} className="border border-neutral-200 bg-white p-6 space-y-5">
        <div className="flex items-center justify-between border-b border-neutral-100 pb-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-neutral-950">
            <Plus className="w-4 h-4" />
            <span>{editingId ? `Editing: ${productForm.name}` : 'Add New Product'}</span>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setProductForm(createEmptyProductDraft());
              }}
              className="text-xs text-neutral-500 hover:text-neutral-950 cursor-pointer"
            >
              Cancel Edit
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div className="space-y-1 sm:col-span-2">
            <label className="text-neutral-600 font-medium">Product Name *</label>
            <input
              required
              type="text"
              value={productForm.name || ''}
              onChange={(e) => setProductForm({ ...productForm, name: e.target.value })}
              placeholder="e.g. Handcrafted Brass Ganesh Idol"
              className="w-full border border-neutral-200 px-3 py-2 focus:outline-none focus:border-neutral-950"
            />
          </div>

          <div className="space-y-1">
            <label className="text-neutral-600 font-medium">SKU ID *</label>
            <input
              required
              type="text"
              value={productForm.sku || ''}
              onChange={(e) => setProductForm({ ...productForm, sku: e.target.value })}
              className="w-full border border-neutral-200 px-3 py-2 font-mono focus:outline-none focus:border-neutral-950"
            />
          </div>

          <div className="space-y-1">
            <label className="text-neutral-600 font-medium">Category</label>
            <select
              value={productForm.category}
              onChange={(e) =>
                setProductForm({ ...productForm, category: e.target.value as ProductCategory })
              }
              className="w-full border border-neutral-200 px-3 py-2 bg-white focus:outline-none focus:border-neutral-950"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-neutral-600 font-medium">Brand</label>
            <input
              type="text"
              value={productForm.brand || ''}
              onChange={(e) => setProductForm({ ...productForm, brand: e.target.value })}
              className="w-full border border-neutral-200 px-3 py-2 focus:outline-none focus:border-neutral-950"
            />
          </div>

          <div className="space-y-1">
            <label className="text-neutral-600 font-medium">MRP (₹) *</label>
            <input
              required
              type="number"
              min={1}
              value={productForm.mrp || 0}
              onChange={(e) => setProductForm({ ...productForm, mrp: Number(e.target.value) })}
              className="w-full border border-neutral-200 px-3 py-2 font-mono focus:outline-none focus:border-neutral-950"
            />
          </div>

          <div className="space-y-1">
            <label className="text-neutral-600 font-medium">Selling Price (₹) *</label>
            <input
              required
              type="number"
              min={1}
              value={productForm.sellingPrice || 0}
              onChange={(e) =>
                setProductForm({ ...productForm, sellingPrice: Number(e.target.value) })
              }
              className="w-full border border-neutral-200 px-3 py-2 font-mono focus:outline-none focus:border-neutral-950"
            />
          </div>

          <div className="space-y-1">
            <label className="text-neutral-600 font-medium">Stock Quantity *</label>
            <input
              required
              type="number"
              min={0}
              value={productForm.stockQuantity ?? 0}
              onChange={(e) =>
                setProductForm({ ...productForm, stockQuantity: Number(e.target.value) })
              }
              className="w-full border border-neutral-200 px-3 py-2 font-mono focus:outline-none focus:border-neutral-950"
            />
          </div>

          <div className="space-y-1 sm:col-span-2 lg:col-span-3">
            <label className="text-neutral-600 font-medium">
              Product Image URL (paste https:// URL or select studio image)
            </label>
            <input
              type="text"
              value={productForm.images?.[0] || ''}
              onChange={(e) => setProductForm({ ...productForm, images: [e.target.value] })}
              placeholder="https://... or /src/assets/images/..."
              className="w-full border border-neutral-200 px-3 py-2 font-mono focus:outline-none focus:border-neutral-950"
            />
            <div className="flex flex-wrap gap-1.5 pt-1">
              {STUDIO_IMAGES.map((preset) => (
                <button
                  key={preset.url}
                  type="button"
                  onClick={() => setProductForm({ ...productForm, images: [preset.url] })}
                  className={`px-2 py-1 border text-[11px] cursor-pointer ${
                    productForm.images?.[0] === preset.url
                      ? 'border-neutral-950 bg-neutral-950 text-white'
                      : 'border-neutral-200 text-neutral-700 hover:border-neutral-950'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-neutral-600 font-medium">Store Status</label>
            <select
              value={productForm.status}
              onChange={(e) =>
                setProductForm({ ...productForm, status: e.target.value as ProductStatus })
              }
              className="w-full border border-neutral-200 px-3 py-2 bg-white focus:outline-none focus:border-neutral-950"
            >
              <option value="Active">Active (Live on sinchi.shop)</option>
              <option value="Out of Stock">Out of Stock</option>
              <option value="Stopped">Stopped (Hidden)</option>
            </select>
          </div>

          <div className="space-y-1 sm:col-span-2 lg:col-span-4">
            <label className="text-neutral-600 font-medium">Product Description</label>
            <textarea
              rows={2}
              value={productForm.description || ''}
              onChange={(e) => setProductForm({ ...productForm, description: e.target.value })}
              placeholder="Materials, dimensions, key features..."
              className="w-full border border-neutral-200 px-3 py-2 focus:outline-none focus:border-neutral-950"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 cursor-pointer"
          >
            {saving ? 'Saving...' : editingId ? 'Save Product Changes' : 'Add Product to Store'}
          </button>
        </div>
      </form>

      {/* LIVE STORE PRODUCTS LIST */}
      <div className="border border-neutral-200 bg-white overflow-x-auto">
        <div className="px-4 py-3 border-b border-neutral-200 bg-neutral-50 flex items-center justify-between">
          <div className="text-xs font-semibold text-neutral-950">
            Store Products ({products.length})
          </div>
          <div className="text-[11px] text-neutral-500">
            Synced with sinchi.shop & Supabase
          </div>
        </div>
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-neutral-200 text-neutral-600">
              <th className="py-3 px-4 font-semibold">Product & SKU</th>
              <th className="py-3 px-3 font-semibold">Category</th>
              <th className="py-3 px-3 font-semibold text-right">Price</th>
              <th className="py-3 px-3 font-semibold text-right">Stock</th>
              <th className="py-3 px-3 font-semibold">Status</th>
              <th className="py-3 px-4 font-semibold text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100 tabular-nums">
            {products.map((p) => (
              <tr key={p.id} className="hover:bg-neutral-50">
                <td className="py-3 px-4">
                  <div className="flex items-center gap-3">
                    <img
                      src={p.images[0]}
                      alt={p.name}
                      referrerPolicy="no-referrer"
                      className="w-10 h-10 object-cover bg-neutral-100 border border-neutral-200 shrink-0"
                    />
                    <div className="min-w-0 max-w-[240px]">
                      <div className="font-semibold text-neutral-950 truncate">{p.name}</div>
                      <div className="font-mono text-[11px] text-neutral-500">{p.sku}</div>
                    </div>
                  </div>
                </td>
                <td className="py-3 px-3 text-neutral-600">{p.category}</td>
                <td className="py-3 px-3 text-right font-semibold text-neutral-950">
                  {formatINR(p.sellingPrice)}
                </td>
                <td className="py-3 px-3 text-right font-semibold text-neutral-950">
                  {p.stockQuantity}
                </td>
                <td className="py-3 px-3">
                  <span
                    className={`font-semibold ${
                      p.status === 'Active'
                        ? 'text-neutral-950'
                        : p.status === 'Stopped'
                          ? 'text-red-700'
                          : 'text-neutral-500'
                    }`}
                  >
                    {p.status}
                  </span>
                </td>
                <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      handleToggleProductStatus(p, p.status === 'Stopped' ? 'Active' : 'Stopped')
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 border border-neutral-300 hover:border-neutral-950 text-[11px] font-medium cursor-pointer"
                  >
                    {p.status === 'Stopped' ? (
                      <>
                        <PlayCircle className="w-3 h-3" />
                        <span>Activate</span>
                      </>
                    ) : (
                      <>
                        <PauseCircle className="w-3 h-3" />
                        <span>Stop</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(p.id);
                      setProductForm({ ...p });
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="px-2.5 py-1 border border-neutral-300 hover:border-neutral-950 text-[11px] font-medium cursor-pointer"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteProduct(p)}
                    aria-label="Delete product"
                    className="p-1 border border-neutral-200 text-neutral-500 hover:text-red-700 hover:border-red-300 cursor-pointer align-middle"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      </>
      )}

      {activeTab === 'customers' && (
        <div className="border border-neutral-200 bg-white overflow-x-auto">
          <div className="px-4 py-3 border-b border-neutral-200 bg-neutral-50 flex items-center justify-between">
            <div className="text-xs font-semibold text-neutral-950">
              Registered & Checkout Users ({customers.length})
            </div>
            <div className="text-[11px] text-neutral-500">
              Stored in Supabase (sinchi_customers)
            </div>
          </div>
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-neutral-200 text-neutral-600">
                <th className="py-3 px-4 font-semibold">Name</th>
                <th className="py-3 px-3 font-semibold">Email</th>
                <th className="py-3 px-3 font-semibold">Phone</th>
                <th className="py-3 px-3 font-semibold">Saved City / PIN</th>
                <th className="py-3 px-3 font-semibold text-right">Orders</th>
                <th className="py-3 px-4 font-semibold text-right">Total Spent</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 tabular-nums">
              {customers.map((c) => {
                const custOrders = orders.filter(
                  (o) =>
                    (c.email && o.customerEmail.toLowerCase() === c.email.toLowerCase()) ||
                    (c.phone && o.customerPhone.includes(c.phone.slice(-10))),
                );
                const spent = custOrders.reduce((sum, o) => sum + Number(o.totalAmount || 0), 0);
                const addr = c.addresses?.[0];
                return (
                  <tr key={c.id} className="hover:bg-neutral-50">
                    <td className="py-3 px-4 font-semibold text-neutral-950">{c.name}</td>
                    <td className="py-3 px-3 text-neutral-600">{c.email || '—'}</td>
                    <td className="py-3 px-3 font-mono text-neutral-600">{c.phone || '—'}</td>
                    <td className="py-3 px-3 text-neutral-600">
                      {addr ? `${addr.city}, ${addr.pincode}` : '—'}
                    </td>
                    <td className="py-3 px-3 text-right font-semibold">{custOrders.length}</td>
                    <td className="py-3 px-4 text-right font-semibold">{formatINR(spent)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'orders' && (
        <div className="border border-neutral-200 bg-white overflow-x-auto">
          <div className="px-4 py-3 border-b border-neutral-200 bg-neutral-50 flex items-center justify-between">
            <div className="text-xs font-semibold text-neutral-950">
              All Orders ({orders.length})
            </div>
            <div className="text-[11px] text-neutral-500">
              Razorpay & ₹80 COD Orders
            </div>
          </div>
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-neutral-200 text-neutral-600">
                <th className="py-3 px-4 font-semibold">Order #</th>
                <th className="py-3 px-3 font-semibold">Customer</th>
                <th className="py-3 px-3 font-semibold">Payment</th>
                <th className="py-3 px-3 font-semibold text-right">Amount</th>
                <th className="py-3 px-3 font-semibold">AWB</th>
                <th className="py-3 px-4 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 tabular-nums">
              {orders.map((o) => (
                <tr key={o.id} className="hover:bg-neutral-50">
                  <td className="py-3 px-4 font-mono font-semibold text-neutral-950">{o.orderNumber}</td>
                  <td className="py-3 px-3">
                    <div className="font-medium text-neutral-950">{o.customerName}</div>
                    <div className="text-[11px] text-neutral-500">{o.customerPhone}</div>
                  </td>
                  <td className="py-3 px-3">
                    {o.paymentMethod === 'COD' ? 'COD (₹80 Paid)' : 'Razorpay Paid'}
                  </td>
                  <td className="py-3 px-3 text-right font-semibold">{formatINR(o.totalAmount)}</td>
                  <td className="py-3 px-3 font-mono text-[11px] text-neutral-600">{o.awbNumber}</td>
                  <td className="py-3 px-4 font-semibold text-neutral-950">{o.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
