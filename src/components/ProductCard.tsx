import { useState } from 'react';
import { Heart, Package, Plus } from 'lucide-react';
import type { Product } from '../types.ts';
import { formatINR } from '../lib/api.ts';

interface ProductCardProps {
  product: Product;
  isWishlisted: boolean;
  onToggleWishlist: (productId: string) => void;
  onSelect: (product: Product) => void;
  onQuickAdd: (product: Product) => void;
}

export function ProductCard({
  product,
  isWishlisted,
  onToggleWishlist,
  onSelect,
  onQuickAdd,
}: ProductCardProps) {
  const [imgError, setImgError] = useState(false);
  const outOfStock = product.status === 'Out of Stock' || product.stockQuantity <= 0;

  return (
    <article className="group flex flex-col bg-white border border-neutral-200 transition-transform duration-200 hover:-translate-y-0.5 hover:border-neutral-400">
      <div
        onClick={() => onSelect(product)}
        className="relative aspect-[4/3] w-full bg-neutral-100 overflow-hidden cursor-pointer"
      >
        {!imgError && product.images[0] ? (
          <img
            src={product.images[0]}
            alt={product.name}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center bg-neutral-100 text-neutral-500 p-6 text-center">
            <Package className="w-8 h-8 mb-2 stroke-[1.25]" />
            <span className="text-xs font-medium text-neutral-700 line-clamp-2">{product.name}</span>
          </div>
        )}

        <button
          type="button"
          aria-label={isWishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
          onClick={(e) => {
            e.stopPropagation();
            onToggleWishlist(product.id);
          }}
          className="absolute top-3 right-3 w-9 h-9 bg-white/95 border border-neutral-200 flex items-center justify-center text-neutral-700 hover:text-neutral-950 transition-colors cursor-pointer"
        >
          <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-neutral-950 text-neutral-950' : ''}`} />
        </button>

        {outOfStock && (
          <div className="absolute bottom-3 left-3 bg-neutral-950 text-white px-2.5 py-1 text-[11px] font-medium tracking-wide">
            Out of Stock
          </div>
        )}
      </div>

      <div className="p-5 flex-1 flex flex-col justify-between gap-4">
        <div className="space-y-1.5">
          {/* Clean unboxed metadata with typographic separator */}
          <div className="text-xs text-neutral-500 flex items-center gap-1.5 truncate">
            <span>{product.brand}</span>
            <span aria-hidden="true">·</span>
            <span className="truncate">{product.category}</span>
          </div>

          <h3
            onClick={() => onSelect(product)}
            className="text-base font-semibold text-neutral-950 leading-snug line-clamp-2 cursor-pointer hover:underline underline-offset-4"
          >
            {product.name}
          </h3>
        </div>

        <div className="pt-2 border-t border-neutral-100 flex items-center justify-between gap-3">
          <div className="flex items-baseline gap-2 tabular-nums">
            <span className="text-base font-semibold text-neutral-950">
              {formatINR(product.sellingPrice)}
            </span>
            {product.mrp > product.sellingPrice && (
              <span className="text-xs text-neutral-400 line-through">
                {formatINR(product.mrp)}
              </span>
            )}
          </div>

          <button
            type="button"
            disabled={outOfStock}
            onClick={() => onQuickAdd(product)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              outOfStock
                ? 'bg-neutral-100 text-neutral-400 cursor-not-allowed'
                : 'bg-neutral-950 text-white hover:bg-neutral-800 cursor-pointer'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{outOfStock ? 'Unavailable' : 'Add'}</span>
          </button>
        </div>
      </div>
    </article>
  );
}
