export type ProductCategory =
  | 'Religious Idols & Statues'
  | 'Backpacks & Travel Bags'
  | 'Baby Pillows & Care'
  | 'Home & Kitchen'
  | 'Lifestyle Accessories'
  | 'General Merchandise';

export type ProductStatus = 'Active' | 'Out of Stock' | 'Stopped' | 'Draft';

export type OrderStatus =
  | 'Pending'
  | 'Confirmed'
  | 'Shipped'
  | 'Out for Delivery'
  | 'Delivered'
  | 'Cancelled'
  | 'Returned'
  | 'RTO';

export type OrderSource = 'sinchi.shop' | 'Amazon' | 'Flipkart' | 'Meesho' | 'Myntra';

export type PaymentMethod = 'Razorpay' | 'COD';
export type PaymentStatus = 'Paid' | 'Pending' | 'Refunded' | 'Failed';

export interface Product {
  id: string;
  sku: string;
  name: string;
  brand: string;
  category: ProductCategory;
  subcategory: string;
  description: string;
  images: string[];
  videoUrl?: string;
  mrp: number;
  sellingPrice: number;
  purchasePrice: number;
  discountPercent: number;
  gstRate: number;
  hsnCode: string;
  stockQuantity: number;
  lowStockThreshold: number;
  weightKg: number;
  dimensionsCm: string;
  colors: string[];
  sizes: string[];
  supplierId: string;
  supplierName: string;
  warranty: string;
  returnPolicy: string;
  status: ProductStatus;
  featured: boolean;
  bestseller: boolean;
  newArrival: boolean;
  rating: number;
  reviewCount: number;
  marketplaces: OrderSource[];
  createdAt: string;
  updatedAt: string;
}

export interface Address {
  id: string;
  label: string;
  fullName: string;
  phone: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  pincode: string;
  isDefault?: boolean;
}

export interface OrderItem {
  productId: string;
  sku: string;
  name: string;
  image: string;
  color?: string;
  size?: string;
  quantity: number;
  unitPrice: number;
  purchasePrice: number;
  gstRate: number;
  hsnCode: string;
}

export interface TrackingEvent {
  status: string;
  location: string;
  timestamp: string;
  note: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  items: OrderItem[];
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  deliveryAddress: Address;
  subtotal: number;
  discountAmount: number;
  couponCode?: string;
  gstAmount: number;
  shippingCharge: number;
  totalAmount: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  transactionId: string;
  razorpayOrderId?: string;
  orderSource: OrderSource;
  shippingPartner: string;
  awbNumber: string;
  expectedDeliveryDate: string;
  status: OrderStatus;
  trackingEvents: TrackingEvent[];
  whatsappAutoSent: boolean;
  whatsappAutoUrl: string;
  createdAt: string;
  updatedAt: string;
}

export interface ReturnRequest {
  id: string;
  orderId: string;
  orderNumber: string;
  sku: string;
  productId: string;
  productName: string;
  customerName: string;
  customerPhone: string;
  type: 'Return' | 'Replacement';
  reason: string;
  customerImageUrl?: string;
  pickupStatus: 'Pending Pickup' | 'Scheduled' | 'Picked Up' | 'Not Required';
  status: 'Requested' | 'Approved' | 'Rejected' | 'Replaced' | 'Refunded';
  refundAmount: number;
  refundTransactionId?: string;
  restocked: boolean;
  createdAt: string;
}

export interface Supplier {
  id: string;
  name: string;
  contactPerson: string;
  phone: string;
  email: string;
  gstin: string;
  city: string;
  categories: string;
  notes?: string;
}

export interface PurchaseOrder {
  id: string;
  poNumber: string;
  supplierId: string;
  supplierName: string;
  productId: string;
  sku: string;
  productName: string;
  quantity: number;
  unitCost: number;
  totalCost: number;
  invoiceNumber: string;
  status: 'Ordered' | 'Received';
  createdAt: string;
}

export interface InventoryLog {
  id: string;
  productId: string;
  sku: string;
  productName: string;
  type: 'Stock In' | 'Stock Out' | 'Damaged' | 'Returned';
  quantity: number;
  reason: string;
  createdAt: string;
}

export interface Coupon {
  id: string;
  code: string;
  description: string;
  discountType: 'PERCENT' | 'FLAT';
  value: number;
  minOrderAmount: number;
  active: boolean;
  expiresAt: string;
}

export interface ProductReview {
  id: string;
  productId: string;
  customerName: string;
  rating: number;
  comment: string;
  verified: boolean;
  createdAt: string;
}

export interface WhatsAppLog {
  id: string;
  orderId: string;
  orderNumber: string;
  customerPhone: string;
  customerName: string;
  message: string;
  dispatchMode: 'Cloud API' | 'Automated Direct Link';
  status: 'Sent' | 'Queued';
  whatsappUrl: string;
  createdAt: string;
}

export interface ActivityLog {
  id: string;
  actor: string;
  action: string;
  details: string;
  createdAt: string;
}

export interface CustomerProfile {
  id: string;
  name: string;
  email: string;
  phone: string;
  addresses: Address[];
  wishlist: string[];
  createdAt: string;
}

export interface PublicStoreSettings {
  businessName: string;
  domain: string;
  supportEmail: string;
  supportPhone: string;
  gstin: string;
  warehouseAddress: string;
  bannerText: string;
  bannerActive: boolean;
  freeShippingThreshold: number;
  flatShippingFee: number;
  razorpayKeyIdConfigured: boolean;
  razorpayKeyIdPreview: string;
  whatsappCloudConfigured: boolean;
  whatsappAutoDispatch: boolean;
  googleAnalyticsId: string;
  metaPixelId: string;
  marketplaceLinks: {
    amazon: string;
    flipkart: string;
    meesho: string;
    myntra: string;
  };
}

export interface AdminOverviewStats {
  totalRevenue: number;
  netProfit: number;
  totalCogs: number;
  totalShippingCost: number;
  totalRefundsAmount: number;
  totalOrders: number;
  pendingOrders: number;
  confirmedOrders: number;
  shippedOrders: number;
  deliveredOrders: number;
  cancelledOrders: number;
  returnedOrders: number;
  rtoOrders: number;
  pendingRefundsCount: number;
  totalCustomers: number;
  totalProducts: number;
  activeProducts: number;
  stoppedProducts: number;
  lowStockProducts: Product[];
  salesSeries: {
    daily: { label: string; revenue: number; orders: number; profit: number }[];
    weekly: { label: string; revenue: number; orders: number; profit: number }[];
    monthly: { label: string; revenue: number; orders: number; profit: number }[];
    yearly: { label: string; revenue: number; orders: number; profit: number }[];
  };
}
