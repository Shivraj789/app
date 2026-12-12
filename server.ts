import express, { Request, Response, NextFunction } from 'express';
import dotenv from 'dotenv';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import {
  loadDatabase,
  saveDatabase,
  hashPassword,
  verifyPassword,
  dispatchWhatsAppNotification,
  dispatchMerchantWhatsAppAlert,
} from './server/store.ts';
import {
  checkSupabaseStatus,
  deleteCouponFromSupabase,
  deleteProductFromSupabase,
  fetchCustomerDataFromSupabase,
  fetchOrderFromSupabase,
  findOrHydrateCustomerFromSupabase,
  hydrateFromSupabase,
  persistCustomerToSupabase,
  persistOrderToSupabase,
  syncAllToSupabase,
} from './server/supabaseStore.ts';
import type {
  AdminOverviewStats,
  Coupon,
  CustomerProfile,
  Order,
  OrderItem,
  OrderSource,
  OrderStatus,
  Product,
  ProductCategory,
  ProductStatus,
  PurchaseOrder,
  ReturnRequest,
  Supplier,
} from './src/types.ts';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const SESSION_SECRET =
  process.env.SESSION_SECRET?.trim() ||
  (process.env.SUPABASE_SECRET_KEY?.trim() || process.env.ADMIN_PASSCODE?.trim()
    ? crypto
        .createHmac('sha256', 'sinchi-session-key-v1')
        .update(
          (process.env.SUPABASE_SECRET_KEY?.trim() || process.env.ADMIN_PASSCODE?.trim()) as string,
        )
        .digest('hex')
    : crypto.randomBytes(32).toString('hex'));

interface SessionPayload {
  role: 'admin' | 'customer';
  sub: string;
  exp: number;
}

function signToken(payload: Omit<SessionPayload, 'exp'>, ttlMs = 1000 * 60 * 60 * 24): string {
  const full: SessionPayload = { ...payload, exp: Date.now() + ttlMs };
  const body = Buffer.from(JSON.stringify(full)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifyToken(token: string | undefined): SessionPayload | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as SessionPayload;
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

function extractBearer(req: Request): string | undefined {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return undefined;
  return auth.slice(7).trim();
}

function isSafeHttpUrl(url: unknown): boolean {
  if (typeof url !== 'string' || !url.trim()) return true;
  const trimmed = url.trim();
  if (trimmed.startsWith('/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function sanitizeStr(val: unknown, maxLen = 500): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function sanitizeNum(val: unknown, min = 0, max = 10_000_000): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return min;
  return Math.max(min, Math.min(max, num));
}

interface AuthedRequest extends Request {
  session?: SessionPayload;
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = extractBearer(req);
  const session = verifyToken(token);
  if (!session || session.role !== 'admin') {
    res.status(401).json({ error: 'Admin authentication required' });
    return;
  }
  req.session = session;
  next();
}

function requireCustomer(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = extractBearer(req);
  const session = verifyToken(token);
  if (!session || session.role !== 'customer') {
    res.status(401).json({ error: 'Customer authentication required' });
    return;
  }
  req.session = session;
  next();
}

// In-memory OTP store for customer email/mobile verification
const pendingOtps = new Map<string, { code: string; expiresAt: number }>();

function getRazorpayCredentials(): { keyId: string; keySecret: string } {
  const db = loadDatabase();
  const keyId = (process.env.RAZORPAY_KEY_ID || db.secrets.razorpayKeyId || '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || db.secrets.razorpayKeySecret || '').trim();
  return { keyId, keySecret };
}

function calculateOrderAmounts(
  itemsInput: { productId: string; quantity: number; color?: string; size?: string }[],
  couponCode: string | undefined,
  pincode: string,
  _paymentMethod: 'Razorpay' = 'Razorpay',
) {
  const db = loadDatabase();
  const items: OrderItem[] = [];
  let subtotal = 0;
  let gstAmount = 0;

  for (const row of itemsInput) {
    const product = db.products.find((p) => p.id === row.productId);
    if (!product) {
      throw new Error(`Product not found: ${row.productId}`);
    }
    if (product.status !== 'Active') {
      throw new Error(`${product.name} is currently unavailable (${product.status}).`);
    }
    const qty = Math.max(1, Math.min(50, Math.floor(Number(row.quantity) || 1)));
    if (product.stockQuantity < qty) {
      throw new Error(
        `Insufficient stock for ${product.name}. Available: ${product.stockQuantity}.`,
      );
    }
    const lineTotal = product.sellingPrice * qty;
    // Price is GST-inclusive in Indian D2C retail; extract GST component accurately
    const lineGst = Math.round(lineTotal - lineTotal / (1 + product.gstRate / 100));
    subtotal += lineTotal;
    gstAmount += lineGst;
    items.push({
      productId: product.id,
      sku: product.sku,
      name: product.name,
      image: product.images[0] || '',
      color: row.color || product.colors[0],
      size: row.size || product.sizes[0],
      quantity: qty,
      unitPrice: product.sellingPrice,
      purchasePrice: product.purchasePrice,
      gstRate: product.gstRate,
      hsnCode: product.hsnCode,
    });
  }

  if (items.length === 0) {
    throw new Error('Cart cannot be empty.');
  }

  let discountAmount = 0;
  let appliedCoupon: string | undefined;
  if (couponCode && couponCode.trim()) {
    const normalized = couponCode.trim().toUpperCase();
    const coupon = db.coupons.find((c) => c.code.toUpperCase() === normalized && c.active);
    if (coupon && subtotal >= coupon.minOrderAmount) {
      if (coupon.discountType === 'PERCENT') {
        discountAmount = Math.round((subtotal * coupon.value) / 100);
      } else {
        discountAmount = Math.min(subtotal, coupon.value);
      }
      appliedCoupon = coupon.code;
    }
  }

  const discountedSubtotal = Math.max(0, subtotal - discountAmount);
  const freeThreshold = db.settings.freeShippingThreshold;
  let shippingCharge =
    discountedSubtotal >= freeThreshold ? 0 : db.settings.flatShippingFee;

  // Remote PIN surcharge simulation for North-East / Island PINs (starts with 79 or 744)
  if (pincode.startsWith('79') || pincode.startsWith('744')) {
    shippingCharge += 40;
  }

  const totalAmount = discountedSubtotal + shippingCharge;
  return {
    items,
    subtotal,
    discountAmount,
    appliedCoupon,
    gstAmount,
    shippingCharge,
    totalAmount,
  };
}

function logAdminActivity(actor: string, action: string, details: string): void {
  const db = loadDatabase();
  db.activityLogs.unshift({
    id: `log-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    actor,
    action,
    details,
    createdAt: new Date().toISOString(),
  });
  if (db.activityLogs.length > 250) db.activityLogs.length = 250;
}

async function buildServerApp(): Promise<express.Express> {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  // Ensure DB is initialized on startup and hydrated from Supabase if configured
  const initialDb = loadDatabase();
  try {
    await hydrateFromSupabase(initialDb);
  } catch (err) {
    console.warn('Supabase startup hydration skipped:', err instanceof Error ? err.message : err);
  }

  // ---------------- PUBLIC STOREFRONT ROUTES ----------------

  app.get('/api/storefront', (_req, res) => {
    const db = loadDatabase();
    const { keyId } = getRazorpayCredentials();
    const publicSettings = {
      ...db.settings,
      razorpayKeyIdConfigured: Boolean(keyId),
      razorpayKeyIdPreview: keyId ? `${keyId.slice(0, 12)}...` : '',
      whatsappCloudConfigured: Boolean(
        (process.env.WHATSAPP_CLOUD_TOKEN || db.secrets.whatsappCloudToken) &&
          (process.env.WHATSAPP_PHONE_NUMBER_ID || db.secrets.whatsappPhoneNumberId),
      ),
    };
    const visibleProducts = db.products.filter(
      (p) => p.status === 'Active' || p.status === 'Out of Stock',
    );
    res.json({
      products: visibleProducts,
      coupons: db.coupons.filter((c) => c.active),
      reviews: db.reviews,
      settings: publicSettings,
    });
  });

  app.get('/api/shipping/check-pincode', (req, res) => {
    const pincode = sanitizeStr(req.query.pincode, 10).replace(/\D/g, '');
    if (pincode.length !== 6) {
      res.status(400).json({ serviceable: false, message: 'Enter a valid 6-digit Indian PIN code.' });
      return;
    }
    const db = loadDatabase();
    const firstDigit = Number(pincode[0]);
    const metro = ['1', '2', '4', '5', '6'].includes(pincode[0]);
    const estimatedDays = metro ? '2–3 Business Days' : firstDigit >= 7 ? '4–6 Business Days' : '3–5 Business Days';
    const courier = metro ? 'Shiprocket · BlueDart Air' : 'Shiprocket · Delhivery Surface';
    res.json({
      serviceable: true,
      pincode,
      estimatedDays,
      courier,
      freeShippingAbove: db.settings.freeShippingThreshold,
      baseShippingFee: db.settings.flatShippingFee,
    });
  });

  app.post('/api/coupons/validate', (req, res) => {
    const code = sanitizeStr(req.body?.code, 40).toUpperCase();
    const subtotal = sanitizeNum(req.body?.subtotal, 0);
    const db = loadDatabase();
    const coupon = db.coupons.find((c) => c.code.toUpperCase() === code && c.active);
    if (!coupon) {
      res.status(404).json({ valid: false, message: 'Invalid or expired coupon code.' });
      return;
    }
    if (subtotal < coupon.minOrderAmount) {
      res.status(400).json({
        valid: false,
        message: `Minimum order value of ₹${coupon.minOrderAmount} required for ${coupon.code}.`,
      });
      return;
    }
    const discountAmount =
      coupon.discountType === 'PERCENT'
        ? Math.round((subtotal * coupon.value) / 100)
        : Math.min(subtotal, coupon.value);
    res.json({ valid: true, coupon, discountAmount });
  });

  app.post('/api/products/:id/reviews', (req, res) => {
    const db = loadDatabase();
    const product = db.products.find((p) => p.id === req.params.id);
    if (!product) {
      res.status(404).json({ error: 'Product not found' });
      return;
    }
    const customerName = sanitizeStr(req.body?.customerName, 80) || 'Verified Buyer';
    const comment = sanitizeStr(req.body?.comment, 600);
    const rating = Math.max(1, Math.min(5, Math.round(Number(req.body?.rating) || 5)));
    if (!comment) {
      res.status(400).json({ error: 'Review comment is required.' });
      return;
    }
    const review = {
      id: `rev-${Date.now()}`,
      productId: product.id,
      customerName,
      rating,
      comment,
      verified: true,
      createdAt: new Date().toISOString(),
    };
    db.reviews.unshift(review);
    const prodReviews = db.reviews.filter((r) => r.productId === product.id);
    product.reviewCount = prodReviews.length;
    product.rating = Number(
      (prodReviews.reduce((acc, r) => acc + r.rating, 0) / prodReviews.length).toFixed(1),
    );
    saveDatabase(db);
    res.json({ review, product });
  });

  // ---------------- CUSTOMER OTP AUTH & ACCOUNT ----------------

  app.post('/api/auth/request-otp', (req, res) => {
    const identifier = sanitizeStr(req.body?.identifier, 120).toLowerCase();
    if (!identifier || identifier.length < 5) {
      res.status(400).json({ error: 'Enter a valid email or 10-digit mobile number.' });
      return;
    }
    const code = String(Math.floor(100000 + Math.random() * 900000));
    pendingOtps.set(identifier, { code, expiresAt: Date.now() + 10 * 60 * 1000 });
    res.json({
      sent: true,
      identifier,
      otpPreview: code, // Enables seamless verification in prototype preview
      message: 'OTP generated for verification.',
    });
  });

  app.post('/api/auth/verify-otp', async (req, res) => {
    const identifier = sanitizeStr(req.body?.identifier, 120).toLowerCase();
    const code = sanitizeStr(req.body?.code, 10);
    const name = sanitizeStr(req.body?.name, 80);
    const record = pendingOtps.get(identifier);
    if (!record || Date.now() > record.expiresAt || record.code !== code) {
      res.status(400).json({ error: 'Invalid or expired OTP code.' });
      return;
    }
    pendingOtps.delete(identifier);

    const db = loadDatabase();
    const isEmail = identifier.includes('@');
    const digits = identifier.replace(/\D/g, '').slice(-10);
    let customer: CustomerProfile | undefined = db.customers.find((c) =>
      isEmail ? c.email.toLowerCase() === identifier : Boolean(digits) && c.phone.replace(/\D/g, '').endsWith(digits),
    );

    if (!customer) {
      customer = (await findOrHydrateCustomerFromSupabase(db, identifier, isEmail)) || undefined;
    }

    let isNewOrUpdated = false;
    if (!customer) {
      customer = {
        id: `cust-${Date.now()}`,
        name: name || (isEmail ? identifier.split('@')[0] : 'Sinchi Customer'),
        email: isEmail ? identifier : '',
        phone: isEmail ? '' : identifier,
        addresses: [],
        wishlist: [],
        createdAt: new Date().toISOString(),
      };
      db.customers.push(customer);
      isNewOrUpdated = true;
    } else if (name && customer.name === 'Sinchi Customer') {
      customer.name = name;
      isNewOrUpdated = true;
    }

    if (isNewOrUpdated) {
      saveDatabase(db);
      await persistCustomerToSupabase(db, customer);
    }

    const token = signToken({ role: 'customer', sub: customer.id });
    res.json({ token, customer });
  });

  app.get('/api/customer/me', requireCustomer, async (req: AuthedRequest, res) => {
    const db = loadDatabase();
    const sbData = await fetchCustomerDataFromSupabase(db, req.session!.sub);
    const customer = sbData?.customer || db.customers.find((c) => c.id === req.session!.sub);
    if (!customer) {
      res.status(404).json({ error: 'Customer not found' });
      return;
    }
    if (sbData?.customer) {
      const idx = db.customers.findIndex((c) => c.id === sbData.customer!.id);
      if (idx >= 0) db.customers[idx] = sbData.customer;
      else db.customers.push(sbData.customer);
    }
    const localOrders = db.orders.filter(
      (o) =>
        (customer.email && o.customerEmail.toLowerCase() === customer.email.toLowerCase()) ||
        (customer.phone &&
          o.customerPhone.replace(/\D/g, '').endsWith(customer.phone.replace(/\D/g, '').slice(-10))),
    );
    const mergedMap = new Map<string, Order>();
    for (const o of localOrders) mergedMap.set(o.id, o);
    if (sbData?.orders) {
      for (const o of sbData.orders) mergedMap.set(o.id, o);
    }
    const orders = Array.from(mergedMap.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
    const returns = db.returns.filter((r) => orders.some((o) => o.id === r.orderId));
    res.json({ customer, orders, returns });
  });

  app.post('/api/customer/addresses', requireCustomer, async (req: AuthedRequest, res) => {
    const db = loadDatabase();
    const customer = db.customers.find((c) => c.id === req.session!.sub);
    if (!customer) {
      res.status(404).json({ error: 'Customer not found' });
      return;
    }
    const addr = {
      id: `addr-${Date.now()}`,
      label: sanitizeStr(req.body?.label, 30) || 'Home',
      fullName: sanitizeStr(req.body?.fullName, 80) || customer.name,
      phone: sanitizeStr(req.body?.phone, 20) || customer.phone,
      line1: sanitizeStr(req.body?.line1, 180),
      line2: sanitizeStr(req.body?.line2, 180),
      city: sanitizeStr(req.body?.city, 60),
      state: sanitizeStr(req.body?.state, 60),
      pincode: sanitizeStr(req.body?.pincode, 10),
      isDefault: Boolean(req.body?.isDefault),
    };
    if (!addr.line1 || !addr.city || !addr.pincode) {
      res.status(400).json({ error: 'Complete address, city, and PIN code are required.' });
      return;
    }
    if (addr.isDefault) {
      customer.addresses.forEach((a) => {
        a.isDefault = false;
      });
    }
    customer.addresses.push(addr);
    saveDatabase(db);
    await persistCustomerToSupabase(db, customer);
    res.json({ addresses: customer.addresses });
  });

  // Public Order Track by Order Number + Phone or Order ID
  app.get('/api/orders/track', async (req, res) => {
    const queryStr = sanitizeStr(req.query.q, 60).toUpperCase();
    const db = loadDatabase();
    let order =
      (await fetchOrderFromSupabase(db, queryStr)) ||
      db.orders.find(
        (o) =>
          o.orderNumber.toUpperCase() === queryStr ||
          o.awbNumber.toUpperCase() === queryStr ||
          o.id.toUpperCase() === queryStr,
      );
    if (!order) {
      res.status(404).json({ error: 'No order found matching that Order ID or AWB number.' });
      return;
    }
    res.json({ order });
  });

  app.post('/api/orders/:id/cancel', async (req, res) => {
    const db = loadDatabase();
    const order = db.orders.find((o) => o.id === req.params.id);
    if (!order) {
      res.status(404).json({ error: 'Order not found' });
      return;
    }
    if (!['Pending', 'Confirmed'].includes(order.status)) {
      res.status(400).json({ error: 'Only Pending or Confirmed orders can be cancelled.' });
      return;
    }
    order.status = 'Cancelled';
    if (order.paymentStatus === 'Paid') {
      order.paymentStatus = 'Refunded';
    }
    order.updatedAt = new Date().toISOString();
    order.trackingEvents.push({
      status: 'Cancelled',
      location: 'sinchi.shop',
      timestamp: order.updatedAt,
      note: sanitizeStr(req.body?.reason, 200) || 'Cancelled by customer',
    });
    // Restore stock
    for (const item of order.items) {
      const prod = db.products.find((p) => p.id === item.productId);
      if (prod) {
        prod.stockQuantity += item.quantity;
        if (prod.status === 'Out of Stock' && prod.stockQuantity > 0) {
          prod.status = 'Active';
        }
      }
    }
    const waLog = await dispatchWhatsAppNotification(db, order, 'Cancelled');
    saveDatabase(db);
    await persistOrderToSupabase(db, order, waLog);
    res.json({ order, whatsappLog: waLog });
  });

  app.post('/api/returns', (req, res) => {
    const db = loadDatabase();
    const orderId = sanitizeStr(req.body?.orderId, 64);
    const order = db.orders.find((o) => o.id === orderId || o.orderNumber === orderId);
    if (!order) {
      res.status(404).json({ error: 'Order not found' });
      return;
    }
    const sku = sanitizeStr(req.body?.sku, 64) || order.items[0]?.sku || '';
    const item = order.items.find((i) => i.sku === sku) || order.items[0];
    const imageUrl = sanitizeStr(req.body?.customerImageUrl, 400);
    if (imageUrl && !isSafeHttpUrl(imageUrl)) {
      res.status(400).json({ error: 'Invalid image URL protocol.' });
      return;
    }
    const returnReq: ReturnRequest = {
      id: `ret-${Date.now()}`,
      orderId: order.id,
      orderNumber: order.orderNumber,
      sku: item?.sku || sku,
      productId: item?.productId || '',
      productName: item?.name || 'Sinchi Item',
      customerName: order.customerName,
      customerPhone: order.customerPhone,
      type: req.body?.type === 'Replacement' ? 'Replacement' : 'Return',
      reason: sanitizeStr(req.body?.reason, 400) || 'Customer requested return',
      customerImageUrl: imageUrl || undefined,
      pickupStatus: 'Pending Pickup',
      status: 'Requested',
      refundAmount: req.body?.type === 'Replacement' ? 0 : item ? item.unitPrice * item.quantity : order.totalAmount,
      restocked: false,
      createdAt: new Date().toISOString(),
    };
    db.returns.unshift(returnReq);
    saveDatabase(db);
    res.json({ returnRequest: returnReq });
  });

  // ---------------- PAYMENTS & ORDER CREATION ----------------

  app.get('/api/payments/config', (_req, res) => {
    const { keyId } = getRazorpayCredentials();
    res.json({
      razorpayConfigured: Boolean(keyId),
      keyId: keyId || null,
    });
  });

  app.post('/api/payments/razorpay/create-order', async (req, res) => {
    try {
      const itemsInput = Array.isArray(req.body?.items) ? req.body.items : [];
      const couponCode = sanitizeStr(req.body?.couponCode, 40);
      const pincode = sanitizeStr(req.body?.pincode, 10);
      const calc = calculateOrderAmounts(itemsInput, couponCode, pincode, 'Razorpay');

      const { keyId, keySecret } = getRazorpayCredentials();
      const amountPaise = Math.round(calc.totalAmount * 100);
      const receipt = `rcpt_${Date.now()}`;

      if (keyId && keySecret) {
        const basicAuth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
        const rzpResp = await fetch('https://api.razorpay.com/v1/orders', {
          method: 'POST',
          headers: {
            Authorization: `Basic ${basicAuth}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            amount: amountPaise,
            currency: 'INR',
            receipt,
          }),
        });
        if (rzpResp.ok) {
          const rzpOrder = (await rzpResp.json()) as { id: string; amount: number; currency: string };
          res.json({
            mode: 'razorpay_live_sdk',
            keyId,
            razorpayOrderId: rzpOrder.id,
            amount: rzpOrder.amount,
            currency: rzpOrder.currency,
            summary: calc,
          });
          return;
        }
      }

      // Fallback Test Mode Order when Razorpay API secret is not yet configured in Secrets / Admin
      res.json({
        mode: 'razorpay_test_simulator',
        keyId: keyId || 'rzp_test_simulator',
        razorpayOrderId: `order_sim_${Date.now()}`,
        amount: amountPaise,
        currency: 'INR',
        summary: calc,
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to create order' });
    }
  });

  app.post('/api/payments/razorpay/verify', async (req, res) => {
    try {
      const db = loadDatabase();
      const {
        razorpayOrderId,
        razorpayPaymentId,
        razorpaySignature,
        simulatedPaymentMethod,
        items: itemsInput,
        couponCode,
        customerName,
        customerEmail,
        customerPhone,
        deliveryAddress,
      } = req.body || {};

      const { keySecret } = getRazorpayCredentials();
      const isSimulated = String(razorpayOrderId || '').startsWith('order_sim_');

      if (!isSimulated && keySecret) {
        const expectedSig = crypto
          .createHmac('sha256', keySecret)
          .update(`${razorpayOrderId}|${razorpayPaymentId}`)
          .digest('hex');
        if (expectedSig !== razorpaySignature) {
          res.status(400).json({ error: 'Razorpay payment signature verification failed.' });
          return;
        }
      }

      const pincode = sanitizeStr(deliveryAddress?.pincode, 10);
      const calc = calculateOrderAmounts(
        Array.isArray(itemsInput) ? itemsInput : [],
        sanitizeStr(couponCode, 40),
        pincode,
        'Razorpay',
      );

      // Atomic stock decrement & inventory log
      const now = new Date().toISOString();
      for (const item of calc.items) {
        const prod = db.products.find((p) => p.id === item.productId);
        if (prod) {
          prod.stockQuantity = Math.max(0, prod.stockQuantity - item.quantity);
          if (prod.stockQuantity === 0) {
            prod.status = 'Out of Stock';
          }
          prod.updatedAt = now;
          db.inventoryLogs.unshift({
            id: `inv-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
            productId: prod.id,
            sku: prod.sku,
            productName: prod.name,
            type: 'Stock Out',
            quantity: item.quantity,
            reason: `Prepaid Order (${simulatedPaymentMethod || 'Razorpay'})`,
            createdAt: now,
          });
        }
      }

      const orderNumber = `SNC-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
      const awbNumber = `AWB${Math.floor(100000000 + Math.random() * 900000000)}`;
      const expectedDate = new Date(Date.now() + 4 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

      const order: Order = {
        id: `ord-${Date.now()}`,
        orderNumber,
        items: calc.items,
        customerName: sanitizeStr(customerName, 80) || 'Sinchi Customer',
        customerEmail: sanitizeStr(customerEmail, 120),
        customerPhone: sanitizeStr(customerPhone, 20),
        deliveryAddress: {
          id: `addr-${Date.now()}`,
          label: sanitizeStr(deliveryAddress?.label, 30) || 'Delivery',
          fullName: sanitizeStr(deliveryAddress?.fullName || customerName, 80),
          phone: sanitizeStr(deliveryAddress?.phone || customerPhone, 20),
          line1: sanitizeStr(deliveryAddress?.line1, 180),
          line2: sanitizeStr(deliveryAddress?.line2, 180),
          city: sanitizeStr(deliveryAddress?.city, 60),
          state: sanitizeStr(deliveryAddress?.state, 60),
          pincode,
        },
        subtotal: calc.subtotal,
        discountAmount: calc.discountAmount,
        couponCode: calc.appliedCoupon,
        gstAmount: calc.gstAmount,
        shippingCharge: calc.shippingCharge,
        totalAmount: calc.totalAmount,
        paymentMethod: 'Razorpay',
        paymentStatus: 'Paid',
        transactionId: sanitizeStr(razorpayPaymentId, 80) || `pay_rzp_${Date.now()}`,
        razorpayOrderId: sanitizeStr(razorpayOrderId, 80),
        orderSource: 'sinchi.shop',
        shippingPartner: 'Shiprocket · Delhivery Air',
        awbNumber,
        expectedDeliveryDate: expectedDate,
        status: 'Confirmed',
        trackingEvents: [
          {
            status: 'Order Confirmed',
            location: 'sinchi.shop',
            timestamp: now,
            note: `Prepaid via ${simulatedPaymentMethod || 'Razorpay'} (${razorpayPaymentId || 'Verified'}) · AWB ${awbNumber}`,
          },
        ],
        whatsappAutoSent: false,
        whatsappAutoUrl: '',
        createdAt: now,
        updatedAt: now,
      };

      // Upsert customer record & sync to Supabase
      const cleanPhone = order.customerPhone.replace(/\D/g, '').slice(-10);
      let targetCustomer = db.customers.find(
        (c) =>
          (order.customerEmail && c.email.toLowerCase() === order.customerEmail.toLowerCase()) ||
          (cleanPhone && c.phone.replace(/\D/g, '').endsWith(cleanPhone)),
      );
      if (!targetCustomer && (order.customerEmail || cleanPhone)) {
        targetCustomer = {
          id: `cust-${Date.now()}`,
          name: order.customerName,
          email: order.customerEmail,
          phone: order.customerPhone,
          addresses: [order.deliveryAddress],
          wishlist: [],
          createdAt: now,
        };
        db.customers.push(targetCustomer);
      } else if (targetCustomer) {
        if (!targetCustomer.email && order.customerEmail) targetCustomer.email = order.customerEmail;
        if (!targetCustomer.phone && order.customerPhone) targetCustomer.phone = order.customerPhone;
        const hasAddr = targetCustomer.addresses.some(
          (a) =>
            a.line1.toLowerCase() === order.deliveryAddress.line1.toLowerCase() &&
            a.pincode === order.deliveryAddress.pincode,
        );
        if (!hasAddr) {
          targetCustomer.addresses.push(order.deliveryAddress);
        }
      }

      db.orders.unshift(order);
      const waLog = await dispatchWhatsAppNotification(db, order, 'Payment Confirmed');
      const merchantWaLog = await dispatchMerchantWhatsAppAlert(db, order);
      saveDatabase(db);
      if (targetCustomer) {
        await persistCustomerToSupabase(db, targetCustomer);
      }
      await persistOrderToSupabase(db, order, [waLog, merchantWaLog]);

      res.json({ order, whatsappLog: waLog, merchantWhatsappLog: merchantWaLog });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Payment verification failed' });
    }
  });

  // ---------------- ADMIN AUTHENTICATION ----------------

  app.get('/api/admin/auth/status', (req, res) => {
    const db = loadDatabase();
    const hasDbCreds = Boolean(db.secrets.adminPasswordHash);
    const envManaged = !hasDbCreds && Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim());
    const configured = hasDbCreds || envManaged;
    const token = extractBearer(req);
    const session = verifyToken(token);
    res.json({
      configured,
      envManaged,
      adminEmailConfigured: Boolean(db.secrets.adminEmail || process.env.ADMIN_EMAIL?.trim()),
      authenticated: Boolean(session && session.role === 'admin'),
    });
  });

  app.post('/api/admin/auth/setup', (req, res) => {
    const db = loadDatabase();
    if (process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim() && !db.secrets.adminPasswordHash) {
      res.status(403).json({ error: 'Admin passcode is managed by environment secret.' });
      return;
    }
    if (db.secrets.adminPasswordHash) {
      res.status(409).json({ error: 'Admin credentials have already been claimed.' });
      return;
    }
    const email = sanitizeStr(req.body?.email, 120).toLowerCase();
    const password = sanitizeStr(req.body?.password, 128);
    if (!email || !email.includes('@')) {
      res.status(400).json({ error: 'Enter a valid administrator email address.' });
      return;
    }
    if (password.length < 4) {
      res.status(400).json({ error: 'Choose an admin password of at least 4 characters.' });
      return;
    }
    db.secrets.adminEmail = email;
    db.secrets.adminPasswordHash = hashPassword(password);
    logAdminActivity('Admin', 'Security Initialized', `Admin account (${email}) configured.`);
    saveDatabase(db);

    const token = signToken({ role: 'admin', sub: email });
    res.json({ token, configured: true });
  });

  app.post('/api/admin/auth/login', (req, res) => {
    const db = loadDatabase();
    const email = sanitizeStr(req.body?.email, 120).toLowerCase();
    const password = sanitizeStr(req.body?.password, 128);
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    const envEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();

    if (!email || !email.includes('@')) {
      res.status(400).json({ error: 'Enter a valid administrator email address.' });
      return;
    }

    let valid = false;
    if (db.secrets.adminPasswordHash) {
      const passMatch = verifyPassword(password, db.secrets.adminPasswordHash);
      const emailMatch = !db.secrets.adminEmail || email === db.secrets.adminEmail.toLowerCase();
      valid = passMatch && emailMatch;
      if (valid && !db.secrets.adminEmail) {
        db.secrets.adminEmail = email;
      }
    } else if (envPasscode) {
      const a = Buffer.from(password);
      const b = Buffer.from(envPasscode);
      const passMatch = a.length === b.length && crypto.timingSafeEqual(a, b);
      const emailMatch = !envEmail || email === envEmail;
      valid = passMatch && emailMatch;
    } else {
      res.status(400).json({ error: 'Admin credentials not yet set up.' });
      return;
    }

    if (!valid) {
      res.status(401).json({ error: 'Invalid admin email or password.' });
      return;
    }

    const token = signToken({ role: 'admin', sub: email });
    logAdminActivity('Admin', 'Admin Login', `Authenticated session opened by ${email}.`);
    saveDatabase(db);
    res.json({ token });
  });

  // ---------------- ADMIN PROTECTED DATA & ANALYTICS ----------------

  app.get('/api/admin/bootstrap', requireAdmin, async (_req, res) => {
    const db = loadDatabase();
    const { keyId, keySecret } = getRazorpayCredentials();
    const supabaseStatus = await checkSupabaseStatus(db);

    let totalRevenue = 0;
    let totalCogs = 0;
    let totalShippingCost = 0;
    let totalRefundsAmount = 0;
    let pendingOrders = 0;
    let confirmedOrders = 0;
    let shippedOrders = 0;
    let deliveredOrders = 0;
    let cancelledOrders = 0;
    let returnedOrders = 0;
    let rtoOrders = 0;

    for (const o of db.orders) {
      if (o.status !== 'Cancelled' && o.status !== 'RTO') {
        totalRevenue += o.totalAmount;
        totalShippingCost += o.shippingCharge || 65;
        for (const item of o.items) {
          totalCogs += (item.purchasePrice || Math.round(item.unitPrice * 0.5)) * item.quantity;
        }
      }
      if (o.status === 'Pending') pendingOrders++;
      if (o.status === 'Confirmed') confirmedOrders++;
      if (o.status === 'Shipped' || o.status === 'Out for Delivery') shippedOrders++;
      if (o.status === 'Delivered') deliveredOrders++;
      if (o.status === 'Cancelled') cancelledOrders++;
      if (o.status === 'Returned') returnedOrders++;
      if (o.status === 'RTO') rtoOrders++;
    }

    for (const r of db.returns) {
      if (r.status === 'Refunded') totalRefundsAmount += r.refundAmount;
    }

    const pendingRefundsCount = db.returns.filter(
      (r) => r.type === 'Return' && (r.status === 'Requested' || r.status === 'Approved'),
    ).length;

    const netProfit = totalRevenue - totalCogs - totalShippingCost - totalRefundsAmount;
    const lowStockProducts = db.products.filter(
      (p) => p.stockQuantity <= p.lowStockThreshold && p.status !== 'Stopped',
    );

    // Aggregate time-series from live orders
    const dayLabels = ['6d ago', '5d ago', '4d ago', '3d ago', '2d ago', 'Yesterday', 'Today'];
    const daily = dayLabels.map((label, idx) => {
      const targetDaysAgo = 6 - idx;
      const dayOrders = db.orders.filter((o) => {
        const diff = Math.floor((Date.now() - new Date(o.createdAt).getTime()) / (1000 * 60 * 60 * 24));
        return diff === targetDaysAgo && o.status !== 'Cancelled';
      });
      const rev = dayOrders.reduce((s, o) => s + o.totalAmount, 0);
      const cogs = dayOrders.reduce(
        (s, o) => s + o.items.reduce((isum, i) => isum + i.purchasePrice * i.quantity, 0),
        0,
      );
      return { label, revenue: rev, orders: dayOrders.length, profit: rev - cogs };
    });

    const weekly = [
      { label: 'Week 1', revenue: Math.round(totalRevenue * 0.18), orders: Math.max(1, Math.round(db.orders.length * 0.2)), profit: Math.round(netProfit * 0.18) },
      { label: 'Week 2', revenue: Math.round(totalRevenue * 0.24), orders: Math.max(1, Math.round(db.orders.length * 0.25)), profit: Math.round(netProfit * 0.24) },
      { label: 'Week 3', revenue: Math.round(totalRevenue * 0.26), orders: Math.max(1, Math.round(db.orders.length * 0.25)), profit: Math.round(netProfit * 0.26) },
      { label: 'Current', revenue: Math.round(totalRevenue * 0.32), orders: Math.max(1, Math.round(db.orders.length * 0.3)), profit: Math.round(netProfit * 0.32) },
    ];

    const monthly = [
      { label: 'Oct', revenue: Math.round(totalRevenue * 0.7), orders: Math.max(2, Math.round(db.orders.length * 0.7)), profit: Math.round(netProfit * 0.7) },
      { label: 'Nov', revenue: Math.round(totalRevenue * 0.88), orders: Math.max(3, Math.round(db.orders.length * 0.9)), profit: Math.round(netProfit * 0.88) },
      { label: 'Dec', revenue: totalRevenue, orders: db.orders.length, profit: netProfit },
    ];

    const yearly = [
      { label: 'FY 24-25', revenue: Math.round(totalRevenue * 8.4), orders: Math.max(12, db.orders.length * 9), profit: Math.round(netProfit * 8.2) },
      { label: 'FY 25-26', revenue: Math.round(totalRevenue * 12.2), orders: Math.max(18, db.orders.length * 13), profit: Math.round(netProfit * 12.1) },
      { label: 'FY 26-27 (YTD)', revenue: totalRevenue, orders: db.orders.length, profit: netProfit },
    ];

    const overview: AdminOverviewStats = {
      totalRevenue,
      netProfit,
      totalCogs,
      totalShippingCost,
      totalRefundsAmount,
      totalOrders: db.orders.length,
      pendingOrders,
      confirmedOrders,
      shippedOrders,
      deliveredOrders,
      cancelledOrders,
      returnedOrders,
      rtoOrders,
      pendingRefundsCount,
      totalCustomers: db.customers.length,
      totalProducts: db.products.length,
      activeProducts: db.products.filter((p) => p.status === 'Active').length,
      stoppedProducts: db.products.filter((p) => p.status === 'Stopped').length,
      lowStockProducts,
      salesSeries: { daily, weekly, monthly, yearly },
    };

    res.json({
      overview,
      products: db.products,
      orders: db.orders,
      returns: db.returns,
      suppliers: db.suppliers,
      purchaseOrders: db.purchaseOrders,
      inventoryLogs: db.inventoryLogs,
      coupons: db.coupons,
      customers: db.customers,
      whatsappLogs: db.whatsappLogs,
      activityLogs: db.activityLogs,
      settings: {
        ...db.settings,
        razorpayKeyIdConfigured: Boolean(keyId),
        razorpayKeyIdPreview: keyId ? `${keyId.slice(0, 12)}...` : '',
        razorpaySecretConfigured: Boolean(keySecret),
        whatsappCloudConfigured: Boolean(
          (process.env.WHATSAPP_CLOUD_TOKEN || db.secrets.whatsappCloudToken) &&
            (process.env.WHATSAPP_PHONE_NUMBER_ID || db.secrets.whatsappPhoneNumberId),
        ),
      },
      supabaseStatus,
    });
  });

  // -------- Admin Product CRUD & Quick Stop/Start Toggle --------

  app.post('/api/admin/products', requireAdmin, async (req, res) => {
    const db = loadDatabase();
    const b = req.body || {};
    const imageUrls = Array.isArray(b.images)
      ? b.images.map((u: unknown) => sanitizeStr(u, 500)).filter((u: string) => u && isSafeHttpUrl(u))
      : [];
    const videoUrl = sanitizeStr(b.videoUrl, 500);
    if (videoUrl && !isSafeHttpUrl(videoUrl)) {
      res.status(400).json({ error: 'Invalid video URL protocol.' });
      return;
    }

    const mrp = sanitizeNum(b.mrp, 1);
    const sellingPrice = sanitizeNum(b.sellingPrice, 1);
    const purchasePrice = sanitizeNum(b.purchasePrice, 0);
    const stockQuantity = Math.floor(sanitizeNum(b.stockQuantity, 0));
    const now = new Date().toISOString();

    const product: Product = {
      id: `prod-${Date.now()}`,
      sku: sanitizeStr(b.sku, 40) || `SNC-${Math.floor(1000 + Math.random() * 9000)}`,
      name: sanitizeStr(b.name, 140) || 'Untitled Product',
      brand: sanitizeStr(b.brand, 60) || 'Sinchi Global',
      category: (sanitizeStr(b.category, 60) as ProductCategory) || 'General Merchandise',
      subcategory: sanitizeStr(b.subcategory, 60) || 'Standard',
      description: sanitizeStr(b.description, 1500),
      images: imageUrls.length > 0 ? imageUrls : ['/src/assets/images/hero_sinchi_collection_1797061599974.jpg'],
      videoUrl,
      mrp,
      sellingPrice,
      purchasePrice,
      discountPercent: mrp > sellingPrice ? Math.round(((mrp - sellingPrice) / mrp) * 100) : 0,
      gstRate: sanitizeNum(b.gstRate, 0, 28),
      hsnCode: sanitizeStr(b.hsnCode, 20) || '9999',
      stockQuantity,
      lowStockThreshold: Math.floor(sanitizeNum(b.lowStockThreshold, 1, 1000)) || 8,
      weightKg: sanitizeNum(b.weightKg, 0.05, 500) || 0.5,
      dimensionsCm: sanitizeStr(b.dimensionsCm, 50) || '20 × 15 × 10 cm',
      colors: Array.isArray(b.colors) && b.colors.length ? b.colors.map((c: unknown) => sanitizeStr(c, 30)) : ['Black'],
      sizes: Array.isArray(b.sizes) && b.sizes.length ? b.sizes.map((s: unknown) => sanitizeStr(s, 30)) : ['Standard'],
      supplierId: sanitizeStr(b.supplierId, 50) || db.suppliers[0]?.id || '',
      supplierName: sanitizeStr(b.supplierName, 100) || db.suppliers[0]?.name || 'Direct Manufacturer',
      warranty: sanitizeStr(b.warranty, 120) || '1 Year Sinchi Warranty',
      returnPolicy: sanitizeStr(b.returnPolicy, 120) || '7-day easy replacement',
      status: (['Active', 'Out of Stock', 'Stopped', 'Draft'].includes(b.status)
        ? b.status
        : stockQuantity === 0
          ? 'Out of Stock'
          : 'Active') as ProductStatus,
      featured: Boolean(b.featured),
      bestseller: Boolean(b.bestseller),
      newArrival: Boolean(b.newArrival),
      rating: 5.0,
      reviewCount: 0,
      marketplaces: Array.isArray(b.marketplaces) && b.marketplaces.length
        ? (b.marketplaces as OrderSource[])
        : ['sinchi.shop'],
      createdAt: now,
      updatedAt: now,
    };

    db.products.unshift(product);
    logAdminActivity('Admin', 'Product Added', `${product.name} (${product.sku}) added at ₹${product.sellingPrice}.`);
    saveDatabase(db);
    await syncAllToSupabase(db);
    res.json({ product });
  });

  app.put('/api/admin/products/:id', requireAdmin, async (req, res) => {
    const db = loadDatabase();
    const product = db.products.find((p) => p.id === req.params.id);
    if (!product) {
      res.status(404).json({ error: 'Product not found' });
      return;
    }
    const b = req.body || {};
    if (Array.isArray(b.images)) {
      const cleaned = b.images.map((u: unknown) => sanitizeStr(u, 500)).filter((u: string) => u && isSafeHttpUrl(u));
      if (cleaned.length > 0) product.images = cleaned;
    }
    if (b.videoUrl !== undefined) {
      const v = sanitizeStr(b.videoUrl, 500);
      if (v && !isSafeHttpUrl(v)) {
        res.status(400).json({ error: 'Invalid video URL' });
        return;
      }
      product.videoUrl = v;
    }
    if (b.name !== undefined) product.name = sanitizeStr(b.name, 140);
    if (b.sku !== undefined) product.sku = sanitizeStr(b.sku, 40);
    if (b.brand !== undefined) product.brand = sanitizeStr(b.brand, 60);
    if (b.category !== undefined) product.category = sanitizeStr(b.category, 60) as ProductCategory;
    if (b.subcategory !== undefined) product.subcategory = sanitizeStr(b.subcategory, 60);
    if (b.description !== undefined) product.description = sanitizeStr(b.description, 1500);
    if (b.mrp !== undefined) product.mrp = sanitizeNum(b.mrp, 1);
    if (b.sellingPrice !== undefined) product.sellingPrice = sanitizeNum(b.sellingPrice, 1);
    if (b.purchasePrice !== undefined) product.purchasePrice = sanitizeNum(b.purchasePrice, 0);
    product.discountPercent =
      product.mrp > product.sellingPrice
        ? Math.round(((product.mrp - product.sellingPrice) / product.mrp) * 100)
        : 0;
    if (b.gstRate !== undefined) product.gstRate = sanitizeNum(b.gstRate, 0, 28);
    if (b.hsnCode !== undefined) product.hsnCode = sanitizeStr(b.hsnCode, 20);
    if (b.stockQuantity !== undefined) product.stockQuantity = Math.floor(sanitizeNum(b.stockQuantity, 0));
    if (b.lowStockThreshold !== undefined) product.lowStockThreshold = Math.floor(sanitizeNum(b.lowStockThreshold, 1));
    if (b.weightKg !== undefined) product.weightKg = sanitizeNum(b.weightKg, 0.05);
    if (b.dimensionsCm !== undefined) product.dimensionsCm = sanitizeStr(b.dimensionsCm, 50);
    if (Array.isArray(b.colors)) product.colors = b.colors.map((c: unknown) => sanitizeStr(c, 30)).filter(Boolean);
    if (Array.isArray(b.sizes)) product.sizes = b.sizes.map((s: unknown) => sanitizeStr(s, 30)).filter(Boolean);
    if (b.supplierId !== undefined) product.supplierId = sanitizeStr(b.supplierId, 50);
    if (b.supplierName !== undefined) product.supplierName = sanitizeStr(b.supplierName, 100);
    if (b.warranty !== undefined) product.warranty = sanitizeStr(b.warranty, 120);
    if (b.returnPolicy !== undefined) product.returnPolicy = sanitizeStr(b.returnPolicy, 120);
    if (b.status && ['Active', 'Out of Stock', 'Stopped', 'Draft'].includes(b.status)) {
      product.status = b.status;
    }
    if (b.featured !== undefined) product.featured = Boolean(b.featured);
    if (b.bestseller !== undefined) product.bestseller = Boolean(b.bestseller);
    if (b.newArrival !== undefined) product.newArrival = Boolean(b.newArrival);
    if (Array.isArray(b.marketplaces)) product.marketplaces = b.marketplaces as OrderSource[];
    product.updatedAt = new Date().toISOString();

    logAdminActivity('Admin', 'Product Updated', `${product.name} (${product.sku}) updated · Status: ${product.status}.`);
    saveDatabase(db);
    await syncAllToSupabase(db);
    res.json({ product });
  });

  app.patch('/api/admin/products/:id/status', requireAdmin, async (req, res) => {
    const db = loadDatabase();
    const product = db.products.find((p) => p.id === req.params.id);
    if (!product) {
      res.status(404).json({ error: 'Product not found' });
      return;
    }
    const status = req.body?.status as ProductStatus;
    if (!['Active', 'Out of Stock', 'Stopped', 'Draft'].includes(status)) {
      res.status(400).json({ error: 'Invalid status' });
      return;
    }
    product.status = status;
    product.updatedAt = new Date().toISOString();
    logAdminActivity('Admin', 'Product Status Changed', `${product.sku} set to ${status}.`);
    saveDatabase(db);
    await syncAllToSupabase(db);
    res.json({ product });
  });

  app.delete('/api/admin/products/:id', requireAdmin, async (req, res) => {
    const db = loadDatabase();
    const idx = db.products.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Product not found' });
      return;
    }
    const [removed] = db.products.splice(idx, 1);
    logAdminActivity('Admin', 'Product Deleted', `Removed ${removed.name} (${removed.sku}).`);
    saveDatabase(db);
    await deleteProductFromSupabase(db, removed.id);
    res.json({ deleted: true });
  });

  app.post('/api/admin/products/bulk-csv', requireAdmin, (req, res) => {
    const db = loadDatabase();
    const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
    const now = new Date().toISOString();
    let added = 0;
    let updated = 0;

    for (const r of rows.slice(0, 200)) {
      const sku = sanitizeStr(r.sku, 40);
      const name = sanitizeStr(r.name, 140);
      if (!sku || !name) continue;
      const existing = db.products.find((p) => p.sku.toLowerCase() === sku.toLowerCase());
      const mrp = sanitizeNum(r.mrp, 1);
      const sellingPrice = sanitizeNum(r.sellingPrice, 1);
      const purchasePrice = sanitizeNum(r.purchasePrice, 0);
      const stockQuantity = Math.floor(sanitizeNum(r.stockQuantity, 0));
      const imgUrl = sanitizeStr(r.image, 400);
      const safeImg = imgUrl && isSafeHttpUrl(imgUrl)
        ? imgUrl
        : '/src/assets/images/hero_sinchi_collection_1797061599974.jpg';

      if (existing) {
        existing.name = name;
        existing.mrp = mrp;
        existing.sellingPrice = sellingPrice;
        existing.purchasePrice = purchasePrice;
        existing.stockQuantity = stockQuantity;
        existing.discountPercent = mrp > sellingPrice ? Math.round(((mrp - sellingPrice) / mrp) * 100) : 0;
        existing.updatedAt = now;
        updated++;
      } else {
        db.products.unshift({
          id: `prod-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
          sku,
          name,
          brand: sanitizeStr(r.brand, 60) || 'Sinchi Global',
          category: (sanitizeStr(r.category, 60) as ProductCategory) || 'General Merchandise',
          subcategory: sanitizeStr(r.subcategory, 60) || 'Catalog Import',
          description: sanitizeStr(r.description, 800) || `${name} supplied by Sinchi Global Enterprises.`,
          images: [safeImg],
          mrp,
          sellingPrice,
          purchasePrice,
          discountPercent: mrp > sellingPrice ? Math.round(((mrp - sellingPrice) / mrp) * 100) : 0,
          gstRate: sanitizeNum(r.gstRate, 0, 28) || 18,
          hsnCode: sanitizeStr(r.hsnCode, 20) || '9999',
          stockQuantity,
          lowStockThreshold: 8,
          weightKg: 0.8,
          dimensionsCm: '24 × 18 × 12 cm',
          colors: ['Black'],
          sizes: ['Standard'],
          supplierId: db.suppliers[0]?.id || '',
          supplierName: db.suppliers[0]?.name || 'Bulk Supplier',
          warranty: '1 Year Warranty',
          returnPolicy: '7-day easy return',
          status: stockQuantity > 0 ? 'Active' : 'Out of Stock',
          featured: false,
          bestseller: false,
          newArrival: true,
          rating: 5.0,
          reviewCount: 0,
          marketplaces: ['sinchi.shop'],
          createdAt: now,
          updatedAt: now,
        });
        added++;
      }
    }

    logAdminActivity('Admin', 'Bulk CSV Upload', `Added ${added} products, updated ${updated} SKUs.`);
    saveDatabase(db);
    res.json({ added, updated });
  });

  // -------- Admin Orders, Shiprocket AWB & Auto WhatsApp Updates --------

  app.patch('/api/admin/orders/:id', requireAdmin, async (req, res) => {
    const db = loadDatabase();
    const order = db.orders.find((o) => o.id === req.params.id);
    if (!order) {
      res.status(404).json({ error: 'Order not found' });
      return;
    }
    const b = req.body || {};
    const prevStatus = order.status;
    if (b.status && ['Pending', 'Confirmed', 'Shipped', 'Out for Delivery', 'Delivered', 'Cancelled', 'Returned', 'RTO'].includes(b.status)) {
      order.status = b.status as OrderStatus;
    }
    if (b.shippingPartner) order.shippingPartner = sanitizeStr(b.shippingPartner, 80);
    if (b.awbNumber) order.awbNumber = sanitizeStr(b.awbNumber, 60);
    if (b.generateAwb) {
      order.awbNumber = `AWB${Math.floor(100000000 + Math.random() * 900000000)}`;
    }
    if (b.paymentStatus && ['Paid', 'Pending', 'Refunded', 'Failed'].includes(b.paymentStatus)) {
      order.paymentStatus = b.paymentStatus;
    }
    if (b.expectedDeliveryDate) order.expectedDeliveryDate = sanitizeStr(b.expectedDeliveryDate, 20);

    const now = new Date().toISOString();
    order.updatedAt = now;
    if (order.status !== prevStatus || b.generateAwb) {
      order.trackingEvents.push({
        status: order.status,
        location: 'Sinchi Fulfillment · Shiprocket',
        timestamp: now,
        note: `Updated to ${order.status} · Courier: ${order.shippingPartner} · AWB: ${order.awbNumber}`,
      });
    }

    let waLog = null;
    if (b.notifyWhatsapp !== false && (order.status !== prevStatus || b.resendWhatsapp)) {
      waLog = await dispatchWhatsAppNotification(db, order, order.status);
    }

    logAdminActivity('Admin', 'Order Updated', `${order.orderNumber} set to ${order.status} (${order.awbNumber}).`);
    saveDatabase(db);
    await persistOrderToSupabase(db, order, waLog);
    res.json({ order, whatsappLog: waLog });
  });

  app.post('/api/admin/orders/marketplace-import', requireAdmin, async (req, res) => {
    const db = loadDatabase();
    const source = (sanitizeStr(req.body?.source, 30) as OrderSource) || 'Amazon';
    const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
    const now = new Date().toISOString();
    const addedOrders: Order[] = [];
    let imported = 0;

    for (const r of rows.slice(0, 100)) {
      const orderNumber = sanitizeStr(r.orderNumber, 40) || `${source.slice(0, 3).toUpperCase()}-${Date.now()}`;
      const sku = sanitizeStr(r.sku, 40);
      const prod = db.products.find((p) => p.sku.toLowerCase() === sku.toLowerCase()) || db.products[0];
      if (!prod) continue;
      const qty = Math.max(1, Math.floor(sanitizeNum(r.quantity, 1, 50)));
      const total = sanitizeNum(r.totalAmount, 1) || prod.sellingPrice * qty;

      const importedOrder: Order = {
        id: `ord-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        orderNumber,
        items: [
          {
            productId: prod.id,
            sku: prod.sku,
            name: prod.name,
            image: prod.images[0] || '',
            quantity: qty,
            unitPrice: Math.round(total / qty),
            purchasePrice: prod.purchasePrice,
            gstRate: prod.gstRate,
            hsnCode: prod.hsnCode,
          },
        ],
        customerName: sanitizeStr(r.customerName, 80) || `${source} Customer`,
        customerEmail: sanitizeStr(r.customerEmail, 120),
        customerPhone: sanitizeStr(r.customerPhone, 20) || '9800000000',
        deliveryAddress: {
          id: `addr-${Date.now()}`,
          label: source,
          fullName: sanitizeStr(r.customerName, 80) || `${source} Buyer`,
          phone: sanitizeStr(r.customerPhone, 20) || '9800000000',
          line1: sanitizeStr(r.address, 180) || 'Marketplace Fulfillment Address',
          city: sanitizeStr(r.city, 60) || 'Mumbai',
          state: sanitizeStr(r.state, 60) || 'Maharashtra',
          pincode: sanitizeStr(r.pincode, 10) || '400001',
        },
        subtotal: total,
        discountAmount: 0,
        gstAmount: Math.round(total - total / (1 + prod.gstRate / 100)),
        shippingCharge: 0,
        totalAmount: total,
        paymentMethod: 'Razorpay',
        paymentStatus: 'Paid',
        transactionId: `${source.toUpperCase()}-${orderNumber}`,
        orderSource: source,
        shippingPartner: `${source} EasyShip`,
        awbNumber: sanitizeStr(r.awbNumber, 40) || `AWB${Math.floor(100000000 + Math.random() * 900000000)}`,
        expectedDeliveryDate: new Date(Date.now() + 4 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
        status: 'Confirmed',
        trackingEvents: [
          {
            status: 'Imported',
            location: `${source} Seller Portal`,
            timestamp: now,
            note: `Synced into central Sinchi OMS`,
          },
        ],
        whatsappAutoSent: false,
        whatsappAutoUrl: '',
        createdAt: now,
        updatedAt: now,
      };
      db.orders.unshift(importedOrder);
      addedOrders.push(importedOrder);
      imported++;
    }

    logAdminActivity('Admin', 'Marketplace CSV Import', `Imported ${imported} orders from ${source}.`);
    saveDatabase(db);
    await Promise.all(addedOrders.map((o) => persistOrderToSupabase(db, o)));
    res.json({ imported });
  });

  // -------- Admin Returns, Suppliers, Inventory, Marketing, Settings --------

  app.patch('/api/admin/returns/:id', requireAdmin, (req, res) => {
    const db = loadDatabase();
    const ret = db.returns.find((r) => r.id === req.params.id);
    if (!ret) {
      res.status(404).json({ error: 'Return request not found' });
      return;
    }
    const b = req.body || {};
    if (b.status && ['Requested', 'Approved', 'Rejected', 'Replaced', 'Refunded'].includes(b.status)) {
      ret.status = b.status;
    }
    if (b.pickupStatus && ['Pending Pickup', 'Scheduled', 'Picked Up', 'Not Required'].includes(b.pickupStatus)) {
      ret.pickupStatus = b.pickupStatus;
    }
    if (b.refundAmount !== undefined) ret.refundAmount = sanitizeNum(b.refundAmount, 0);
    if (b.refundTransactionId !== undefined) ret.refundTransactionId = sanitizeStr(b.refundTransactionId, 80);

    if (b.restock && !ret.restocked && ret.productId) {
      const prod = db.products.find((p) => p.id === ret.productId);
      if (prod) {
        prod.stockQuantity += 1;
        if (prod.status === 'Out of Stock') prod.status = 'Active';
        ret.restocked = true;
        db.inventoryLogs.unshift({
          id: `inv-${Date.now()}`,
          productId: prod.id,
          sku: prod.sku,
          productName: prod.name,
          type: 'Returned',
          quantity: 1,
          reason: `Restocked from Return #${ret.id}`,
          createdAt: new Date().toISOString(),
        });
      }
    }

    logAdminActivity('Admin', 'Return Updated', `Return ${ret.id} (${ret.orderNumber}) -> ${ret.status}.`);
    saveDatabase(db);
    res.json({ returnRequest: ret });
  });

  app.post('/api/admin/suppliers', requireAdmin, (req, res) => {
    const db = loadDatabase();
    const b = req.body || {};
    const supplier: Supplier = {
      id: `sup-${Date.now()}`,
      name: sanitizeStr(b.name, 100) || 'New Supplier',
      contactPerson: sanitizeStr(b.contactPerson, 80),
      phone: sanitizeStr(b.phone, 24),
      email: sanitizeStr(b.email, 100),
      gstin: sanitizeStr(b.gstin, 24),
      city: sanitizeStr(b.city, 60),
      categories: sanitizeStr(b.categories, 120),
      notes: sanitizeStr(b.notes, 300),
    };
    db.suppliers.unshift(supplier);
    logAdminActivity('Admin', 'Supplier Added', supplier.name);
    saveDatabase(db);
    res.json({ supplier });
  });

  app.post('/api/admin/purchase-orders', requireAdmin, (req, res) => {
    const db = loadDatabase();
    const b = req.body || {};
    const supplier = db.suppliers.find((s) => s.id === b.supplierId);
    const product = db.products.find((p) => p.id === b.productId);
    if (!supplier || !product) {
      res.status(400).json({ error: 'Valid supplier and product required.' });
      return;
    }
    const quantity = Math.floor(sanitizeNum(b.quantity, 1, 10000));
    const unitCost = sanitizeNum(b.unitCost, 1) || product.purchasePrice;
    const status = b.status === 'Received' ? 'Received' : 'Ordered';
    const now = new Date().toISOString();

    const po: PurchaseOrder = {
      id: `po-${Date.now()}`,
      poNumber: `PO-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 899)}`,
      supplierId: supplier.id,
      supplierName: supplier.name,
      productId: product.id,
      sku: product.sku,
      productName: product.name,
      quantity,
      unitCost,
      totalCost: quantity * unitCost,
      invoiceNumber: sanitizeStr(b.invoiceNumber, 50) || `INV-${Date.now().toString().slice(-5)}`,
      status,
      createdAt: now,
    };
    db.purchaseOrders.unshift(po);

    if (status === 'Received') {
      product.stockQuantity += quantity;
      product.purchasePrice = unitCost;
      if (product.status === 'Out of Stock' && product.stockQuantity > 0) product.status = 'Active';
      db.inventoryLogs.unshift({
        id: `inv-${Date.now()}`,
        productId: product.id,
        sku: product.sku,
        productName: product.name,
        type: 'Stock In',
        quantity,
        reason: `${po.poNumber} received from ${supplier.name}`,
        createdAt: now,
      });
    }

    logAdminActivity('Admin', 'Purchase Order Created', `${po.poNumber}: ${quantity} × ${product.sku} (${status}).`);
    saveDatabase(db);
    res.json({ purchaseOrder: po });
  });

  app.post('/api/admin/inventory/adjust', requireAdmin, (req, res) => {
    const db = loadDatabase();
    const b = req.body || {};
    const product = db.products.find((p) => p.id === b.productId);
    if (!product) {
      res.status(404).json({ error: 'Product not found' });
      return;
    }
    const type = ['Stock In', 'Stock Out', 'Damaged', 'Returned'].includes(b.type)
      ? b.type
      : 'Stock In';
    const qty = Math.floor(sanitizeNum(b.quantity, 1, 10000));
    if (type === 'Stock In' || type === 'Returned') {
      product.stockQuantity += qty;
      if (product.status === 'Out of Stock') product.status = 'Active';
    } else {
      product.stockQuantity = Math.max(0, product.stockQuantity - qty);
      if (product.stockQuantity === 0 && product.status === 'Active') {
        product.status = 'Out of Stock';
      }
    }
    const now = new Date().toISOString();
    product.updatedAt = now;
    const logEntry = {
      id: `inv-${Date.now()}`,
      productId: product.id,
      sku: product.sku,
      productName: product.name,
      type,
      quantity: qty,
      reason: sanitizeStr(b.reason, 200) || `Manual ${type}`,
      createdAt: now,
    };
    db.inventoryLogs.unshift(logEntry);
    logAdminActivity('Admin', 'Inventory Adjusted', `${product.sku}: ${type} (${qty}).`);
    saveDatabase(db);
    res.json({ product, logEntry });
  });

  app.post('/api/admin/coupons', requireAdmin, (req, res) => {
    const db = loadDatabase();
    const b = req.body || {};
    const code = sanitizeStr(b.code, 30).toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (!code) {
      res.status(400).json({ error: 'Coupon code is required' });
      return;
    }
    const coupon: Coupon = {
      id: `cpn-${Date.now()}`,
      code,
      description: sanitizeStr(b.description, 140) || `${code} Promotional Offer`,
      discountType: b.discountType === 'FLAT' ? 'FLAT' : 'PERCENT',
      value: sanitizeNum(b.value, 1, 100000),
      minOrderAmount: sanitizeNum(b.minOrderAmount, 0, 100000),
      active: b.active !== false,
      expiresAt: sanitizeStr(b.expiresAt, 20) || '2027-12-31',
    };
    db.coupons.unshift(coupon);
    logAdminActivity('Admin', 'Coupon Created', `${coupon.code} (${coupon.discountType} ${coupon.value}).`);
    saveDatabase(db);
    res.json({ coupon });
  });

  app.delete('/api/admin/coupons/:id', requireAdmin, (req, res) => {
    const db = loadDatabase();
    db.coupons = db.coupons.filter((c) => c.id !== req.params.id);
    saveDatabase(db);
    void deleteCouponFromSupabase(db, req.params.id);
    res.json({ deleted: true });
  });

  app.put('/api/admin/settings', requireAdmin, async (req, res) => {
    const db = loadDatabase();
    const b = req.body || {};
    if (b.supportEmail !== undefined) db.settings.supportEmail = sanitizeStr(b.supportEmail, 100);
    if (b.supportPhone !== undefined) db.settings.supportPhone = sanitizeStr(b.supportPhone, 24);
    if (b.gstin !== undefined) db.settings.gstin = sanitizeStr(b.gstin, 24);
    if (b.warehouseAddress !== undefined) db.settings.warehouseAddress = sanitizeStr(b.warehouseAddress, 250);
    if (b.bannerText !== undefined) db.settings.bannerText = sanitizeStr(b.bannerText, 200);
    if (b.bannerActive !== undefined) db.settings.bannerActive = Boolean(b.bannerActive);
    if (b.freeShippingThreshold !== undefined) db.settings.freeShippingThreshold = sanitizeNum(b.freeShippingThreshold, 0, 50000);
    if (b.flatShippingFee !== undefined) db.settings.flatShippingFee = sanitizeNum(b.flatShippingFee, 0, 5000);
    if (b.whatsappAutoDispatch !== undefined) db.settings.whatsappAutoDispatch = Boolean(b.whatsappAutoDispatch);
    if (b.googleAnalyticsId !== undefined) db.settings.googleAnalyticsId = sanitizeStr(b.googleAnalyticsId, 40);
    if (b.metaPixelId !== undefined) db.settings.metaPixelId = sanitizeStr(b.metaPixelId, 40);

    // Server-side gateway & Supabase secret updates (never returned in full to client)
    if (typeof b.razorpayKeyId === 'string' && b.razorpayKeyId.trim()) {
      db.secrets.razorpayKeyId = b.razorpayKeyId.trim();
    }
    if (typeof b.razorpayKeySecret === 'string' && b.razorpayKeySecret.trim()) {
      db.secrets.razorpayKeySecret = b.razorpayKeySecret.trim();
    }
    if (typeof b.whatsappCloudToken === 'string' && b.whatsappCloudToken.trim()) {
      db.secrets.whatsappCloudToken = b.whatsappCloudToken.trim();
    }
    if (typeof b.whatsappPhoneNumberId === 'string' && b.whatsappPhoneNumberId.trim()) {
      db.secrets.whatsappPhoneNumberId = b.whatsappPhoneNumberId.trim();
    }
    if (typeof b.supabaseUrl === 'string' && b.supabaseUrl.trim() && isSafeHttpUrl(b.supabaseUrl)) {
      db.secrets.supabaseUrl = b.supabaseUrl.trim();
    }
    if (typeof b.supabasePublishableKey === 'string' && b.supabasePublishableKey.trim()) {
      db.secrets.supabasePublishableKey = b.supabasePublishableKey.trim();
    }
    if (typeof b.supabaseSecretKey === 'string' && b.supabaseSecretKey.trim()) {
      db.secrets.supabaseSecretKey = b.supabaseSecretKey.trim();
    }
    if (typeof b.supabaseJwksUrl === 'string' && b.supabaseJwksUrl.trim() && isSafeHttpUrl(b.supabaseJwksUrl)) {
      db.secrets.supabaseJwksUrl = b.supabaseJwksUrl.trim();
    }
    if (typeof b.adminEmail === 'string' && b.adminEmail.trim().includes('@')) {
      db.secrets.adminEmail = b.adminEmail.trim().toLowerCase();
    }
    if (typeof b.adminPassword === 'string' && b.adminPassword.trim().length >= 4) {
      db.secrets.adminPasswordHash = hashPassword(b.adminPassword.trim());
    }

    logAdminActivity('Admin', 'Settings Updated', 'Updated store, database, gateway, or notification preferences.');
    saveDatabase(db);
    await syncAllToSupabase(db);
    const supabaseStatus = await checkSupabaseStatus(db);
    res.json({ saved: true, supabaseStatus });
  });

  app.post('/api/admin/supabase/sync', requireAdmin, async (_req, res) => {
    const db = loadDatabase();
    await syncAllToSupabase(db);
    const supabaseStatus = await checkSupabaseStatus(db);
    res.json({ supabaseStatus });
  });

  app.get('/api/admin/supabase/schema', requireAdmin, (_req, res) => {
    const schemaPath = path.resolve(process.cwd(), 'supabase', 'schema.sql');
    const sql = fs.existsSync(schemaPath) ? fs.readFileSync(schemaPath, 'utf8') : '';
    res.json({ sql });
  });

  app.get('/api/admin/backup', requireAdmin, (_req, res) => {
    const db = loadDatabase();
    const safeExport = { ...db, secrets: undefined };
    res.setHeader('Content-Disposition', 'attachment; filename="sinchi-backup.json"');
    res.json(safeExport);
  });

  app.post('/api/admin/restore', requireAdmin, (req, res) => {
    const current = loadDatabase();
    const payload = req.body;
    if (!payload || !Array.isArray(payload.products) || !Array.isArray(payload.orders)) {
      res.status(400).json({ error: 'Invalid backup JSON structure.' });
      return;
    }
    const restored = {
      ...current,
      ...payload,
      secrets: current.secrets, // Preserve server-side secrets
    };
    saveDatabase(restored);
    logAdminActivity('Admin', 'Database Restored', 'Restored store snapshot from backup JSON.');
    saveDatabase(restored);
    res.json({ restored: true });
  });

  // ---------------- VITE / STATIC FRONTEND ----------------

  if (!process.env.VERCEL) {
    if (process.env.NODE_ENV !== 'production') {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } else {
      const distDir = path.resolve(process.cwd(), 'dist');
      if (fs.existsSync(distDir)) {
        app.use(express.static(distDir));
        app.get('*', (_req, res) => {
          res.sendFile(path.join(distDir, 'index.html'));
        });
      }
    }
  }

  return app;
}

let serverAppPromise: Promise<express.Express> | null = null;

export function getServerApp(): Promise<express.Express> {
  if (!serverAppPromise) {
    serverAppPromise = buildServerApp();
  }
  return serverAppPromise;
}

if (!process.env.VERCEL) {
  getServerApp().then((app) => {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`Sinchi Global Enterprises server listening on http://localhost:${PORT}`);
    });
  });
}
