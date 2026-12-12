import { useState } from 'react';
import { CheckCircle2, CreditCard, ExternalLink, Lock, MessageSquare, X } from 'lucide-react';
import type { Address, CustomerProfile, Order, PublicStoreSettings, WhatsAppLog } from '../types.ts';
import type { CartItem } from './CartDrawer.tsx';
import { apiRequest, downloadTextFile, formatINR, generateGstInvoiceHtml } from '../lib/api.ts';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

interface CheckoutModalProps {
  items: CartItem[];
  customer: CustomerProfile | null;
  settings: PublicStoreSettings | null;
  onClose: () => void;
  onOrderSuccess: (order: Order) => void;
}

export function CheckoutModal({
  items,
  customer,
  settings,
  onClose,
  onOrderSuccess,
}: CheckoutModalProps) {
  const defaultAddr = customer?.addresses?.[0];

  const [fullName, setFullName] = useState(defaultAddr?.fullName || customer?.name || '');
  const [email, setEmail] = useState(customer?.email || '');
  const [phone, setPhone] = useState(defaultAddr?.phone || customer?.phone || '');
  const [line1, setLine1] = useState(defaultAddr?.line1 || '');
  const [city, setCity] = useState(defaultAddr?.city || '');
  const [stateName, setStateName] = useState(defaultAddr?.state || '');
  const [pincode, setPincode] = useState(defaultAddr?.pincode || '');
  const [savedAddresses] = useState<Address[]>(customer?.addresses || []);

  const [couponCode, setCouponCode] = useState('');
  const [couponDiscount, setCouponDiscount] = useState(0);
  const [couponMessage, setCouponMessage] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Razorpay Simulator step when secret isn't set in .env yet
  const [simGatewayData, setSimGatewayData] = useState<{
    razorpayOrderId: string;
    amountInr: number;
  } | null>(null);
  const [simMethodChoice, setSimMethodChoice] = useState<'UPI' | 'Card' | 'NetBanking' | 'Wallet'>('UPI');

  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);
  const [whatsappLog, setWhatsappLog] = useState<WhatsAppLog | null>(null);
  const [merchantWhatsappLog, setMerchantWhatsappLog] = useState<WhatsAppLog | null>(null);

  const subtotal = items.reduce((s, i) => s + i.product.sellingPrice * i.quantity, 0);
  const discounted = Math.max(0, subtotal - couponDiscount);
  const freeThreshold = settings?.freeShippingThreshold ?? 999;
  const shipping =
    discounted >= freeThreshold ? 0 : (settings?.flatShippingFee ?? 79);
  const total = discounted + shipping;

  async function applyCoupon() {
    setCouponMessage('');
    if (!couponCode.trim()) return;
    try {
      const res = await apiRequest<{ valid: boolean; discountAmount: number; coupon: { code: string } }>(
        '/api/coupons/validate',
        {
          method: 'POST',
          body: JSON.stringify({ code: couponCode.trim(), subtotal }),
        },
      );
      setCouponDiscount(res.discountAmount);
      setCouponMessage(`Applied ${res.coupon.code}: -${formatINR(res.discountAmount)}`);
    } catch (err) {
      setCouponDiscount(0);
      setCouponMessage(err instanceof Error ? err.message : 'Invalid coupon');
    }
  }

  function selectSavedAddress(addr: Address) {
    setFullName(addr.fullName);
    setPhone(addr.phone);
    setLine1(addr.line1);
    setCity(addr.city);
    setStateName(addr.state);
    setPincode(addr.pincode);
  }

  async function handlePlaceOrder(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    if (!fullName.trim() || !phone.trim() || !line1.trim() || !city.trim() || !stateName.trim() || pincode.trim().length < 6) {
      setError('Please complete all delivery address fields and enter a valid 6-digit PIN code.');
      return;
    }

    const orderPayload = {
      items: items.map((i) => ({
        productId: i.product.id,
        quantity: i.quantity,
        color: i.color,
        size: i.size,
      })),
      couponCode: couponDiscount > 0 ? couponCode : '',
      customerName: fullName.trim(),
      customerEmail: email.trim(),
      customerPhone: phone.trim(),
      deliveryAddress: {
        label: 'Delivery',
        fullName: fullName.trim(),
        phone: phone.trim(),
        line1: line1.trim(),
        city: city.trim(),
        state: stateName.trim(),
        pincode: pincode.trim(),
      },
    };

    setSubmitting(true);
    try {
      // Razorpay Flow
      const rzpInit = await apiRequest<{
        mode: 'razorpay_live_sdk' | 'razorpay_test_simulator';
        keyId: string;
        razorpayOrderId: string;
        amount: number;
        currency: string;
        summary: { totalAmount: number };
      }>('/api/payments/razorpay/create-order', {
        method: 'POST',
        body: JSON.stringify({
          items: orderPayload.items,
          couponCode: orderPayload.couponCode,
          pincode: pincode.trim(),
        }),
      });

      if (rzpInit.mode === 'razorpay_live_sdk' && window.Razorpay) {
        const rzp = new window.Razorpay({
          key: rzpInit.keyId,
          amount: rzpInit.amount,
          currency: rzpInit.currency,
          name: 'Sinchi Global Enterprises',
          description: 'sinchi.shop Order Payment',
          order_id: rzpInit.razorpayOrderId,
          prefill: {
            name: fullName.trim(),
            email: email.trim(),
            contact: phone.trim(),
          },
          theme: { color: '#0A0A0A' },
          handler: async (response: {
            razorpay_order_id: string;
            razorpay_payment_id: string;
            razorpay_signature: string;
          }) => {
            try {
              const verified = await apiRequest<{
                order: Order;
                whatsappLog: WhatsAppLog;
                merchantWhatsappLog?: WhatsAppLog;
              }>(
                '/api/payments/razorpay/verify',
                {
                  method: 'POST',
                  body: JSON.stringify({
                    ...orderPayload,
                    razorpayOrderId: response.razorpay_order_id,
                    razorpayPaymentId: response.razorpay_payment_id,
                    razorpaySignature: response.razorpay_signature,
                  }),
                },
              );
              setConfirmedOrder(verified.order);
              setWhatsappLog(verified.whatsappLog);
              setMerchantWhatsappLog(verified.merchantWhatsappLog || null);
              onOrderSuccess(verified.order);
            } catch (verErr) {
              setError(verErr instanceof Error ? verErr.message : 'Payment verification failed');
            }
          },
        });
        rzp.open();
      } else {
        // Open interactive Razorpay-compatible Test Checkout Sheet
        setSimGatewayData({
          razorpayOrderId: rzpInit.razorpayOrderId,
          amountInr: rzpInit.summary.totalAmount,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Checkout failed');
    } finally {
      setSubmitting(false);
    }
  }

  async function completeSimulatedRazorpayPayment() {
    if (!simGatewayData) return;
    setSubmitting(true);
    setError('');
    try {
      const verified = await apiRequest<{
        order: Order;
        whatsappLog: WhatsAppLog;
        merchantWhatsappLog?: WhatsAppLog;
      }>(
        '/api/payments/razorpay/verify',
        {
          method: 'POST',
          body: JSON.stringify({
            razorpayOrderId: simGatewayData.razorpayOrderId,
            razorpayPaymentId: `pay_test_${Date.now()}`,
            razorpaySignature: 'simulated_test_sig',
            simulatedPaymentMethod: `Razorpay ${simMethodChoice}`,
            items: items.map((i) => ({
              productId: i.product.id,
              quantity: i.quantity,
              color: i.color,
              size: i.size,
            })),
            couponCode: couponDiscount > 0 ? couponCode : '',
            customerName: fullName.trim(),
            customerEmail: email.trim(),
            customerPhone: phone.trim(),
            deliveryAddress: {
              label: 'Delivery',
              fullName: fullName.trim(),
              phone: phone.trim(),
              line1: line1.trim(),
              city: city.trim(),
              state: stateName.trim(),
              pincode: pincode.trim(),
            },
          }),
        },
      );
      setSimGatewayData(null);
      setConfirmedOrder(verified.order);
      setWhatsappLog(verified.whatsappLog);
      setMerchantWhatsappLog(verified.merchantWhatsappLog || null);
      onOrderSuccess(verified.order);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment verification failed');
    } finally {
      setSubmitting(false);
    }
  }

  function handleDownloadInvoice() {
    if (!confirmedOrder) return;
    const html = generateGstInvoiceHtml(
      confirmedOrder,
      settings?.businessName || 'Sinchi Global Enterprises',
      settings?.gstin || '07AABCS9182K1Z8',
      settings?.warehouseAddress || 'New Delhi, India',
    );
    downloadTextFile(`${confirmedOrder.orderNumber}-gst-invoice.html`, html, 'text/html');
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white border border-neutral-200 w-full max-w-4xl max-h-[92vh] overflow-y-auto relative">
        <div className="p-6 border-b border-neutral-200 flex items-center justify-between">
          <div>
            <h2 className="text-xl font-editorial font-semibold text-neutral-950">
              {confirmedOrder ? 'Order Confirmed' : 'Secure Checkout · sinchi.shop'}
            </h2>
            <p className="text-xs text-neutral-500">
              {confirmedOrder
                ? `Order #${confirmedOrder.orderNumber} · Automated WhatsApp notification dispatched`
                : 'Encrypted Razorpay Checkout · UPI, Cards, NetBanking & Wallets'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close checkout"
            className="p-2 text-neutral-600 hover:text-neutral-950 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* ORDER CONFIRMED + AUTOMATIC WHATSAPP CLIENT DISPATCH RECEIPT */}
        {confirmedOrder ? (
          <div className="p-6 sm:p-8 space-y-6">
            <div className="border border-neutral-950 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-neutral-50">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-neutral-950 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="text-sm font-semibold text-neutral-950">
                    Order #{confirmedOrder.orderNumber} Confirmed — Preparing Shipment
                  </div>
                  <div className="text-xs text-neutral-600 tabular-nums">
                    AWB: {confirmedOrder.awbNumber} · Courier: {confirmedOrder.shippingPartner} · Est. Delivery:{' '}
                    {confirmedOrder.expectedDeliveryDate}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={handleDownloadInvoice}
                className="px-4 py-2 border border-neutral-950 text-xs font-semibold text-neutral-950 hover:bg-neutral-950 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Download GST Invoice
              </button>
            </div>

            {/* Sinchi Business WhatsApp (+91 8178113522) Paid Order Dispatch */}
            {merchantWhatsappLog && (
              <div className="border border-neutral-950 p-5 space-y-3 bg-white">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-2 text-sm font-semibold text-neutral-950">
                    <MessageSquare className="w-4 h-4" />
                    <span>
                      Sinchi Business WhatsApp Alert ({merchantWhatsappLog.dispatchMode})
                    </span>
                  </div>
                  <span className="text-xs font-mono text-neutral-950 font-semibold">
                    To: +91 8178113522
                  </span>
                </div>
                <pre className="bg-neutral-50 border border-neutral-200 p-3 text-xs text-neutral-700 whitespace-pre-wrap font-sans leading-relaxed">
                  {merchantWhatsappLog.message}
                </pre>
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <span className="text-xs text-neutral-500">
                    {merchantWhatsappLog.dispatchMode === 'Cloud API'
                      ? 'Paid order receipt sent automatically to +91 8178113522 via WhatsApp Cloud API.'
                      : 'Click to send this paid order & Razorpay receipt to Sinchi WhatsApp (+91 8178113522).'}
                  </span>
                  <a
                    href={merchantWhatsappLog.whatsappUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800"
                  >
                    <span>Send Message to +91 8178113522</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            )}

            {/* Automated Client WhatsApp Dispatch Box */}
            <div className="border border-neutral-200 p-5 space-y-3">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-neutral-950">
                  <MessageSquare className="w-4 h-4" />
                  <span>
                    Client WhatsApp Confirmation ({whatsappLog?.dispatchMode || 'Auto-Dispatched'})
                  </span>
                </div>
                <span className="text-xs font-mono text-neutral-600">
                  To: +91 {confirmedOrder.customerPhone}
                </span>
              </div>
              <pre className="bg-neutral-50 border border-neutral-200 p-3 text-xs text-neutral-700 whitespace-pre-wrap font-sans leading-relaxed">
                {whatsappLog?.message}
              </pre>
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <span className="text-xs text-neutral-500">
                  Order details, AWB tracking & support (+91 8178113522) prepared for the client.
                </span>
                <a
                  href={confirmedOrder.whatsappAutoUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 border border-neutral-950 text-neutral-950 text-xs font-medium hover:bg-neutral-950 hover:text-white transition-colors"
                >
                  <span>Open Client WhatsApp</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="px-6 py-2.5 bg-neutral-950 text-white text-xs font-semibold cursor-pointer"
              >
                Return to Storefront
              </button>
            </div>
          </div>
        ) : simGatewayData ? (
          /* Interactive Razorpay Test Gateway Sheet */
          <div className="p-6 sm:p-10 max-w-md mx-auto space-y-5">
            <div className="border border-neutral-950 p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-neutral-200 pb-3">
                <div>
                  <div className="text-xs text-neutral-500">Razorpay Checkout · Test Mode</div>
                  <div className="text-base font-semibold text-neutral-950">Sinchi Global Enterprises</div>
                </div>
                <div className="text-lg font-bold tabular-nums text-neutral-950">
                  {formatINR(simGatewayData.amountInr)}
                </div>
              </div>

              <div className="text-xs text-neutral-500 font-mono">
                Order Ref: {simGatewayData.razorpayOrderId}
              </div>

              <div className="space-y-2">
                <div className="text-xs font-medium text-neutral-700">Select Payment Instrument</div>
                <div className="grid grid-cols-2 gap-2">
                  {(['UPI', 'Card', 'NetBanking', 'Wallet'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setSimMethodChoice(m)}
                      className={`py-2.5 px-3 text-xs font-medium border cursor-pointer ${
                        simMethodChoice === m
                          ? 'border-neutral-950 bg-neutral-950 text-white'
                          : 'border-neutral-200 text-neutral-700 hover:border-neutral-400'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              {error && <p className="text-xs text-red-700">{error}</p>}

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSimGatewayData(null)}
                  className="flex-1 py-2.5 border border-neutral-200 text-xs font-medium text-neutral-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={completeSimulatedRazorpayPayment}
                  className="flex-1 py-2.5 bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 cursor-pointer"
                >
                  {submitting ? 'Verifying...' : `Authorize ${formatINR(simGatewayData.amountInr)}`}
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* Standard Checkout Form */
          <form onSubmit={handlePlaceOrder} className="grid grid-cols-1 lg:grid-cols-12 gap-8 p-6 sm:p-8">
            <div className="lg:col-span-7 space-y-5">
              {savedAddresses.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-medium text-neutral-700">Saved Delivery Addresses</div>
                  <div className="flex flex-wrap gap-2">
                    {savedAddresses.map((addr) => (
                      <button
                        key={addr.id}
                        type="button"
                        onClick={() => selectSavedAddress(addr)}
                        className="px-3 py-1.5 text-xs border border-neutral-200 hover:border-neutral-950 cursor-pointer"
                      >
                        {addr.label}: {addr.city} ({addr.pincode})
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-neutral-950">1. Customer & WhatsApp Details</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    required
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Full Name *"
                    className="border border-neutral-200 px-3 py-2.5 text-xs focus:outline-none focus:border-neutral-950"
                  />
                  <input
                    required
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="WhatsApp Mobile (+91) *"
                    className="border border-neutral-200 px-3 py-2.5 text-xs focus:outline-none focus:border-neutral-950 font-mono"
                  />
                </div>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email Address (for GST Invoice)"
                  className="w-full border border-neutral-200 px-3 py-2.5 text-xs focus:outline-none focus:border-neutral-950"
                />
              </div>

              <div className="space-y-3 pt-2">
                <h3 className="text-sm font-semibold text-neutral-950">2. Shipping Address</h3>
                <input
                  required
                  type="text"
                  value={line1}
                  onChange={(e) => setLine1(e.target.value)}
                  placeholder="House / Flat / Street / Landmark *"
                  className="w-full border border-neutral-200 px-3 py-2.5 text-xs focus:outline-none focus:border-neutral-950"
                />
                <div className="grid grid-cols-3 gap-3">
                  <input
                    required
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="City *"
                    className="border border-neutral-200 px-3 py-2.5 text-xs focus:outline-none focus:border-neutral-950"
                  />
                  <input
                    required
                    type="text"
                    value={stateName}
                    onChange={(e) => setStateName(e.target.value)}
                    placeholder="State *"
                    className="border border-neutral-200 px-3 py-2.5 text-xs focus:outline-none focus:border-neutral-950"
                  />
                  <input
                    required
                    type="text"
                    maxLength={6}
                    value={pincode}
                    onChange={(e) => setPincode(e.target.value.replace(/\D/g, ''))}
                    placeholder="PIN Code *"
                    className="border border-neutral-200 px-3 py-2.5 text-xs focus:outline-none focus:border-neutral-950 font-mono"
                  />
                </div>
              </div>

              <div className="space-y-3 pt-2">
                <h3 className="text-sm font-semibold text-neutral-950">3. Payment Method</h3>
                <div className="p-4 border border-neutral-950 bg-neutral-950 text-white space-y-1">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span>Razorpay Secure Checkout</span>
                    <CreditCard className="w-4 h-4" />
                  </div>
                  <div className="text-[11px] text-neutral-300">
                    UPI, Credit/Debit Cards, NetBanking & Digital Wallets
                  </div>
                </div>
              </div>

              {error && <p className="text-xs text-red-700 font-medium">{error}</p>}
            </div>

            {/* Order Summary Right */}
            <div className="lg:col-span-5 bg-neutral-50 border border-neutral-200 p-5 space-y-4 h-fit">
              <h3 className="text-sm font-semibold text-neutral-950">Order Summary</h3>
              <div className="space-y-3 max-h-48 overflow-y-auto">
                {items.map((item) => (
                  <div
                    key={`${item.product.id}-${item.color}-${item.size}`}
                    className="flex items-center justify-between text-xs gap-3"
                  >
                    <div className="truncate">
                      <span className="font-medium text-neutral-950">{item.product.name}</span>
                      <span className="text-neutral-500"> × {item.quantity}</span>
                    </div>
                    <span className="font-medium tabular-nums shrink-0">
                      {formatINR(item.product.sellingPrice * item.quantity)}
                    </span>
                  </div>
                ))}
              </div>

              {/* Coupon Box */}
              <div className="pt-2 border-t border-neutral-200 space-y-1.5">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                    placeholder="Coupon (e.g. SINCHI10)"
                    className="flex-1 bg-white border border-neutral-200 px-3 py-2 text-xs font-mono focus:outline-none focus:border-neutral-950"
                  />
                  <button
                    type="button"
                    onClick={applyCoupon}
                    className="px-3 py-2 bg-neutral-950 text-white text-xs font-medium cursor-pointer"
                  >
                    Apply
                  </button>
                </div>
                {couponMessage && <div className="text-xs text-neutral-700">{couponMessage}</div>}
              </div>

              <div className="space-y-2 pt-2 border-t border-neutral-200 text-xs tabular-nums">
                <div className="flex justify-between text-neutral-600">
                  <span>Subtotal (Incl. GST)</span>
                  <span>{formatINR(subtotal)}</span>
                </div>
                {couponDiscount > 0 && (
                  <div className="flex justify-between text-neutral-950 font-medium">
                    <span>Coupon Discount</span>
                    <span>-{formatINR(couponDiscount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-neutral-600">
                  <span>Shipping</span>
                  <span>{shipping === 0 ? 'Complimentary' : formatINR(shipping)}</span>
                </div>
                <div className="flex justify-between text-base font-semibold text-neutral-950 pt-2 border-t border-neutral-200">
                  <span>Total Payable</span>
                  <span>{formatINR(total)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3.5 bg-neutral-950 text-white text-sm font-semibold hover:bg-neutral-800 transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>
                  {submitting
                    ? 'Processing...'
                    : `Pay ${formatINR(total)} via Razorpay`}
                </span>
              </button>

              <p className="text-[11px] text-neutral-500 text-center">
                Instant WhatsApp confirmation & AWB tracking will be sent to your mobile automatically.
              </p>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
