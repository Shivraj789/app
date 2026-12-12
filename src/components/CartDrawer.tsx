import { Minus, Plus, Trash2, X } from 'lucide-react';
import type { Product, PublicStoreSettings } from '../types.ts';
import { formatINR } from '../lib/api.ts';

export interface CartItem {
  product: Product;
  color: string;
  size: string;
  quantity: number;
}

interface CartDrawerProps {
  open: boolean;
  items: CartItem[];
  settings: PublicStoreSettings | null;
  onClose: () => void;
  onUpdateQty: (productId: string, color: string, size: string, delta: number) => void;
  onRemove: (productId: string, color: string, size: string) => void;
  onCheckout: () => void;
}

export function CartDrawer({
  open,
  items,
  settings,
  onClose,
  onUpdateQty,
  onRemove,
  onCheckout,
}: CartDrawerProps) {
  if (!open) return null;

  const subtotal = items.reduce((s, item) => s + item.product.sellingPrice * item.quantity, 0);
  const freeThreshold = settings?.freeShippingThreshold ?? 999;
  const remainingForFree = Math.max(0, freeThreshold - subtotal);

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-[2px]">
      <div className="bg-white w-full max-w-md h-full flex flex-col border-l border-neutral-200">
        <div className="p-5 border-b border-neutral-200 flex items-center justify-between">
          <h2 className="text-lg font-editorial font-semibold text-neutral-950">
            Shopping Bag ({items.reduce((s, i) => s + i.quantity, 0)})
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close bag"
            className="p-2 text-neutral-600 hover:text-neutral-950 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-2.5 bg-neutral-50 border-b border-neutral-200 text-xs text-neutral-600">
          {remainingForFree === 0
            ? 'Your order qualifies for complimentary express delivery.'
            : `Add ${formatINR(remainingForFree)} more for complimentary express delivery.`}
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {items.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <p className="text-sm text-neutral-500">Your shopping bag is currently empty.</p>
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 bg-neutral-950 text-white text-xs font-medium cursor-pointer"
              >
                Continue Shopping
              </button>
            </div>
          ) : (
            items.map((item) => (
              <div
                key={`${item.product.id}-${item.color}-${item.size}`}
                className="flex gap-4 pb-4 border-b border-neutral-100"
              >
                <img
                  src={item.product.images[0]}
                  alt={item.product.name}
                  referrerPolicy="no-referrer"
                  className="w-20 h-20 object-cover bg-neutral-100 border border-neutral-200 shrink-0"
                />
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="text-sm font-medium text-neutral-950 truncate">
                    {item.product.name}
                  </div>
                  <div className="text-xs text-neutral-500">
                    {item.color} · {item.size}
                  </div>
                  <div className="text-xs font-semibold text-neutral-950 tabular-nums">
                    {formatINR(item.product.sellingPrice)}
                  </div>
                  <div className="flex items-center justify-between pt-2">
                    <div className="inline-flex items-center border border-neutral-200">
                      <button
                        type="button"
                        onClick={() => onUpdateQty(item.product.id, item.color, item.size, -1)}
                        className="p-1.5 text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                        aria-label="Decrease quantity"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="px-3 text-xs font-medium tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => onUpdateQty(item.product.id, item.color, item.size, 1)}
                        className="p-1.5 text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                        aria-label="Increase quantity"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemove(item.product.id, item.color, item.size)}
                      className="text-neutral-400 hover:text-neutral-950 p-1 cursor-pointer"
                      aria-label="Remove item"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {items.length > 0 && (
          <div className="p-5 border-t border-neutral-200 space-y-4 bg-white">
            <div className="flex items-center justify-between text-sm">
              <span className="text-neutral-600">Subtotal (Inclusive of GST)</span>
              <span className="text-lg font-semibold text-neutral-950 tabular-nums">
                {formatINR(subtotal)}
              </span>
            </div>
            <button
              type="button"
              onClick={onCheckout}
              className="w-full py-3.5 bg-neutral-950 text-white text-sm font-semibold hover:bg-neutral-800 transition-colors cursor-pointer"
            >
              Proceed to Checkout
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
