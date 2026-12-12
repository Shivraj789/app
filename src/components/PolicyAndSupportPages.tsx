import { useState } from 'react';
import { ExternalLink, MessageSquare, Phone, Search, Truck } from 'lucide-react';
import type { Order, PublicStoreSettings } from '../types.ts';
import { apiRequest, formatDate, formatINR } from '../lib/api.ts';

export function TrackOrderView() {
  const [query, setQuery] = useState('');
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleTrack(e: React.FormEvent) {
    e.preventDefault();
    if (!query.trim()) return;
    setLoading(true);
    setError('');
    setOrder(null);
    try {
      const res = await apiRequest<{ order: Order }>(
        `/api/orders/track?q=${encodeURIComponent(query.trim())}`,
      );
      setOrder(res.order);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Order not found');
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="max-w-3xl mx-auto px-4 py-14 space-y-8">
      <div className="space-y-2 text-center">
        <h1 className="text-3xl sm:text-4xl font-editorial font-semibold text-neutral-950">
          Track Your Shipment
        </h1>
        <p className="text-sm text-neutral-500">
          Enter your Sinchi Order ID (e.g. SNC-2026-1002) or Shiprocket AWB number for live courier updates.
        </p>
      </div>

      <form onSubmit={handleTrack} className="flex gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Order ID or AWB (try SNC-2026-1002)"
            className="w-full border border-neutral-300 pl-10 pr-4 py-3 text-sm font-mono focus:outline-none focus:border-neutral-950"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="px-6 py-3 bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 cursor-pointer whitespace-nowrap"
        >
          {loading ? 'Searching...' : 'Track Order'}
        </button>
      </form>

      {error && (
        <div className="border border-neutral-200 bg-neutral-50 p-4 text-xs text-neutral-700 text-center">
          {error}
        </div>
      )}

      {order && (
        <div className="border border-neutral-200 p-6 space-y-6 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-neutral-200 pb-4">
            <div>
              <div className="text-xs text-neutral-500">Order & AWB</div>
              <div className="text-base font-semibold font-mono text-neutral-950">
                {order.orderNumber} · {order.awbNumber}
              </div>
            </div>
            <div className="text-right">
              <div className="text-xs text-neutral-500">Current Status</div>
              <div className="text-base font-semibold text-neutral-950">{order.status}</div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs border-b border-neutral-100 pb-4">
            <div>
              <div className="text-neutral-500">Courier Partner</div>
              <div className="font-medium text-neutral-950 mt-0.5">{order.shippingPartner}</div>
            </div>
            <div>
              <div className="text-neutral-500">Expected Delivery</div>
              <div className="font-medium text-neutral-950 mt-0.5">{order.expectedDeliveryDate}</div>
            </div>
            <div>
              <div className="text-neutral-500">Order Amount</div>
              <div className="font-medium text-neutral-950 mt-0.5 tabular-nums">
                {formatINR(order.totalAmount)} ({order.paymentMethod})
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <div className="text-xs font-semibold text-neutral-950 flex items-center gap-2">
              <Truck className="w-4 h-4" />
              <span>Shipment Timeline</span>
            </div>
            <div className="space-y-3 border-l border-neutral-300 pl-4 ml-1.5">
              {order.trackingEvents.map((ev, idx) => (
                <div key={idx} className="space-y-0.5">
                  <div className="text-xs font-semibold text-neutral-950">
                    {ev.status} · <span className="font-normal text-neutral-500">{ev.location}</span>
                  </div>
                  <div className="text-xs text-neutral-600">{ev.note}</div>
                  <div className="text-[11px] text-neutral-400 font-mono">
                    {formatDate(ev.timestamp)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

export function AboutAndSupportView({
  initialSection = 'about',
  settings,
}: {
  initialSection?: 'about' | 'support' | 'policy';
  settings: PublicStoreSettings | null;
}) {
  const [tab, setTab] = useState<'about' | 'support' | 'shipping' | 'returns' | 'privacy' | 'terms' | 'faq'>(
    initialSection === 'support' ? 'support' : initialSection === 'policy' ? 'shipping' : 'about',
  );
  const [contactSent, setContactSent] = useState(false);

  const phone = settings?.supportPhone || '+91 8178113522';
  const email = settings?.supportEmail || 'support@sinchi.shop';

  return (
    <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-10">
      <div className="flex flex-wrap gap-2 border-b border-neutral-200 pb-4">
        {([
          { id: 'about', label: 'About Sinchi Global' },
          { id: 'support', label: 'Contact & WhatsApp Support' },
          { id: 'shipping', label: 'Shipping Policy' },
          { id: 'returns', label: 'Returns & Refunds' },
          { id: 'privacy', label: 'Privacy Policy' },
          { id: 'terms', label: 'Terms & Conditions' },
          { id: 'faq', label: 'FAQ' },
        ] as const).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-2 text-xs font-medium border cursor-pointer ${
              tab === t.id
                ? 'border-neutral-950 bg-neutral-950 text-white'
                : 'border-neutral-200 text-neutral-600 hover:border-neutral-400'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'about' && (
        <div className="space-y-6">
          <h1 className="text-3xl sm:text-4xl font-editorial font-semibold text-neutral-950">
            Sinchi Global Enterprises
          </h1>
          <p className="text-sm text-neutral-600 leading-relaxed max-w-3xl">
            Sinchi Global Enterprises (sinchi.shop) is a direct-to-consumer multi-category retail
            enterprise headquartered in India. We source directly in bulk from vetted Indian
            foundries, textile mills, and technical luggage manufacturers to deliver handcrafted
            religious idols, commuter backpacks, organic baby care pillows, matte kitchenware, and
            everyday lifestyle accessories at transparent prices.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-4">
            <div className="border border-neutral-200 p-5 space-y-1.5">
              <div className="text-xs text-neutral-500">Marketplace Presence</div>
              <div className="text-sm font-semibold text-neutral-950">
                Amazon · Flipkart · Meesho · Myntra
              </div>
              <p className="text-xs text-neutral-600">
                Verified seller operations unified with direct D2C fulfillment at sinchi.shop.
              </p>
            </div>
            <div className="border border-neutral-200 p-5 space-y-1.5">
              <div className="text-xs text-neutral-500">Registered GSTIN</div>
              <div className="text-sm font-semibold font-mono text-neutral-950">
                {settings?.gstin || '07AABCS9182K1Z8'}
              </div>
              <p className="text-xs text-neutral-600">
                Instant GST-compliant tax invoices generated on every purchase.
              </p>
            </div>
            <div className="border border-neutral-200 p-5 space-y-1.5">
              <div className="text-xs text-neutral-500">Direct Concierge</div>
              <div className="text-sm font-semibold font-mono text-neutral-950">{phone}</div>
              <p className="text-xs text-neutral-600">{email}</p>
            </div>
          </div>
        </div>
      )}

      {tab === 'support' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="space-y-4">
            <h2 className="text-2xl font-editorial font-semibold text-neutral-950">
              Customer Support & Bulk Inquiries
            </h2>
            <p className="text-sm text-neutral-600 leading-relaxed">
              Reach our fulfillment desk directly for order assistance, B2B wholesale quotes, or
              courier pickup inquiries.
            </p>
            <div className="space-y-3 text-sm pt-2">
              <div className="flex items-center gap-3">
                <Phone className="w-4 h-4 text-neutral-950" />
                <span className="font-mono">{phone}</span>
              </div>
              <div className="flex items-center gap-3">
                <MessageSquare className="w-4 h-4 text-neutral-950" />
                <a
                  href={`https://wa.me/${phone.replace(/\D/g, '')}?text=${encodeURIComponent(
                    'Hello Sinchi Global Enterprises, I need assistance with my order.',
                  )}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 font-medium underline underline-offset-4"
                >
                  <span>Chat on WhatsApp ({phone})</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
              <div className="text-xs text-neutral-500 pt-2">
                Warehouse: {settings?.warehouseAddress}
              </div>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              setContactSent(true);
            }}
            className="border border-neutral-200 p-6 space-y-3 bg-neutral-50"
          >
            <div className="text-sm font-semibold text-neutral-950">Send a Message</div>
            {contactSent ? (
              <p className="text-xs text-neutral-800 py-6">
                Thank you. Our support desk will respond via email or WhatsApp shortly.
              </p>
            ) : (
              <>
                <input
                  required
                  type="text"
                  placeholder="Your Name"
                  className="w-full bg-white border border-neutral-200 px-3 py-2 text-xs"
                />
                <input
                  required
                  type="text"
                  placeholder="Mobile / WhatsApp Number"
                  className="w-full bg-white border border-neutral-200 px-3 py-2 text-xs"
                />
                <textarea
                  required
                  rows={4}
                  placeholder="Order ID or message..."
                  className="w-full bg-white border border-neutral-200 px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-neutral-950 text-white text-xs font-semibold cursor-pointer"
                >
                  Submit Inquiry
                </button>
              </>
            )}
          </form>
        </div>
      )}

      {tab === 'shipping' && (
        <div className="space-y-4 max-w-3xl text-sm text-neutral-600 leading-relaxed">
          <h2 className="text-2xl font-editorial font-semibold text-neutral-950">Shipping Policy</h2>
          <p>
            Orders placed before 2:00 PM IST are dispatched the same business day via Shiprocket
            verified partners (Delhivery Air, BlueDart Express, and Ekart). Metro deliveries take
            2–3 business days; rest of India takes 3–6 business days.
          </p>
          <p>
            Complimentary shipping applies on orders above ₹{settings?.freeShippingThreshold ?? 999}.
            Automated WhatsApp tracking links and AWB numbers are dispatched upon order confirmation.
          </p>
        </div>
      )}

      {tab === 'returns' && (
        <div className="space-y-4 max-w-3xl text-sm text-neutral-600 leading-relaxed">
          <h2 className="text-2xl font-editorial font-semibold text-neutral-950">
            Returns, Replacements & Refund Policy
          </h2>
          <p>
            Eligible items may be returned or replaced within 7 days of delivery through My Orders.
            For transit damage on religious idols or fragile kitchenware, upload an unboxing photo for
            instant zero-cost replacement. Prepaid refunds are credited to the original Razorpay
            source within 3–5 business days after pickup inspection.
          </p>
        </div>
      )}

      {tab === 'privacy' && (
        <div className="space-y-4 max-w-3xl text-sm text-neutral-600 leading-relaxed">
          <h2 className="text-2xl font-editorial font-semibold text-neutral-950">Privacy Policy</h2>
          <p>
            Sinchi Global Enterprises encrypts customer addresses, contact details, and payment tokens.
            Online payments are processed securely via Razorpay PCI-DSS compliant checkout; we never
            store raw card numbers or UPI PINs on our servers.
          </p>
        </div>
      )}

      {tab === 'terms' && (
        <div className="space-y-4 max-w-3xl text-sm text-neutral-600 leading-relaxed">
          <h2 className="text-2xl font-editorial font-semibold text-neutral-950">
            Terms & Conditions
          </h2>
          <p>
            All prices listed on sinchi.shop are in Indian Rupees (INR) inclusive of applicable GST.
            Sinchi Global Enterprises reserves the right to cancel bulk arbitrage orders or verify
            high-value orders via WhatsApp confirmation.
          </p>
        </div>
      )}

      {tab === 'faq' && (
        <div className="space-y-5 max-w-3xl">
          <h2 className="text-2xl font-editorial font-semibold text-neutral-950">
            Frequently Asked Questions
          </h2>
          {[
            {
              q: 'How do I receive order updates on WhatsApp?',
              a: 'Every order placed on sinchi.shop automatically dispatches an order confirmation and Shiprocket AWB tracking message to your checkout WhatsApp number.',
            },
            {
              q: 'Are GST Tax Invoices provided for business purchases?',
              a: 'Yes. Every order includes a downloadable GST Tax Invoice with HSN codes and GST rate breakdown.',
            },
            {
              q: 'What payment methods are accepted on sinchi.shop?',
              a: 'All orders are processed securely via Razorpay using UPI, Credit/Debit Cards, NetBanking, and Digital Wallets across serviceable Indian PIN codes.',
            },
          ].map((item) => (
            <div key={item.q} className="border-b border-neutral-200 pb-4 space-y-1">
              <div className="text-sm font-semibold text-neutral-950">{item.q}</div>
              <p className="text-xs text-neutral-600 leading-relaxed">{item.a}</p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
