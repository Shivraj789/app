import { useState } from 'react';
import { Menu, Search, ShoppingBag, X } from 'lucide-react';
import type { Product, PublicStoreSettings } from '../types.ts';
import { formatINR } from '../lib/api.ts';

export type ActivePage =
  | 'home'
  | 'shop'
  | 'about'
  | 'support'
  | 'admin'
  | 'policy';

interface NavbarProps {
  activePage: ActivePage;
  onNavigate: (page: ActivePage) => void;
  cartCount: number;
  onOpenCart: () => void;
  settings: PublicStoreSettings | null;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  searchSuggestions: Product[];
  onSelectSuggestion: (p: Product) => void;
  onSearchSubmit: () => void;
}

export function Navbar({
  activePage,
  onNavigate,
  cartCount,
  onOpenCart,
  settings,
  searchQuery,
  onSearchChange,
  searchSuggestions,
  onSelectSuggestion,
  onSearchSubmit,
}: NavbarProps) {
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);

  const navItems: { id: ActivePage; label: string }[] = [
    { id: 'home', label: 'Home' },
    { id: 'shop', label: 'Shop' },
    { id: 'about', label: 'About' },
    { id: 'support', label: 'Support' },
  ];

  const showBanner = Boolean(settings?.bannerActive && settings?.bannerText && !bannerDismissed);

  return (
    <div className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-neutral-200 no-print">
      {showBanner && (
        <div className="bg-neutral-950 text-white px-4 py-1.5 text-xs flex items-center justify-center relative">
          <span className="truncate max-w-3xl text-center font-medium tracking-wide">
            {settings?.bannerText}
          </span>
          <button
            type="button"
            onClick={() => setBannerDismissed(true)}
            aria-label="Dismiss announcement"
            className="absolute right-3 p-1 text-neutral-400 hover:text-white transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Strictly 3-Zone Top Bar Contract */}
      <header className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => {
            onNavigate('home');
            setMobileMenuOpen(false);
          }}
          className="text-xl sm:text-2xl font-editorial font-semibold tracking-tight text-neutral-950 whitespace-nowrap shrink-0 cursor-pointer"
        >
          SINCHI
        </button>

        {/* Zone 2: concise nav links + live search bar */}
        <div className="hidden md:flex items-center gap-6 flex-1 justify-center max-w-2xl">
          <nav className="flex items-center gap-6 text-sm font-medium text-neutral-600 shrink-0">
            {navItems.map((item) => {
              const isActive = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={`whitespace-nowrap shrink-0 py-1 border-b transition-colors cursor-pointer ${
                    isActive
                      ? 'text-neutral-950 border-neutral-950'
                      : 'border-transparent hover:text-neutral-950 hover:border-neutral-300'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              setShowDropdown(false);
              onSearchSubmit();
            }}
            className="relative flex-1 max-w-xs"
          >
            <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onFocus={() => setShowDropdown(true)}
              onBlur={() => setTimeout(() => setShowDropdown(false), 180)}
              onChange={(e) => {
                onSearchChange(e.target.value);
                setShowDropdown(true);
              }}
              placeholder="Search products, SKU..."
              className="w-full border border-neutral-200 bg-neutral-50 pl-8 pr-3 py-1.5 text-xs focus:bg-white focus:outline-none focus:border-neutral-950"
            />
            {showDropdown && searchSuggestions.length > 0 && (
              <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-neutral-200 shadow-md z-30">
                {searchSuggestions.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onMouseDown={() => {
                      setShowDropdown(false);
                      onSelectSuggestion(s);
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
          </form>
        </div>

        {/* Zone 3: 1 Primary Action + mobile menu trigger */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenCart}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-neutral-950 hover:bg-neutral-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span className="tabular-nums">Bag ({cartCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            className="md:hidden p-2 border border-neutral-200 text-neutral-950 hover:bg-neutral-50"
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {mobileMenuOpen && (
        <div className="md:hidden border-t border-neutral-200 bg-white px-4 py-3 flex flex-col gap-2">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setMobileMenuOpen(false);
              onSearchSubmit();
            }}
            className="relative mb-1"
          >
            <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search products, SKU..."
              className="w-full border border-neutral-200 pl-8 pr-3 py-2 text-xs focus:outline-none focus:border-neutral-950"
            />
          </form>
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onNavigate(item.id);
                setMobileMenuOpen(false);
              }}
              className={`text-left py-2 text-sm font-medium ${
                activePage === item.id ? 'text-neutral-950 font-semibold' : 'text-neutral-600'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
