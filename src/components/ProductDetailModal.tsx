import { useState } from 'react';
import { Heart, MapPin, Package, ShieldCheck, Star, Truck, X } from 'lucide-react';
import type { Product, ProductReview } from '../types.ts';
import { apiRequest, formatDate, formatINR } from '../lib/api.ts';

interface ProductDetailModalProps {
  product: Product;
  reviews: ProductReview[];
  isWishlisted: boolean;
  onToggleWishlist: (productId: string) => void;
  onAddToCart: (product: Product, color: string, size: string, buyNow?: boolean) => void;
  onReviewAdded: (review: ProductReview, updatedProduct: Product) => void;
  onClose: () => void;
}

export function ProductDetailModal({
  product,
  reviews,
  isWishlisted,
  onToggleWishlist,
  onAddToCart,
  onReviewAdded,
  onClose,
}: ProductDetailModalProps) {
  const [selectedImage, setSelectedImage] = useState(0);
  const [imgError, setImgError] = useState(false);
  const [selectedColor, setSelectedColor] = useState(product.colors[0] || 'Standard');
  const [selectedSize, setSelectedSize] = useState(product.sizes[0] || 'Standard');
  const [pincode, setPincode] = useState('');
  const [pincodeInfo, setPincodeInfo] = useState<{
    serviceable: boolean;
    message?: string;
    estimatedDays?: string;
    courier?: string;
  } | null>(null);
  const [checkingPin, setCheckingPin] = useState(false);

  const [reviewerName, setReviewerName] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const outOfStock = product.status === 'Out of Stock' || product.stockQuantity <= 0;
  const prodReviews = reviews.filter((r) => r.productId === product.id);

  async function checkPincode() {
    if (!pincode.trim()) return;
    setCheckingPin(true);
    try {
      const data = await apiRequest<{
        serviceable: boolean;
        estimatedDays: string;
        courier: string;
      }>(`/api/shipping/check-pincode?pincode=${encodeURIComponent(pincode.trim())}`);
      setPincodeInfo(data);
    } catch (err) {
      setPincodeInfo({
        serviceable: false,
        message: err instanceof Error ? err.message : 'Unable to check PIN code',
      });
    } finally {
      setCheckingPin(false);
    }
  }

  async function submitReview(e: React.FormEvent) {
    e.preventDefault();
    if (!reviewComment.trim()) return;
    setSubmittingReview(true);
    try {
      const res = await apiRequest<{ review: ProductReview; product: Product }>(
        `/api/products/${product.id}/reviews`,
        {
          method: 'POST',
          body: JSON.stringify({
            customerName: reviewerName.trim() || 'Verified Buyer',
            rating: reviewRating,
            comment: reviewComment.trim(),
          }),
        },
      );
      onReviewAdded(res.review, res.product);
      setReviewerName('');
      setReviewComment('');
    } finally {
      setSubmittingReview(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white border border-neutral-200 w-full max-w-5xl max-h-[92vh] overflow-y-auto relative">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close product details"
          className="sticky top-4 float-right mr-4 mt-4 z-10 w-10 h-10 bg-white border border-neutral-200 flex items-center justify-center text-neutral-700 hover:text-neutral-950 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 p-6 sm:p-10">
          {/* Gallery Left */}
          <div className="lg:col-span-6 space-y-4">
            <div className="aspect-[4/3] bg-neutral-100 border border-neutral-200 overflow-hidden flex items-center justify-center">
              {!imgError && product.images[selectedImage] ? (
                <img
                  src={product.images[selectedImage]}
                  alt={product.name}
                  referrerPolicy="no-referrer"
                  onError={() => setImgError(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="flex flex-col items-center text-neutral-500 p-8 text-center">
                  <Package className="w-10 h-10 mb-2 stroke-[1.25]" />
                  <span className="text-sm font-medium">{product.name}</span>
                </div>
              )}
            </div>

            {product.images.length > 1 && (
              <div className="flex gap-3 overflow-x-auto">
                {product.images.map((img, i) => (
                  <button
                    key={img + i}
                    type="button"
                    onClick={() => {
                      setSelectedImage(i);
                      setImgError(false);
                    }}
                    className={`w-20 h-16 border overflow-hidden shrink-0 cursor-pointer ${
                      selectedImage === i ? 'border-neutral-950' : 'border-neutral-200'
                    }`}
                  >
                    <img
                      src={img}
                      alt={`${product.name} view ${i + 1}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}

            {product.videoUrl && (
              <div className="border border-neutral-200 p-3 text-xs flex items-center justify-between bg-neutral-50">
                <span className="text-neutral-600">Product Video Demonstration</span>
                <a
                  href={product.videoUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="font-semibold text-neutral-950 underline underline-offset-4"
                >
                  Watch Video
                </a>
              </div>
            )}
          </div>

          {/* Contiguous Purchase Module Right */}
          <div className="lg:col-span-6 space-y-6">
            <div className="space-y-2 border-b border-neutral-200 pb-5">
              <div className="text-xs text-neutral-500 flex flex-wrap items-center gap-2">
                <span>{product.brand}</span>
                <span aria-hidden="true">·</span>
                <span>{product.category}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono">SKU {product.sku}</span>
              </div>

              <h2 className="text-2xl sm:text-3xl font-editorial font-semibold text-neutral-950 leading-tight">
                {product.name}
              </h2>

              <div className="flex items-center gap-3 text-xs text-neutral-600 pt-1">
                <span className="inline-flex items-center gap-1 font-medium text-neutral-950">
                  <Star className="w-3.5 h-3.5 fill-neutral-950" />
                  <span className="tabular-nums">{product.rating}</span>
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{prodReviews.length} Verified Reviews</span>
                <span aria-hidden="true">·</span>
                <span className={outOfStock ? 'text-neutral-500 font-medium' : 'text-neutral-950 font-medium'}>
                  {outOfStock ? 'Out of Stock' : `${product.stockQuantity} Units Ready`}
                </span>
              </div>
            </div>

            <div className="flex items-baseline gap-3 tabular-nums">
              <span className="text-2xl font-semibold text-neutral-950">
                {formatINR(product.sellingPrice)}
              </span>
              {product.mrp > product.sellingPrice && (
                <>
                  <span className="text-base text-neutral-400 line-through">
                    {formatINR(product.mrp)}
                  </span>
                  <span className="text-xs font-medium text-neutral-700">
                    Save {product.discountPercent}% · Incl. {product.gstRate}% GST
                  </span>
                </>
              )}
            </div>

            <p className="text-sm text-neutral-600 leading-relaxed">{product.description}</p>

            {/* Variants */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {product.colors.length > 0 && (
                <div className="space-y-2">
                  <label className="block text-xs font-medium text-neutral-700">
                    Finish / Colour: <span className="text-neutral-950">{selectedColor}</span>
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {product.colors.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setSelectedColor(c)}
                        className={`px-3 py-1.5 text-xs border transition-colors cursor-pointer ${
                          selectedColor === c
                            ? 'border-neutral-950 bg-neutral-950 text-white'
                            : 'border-neutral-200 text-neutral-700 hover:border-neutral-400'
                        }`}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {product.sizes.length > 0 && (
                <div className="space-y-2">
                  <label className="block text-xs font-medium text-neutral-700">
                    Size / Edition: <span className="text-neutral-950">{selectedSize}</span>
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {product.sizes.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setSelectedSize(s)}
                        className={`px-3 py-1.5 text-xs border transition-colors cursor-pointer ${
                          selectedSize === s
                            ? 'border-neutral-950 bg-neutral-950 text-white'
                            : 'border-neutral-200 text-neutral-700 hover:border-neutral-400'
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Primary Actions */}
            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <button
                type="button"
                disabled={outOfStock}
                onClick={() => onAddToCart(product, selectedColor, selectedSize, false)}
                className="flex-1 py-3 px-5 border border-neutral-950 text-neutral-950 text-sm font-semibold hover:bg-neutral-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                {outOfStock ? 'Currently Out of Stock' : 'Add to Bag'}
              </button>
              <button
                type="button"
                disabled={outOfStock}
                onClick={() => onAddToCart(product, selectedColor, selectedSize, true)}
                className="flex-1 py-3 px-5 bg-neutral-950 text-white text-sm font-semibold hover:bg-neutral-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                Buy Now
              </button>
              <button
                type="button"
                onClick={() => onToggleWishlist(product.id)}
                aria-label="Toggle wishlist"
                className="px-4 py-3 border border-neutral-200 flex items-center justify-center hover:border-neutral-400 cursor-pointer"
              >
                <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-neutral-950 text-neutral-950' : ''}`} />
              </button>
            </div>

            {/* Shiprocket PIN Code Serviceability */}
            <div className="border border-neutral-200 p-4 space-y-2.5 bg-neutral-50">
              <div className="flex items-center gap-2 text-xs font-medium text-neutral-900">
                <MapPin className="w-3.5 h-3.5" />
                <span>Check Delivery Availability</span>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={6}
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value.replace(/\D/g, ''))}
                  placeholder="Enter 6-digit PIN code"
                  className="flex-1 bg-white border border-neutral-200 px-3 py-2 text-xs focus:outline-none focus:border-neutral-950 font-mono"
                />
                <button
                  type="button"
                  onClick={checkPincode}
                  disabled={checkingPin}
                  className="px-4 py-2 bg-neutral-950 text-white text-xs font-medium hover:bg-neutral-800 cursor-pointer"
                >
                  {checkingPin ? 'Checking...' : 'Check'}
                </button>
              </div>
              {pincodeInfo && (
                <div className="text-xs text-neutral-700">
                  {pincodeInfo.serviceable ? (
                    <div className="space-y-0.5">
                      <p className="font-medium text-neutral-950">
                        Estimated Delivery: {pincodeInfo.estimatedDays} via {pincodeInfo.courier}
                      </p>
                      <p className="text-neutral-500">
                        Prepaid via Razorpay (UPI, Cards, NetBanking & Wallets) eligible.
                      </p>
                    </div>
                  ) : (
                    <p className="text-red-700">{pincodeInfo.message}</p>
                  )}
                </div>
              )}
            </div>

            {/* Specifications Table */}
            <div className="border-t border-neutral-200 pt-4 space-y-2 text-xs">
              <div className="grid grid-cols-2 gap-2 py-1 border-b border-neutral-100">
                <span className="text-neutral-500">HSN Code & GST</span>
                <span className="text-neutral-950 font-mono text-right">
                  {product.hsnCode} · {product.gstRate}%
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 py-1 border-b border-neutral-100">
                <span className="text-neutral-500">Dimensions & Weight</span>
                <span className="text-neutral-950 text-right tabular-nums">
                  {product.dimensionsCm} · {product.weightKg} kg
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 py-1 border-b border-neutral-100">
                <span className="text-neutral-500 inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5" /> Warranty
                </span>
                <span className="text-neutral-950 text-right">{product.warranty}</span>
              </div>
              <div className="grid grid-cols-2 gap-2 py-1">
                <span className="text-neutral-500 inline-flex items-center gap-1.5">
                  <Truck className="w-3.5 h-3.5" /> Return Policy
                </span>
                <span className="text-neutral-950 text-right">{product.returnPolicy}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Verified Reviews Section */}
        <div className="border-t border-neutral-200 p-6 sm:p-10 bg-neutral-50 space-y-6">
          <h3 className="text-lg font-editorial font-semibold text-neutral-950">
            Customer Reviews ({prodReviews.length})
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-3">
              {prodReviews.length === 0 ? (
                <p className="text-xs text-neutral-500">No reviews yet. Be the first to review this item.</p>
              ) : (
                prodReviews.map((rev) => (
                  <div key={rev.id} className="bg-white border border-neutral-200 p-4 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-neutral-950">{rev.customerName}</span>
                      <span className="text-neutral-500">{formatDate(rev.createdAt)}</span>
                    </div>
                    <div className="flex items-center gap-1 text-neutral-950">
                      {Array.from({ length: rev.rating }).map((_, idx) => (
                        <Star key={idx} className="w-3 h-3 fill-neutral-950" />
                      ))}
                    </div>
                    <p className="text-xs text-neutral-600 leading-relaxed">{rev.comment}</p>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={submitReview} className="bg-white border border-neutral-200 p-4 space-y-3">
              <div className="text-xs font-semibold text-neutral-950">Write a Review</div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={reviewerName}
                  onChange={(e) => setReviewerName(e.target.value)}
                  placeholder="Your Name"
                  className="border border-neutral-200 px-3 py-2 text-xs focus:outline-none focus:border-neutral-950"
                />
                <select
                  value={reviewRating}
                  onChange={(e) => setReviewRating(Number(e.target.value))}
                  className="border border-neutral-200 px-3 py-2 text-xs bg-white focus:outline-none focus:border-neutral-950"
                >
                  <option value={5}>5 Stars · Excellent</option>
                  <option value={4}>4 Stars · Very Good</option>
                  <option value={3}>3 Stars · Good</option>
                  <option value={2}>2 Stars · Fair</option>
                  <option value={1}>1 Star · Poor</option>
                </select>
              </div>
              <textarea
                rows={3}
                required
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder="Share build quality, packaging, or delivery feedback..."
                className="w-full border border-neutral-200 px-3 py-2 text-xs focus:outline-none focus:border-neutral-950"
              />
              <button
                type="submit"
                disabled={submittingReview}
                className="px-4 py-2 bg-neutral-950 text-white text-xs font-medium hover:bg-neutral-800 cursor-pointer"
              >
                {submittingReview ? 'Submitting...' : 'Post Review'}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
