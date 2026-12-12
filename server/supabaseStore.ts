import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { StoreDatabase } from './store.ts';
import type {
  ActivityLog,
  Coupon,
  CustomerProfile,
  InventoryLog,
  Order,
  Product,
  ProductCategory,
  ProductReview,
  ProductStatus,
  PublicStoreSettings,
  PurchaseOrder,
  ReturnRequest,
  Supplier,
  WhatsAppLog,
} from '../src/types.ts';

export interface SupabaseStatus {
  configured: boolean;
  connected: boolean;
  schemaReady: boolean;
  urlPreview: string;
  lastSyncedAt: string | null;
  error?: string;
}

let lastSyncedAt: string | null = null;
let lastSyncError: string | undefined;

export function getSupabaseConfig(db?: StoreDatabase): {
  url: string;
  secretKey: string;
  publishableKey: string;
  jwksUrl: string;
} {
  const url = (
    process.env.SUPABASE_URL ||
    db?.secrets?.supabaseUrl ||
    'https://gbfdfvdvebkahlpjucdg.supabase.co'
  ).trim();
  const secretKey = (process.env.SUPABASE_SECRET_KEY || db?.secrets?.supabaseSecretKey || '').trim();
  const publishableKey = (
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    db?.secrets?.supabasePublishableKey ||
    'sb_publishable_he8IC5K3YOlWOq2Q9D5XEA_f9IpPec4'
  ).trim();
  const jwksUrl = (process.env.SUPABASE_JWKS_URL || db?.secrets?.supabaseJwksUrl || '').trim();
  return { url, secretKey, publishableKey, jwksUrl };
}

export function createAdminSupabaseClient(db?: StoreDatabase): SupabaseClient | null {
  const { url, secretKey, publishableKey } = getSupabaseConfig(db);
  const key = secretKey || publishableKey;
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function mapProductToRow(p: Product) {
  return {
    id: p.id,
    sku: p.sku,
    name: p.name,
    brand: p.brand,
    category: p.category,
    subcategory: p.subcategory,
    description: p.description,
    images: p.images,
    video_url: p.videoUrl || '',
    mrp: p.mrp,
    selling_price: p.sellingPrice,
    purchase_price: p.purchasePrice,
    discount_percent: p.discountPercent,
    gst_rate: p.gstRate,
    hsn_code: p.hsnCode,
    stock_quantity: p.stockQuantity,
    low_stock_threshold: p.lowStockThreshold,
    weight_kg: p.weightKg,
    dimensions_cm: p.dimensionsCm,
    colors: p.colors,
    sizes: p.sizes,
    supplier_id: p.supplierId,
    supplier_name: p.supplierName,
    warranty: p.warranty,
    return_policy: p.returnPolicy,
    status: p.status,
    featured: p.featured,
    bestseller: p.bestseller,
    new_arrival: p.newArrival,
    rating: p.rating,
    review_count: p.reviewCount,
    marketplaces: p.marketplaces,
    created_at: p.createdAt,
    updated_at: p.updatedAt,
  };
}

function mapRowToProduct(r: Record<string, unknown>): Product {
  return {
    id: String(r.id),
    sku: String(r.sku),
    name: String(r.name),
    brand: String(r.brand || 'Sinchi Global'),
    category: (r.category as ProductCategory) || 'General Merchandise',
    subcategory: String(r.subcategory || ''),
    description: String(r.description || ''),
    images: Array.isArray(r.images) ? (r.images as string[]) : [],
    videoUrl: r.video_url ? String(r.video_url) : '',
    mrp: Number(r.mrp || 0),
    sellingPrice: Number(r.selling_price || 0),
    purchasePrice: Number(r.purchase_price || 0),
    discountPercent: Number(r.discount_percent || 0),
    gstRate: Number(r.gst_rate ?? 18),
    hsnCode: String(r.hsn_code || '9999'),
    stockQuantity: Number(r.stock_quantity || 0),
    lowStockThreshold: Number(r.low_stock_threshold ?? 8),
    weightKg: Number(r.weight_kg ?? 0.5),
    dimensionsCm: String(r.dimensions_cm || ''),
    colors: Array.isArray(r.colors) ? (r.colors as string[]) : [],
    sizes: Array.isArray(r.sizes) ? (r.sizes as string[]) : [],
    supplierId: String(r.supplier_id || ''),
    supplierName: String(r.supplier_name || ''),
    warranty: String(r.warranty || ''),
    returnPolicy: String(r.return_policy || ''),
    status: (r.status as ProductStatus) || 'Active',
    featured: Boolean(r.featured),
    bestseller: Boolean(r.bestseller),
    newArrival: Boolean(r.new_arrival),
    rating: Number(r.rating ?? 5),
    reviewCount: Number(r.review_count || 0),
    marketplaces: Array.isArray(r.marketplaces) ? (r.marketplaces as Product['marketplaces']) : ['sinchi.shop'],
    createdAt: String(r.created_at || new Date().toISOString()),
    updatedAt: String(r.updated_at || new Date().toISOString()),
  };
}

function mapOrderToRow(o: Order) {
  return {
    id: o.id,
    order_number: o.orderNumber,
    items: o.items,
    customer_name: o.customerName,
    customer_email: o.customerEmail,
    customer_phone: o.customerPhone,
    delivery_address: o.deliveryAddress,
    subtotal: o.subtotal,
    discount_amount: o.discountAmount,
    coupon_code: o.couponCode || '',
    gst_amount: o.gstAmount,
    shipping_charge: o.shippingCharge,
    total_amount: o.totalAmount,
    payment_method: o.paymentMethod,
    payment_status: o.paymentStatus,
    transaction_id: o.transactionId,
    razorpay_order_id: o.razorpayOrderId || '',
    order_source: o.orderSource,
    shipping_partner: o.shippingPartner,
    awb_number: o.awbNumber,
    expected_delivery_date: o.expectedDeliveryDate,
    status: o.status,
    tracking_events: o.trackingEvents,
    whatsapp_auto_sent: o.whatsappAutoSent,
    whatsapp_auto_url: o.whatsappAutoUrl,
    created_at: o.createdAt,
    updated_at: o.updatedAt,
  };
}

function mapRowToOrder(r: Record<string, unknown>): Order {
  return {
    id: String(r.id),
    orderNumber: String(r.order_number),
    items: (r.items as Order['items']) || [],
    customerName: String(r.customer_name),
    customerEmail: String(r.customer_email || ''),
    customerPhone: String(r.customer_phone),
    deliveryAddress: r.delivery_address as Order['deliveryAddress'],
    subtotal: Number(r.subtotal || 0),
    discountAmount: Number(r.discount_amount || 0),
    couponCode: r.coupon_code ? String(r.coupon_code) : undefined,
    gstAmount: Number(r.gst_amount || 0),
    shippingCharge: Number(r.shipping_charge || 0),
    totalAmount: Number(r.total_amount || 0),
    paymentMethod: r.payment_method as Order['paymentMethod'],
    paymentStatus: r.payment_status as Order['paymentStatus'],
    transactionId: String(r.transaction_id || ''),
    razorpayOrderId: r.razorpay_order_id ? String(r.razorpay_order_id) : undefined,
    orderSource: (r.order_source as Order['orderSource']) || 'sinchi.shop',
    shippingPartner: String(r.shipping_partner || ''),
    awbNumber: String(r.awb_number || ''),
    expectedDeliveryDate: String(r.expected_delivery_date || ''),
    status: r.status as Order['status'],
    trackingEvents: (r.tracking_events as Order['trackingEvents']) || [],
    whatsappAutoSent: Boolean(r.whatsapp_auto_sent),
    whatsappAutoUrl: String(r.whatsapp_auto_url || ''),
    createdAt: String(r.created_at || new Date().toISOString()),
    updatedAt: String(r.updated_at || new Date().toISOString()),
  };
}

function mapCustomerToRow(c: CustomerProfile) {
  return {
    id: c.id,
    name: c.name,
    email: c.email,
    phone: c.phone,
    addresses: c.addresses,
    wishlist: c.wishlist,
    created_at: c.createdAt,
  };
}

function mapRowToCustomer(r: Record<string, unknown>): CustomerProfile {
  return {
    id: String(r.id),
    name: String(r.name || 'Sinchi Customer'),
    email: String(r.email || ''),
    phone: String(r.phone || ''),
    addresses: Array.isArray(r.addresses) ? (r.addresses as CustomerProfile['addresses']) : [],
    wishlist: Array.isArray(r.wishlist) ? (r.wishlist as string[]) : [],
    createdAt: String(r.created_at || new Date().toISOString()),
  };
}

// -------- Direct Awaited User & Order Persistence --------

export async function persistCustomerToSupabase(
  db: StoreDatabase,
  customer: CustomerProfile,
): Promise<boolean> {
  const client = createAdminSupabaseClient(db);
  if (!client) return false;
  const { error } = await client
    .from('sinchi_customers')
    .upsert(mapCustomerToRow(customer), { onConflict: 'id' });
  if (error) {
    lastSyncError = error.message;
    return false;
  }
  lastSyncedAt = new Date().toISOString();
  return true;
}

export async function persistOrderToSupabase(
  db: StoreDatabase,
  order: Order,
  waLogs?: WhatsAppLog | WhatsAppLog[] | null,
): Promise<boolean> {
  const client = createAdminSupabaseClient(db);
  if (!client) return false;
  const ops = [
    client.from('sinchi_orders').upsert(mapOrderToRow(order), { onConflict: 'id' }),
  ];
  const logList = Array.isArray(waLogs) ? waLogs : waLogs ? [waLogs] : [];
  if (logList.length > 0) {
    ops.push(
      client.from('sinchi_whatsapp_logs').upsert(
        logList.map((waLog) => ({
          id: waLog.id,
          order_id: waLog.orderId,
          order_number: waLog.orderNumber,
          customer_phone: waLog.customerPhone,
          customer_name: waLog.customerName,
          message: waLog.message,
          dispatch_mode: waLog.dispatchMode,
          status: waLog.status,
          whatsapp_url: waLog.whatsappUrl,
          created_at: waLog.createdAt,
        })),
        { onConflict: 'id' },
      ),
    );
  }
  const results = await Promise.all(ops);
  const firstErr = results.find((r) => r.error)?.error;
  if (firstErr) {
    lastSyncError = firstErr.message;
    return false;
  }
  lastSyncedAt = new Date().toISOString();
  return true;
}

export async function findOrHydrateCustomerFromSupabase(
  db: StoreDatabase,
  identifier: string,
  isEmail: boolean,
): Promise<CustomerProfile | null> {
  const client = createAdminSupabaseClient(db);
  if (!client) return null;
  const query = client.from('sinchi_customers').select('*');
  const { data, error } = isEmail
    ? await query.ilike('email', identifier).limit(1)
    : await query.ilike('phone', `%${identifier.replace(/\D/g, '').slice(-10)}`).limit(1);
  if (error || !data || data.length === 0) return null;
  const cust = mapRowToCustomer(data[0] as Record<string, unknown>);
  const idx = db.customers.findIndex((c) => c.id === cust.id);
  if (idx >= 0) db.customers[idx] = cust;
  else db.customers.push(cust);
  return cust;
}

export async function fetchCustomerDataFromSupabase(
  db: StoreDatabase,
  customerId: string,
): Promise<{ customer: CustomerProfile | null; orders: Order[] } | null> {
  const client = createAdminSupabaseClient(db);
  if (!client) return null;

  const { data: custRow, error: custErr } = await client
    .from('sinchi_customers')
    .select('*')
    .eq('id', customerId)
    .maybeSingle();
  if (custErr || !custRow) return null;

  const customer = mapRowToCustomer(custRow as Record<string, unknown>);
  const { data: orderRows } = await client
    .from('sinchi_orders')
    .select('*')
    .order('created_at', { ascending: false });

  const allOrders = (orderRows || []).map((r) => mapRowToOrder(r as Record<string, unknown>));
  const cleanPhone = customer.phone.replace(/\D/g, '').slice(-10);
  const orders = allOrders.filter(
    (o) =>
      (customer.email && o.customerEmail.toLowerCase() === customer.email.toLowerCase()) ||
      (cleanPhone && o.customerPhone.replace(/\D/g, '').endsWith(cleanPhone)),
  );
  return { customer, orders };
}

export async function fetchOrderFromSupabase(
  db: StoreDatabase,
  queryStr: string,
): Promise<Order | null> {
  const client = createAdminSupabaseClient(db);
  if (!client) return null;
  const upper = queryStr.toUpperCase();
  const { data, error } = await client
    .from('sinchi_orders')
    .select('*')
    .or(`order_number.ilike.${upper},awb_number.ilike.${upper},id.ilike.${upper}`)
    .limit(1);
  if (error || !data || data.length === 0) return null;
  return mapRowToOrder(data[0] as Record<string, unknown>);
}

export async function checkSupabaseStatus(db?: StoreDatabase): Promise<SupabaseStatus> {
  const { url, secretKey, publishableKey } = getSupabaseConfig(db);
  if (!url || (!secretKey && !publishableKey)) {
    return {
      configured: false,
      connected: false,
      schemaReady: false,
      urlPreview: url || '',
      lastSyncedAt,
      error: 'SUPABASE_URL or SUPABASE_PUBLISHABLE_KEY / SUPABASE_SECRET_KEY not configured yet.',
    };
  }
  const client = createAdminSupabaseClient(db);
  if (!client) {
    return {
      configured: false,
      connected: false,
      schemaReady: false,
      urlPreview: url,
      lastSyncedAt,
    };
  }
  const [prodRes, ordRes, custRes] = await Promise.all([
    client.from('sinchi_products').select('id').limit(1),
    client.from('sinchi_orders').select('id').limit(1),
    client.from('sinchi_customers').select('id').limit(1),
  ]);
  const error = prodRes.error || ordRes.error || custRes.error;
  if (error) {
    const schemaMissing =
      error.code === '42P01' ||
      error.message.includes('does not exist') ||
      error.message.includes('schema cache');
    const permissionDenied = error.code === '42501' || error.message.includes('permission denied');
    return {
      configured: true,
      connected: true,
      schemaReady: false,
      urlPreview: url,
      lastSyncedAt,
      error: schemaMissing
        ? 'Connected to Supabase, but sinchi_orders / sinchi_customers tables are not created yet. Run supabase/schema.sql in Supabase SQL Editor.'
        : permissionDenied
          ? 'Supabase tables exist, but SUPABASE_SECRET_KEY (service_role) or table GRANT is required for server access.'
          : error.message,
    };
  }
  return {
    configured: true,
    connected: true,
    schemaReady: true,
    urlPreview: url,
    lastSyncedAt,
    error: lastSyncError,
  };
}

export async function hydrateFromSupabase(db: StoreDatabase): Promise<boolean> {
  const client = createAdminSupabaseClient(db);
  if (!client) return false;

  try {
    const [prodResp, ordCheck] = await Promise.all([
      client.from('sinchi_products').select('*').order('created_at', { ascending: false }),
      client.from('sinchi_orders').select('id').limit(1),
    ]);
    if (prodResp.error || ordCheck.error) {
      lastSyncError = prodResp.error?.message || ordCheck.error?.message;
      return false;
    }

    // If tables exist but are empty, seed Supabase with initial store data!
    if (!prodResp.data || prodResp.data.length === 0) {
      await syncAllToSupabase(db);
      return true;
    }

    db.products = prodResp.data.map((r) => mapRowToProduct(r as Record<string, unknown>));

    const [ordersResp, returnsResp, supResp, poResp, invResp, cpnResp, revResp, custResp, waResp, actResp, setResp] =
      await Promise.all([
        client.from('sinchi_orders').select('*').order('created_at', { ascending: false }),
        client.from('sinchi_returns').select('*').order('created_at', { ascending: false }),
        client.from('sinchi_suppliers').select('*'),
        client.from('sinchi_purchase_orders').select('*').order('created_at', { ascending: false }),
        client.from('sinchi_inventory_logs').select('*').order('created_at', { ascending: false }),
        client.from('sinchi_coupons').select('*'),
        client.from('sinchi_reviews').select('*').order('created_at', { ascending: false }),
        client.from('sinchi_customers').select('*').order('created_at', { ascending: false }),
        client.from('sinchi_whatsapp_logs').select('*').order('created_at', { ascending: false }),
        client.from('sinchi_activity_logs').select('*').order('created_at', { ascending: false }),
        client.from('sinchi_store_settings').select('*').eq('id', 'default').maybeSingle(),
      ]);

    if (ordersResp.data) db.orders = ordersResp.data.map((r) => mapRowToOrder(r as Record<string, unknown>));
    if (returnsResp.data) {
      db.returns = returnsResp.data.map((r) => ({
        id: r.id,
        orderId: r.order_id,
        orderNumber: r.order_number,
        sku: r.sku,
        productId: r.product_id,
        productName: r.product_name,
        customerName: r.customer_name,
        customerPhone: r.customer_phone,
        type: r.type,
        reason: r.reason,
        customerImageUrl: r.customer_image_url || undefined,
        pickupStatus: r.pickup_status,
        status: r.status,
        refundAmount: Number(r.refund_amount || 0),
        refundTransactionId: r.refund_transaction_id || undefined,
        restocked: Boolean(r.restocked),
        createdAt: r.created_at,
      })) as ReturnRequest[];
    }
    if (supResp.data && supResp.data.length > 0) {
      db.suppliers = supResp.data.map((s) => ({
        id: s.id,
        name: s.name,
        contactPerson: s.contact_person,
        phone: s.phone,
        email: s.email,
        gstin: s.gstin,
        city: s.city,
        categories: s.categories,
        notes: s.notes,
      })) as Supplier[];
    }
    if (poResp.data) {
      db.purchaseOrders = poResp.data.map((p) => ({
        id: p.id,
        poNumber: p.po_number,
        supplierId: p.supplier_id,
        supplierName: p.supplier_name,
        productId: p.product_id,
        sku: p.sku,
        productName: p.product_name,
        quantity: Number(p.quantity),
        unitCost: Number(p.unit_cost),
        totalCost: Number(p.total_cost),
        invoiceNumber: p.invoice_number,
        status: p.status,
        createdAt: p.created_at,
      })) as PurchaseOrder[];
    }
    if (invResp.data) {
      db.inventoryLogs = invResp.data.map((i) => ({
        id: i.id,
        productId: i.product_id,
        sku: i.sku,
        productName: i.product_name,
        type: i.type,
        quantity: Number(i.quantity),
        reason: i.reason,
        createdAt: i.created_at,
      })) as InventoryLog[];
    }
    if (cpnResp.data) {
      db.coupons = cpnResp.data.map((c) => ({
        id: c.id,
        code: c.code,
        description: c.description,
        discountType: c.discount_type,
        value: Number(c.value),
        minOrderAmount: Number(c.min_order_amount),
        active: Boolean(c.active),
        expiresAt: c.expires_at,
      })) as Coupon[];
    }
    if (revResp.data) {
      db.reviews = revResp.data.map((r) => ({
        id: r.id,
        productId: r.product_id,
        customerName: r.customer_name,
        rating: Number(r.rating),
        comment: r.comment,
        verified: Boolean(r.verified),
        createdAt: r.created_at,
      })) as ProductReview[];
    }
    if (custResp.data) {
      db.customers = custResp.data.map((c) => mapRowToCustomer(c as Record<string, unknown>));
    }
    if (waResp.data) {
      db.whatsappLogs = waResp.data.map((w) => ({
        id: w.id,
        orderId: w.order_id,
        orderNumber: w.order_number,
        customerPhone: w.customer_phone,
        customerName: w.customer_name,
        message: w.message,
        dispatchMode: w.dispatch_mode,
        status: w.status,
        whatsappUrl: w.whatsapp_url,
        createdAt: w.created_at,
      })) as WhatsAppLog[];
    }
    if (actResp.data) {
      db.activityLogs = actResp.data.map((a) => ({
        id: a.id,
        actor: a.actor,
        action: a.action,
        details: a.details,
        createdAt: a.created_at,
      })) as ActivityLog[];
    }
    if (setResp.data?.settings) {
      db.settings = { ...db.settings, ...(setResp.data.settings as Partial<PublicStoreSettings>) };
    }

    lastSyncedAt = new Date().toISOString();
    lastSyncError = undefined;
    return true;
  } catch (err) {
    lastSyncError = err instanceof Error ? err.message : 'Supabase hydration error';
    return false;
  }
}

export async function syncAllToSupabase(db: StoreDatabase): Promise<void> {
  const client = createAdminSupabaseClient(db);
  if (!client) return;

  try {
    const ops = [
      db.products.length
        ? client.from('sinchi_products').upsert(db.products.map(mapProductToRow), { onConflict: 'id' })
        : Promise.resolve({ error: null }),
      db.orders.length
        ? client.from('sinchi_orders').upsert(db.orders.map(mapOrderToRow), { onConflict: 'id' })
        : Promise.resolve({ error: null }),
      db.returns.length
        ? client.from('sinchi_returns').upsert(
            db.returns.map((r) => ({
              id: r.id,
              order_id: r.orderId,
              order_number: r.orderNumber,
              sku: r.sku,
              product_id: r.productId,
              product_name: r.productName,
              customer_name: r.customerName,
              customer_phone: r.customerPhone,
              type: r.type,
              reason: r.reason,
              customer_image_url: r.customerImageUrl || '',
              pickup_status: r.pickupStatus,
              status: r.status,
              refund_amount: r.refundAmount,
              refund_transaction_id: r.refundTransactionId || '',
              restocked: r.restocked,
              created_at: r.createdAt,
            })),
            { onConflict: 'id' },
          )
        : Promise.resolve({ error: null }),
      db.suppliers.length
        ? client.from('sinchi_suppliers').upsert(
            db.suppliers.map((s) => ({
              id: s.id,
              name: s.name,
              contact_person: s.contactPerson,
              phone: s.phone,
              email: s.email,
              gstin: s.gstin,
              city: s.city,
              categories: s.categories,
              notes: s.notes || '',
            })),
            { onConflict: 'id' },
          )
        : Promise.resolve({ error: null }),
      db.purchaseOrders.length
        ? client.from('sinchi_purchase_orders').upsert(
            db.purchaseOrders.map((p) => ({
              id: p.id,
              po_number: p.poNumber,
              supplier_id: p.supplierId,
              supplier_name: p.supplierName,
              product_id: p.productId,
              sku: p.sku,
              product_name: p.productName,
              quantity: p.quantity,
              unit_cost: p.unitCost,
              total_cost: p.totalCost,
              invoice_number: p.invoiceNumber,
              status: p.status,
              created_at: p.createdAt,
            })),
            { onConflict: 'id' },
          )
        : Promise.resolve({ error: null }),
      db.inventoryLogs.length
        ? client.from('sinchi_inventory_logs').upsert(
            db.inventoryLogs.slice(0, 100).map((i) => ({
              id: i.id,
              product_id: i.productId,
              sku: i.sku,
              product_name: i.productName,
              type: i.type,
              quantity: i.quantity,
              reason: i.reason,
              created_at: i.createdAt,
            })),
            { onConflict: 'id' },
          )
        : Promise.resolve({ error: null }),
      db.coupons.length
        ? client.from('sinchi_coupons').upsert(
            db.coupons.map((c) => ({
              id: c.id,
              code: c.code,
              description: c.description,
              discount_type: c.discountType,
              value: c.value,
              min_order_amount: c.minOrderAmount,
              active: c.active,
              expires_at: c.expiresAt,
            })),
            { onConflict: 'id' },
          )
        : Promise.resolve({ error: null }),
      db.reviews.length
        ? client.from('sinchi_reviews').upsert(
            db.reviews.map((r) => ({
              id: r.id,
              product_id: r.productId,
              customer_name: r.customerName,
              rating: r.rating,
              comment: r.comment,
              verified: r.verified,
              created_at: r.createdAt,
            })),
            { onConflict: 'id' },
          )
        : Promise.resolve({ error: null }),
      db.customers.length
        ? client.from('sinchi_customers').upsert(
            db.customers.map(mapCustomerToRow),
            { onConflict: 'id' },
          )
        : Promise.resolve({ error: null }),
      db.whatsappLogs.length
        ? client.from('sinchi_whatsapp_logs').upsert(
            db.whatsappLogs.slice(0, 100).map((w) => ({
              id: w.id,
              order_id: w.orderId,
              order_number: w.orderNumber,
              customer_phone: w.customerPhone,
              customer_name: w.customerName,
              message: w.message,
              dispatch_mode: w.dispatchMode,
              status: w.status,
              whatsapp_url: w.whatsappUrl,
              created_at: w.createdAt,
            })),
            { onConflict: 'id' },
          )
        : Promise.resolve({ error: null }),
      db.activityLogs.length
        ? client.from('sinchi_activity_logs').upsert(
            db.activityLogs.slice(0, 100).map((a) => ({
              id: a.id,
              actor: a.actor,
              action: a.action,
              details: a.details,
              created_at: a.createdAt,
            })),
            { onConflict: 'id' },
          )
        : Promise.resolve({ error: null }),
      client.from('sinchi_store_settings').upsert(
        { id: 'default', settings: db.settings, updated_at: new Date().toISOString() },
        { onConflict: 'id' },
      ),
    ];

    const results = await Promise.all(ops);
    const firstErr = results.find((r) => r.error)?.error;
    if (firstErr) {
      lastSyncError = firstErr.message;
    } else {
      lastSyncedAt = new Date().toISOString();
      lastSyncError = undefined;
    }
  } catch (err) {
    lastSyncError = err instanceof Error ? err.message : 'Supabase sync failed';
  }
}

export async function deleteProductFromSupabase(db: StoreDatabase, productId: string): Promise<void> {
  const client = createAdminSupabaseClient(db);
  if (!client) return;
  await client.from('sinchi_products').delete().eq('id', productId);
}

export async function deleteCouponFromSupabase(db: StoreDatabase, couponId: string): Promise<void> {
  const client = createAdminSupabaseClient(db);
  if (!client) return;
  await client.from('sinchi_coupons').delete().eq('id', couponId);
}
