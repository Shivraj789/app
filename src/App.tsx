import { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, MessageSquare, Search, ShieldCheck, Truck } from 'lucide-react';
import type {
  Coupon,
  Order,
  Product,
  ProductCategory,
  ProductReview,
  PublicStoreSettings,
} from './types.ts';
import { apiRequest, formatINR } from './lib/api.ts';
import { Navbar, type ActivePage } from './components/Navbar.tsx';
import { ProductCard } from './components/ProductCard.tsx';
import { ProductDetailModal } from './components/ProductDetailModal.tsx';
import { CartDrawer, type CartItem } from './components/CartDrawer.tsx';
import { CheckoutModal } from './components/CheckoutModal.tsx';
import { AboutAndSupportView } from './components/PolicyAndSupportPages.tsx';
import { AdminDashboard } from './components/AdminDashboard.tsx';

const ALL_CATEGORIES: ('All' | ProductCategory)[] = [
  'All',
  'Religious Idols & Statues',
  'Backpacks & Travel Bags',
  'Baby Pillows & Care',
  'Home & Kitchen',
  'Lifestyle Accessories',
  'General Merchandise',
];

function getPageFromPathname(pathname: string): ActivePage {
  const clean = pathname.replace(/\/+$/, '').toLowerCase();
  if (clean.endsWith('/time/admin') || clean.endsWith('/admin')) return 'admin';
  if (clean.endsWith('/shop')) return 'shop';
  if (clean.endsWith('/about')) return 'about';
  if (clean.endsWith('/support')) return 'support';
  if (clean.endsWith('/policy')) return 'policy';
  return 'home';
}

function getPathForPage(page: ActivePage): string {
  switch (page) {
    case 'admin':
      return '/time/admin';
    case 'shop':
      return '/shop';
    case 'about':
      return '/about';
    case 'support':
      return '/support';
    case 'policy':
      return '/policy';
    default:
      return '/';
  }
}

export default function App() {
  const [activePage, setActivePage] = useState<ActivePage>(() =>
    typeof window !== 'undefined' ? getPageFromPathname(window.location.pathname) : 'home',
  );
  const [products, setProducts] = useState<Product[]>([]);
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [settings, setSettings] = useState<PublicStoreSettings | null>(null);
  const [loadingStore, setLoadingStore] = useState(true);

  // Filters & Search
  const [selectedCategory, setSelectedCategory] = useState<'All' | ProductCategory>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'featured' | 'price-asc' | 'price-desc' | 'rating'>('featured');
  const [showSuggestions, setShowSuggestions] = useState(false);

  // Cart & Wishlist persisted locally for instant customer continuity
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem('sinchi_cart_v1');
      return saved ? (JSON.parse(saved) as CartItem[]) : [];
    } catch {
      return [];
    }
  });
  const [wishlist, setWishlist] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('sinchi_wishlist_v1');
      return saved ? (JSON.parse(saved) as string[]) : [];
    } catch {
      return [];
    }
  });

  // Modals & Drawers
  const [activeProduct, setActiveProduct] = useState<Product | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  async function loadStorefront() {
    try {
      const res = await apiRequest<{
        products: Product[];
        reviews: ProductReview[];
        coupons: Coupon[];
        settings: PublicStoreSettings;
      }>('/api/storefront');
      setProducts(res.products);
      setReviews(res.reviews);
      setCoupons(res.coupons);
      setSettings(res.settings);
    } finally {
      setLoadingStore(false);
    }
  }

  useEffect(() => {
    loadStorefront();
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setActivePage(getPageFromPathname(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  function navigateTo(page: ActivePage) {
    setActivePage(page);
    const targetPath = getPathForPage(page);
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  useEffect(() => {
    try {
      localStorage.setItem('sinchi_cart_v1', JSON.stringify(cart));
    } catch {
      // Ignore storage quota errors
    }
  }, [cart]);

  useEffect(() => {
    try {
      localStorage.setItem('sinchi_wishlist_v1', JSON.stringify(wishlist));
    } catch {
      // Ignore storage quota errors
    }
  }, [wishlist]);

  function addToCart(product: Product, color?: string, size?: string, buyNow = false) {
    const col = color || product.colors[0] || 'Standard';
    const sz = size || product.sizes[0] || 'Standard';
    setCart((prev) => {
      const idx = prev.findIndex(
        (i) => i.product.id === product.id && i.color === col && i.size === sz,
      );
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], quantity: copy[idx].quantity + 1 };
        return copy;
      }
      return [...prev, { product, color: col, size: sz, quantity: 1 }];
    });
    if (buyNow) {
      setActiveProduct(null);
      setCheckoutOpen(true);
    } else {
      setCartOpen(true);
    }
  }

  function updateCartQty(productId: string, color: string, size: string, delta: number) {
    setCart((prev) =>
      prev
        .map((i) =>
          i.product.id === productId && i.color === color && i.size === size
            ? { ...i, quantity: i.quantity + delta }
            : i,
        )
        .filter((i) => i.quantity > 0),
    );
  }

  function removeFromCart(productId: string, color: string, size: string) {
    setCart((prev) =>
      prev.filter(
        (i) => !(i.product.id === productId && i.color === color && i.size === size),
      ),
    );
  }

  function toggleWishlist(productId: string) {
    setWishlist((prev) =>
      prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId],
    );
  }

  function handleOrderSuccess(_order: Order) {
    setCart([]);
    loadStorefront();
  }

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = products.filter((p) => {
      const matchCat = selectedCategory === 'All' || p.category === selectedCategory;
      const matchQ =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q);
      return matchCat && matchQ;
    });
    if (sortBy === 'price-asc') return [...list].sort((a, b) => a.sellingPrice - b.sellingPrice);
    if (sortBy === 'price-desc') return [...list].sort((a, b) => b.sellingPrice - a.sellingPrice);
    if (sortBy === 'rating') return [...list].sort((a, b) => b.rating - a.rating);
    return [...list].sort((a, b) => Number(b.featured) - Number(a.featured));
  }, [products, selectedCategory, searchQuery, sortBy]);

  const searchSuggestions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return products
      .filter((p) => p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q))
      .slice(0, 5);
  }, [products, searchQuery]);

  const cartCount = cart.reduce((s, i) => s + i.quantity, 0);
  const supportPhone = settings?.supportPhone || '+91 8178113522';

  return (
    <div className="min-h-screen flex flex-col bg-white text-neutral-950">
      <Navbar
        activePage={activePage}
        onNavigate={navigateTo}
        cartCount={cartCount}
        onOpenCart={() => setCartOpen(true)}
        settings={settings}
        searchQuery={searchQuery}
        onSearchChange={(q) => setSearchQuery(q)}
        searchSuggestions={searchSuggestions}
        onSelectSuggestion={(p) => setActiveProduct(p)}
        onSearchSubmit={() => navigateTo('shop')}
      />

      <main className="flex-1">
        {/* HOME PAGE */}
        {activePage === 'home' && (
          <div>
            {/* Section 1: Monochrome Architectural Split Hero */}
            <section className="border-b border-neutral-200">
              <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 items-stretch">
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                  className="lg:col-span-6 px-6 sm:px-10 lg:px-12 py-14 lg:py-20 flex flex-col justify-between gap-8"
                >
                  <div className="space-y-5">
                    <div className="text-xs text-neutral-500 tracking-wide">
                      Sinchi Global Enterprises · Direct Storefront
                    </div>
                    <h1 className="text-4xl sm:text-5xl lg:text-[54px] font-editorial font-semibold text-neutral-950 leading-[1.06] text-balance">
                      Everyday Essentials, Crafted for Modern Indian Homes.
                    </h1>
                    <p className="text-sm sm:text-base text-neutral-600 leading-relaxed max-w-lg">
                      Source directly from Sinchi Global Enterprises: handcrafted religious idols,
                      technical travel backpacks, organic baby care, and monochrome kitchenware —
                      shipped direct with GST invoicing and instant WhatsApp order updates.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-4">
                    <button
                      type="button"
                      onClick={() => navigateTo('shop')}
                      className="inline-flex items-center gap-2 px-6 py-3.5 bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 transition-colors cursor-pointer"
                    >
                      <span>Explore Collection</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => navigateTo('about')}
                      className="px-6 py-3.5 border border-neutral-300 text-neutral-950 text-xs font-semibold hover:border-neutral-950 transition-colors cursor-pointer"
                    >
                      About Sinchi
                    </button>
                  </div>
                </motion.div>

                <div className="lg:col-span-6 bg-neutral-100 border-t lg:border-t-0 lg:border-l border-neutral-200 overflow-hidden min-h-[320px]">
                  <img
                    src="/src/assets/images/hero_sinchi_collection_1797061599974.jpg"
                    alt="Sinchi Global Enterprises Curated Studio Collection"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
            </section>

            {/* Section 2: Featured Collection Grid (Dynamic from Server) */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-10">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-neutral-200 pb-6">
                <div className="space-y-1">
                  <h2 className="text-3xl font-editorial font-semibold text-neutral-950">
                    Curated Signatures
                  </h2>
                  <p className="text-xs text-neutral-500">
                    Live catalog synchronized with Sinchi warehouse inventory.
                  </p>
                </div>

                {/* Category Filter Tabs */}
                <div className="flex flex-wrap gap-1.5">
                  {ALL_CATEGORIES.slice(0, 5).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={`px-3 py-1.5 text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                        selectedCategory === cat
                          ? 'bg-neutral-950 text-white border-neutral-950'
                          : 'bg-white text-neutral-600 border-neutral-200 hover:border-neutral-400'
                      }`}
                    >
                      {cat === 'All' ? 'All Items' : cat.split('&')[0].trim()}
                    </button>
                  ))}
                </div>
              </div>

              {loadingStore ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="border border-neutral-200 h-80 bg-neutral-50 animate-pulse" />
                  ))}
                </div>
              ) : filteredProducts.length === 0 ? (
                <div className="border border-neutral-200 p-12 text-center text-sm text-neutral-500">
                  No active products in this category right now.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                  {filteredProducts.slice(0, 6).map((p) => (
                    <ProductCard
                      key={p.id}
                      product={p}
                      isWishlisted={wishlist.includes(p.id)}
                      onToggleWishlist={toggleWishlist}
                      onSelect={setActiveProduct}
                      onQuickAdd={(prod) => addToCart(prod)}
                    />
                  ))}
                </div>
              )}

              <div className="text-center pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory('All');
                    setActivePage('shop');
                  }}
                  className="px-6 py-3 border border-neutral-950 text-xs font-semibold text-neutral-950 hover:bg-neutral-950 hover:text-white transition-colors cursor-pointer"
                >
                  View Complete Catalog ({products.length} Items)
                </button>
              </div>
            </section>

            {/* Section 3: Marketplace Presence & Direct Fulfillment Trust */}
            <section className="border-t border-neutral-200 bg-neutral-50">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
                <div className="lg:col-span-6 space-y-4">
                  <div className="text-xs text-neutral-500">Omnichannel Availability</div>
                  <h2 className="text-3xl font-editorial font-semibold text-neutral-950">
                    Trusted Across India’s Leading Marketplaces
                  </h2>
                  <p className="text-sm text-neutral-600 leading-relaxed">
                    Sinchi Global Enterprises fulfills thousands of monthly orders across Amazon,
                    Flipkart, Meesho, and Myntra. Ordering directly on sinchi.shop guarantees
                    direct-from-warehouse pricing, automated WhatsApp dispatch notifications, and
                    instant GST invoicing.
                  </p>
                  <div className="flex flex-wrap gap-6 pt-3 text-sm font-semibold text-neutral-950 tracking-wide">
                    <span>Amazon</span>
                    <span className="text-neutral-300">/</span>
                    <span>Flipkart</span>
                    <span className="text-neutral-300">/</span>
                    <span>Meesho</span>
                    <span className="text-neutral-300">/</span>
                    <span>Myntra</span>
                  </div>
                </div>

                <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="bg-white border border-neutral-200 p-6 space-y-2">
                    <Truck className="w-5 h-5 text-neutral-950" />
                    <div className="text-sm font-semibold text-neutral-950">
                      Pan-India Shiprocket Express
                    </div>
                    <p className="text-xs text-neutral-600 leading-relaxed">
                      Pan-India courier dispatch via BlueDart, Delhivery, and Ekart with live AWB tracking.
                    </p>
                  </div>
                  <div className="bg-white border border-neutral-200 p-6 space-y-2">
                    <ShieldCheck className="w-5 h-5 text-neutral-950" />
                    <div className="text-sm font-semibold text-neutral-950">
                      Razorpay & Auto WhatsApp
                    </div>
                    <p className="text-xs text-neutral-600 leading-relaxed">
                      UPI, Cards, NetBanking & instant WhatsApp order updates sent straight to your phone.
                    </p>
                  </div>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* SHOP ALL CATALOG PAGE */}
        {activePage === 'shop' && (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-neutral-200 pb-6">
              <div>
                <h1 className="text-3xl sm:text-4xl font-editorial font-semibold text-neutral-950">
                  Shop All Products
                </h1>
                <p className="text-xs text-neutral-500 mt-1">
                  Showing {filteredProducts.length} live products from Sinchi Global Enterprises.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {/* Search with Suggestions */}
                <div className="relative w-full sm:w-72">
                  <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onFocus={() => setShowSuggestions(true)}
                    onBlur={() => setTimeout(() => setShowSuggestions(false), 180)}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search idols, backpacks, SKU..."
                    className="w-full border border-neutral-200 pl-9 pr-3 py-2 text-xs focus:outline-none focus:border-neutral-950"
                  />
                  {showSuggestions && searchSuggestions.length > 0 && (
                    <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-neutral-200 z-20 shadow-sm">
                      {searchSuggestions.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onMouseDown={() => {
                            setActiveProduct(s);
                            setShowSuggestions(false);
                          }}
                          className="w-full text-left px-3 py-2 text-xs hover:bg-neutral-50 flex items-center justify-between gap-2 border-b border-neutral-100 last:border-0 cursor-pointer"
                        >
                          <span className="truncate font-medium text-neutral-950">{s.name}</span>
                          <span className="font-mono text-neutral-500 shrink-0">
                            {formatINR(s.sellingPrice)}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                  className="border border-neutral-200 px-3 py-2 text-xs bg-white focus:outline-none focus:border-neutral-950"
                >
                  <option value="featured">Sort: Featured</option>
                  <option value="price-asc">Price: Low to High</option>
                  <option value="price-desc">Price: High to Low</option>
                  <option value="rating">Customer Rating</option>
                </select>
              </div>
            </div>

            {/* Category Bar */}
            <div className="flex flex-wrap gap-2">
              {ALL_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3.5 py-2 text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                    selectedCategory === cat
                      ? 'bg-neutral-950 text-white border-neutral-950'
                      : 'bg-white text-neutral-600 border-neutral-200 hover:border-neutral-400'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {/* Coupons Strip */}
            {coupons.length > 0 && (
              <div className="border border-neutral-200 bg-neutral-50 px-4 py-2.5 text-xs text-neutral-700 flex flex-wrap items-center gap-3">
                <span className="font-semibold text-neutral-950">Active Offers:</span>
                {coupons.map((c) => (
                  <span key={c.id} className="font-mono">
                    {c.code} ({c.description})
                  </span>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
              {filteredProducts.map((p) => (
                <ProductCard
                  key={p.id}
                  product={p}
                  isWishlisted={wishlist.includes(p.id)}
                  onToggleWishlist={toggleWishlist}
                  onSelect={setActiveProduct}
                  onQuickAdd={(prod) => addToCart(prod)}
                />
              ))}
            </div>
          </section>
        )}

        {(activePage === 'about' || activePage === 'support' || activePage === 'policy') && (
          <AboutAndSupportView initialSection={activePage} settings={settings} />
        )}

        {activePage === 'admin' && (
          <AdminDashboard onStorefrontChanged={loadStorefront} />
        )}
      </main>

      {/* Clean Monochrome Footer */}
      <footer className="border-t border-neutral-200 bg-white mt-16 no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 text-xs">
          <div className="space-y-3">
            <div className="text-lg font-editorial font-semibold text-neutral-950">
              SINCHI GLOBAL
            </div>
            <p className="text-neutral-500 leading-relaxed">
              Sinchi Global Enterprises (sinchi.shop). Multi-category retail & direct wholesale
              fulfillment across India.
            </p>
            <div className="font-mono text-neutral-700">{supportPhone}</div>
          </div>

          <div className="space-y-2">
            <div className="font-semibold text-neutral-950">Storefront</div>
            <ul className="space-y-1.5 text-neutral-600">
              <li><button type="button" onClick={() => navigateTo('home')} className="hover:text-neutral-950 cursor-pointer">Home</button></li>
              <li><button type="button" onClick={() => navigateTo('shop')} className="hover:text-neutral-950 cursor-pointer">Shop All Products</button></li>
              <li><button type="button" onClick={() => navigateTo('about')} className="hover:text-neutral-950 cursor-pointer">About Us</button></li>
              <li><button type="button" onClick={() => navigateTo('support')} className="hover:text-neutral-950 cursor-pointer">Contact & Support</button></li>
            </ul>
          </div>

          <div className="space-y-2">
            <div className="font-semibold text-neutral-950">Policies & Help</div>
            <ul className="space-y-1.5 text-neutral-600">
              <li><button type="button" onClick={() => navigateTo('policy')} className="hover:text-neutral-950 cursor-pointer">Shipping & Return Policy</button></li>
              <li><button type="button" onClick={() => navigateTo('policy')} className="hover:text-neutral-950 cursor-pointer">Privacy & Terms</button></li>
              <li><button type="button" onClick={() => navigateTo('support')} className="hover:text-neutral-950 cursor-pointer">FAQs</button></li>
            </ul>
          </div>

          <div className="space-y-2">
            <div className="font-semibold text-neutral-950">WhatsApp Concierge</div>
            <p className="text-neutral-500 leading-relaxed">
              Need bulk pricing or order support? Connect instantly with our desk.
            </p>
            <a
              href={`https://wa.me/${supportPhone.replace(/\D/g, '')}?text=${encodeURIComponent(
                'Hello Sinchi Global Enterprises (sinchi.shop), I would like product assistance.',
              )}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2 bg-neutral-950 text-white font-medium hover:bg-neutral-800"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>WhatsApp {supportPhone}</span>
            </a>
          </div>
        </div>
        <div className="border-t border-neutral-100 py-4 px-4 text-center text-[11px] text-neutral-500">
          © {new Date().getFullYear()} Sinchi Global Enterprises · sinchi.shop
        </div>
      </footer>

      {/* Modals & Drawers */}
      {activeProduct && (
        <ProductDetailModal
          product={activeProduct}
          reviews={reviews}
          isWishlisted={wishlist.includes(activeProduct.id)}
          onToggleWishlist={toggleWishlist}
          onAddToCart={addToCart}
          onReviewAdded={(rev, updatedProd) => {
            setReviews((prev) => [rev, ...prev]);
            setProducts((prev) => prev.map((p) => (p.id === updatedProd.id ? updatedProd : p)));
            setActiveProduct(updatedProd);
          }}
          onClose={() => setActiveProduct(null)}
        />
      )}

      <CartDrawer
        open={cartOpen}
        items={cart}
        settings={settings}
        onClose={() => setCartOpen(false)}
        onUpdateQty={updateCartQty}
        onRemove={removeFromCart}
        onCheckout={() => {
          setCartOpen(false);
          setCheckoutOpen(true);
        }}
      />

      {checkoutOpen && (
        <CheckoutModal
          items={cart}
          customer={null}
          settings={settings}
          onClose={() => setCheckoutOpen(false)}
          onOrderSuccess={handleOrderSuccess}
        />
      )}
    </div>
  );
}
