import { useEffect, useState } from 'react';
import { FileText, LogOut, MapPin, Package, RotateCcw, Truck } from 'lucide-react';
import type {
  Address,
  CustomerProfile,
  Order,
  Product,
  PublicStoreSettings,
  ReturnRequest,
} from '../types.ts';
import { apiRequest, downloadTextFile, formatDate, formatINR, generateGstInvoiceHtml } from '../lib/api.ts';

interface CustomerAccountViewProps {
  customerToken: string | null;
  customer: CustomerProfile | null;
  wishlistIds: string[];
  products: Product[];
  settings: PublicStoreSettings | null;
  onLoginSuccess: (token: string, customer: CustomerProfile) => void;
  onLogout: () => void;
  onSelectProduct: (p: Product) => void;
}

export function CustomerAccountView({
  customerToken,
  customer,
  wishlistIds,
  products,
  settings,
  onLoginSuccess,
  onLogout,
  onSelectProduct,
}: CustomerAccountViewProps) {
  const [identifier, setIdentifier] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpPreview, setOtpPreview] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [authError, setAuthError] = useState('');
  const [loadingAuth, setLoadingAuth] = useState(false);

  const [orders, setOrders] = useState<Order[]>([]);
  const [returns, setReturns] = useState<ReturnRequest[]>([]);
  const [addresses, setAddresses] = useState<Address[]>(customer?.addresses || []);
  const [activeTab, setActiveTab] = useState<'orders' | 'returns' | 'addresses' | 'wishlist'>('orders');

  // Return modal state
  const [returnOrder, setReturnOrder] = useState<Order | null>(null);
  const [returnType, setReturnType] = useState<'Return' | 'Replacement'>('Return');
  const [returnReason, setReturnReason] = useState('');
  const [returnImg, setReturnImg] = useState('');

  // New Address state
  const [addrLabel, setAddrLabel] = useState('Home');
  const [addrLine1, setAddrLine1] = useState('');
  const [addrCity, setAddrCity] = useState('');
  const [addrState, setAddrState] = useState('');
  const [addrPin, setAddrPin] = useState('');

  async function refreshAccountData(token: string) {
    try {
      const res = await apiRequest<{
        customer: CustomerProfile;
        orders: Order[];
        returns: ReturnRequest[];
      }>('/api/customer/me', {}, token);
      setOrders(res.orders);
      setReturns(res.returns);
      setAddresses(res.customer.addresses);
    } catch {
      // Token expired or invalid
    }
  }

  useEffect(() => {
    if (customerToken) {
      refreshAccountData(customerToken);
    }
  }, [customerToken]);

  async function handleRequestOtp(e: React.FormEvent) {
    e.preventDefault();
    setAuthError('');
    setLoadingAuth(true);
    try {
      const res = await apiRequest<{ sent: boolean; otpPreview: string }>('/api/auth/request-otp', {
        method: 'POST',
        body: JSON.stringify({ identifier: identifier.trim() }),
      });
      setOtpSent(true);
      setOtpPreview(res.otpPreview);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to send OTP');
    } finally {
      setLoadingAuth(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setAuthError('');
    setLoadingAuth(true);
    try {
      const res = await apiRequest<{ token: string; customer: CustomerProfile }>(
        '/api/auth/verify-otp',
        {
          method: 'POST',
          body: JSON.stringify({
            identifier: identifier.trim(),
            code: otpCode.trim(),
            name: nameInput.trim(),
          }),
        },
      );
      onLoginSuccess(res.token, res.customer);
      refreshAccountData(res.token);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Verification failed');
    } finally {
      setLoadingAuth(false);
    }
  }

  async function handleCancelOrder(orderId: string) {
    try {
      await apiRequest(`/api/orders/${orderId}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Cancelled via My Orders' }),
      });
      if (customerToken) refreshAccountData(customerToken);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Cancellation failed');
    }
  }

  async function handleReturnSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!returnOrder) return;
    await apiRequest('/api/returns', {
      method: 'POST',
      body: JSON.stringify({
        orderId: returnOrder.id,
        sku: returnOrder.items[0]?.sku,
        type: returnType,
        reason: returnReason,
        customerImageUrl: returnImg.trim(),
      }),
    });
    setReturnOrder(null);
    setReturnReason('');
    setReturnImg('');
    if (customerToken) refreshAccountData(customerToken);
    setActiveTab('returns');
  }

  async function handleAddAddress(e: React.FormEvent) {
    e.preventDefault();
    if (!customerToken) return;
    const res = await apiRequest<{ addresses: Address[] }>(
      '/api/customer/addresses',
      {
        method: 'POST',
        body: JSON.stringify({
          label: addrLabel,
          fullName: customer?.name || '',
          phone: customer?.phone || '',
          line1: addrLine1,
          city: addrCity,
          state: addrState,
          pincode: addrPin,
        }),
      },
      customerToken,
    );
    setAddresses(res.addresses);
    setAddrLine1('');
    setAddrCity('');
    setAddrState('');
    setAddrPin('');
  }

  const wishlistedProducts = products.filter((p) => wishlistIds.includes(p.id));

  if (!customerToken || !customer) {
    return (
      <section className="max-w-lg mx-auto px-4 py-16">
        <div className="border border-neutral-200 p-8 space-y-6 bg-white">
          <div className="space-y-1">
            <h1 className="text-2xl font-editorial font-semibold text-neutral-950">
              Customer Account & OTP Sign In
            </h1>
            <p className="text-xs text-neutral-500">
              Sign in with your mobile number or email to manage orders, GST invoices, returns, and addresses.
            </p>
          </div>

          {!otpSent ? (
            <form onSubmit={handleRequestOtp} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-neutral-700">
                  Mobile Number or Email
                </label>
                <input
                  required
                  type="text"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="e.g. 9876543210 or name@example.com"
                  className="w-full border border-neutral-200 px-3.5 py-2.5 text-sm focus:outline-none focus:border-neutral-950"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-neutral-700">
                  Full Name (for new accounts)
                </label>
                <input
                  type="text"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  placeholder="Your Name"
                  className="w-full border border-neutral-200 px-3.5 py-2.5 text-sm focus:outline-none focus:border-neutral-950"
                />
              </div>
              {authError && <p className="text-xs text-red-700">{authError}</p>}
              <button
                type="submit"
                disabled={loadingAuth}
                className="w-full py-3 bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 cursor-pointer"
              >
                {loadingAuth ? 'Sending OTP...' : 'Send Verification OTP'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div className="bg-neutral-50 border border-neutral-200 p-3 text-xs text-neutral-700">
                Verification OTP generated for <strong>{identifier}</strong>.{' '}
                <span className="font-mono font-semibold text-neutral-950">Code: {otpPreview}</span>
              </div>
              <input
                required
                type="text"
                maxLength={6}
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                placeholder="Enter 6-digit OTP"
                className="w-full border border-neutral-200 px-3.5 py-2.5 text-sm font-mono tracking-widest focus:outline-none focus:border-neutral-950"
              />
              {authError && <p className="text-xs text-red-700">{authError}</p>}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setOtpSent(false)}
                  className="flex-1 py-2.5 border border-neutral-200 text-xs font-medium cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={loadingAuth}
                  className="flex-1 py-2.5 bg-neutral-950 text-white text-xs font-semibold cursor-pointer"
                >
                  {loadingAuth ? 'Verifying...' : 'Verify & Sign In'}
                </button>
              </div>
            </form>
          )}
        </div>
      </section>
    );
  }

  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-neutral-200 pb-6">
        <div>
          <h1 className="text-3xl font-editorial font-semibold text-neutral-950">
            Welcome, {customer.name}
          </h1>
          <p className="text-xs text-neutral-500">
            {customer.email || 'No email'} · {customer.phone || 'No mobile'}
          </p>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="inline-flex items-center gap-2 px-4 py-2 border border-neutral-200 text-xs font-medium text-neutral-700 hover:border-neutral-950 cursor-pointer w-fit"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-neutral-200 pb-4">
        {([
          { id: 'orders', label: `My Orders (${orders.length})` },
          { id: 'returns', label: `Returns & Refunds (${returns.length})` },
          { id: 'addresses', label: `Saved Addresses (${addresses.length})` },
          { id: 'wishlist', label: `Wishlist (${wishlistedProducts.length})` },
        ] as const).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`px-4 py-2 text-xs font-medium border transition-colors cursor-pointer ${
              activeTab === t.id
                ? 'border-neutral-950 bg-neutral-950 text-white'
                : 'border-neutral-200 text-neutral-600 hover:border-neutral-400'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {activeTab === 'orders' && (
        <div className="space-y-4">
          {orders.length === 0 ? (
            <div className="border border-neutral-200 p-10 text-center text-sm text-neutral-500">
              No orders linked to this account yet.
            </div>
          ) : (
            orders.map((order) => (
              <div key={order.id} className="border border-neutral-200 p-6 space-y-4 bg-white">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-neutral-100 pb-4">
                  <div className="space-y-0.5">
                    <div className="text-sm font-semibold text-neutral-950 font-mono">
                      {order.orderNumber}
                    </div>
                    <div className="text-xs text-neutral-500">
                      Placed {formatDate(order.createdAt)} · {order.paymentMethod} ({order.paymentStatus}) · AWB{' '}
                      <span className="font-mono">{order.awbNumber}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-semibold text-neutral-950">{order.status}</span>
                    <span className="text-sm font-semibold tabular-nums">
                      {formatINR(order.totalAmount)}
                    </span>
                  </div>
                </div>

                <div className="space-y-2">
                  {order.items.map((item) => (
                    <div key={item.sku} className="flex items-center justify-between text-xs">
                      <span className="text-neutral-800">
                        {item.name} × {item.quantity} ({item.sku})
                      </span>
                      <span className="tabular-nums font-medium">
                        {formatINR(item.unitPrice * item.quantity)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      const html = generateGstInvoiceHtml(
                        order,
                        settings?.businessName || 'Sinchi Global Enterprises',
                        settings?.gstin || '07AABCS9182K1Z8',
                        settings?.warehouseAddress || 'New Delhi',
                      );
                      downloadTextFile(`${order.orderNumber}-invoice.html`, html, 'text/html');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-neutral-200 text-xs font-medium hover:border-neutral-950 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>GST Invoice</span>
                  </button>

                  {['Pending', 'Confirmed'].includes(order.status) && (
                    <button
                      type="button"
                      onClick={() => handleCancelOrder(order.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-neutral-200 text-xs font-medium text-neutral-700 hover:border-neutral-950 cursor-pointer"
                    >
                      Cancel Order
                    </button>
                  )}

                  {order.status === 'Delivered' && (
                    <button
                      type="button"
                      onClick={() => setReturnOrder(order)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-neutral-200 text-xs font-medium text-neutral-700 hover:border-neutral-950 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Return / Replace</span>
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {activeTab === 'returns' && (
        <div className="space-y-4">
          {returns.length === 0 ? (
            <div className="border border-neutral-200 p-10 text-center text-sm text-neutral-500">
              No return or replacement requests submitted.
            </div>
          ) : (
            returns.map((ret) => (
              <div key={ret.id} className="border border-neutral-200 p-5 space-y-2 bg-white">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono font-semibold text-neutral-950">
                    {ret.id} · Order {ret.orderNumber}
                  </span>
                  <span className="font-semibold text-neutral-950">{ret.status}</span>
                </div>
                <div className="text-sm font-medium text-neutral-900">
                  {ret.type}: {ret.productName}
                </div>
                <p className="text-xs text-neutral-600">Reason: {ret.reason}</p>
                <div className="text-xs text-neutral-500">
                  Pickup: {ret.pickupStatus} · Refund: {formatINR(ret.refundAmount)}{' '}
                  {ret.refundTransactionId ? `(Txn ${ret.refundTransactionId})` : ''}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {activeTab === 'addresses' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-3">
            {addresses.map((addr) => (
              <div key={addr.id} className="border border-neutral-200 p-4 space-y-1 text-xs bg-white">
                <div className="font-semibold text-neutral-950 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5" />
                  <span>{addr.label}</span>
                </div>
                <div>{addr.line1}</div>
                <div className="text-neutral-600">
                  {addr.city}, {addr.state} - {addr.pincode}
                </div>
              </div>
            ))}
          </div>

          <form onSubmit={handleAddAddress} className="border border-neutral-200 p-5 space-y-3 bg-neutral-50">
            <div className="text-xs font-semibold text-neutral-950">Add Delivery Address</div>
            <input
              type="text"
              value={addrLabel}
              onChange={(e) => setAddrLabel(e.target.value)}
              placeholder="Label (Home / Office)"
              className="w-full bg-white border border-neutral-200 px-3 py-2 text-xs"
            />
            <input
              required
              type="text"
              value={addrLine1}
              onChange={(e) => setAddrLine1(e.target.value)}
              placeholder="Street Address *"
              className="w-full bg-white border border-neutral-200 px-3 py-2 text-xs"
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                required
                type="text"
                value={addrCity}
                onChange={(e) => setAddrCity(e.target.value)}
                placeholder="City *"
                className="bg-white border border-neutral-200 px-3 py-2 text-xs"
              />
              <input
                required
                type="text"
                value={addrState}
                onChange={(e) => setAddrState(e.target.value)}
                placeholder="State *"
                className="bg-white border border-neutral-200 px-3 py-2 text-xs"
              />
              <input
                required
                type="text"
                value={addrPin}
                onChange={(e) => setAddrPin(e.target.value)}
                placeholder="PIN *"
                className="bg-white border border-neutral-200 px-3 py-2 text-xs font-mono"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 bg-neutral-950 text-white text-xs font-medium cursor-pointer"
            >
              Save Address
            </button>
          </form>
        </div>
      )}

      {activeTab === 'wishlist' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {wishlistedProducts.length === 0 ? (
            <div className="col-span-full border border-neutral-200 p-10 text-center text-sm text-neutral-500">
              Your wishlist is empty.
            </div>
          ) : (
            wishlistedProducts.map((p) => (
              <div
                key={p.id}
                onClick={() => onSelectProduct(p)}
                className="border border-neutral-200 p-4 flex items-center gap-4 cursor-pointer hover:border-neutral-950"
              >
                <img
                  src={p.images[0]}
                  alt={p.name}
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 object-cover bg-neutral-100"
                />
                <div className="min-w-0">
                  <div className="text-sm font-medium text-neutral-950 truncate">{p.name}</div>
                  <div className="text-xs text-neutral-500 tabular-nums">{formatINR(p.sellingPrice)}</div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Return / Replacement Request Modal */}
      {returnOrder && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleReturnSubmit}
            className="bg-white border border-neutral-200 w-full max-w-md p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-neutral-950">
                Return / Replacement · {returnOrder.orderNumber}
              </h3>
              <button type="button" onClick={() => setReturnOrder(null)} className="text-xs text-neutral-500">
                Close
              </button>
            </div>
            <select
              value={returnType}
              onChange={(e) => setReturnType(e.target.value as 'Return' | 'Replacement')}
              className="w-full border border-neutral-200 px-3 py-2 text-xs bg-white"
            >
              <option value="Return">Return & Refund</option>
              <option value="Replacement">Free Replacement</option>
            </select>
            <textarea
              required
              rows={3}
              value={returnReason}
              onChange={(e) => setReturnReason(e.target.value)}
              placeholder="Describe issue or damage..."
              className="w-full border border-neutral-200 px-3 py-2 text-xs"
            />
            <input
              type="url"
              value={returnImg}
              onChange={(e) => setReturnImg(e.target.value)}
              placeholder="Optional photo URL (https://...)"
              className="w-full border border-neutral-200 px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="w-full py-2.5 bg-neutral-950 text-white text-xs font-semibold cursor-pointer"
            >
              Submit Request
            </button>
          </form>
        </div>
      )}
    </section>
  );
}
