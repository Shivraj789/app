import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type {
  ActivityLog,
  Coupon,
  CustomerProfile,
  InventoryLog,
  Order,
  Product,
  ProductReview,
  PublicStoreSettings,
  PurchaseOrder,
  ReturnRequest,
  Supplier,
  WhatsAppLog,
} from '../src/types.ts';

import { syncAllToSupabase } from './supabaseStore.ts';

export interface ServerSecretsConfig {
  adminEmail?: string;
  adminPasswordHash?: string; // scrypt salt:hash
  razorpayKeyId?: string;
  razorpayKeySecret?: string;
  whatsappCloudToken?: string;
  whatsappPhoneNumberId?: string;
  supabaseUrl?: string;
  supabasePublishableKey?: string;
  supabaseSecretKey?: string;
  supabaseJwksUrl?: string;
}

export interface StoreDatabase {
  products: Product[];
  orders: Order[];
  returns: ReturnRequest[];
  suppliers: Supplier[];
  purchaseOrders: PurchaseOrder[];
  inventoryLogs: InventoryLog[];
  coupons: Coupon[];
  reviews: ProductReview[];
  customers: CustomerProfile[];
  whatsappLogs: WhatsAppLog[];
  activityLogs: ActivityLog[];
  settings: PublicStoreSettings;
  secrets: ServerSecretsConfig;
}

const IS_VERCEL = Boolean(process.env.VERCEL);
const DATA_DIR = IS_VERCEL ? '/tmp/sinchi-data' : path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'sinchi-db.json');

const nowIso = () => new Date().toISOString();

function daysAgoIso(days: number): string {
  const d = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  return d.toISOString();
}

export function buildInitialDatabase(): StoreDatabase {
  const suppliers: Supplier[] = [
    {
      id: 'sup-1',
      name: 'Moradabad Artisan Brass Foundry',
      contactPerson: 'Rajesh Verma',
      phone: '+91 9811044210',
      email: 'dispatch@moradabadfoundry.in',
      gstin: '09AABCM4421H1Z5',
      city: 'Moradabad, UP',
      categories: 'Religious Idols & Statues',
      notes: 'Primary bulk brass and matte-bronze idol manufacturer',
    },
    {
      id: 'sup-2',
      name: 'Apex Luggage & Technical Packs Pvt Ltd',
      contactPerson: 'Sandeep Kapoor',
      phone: '+91 9820411982',
      email: 'b2b@apexpacks.co.in',
      gstin: '27AADCA9920M1Z9',
      city: 'Bhiwandi, MH',
      categories: 'Backpacks & Travel Bags',
      notes: '1680D ballistic nylon & cabin luggage supplier',
    },
    {
      id: 'sup-3',
      name: 'Kovai Organic Textiles',
      contactPerson: 'Meenakshi Sundaram',
      phone: '+91 9443210987',
      email: 'orders@kovaitextiles.in',
      gstin: '33AAACK7721E1Z2',
      city: 'Coimbatore, TN',
      categories: 'Baby Pillows & Care',
      notes: 'GOTS certified organic cotton infant pillows & bedding',
    },
    {
      id: 'sup-4',
      name: 'Solitaire Homeware Industries',
      contactPerson: 'Vikram Mehta',
      phone: '+91 9899123456',
      email: 'wholesale@solitairehome.in',
      gstin: '07AAACS5512K1Z4',
      city: 'New Delhi, DL',
      categories: 'Home & Kitchen, Lifestyle Accessories',
      notes: '304 stainless steel kettles, insulated flasks & kitchen canisters',
    },
  ];

  const products: Product[] = [
    {
      id: 'prod-ganesha-01',
      sku: 'SNC-IDL-001',
      name: 'Sovereign Matte Bronze Ganesha Idol',
      brand: 'Sinchi Sacred',
      category: 'Religious Idols & Statues',
      subcategory: 'Brass & Bronze Statues',
      description:
        'Hand-cast in solid Moradabad brass with a contemporary matte charcoal patina and subtle antique gold highlights. Engineered for home altars, studio desks, and executive gifting.',
      images: ['/src/assets/images/cat_religious_idol_1797061600249.jpg'],
      videoUrl: '',
      mrp: 3999,
      sellingPrice: 2499,
      purchasePrice: 1280,
      discountPercent: 38,
      gstRate: 12,
      hsnCode: '83062910',
      stockQuantity: 34,
      lowStockThreshold: 8,
      weightKg: 1.45,
      dimensionsCm: '18 × 12 × 22 cm',
      colors: ['Matte Bronze', 'Antique Brass'],
      sizes: ['Medium (22 cm)', 'Grand (30 cm)'],
      supplierId: 'sup-1',
      supplierName: 'Moradabad Artisan Brass Foundry',
      warranty: '5 Year Finish & Craftsmanship Warranty',
      returnPolicy: '7-day easy replacement for transit damage',
      status: 'Active',
      featured: true,
      bestseller: true,
      newArrival: false,
      rating: 4.9,
      reviewCount: 148,
      marketplaces: ['sinchi.shop', 'Amazon', 'Flipkart', 'Meesho'],
      createdAt: daysAgoIso(45),
      updatedAt: daysAgoIso(2),
    },
    {
      id: 'prod-backpack-01',
      sku: 'SNC-BAG-002',
      name: 'Nomad 28L Ballistic Commuter Backpack',
      brand: 'Sinchi Carry',
      category: 'Backpacks & Travel Bags',
      subcategory: 'Laptop & Travel Backpacks',
      description:
        'Water-resistant 1680D ballistic nylon shell with YKK AquaGuard zippers, suspended 16-inch laptop compartment, luggage pass-through strap, and concealed passport pocket.',
      images: ['/src/assets/images/cat_travel_backpack_1797061599316.jpg'],
      videoUrl: '',
      mrp: 4499,
      sellingPrice: 2799,
      purchasePrice: 1450,
      discountPercent: 38,
      gstRate: 18,
      hsnCode: '42029200',
      stockQuantity: 52,
      lowStockThreshold: 10,
      weightKg: 0.98,
      dimensionsCm: '48 × 31 × 18 cm',
      colors: ['Obsidian Black', 'Graphite'],
      sizes: ['28L Cabin', '35L Weekender'],
      supplierId: 'sup-2',
      supplierName: 'Apex Luggage & Technical Packs Pvt Ltd',
      warranty: '2 Year Zipper & Seam Warranty',
      returnPolicy: '10-day hassle-free return',
      status: 'Active',
      featured: true,
      bestseller: true,
      newArrival: true,
      rating: 4.8,
      reviewCount: 214,
      marketplaces: ['sinchi.shop', 'Amazon', 'Flipkart', 'Myntra'],
      createdAt: daysAgoIso(32),
      updatedAt: daysAgoIso(1),
    },
    {
      id: 'prod-baby-01',
      sku: 'SNC-BBY-003',
      name: 'Organic Quilted Ergonomic Baby Shaping Pillow',
      brand: 'Sinchi Nest',
      category: 'Baby Pillows & Care',
      subcategory: 'Infant Sleep & Support',
      description:
        'Breathable 100% organic unbleached cotton quilted shell filled with hypoallergenic cloud-loft micro-fiber. Contoured center cradle distributes cranial pressure evenly for newborns 0–12 months.',
      images: ['/src/assets/images/cat_baby_pillow_1797061600347.jpg'],
      videoUrl: '',
      mrp: 1499,
      sellingPrice: 899,
      purchasePrice: 390,
      discountPercent: 40,
      gstRate: 5,
      hsnCode: '94049019',
      stockQuantity: 68,
      lowStockThreshold: 12,
      weightKg: 0.35,
      dimensionsCm: '32 × 24 × 5 cm',
      colors: ['Natural Ivory', 'Stone Grey'],
      sizes: ['0–12 Months'],
      supplierId: 'sup-3',
      supplierName: 'Kovai Organic Textiles',
      warranty: '6 Month Stitching Warranty',
      returnPolicy: '7-day unopened hygiene return',
      status: 'Active',
      featured: true,
      bestseller: false,
      newArrival: true,
      rating: 4.9,
      reviewCount: 93,
      marketplaces: ['sinchi.shop', 'Amazon', 'Flipkart', 'Meesho'],
      createdAt: daysAgoIso(25),
      updatedAt: daysAgoIso(3),
    },
    {
      id: 'prod-kitchen-01',
      sku: 'SNC-KIT-004',
      name: 'Monolith Matte Gooseneck Kettle & Canister Set',
      brand: 'Sinchi Living',
      category: 'Home & Kitchen',
      subcategory: 'Tea, Coffee & Storage',
      description:
        'Food-grade 304 stainless steel pour-over gooseneck kettle (900ml) paired with three airtight powder-coated matte ceramic storage canisters for tea, coffee, and dry staples.',
      images: ['/src/assets/images/cat_home_kitchen_1797061601126.jpg'],
      videoUrl: '',
      mrp: 5499,
      sellingPrice: 3499,
      purchasePrice: 1890,
      discountPercent: 36,
      gstRate: 18,
      hsnCode: '73239390',
      stockQuantity: 19,
      lowStockThreshold: 8,
      weightKg: 2.1,
      dimensionsCm: '34 × 24 × 20 cm',
      colors: ['Matte Black'],
      sizes: ['4-Piece Set'],
      supplierId: 'sup-4',
      supplierName: 'Solitaire Homeware Industries',
      warranty: '1 Year Replacement Warranty',
      returnPolicy: '7-day easy return',
      status: 'Active',
      featured: true,
      bestseller: true,
      newArrival: false,
      rating: 4.7,
      reviewCount: 77,
      marketplaces: ['sinchi.shop', 'Amazon', 'Flipkart'],
      createdAt: daysAgoIso(40),
      updatedAt: daysAgoIso(1),
    },
    {
      id: 'prod-lifestyle-01',
      sku: 'SNC-LIF-005',
      name: 'Noir Everyday Trio: Vacuum Flask, Zip Wallet & Shades',
      brand: 'Sinchi Studio',
      category: 'Lifestyle Accessories',
      subcategory: 'Everyday Carry & Travel',
      description:
        'Curated monochrome everyday carry set featuring a 500ml double-wall vacuum steel flask, full-grain pebbled leather zip wallet with RFID shield, and polarized acetate sunglasses.',
      images: ['/src/assets/images/cat_lifestyle_accessories_1797061601908.jpg'],
      videoUrl: '',
      mrp: 3799,
      sellingPrice: 2299,
      purchasePrice: 1120,
      discountPercent: 39,
      gstRate: 18,
      hsnCode: '96170011',
      stockQuantity: 6,
      lowStockThreshold: 8,
      weightKg: 0.72,
      dimensionsCm: '28 × 20 × 9 cm',
      colors: ['Jet Black'],
      sizes: ['Standard Gift Box'],
      supplierId: 'sup-4',
      supplierName: 'Solitaire Homeware Industries',
      warranty: '1 Year Warranty',
      returnPolicy: '7-day easy return',
      status: 'Active',
      featured: false,
      bestseller: true,
      newArrival: true,
      rating: 4.8,
      reviewCount: 64,
      marketplaces: ['sinchi.shop', 'Myntra', 'Amazon'],
      createdAt: daysAgoIso(18),
      updatedAt: daysAgoIso(1),
    },
    {
      id: 'prod-general-01',
      sku: 'SNC-GEN-006',
      name: 'Architectural Ceramic & Bronze Accent Bowl Set',
      brand: 'Sinchi Studio',
      category: 'General Merchandise',
      subcategory: 'Decor & Gifting',
      description:
        'Kiln-fired matte stoneware serving bowls paired with hand-finished tabletop accent pieces designed for modern Indian homes and corporate gifting.',
      images: ['/src/assets/images/hero_sinchi_collection_1797061599974.jpg'],
      videoUrl: '',
      mrp: 2999,
      sellingPrice: 1899,
      purchasePrice: 920,
      discountPercent: 37,
      gstRate: 12,
      hsnCode: '69120020',
      stockQuantity: 4,
      lowStockThreshold: 8,
      weightKg: 1.8,
      dimensionsCm: '26 × 26 × 14 cm',
      colors: ['Charcoal Matte', 'Ash Stone'],
      sizes: ['3-Piece Set'],
      supplierId: 'sup-1',
      supplierName: 'Moradabad Artisan Brass Foundry',
      warranty: 'Transit Replacement Guarantee',
      returnPolicy: '7-day easy return',
      status: 'Active',
      featured: false,
      bestseller: false,
      newArrival: true,
      rating: 4.6,
      reviewCount: 41,
      marketplaces: ['sinchi.shop', 'Amazon', 'Meesho'],
      createdAt: daysAgoIso(10),
      updatedAt: daysAgoIso(1),
    },
  ];

  const orders: Order[] = [
    {
      id: 'ord-1001',
      orderNumber: 'SNC-2026-1001',
      items: [
        {
          productId: 'prod-ganesha-01',
          sku: 'SNC-IDL-001',
          name: 'Sovereign Matte Bronze Ganesha Idol',
          image: '/src/assets/images/cat_religious_idol_1797061600249.jpg',
          color: 'Matte Bronze',
          size: 'Medium (22 cm)',
          quantity: 1,
          unitPrice: 2499,
          purchasePrice: 1280,
          gstRate: 12,
          hsnCode: '83062910',
        },
      ],
      customerName: 'Aarav Sharma',
      customerEmail: 'aarav.sharma@example.com',
      customerPhone: '9876543210',
      deliveryAddress: {
        id: 'addr-1',
        label: 'Home',
        fullName: 'Aarav Sharma',
        phone: '9876543210',
        line1: 'B-42, Defence Colony',
        city: 'New Delhi',
        state: 'Delhi',
        pincode: '110024',
      },
      subtotal: 2499,
      discountAmount: 250,
      couponCode: 'SINCHI10',
      gstAmount: 241,
      shippingCharge: 0,
      totalAmount: 2249,
      paymentMethod: 'Razorpay',
      paymentStatus: 'Paid',
      transactionId: 'pay_Rzp98123456',
      razorpayOrderId: 'order_Rzp881122',
      orderSource: 'sinchi.shop',
      shippingPartner: 'Shiprocket · Delhivery Air',
      awbNumber: 'AWB774901284',
      expectedDeliveryDate: daysAgoIso(-2).slice(0, 10),
      status: 'Delivered',
      trackingEvents: [
        {
          status: 'Order Placed',
          location: 'sinchi.shop',
          timestamp: daysAgoIso(6),
          note: 'Order verified & payment captured via Razorpay',
        },
        {
          status: 'Shipped',
          location: 'Delhi Fulfillment Hub',
          timestamp: daysAgoIso(5),
          note: 'Picked up by Delhivery Air (AWB774901284)',
        },
        {
          status: 'Delivered',
          location: 'New Delhi 110024',
          timestamp: daysAgoIso(3),
          note: 'Delivered & signed by recipient',
        },
      ],
      whatsappAutoSent: true,
      whatsappAutoUrl:
        'https://wa.me/919876543210?text=Hello%20Aarav%20Sharma%2C%20your%20Sinchi%20Global%20order%20SNC-2026-1001%20has%20been%20Delivered.',
      createdAt: daysAgoIso(6),
      updatedAt: daysAgoIso(3),
    },
    {
      id: 'ord-1002',
      orderNumber: 'SNC-2026-1002',
      items: [
        {
          productId: 'prod-backpack-01',
          sku: 'SNC-BAG-002',
          name: 'Nomad 28L Ballistic Commuter Backpack',
          image: '/src/assets/images/cat_travel_backpack_1797061599316.jpg',
          color: 'Obsidian Black',
          size: '28L Cabin',
          quantity: 1,
          unitPrice: 2799,
          purchasePrice: 1450,
          gstRate: 18,
          hsnCode: '42029200',
        },
      ],
      customerName: 'Priya Nair',
      customerEmail: 'priya.nair@example.com',
      customerPhone: '9820112233',
      deliveryAddress: {
        id: 'addr-2',
        label: 'Office',
        fullName: 'Priya Nair',
        phone: '9820112233',
        line1: '14th Floor, Bandra Kurla Complex',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400051',
      },
      subtotal: 2799,
      discountAmount: 0,
      gstAmount: 427,
      shippingCharge: 0,
      totalAmount: 2799,
      paymentMethod: 'Razorpay',
      paymentStatus: 'Paid',
      transactionId: 'pay_Rzp98199821',
      orderSource: 'Amazon',
      shippingPartner: 'Shiprocket · BlueDart Express',
      awbNumber: 'AWB992104512',
      expectedDeliveryDate: daysAgoIso(-1).slice(0, 10),
      status: 'Shipped',
      trackingEvents: [
        {
          status: 'Order Synced',
          location: 'Amazon Seller Central',
          timestamp: daysAgoIso(2),
          note: 'Imported & auto-confirmed in Sinchi OMS',
        },
        {
          status: 'Shipped',
          location: 'Delhi Hub',
          timestamp: daysAgoIso(1),
          note: 'Dispatched via BlueDart Express',
        },
      ],
      whatsappAutoSent: true,
      whatsappAutoUrl:
        'https://wa.me/919820112233?text=Hello%20Priya%20Nair%2C%20your%20order%20SNC-2026-1002%20has%20been%20Shipped%20(AWB992104512).',
      createdAt: daysAgoIso(2),
      updatedAt: daysAgoIso(1),
    },
    {
      id: 'ord-1003',
      orderNumber: 'SNC-2026-1003',
      items: [
        {
          productId: 'prod-kitchen-01',
          sku: 'SNC-KIT-004',
          name: 'Monolith Matte Gooseneck Kettle & Canister Set',
          image: '/src/assets/images/cat_home_kitchen_1797061601126.jpg',
          color: 'Matte Black',
          size: '4-Piece Set',
          quantity: 1,
          unitPrice: 3499,
          purchasePrice: 1890,
          gstRate: 18,
          hsnCode: '73239390',
        },
      ],
      customerName: 'Rohan Kulkarni',
      customerEmail: 'rohan.k@example.com',
      customerPhone: '9765400112',
      deliveryAddress: {
        id: 'addr-3',
        label: 'Home',
        fullName: 'Rohan Kulkarni',
        phone: '9765400112',
        line1: '19 Koregaon Park Lane 4',
        city: 'Pune',
        state: 'Maharashtra',
        pincode: '411001',
      },
      subtotal: 3499,
      discountAmount: 0,
      gstAmount: 534,
      shippingCharge: 0,
      totalAmount: 3499,
      paymentMethod: 'Razorpay',
      paymentStatus: 'Paid',
      transactionId: 'pay_Rzp1003',
      orderSource: 'sinchi.shop',
      shippingPartner: 'Shiprocket · Pending Assignment',
      awbNumber: 'PENDING-AWB',
      expectedDeliveryDate: daysAgoIso(-4).slice(0, 10),
      status: 'Pending',
      trackingEvents: [
        {
          status: 'Order Placed',
          location: 'sinchi.shop',
          timestamp: daysAgoIso(0),
          note: 'Razorpay payment verified; awaiting warehouse confirmation',
        },
      ],
      whatsappAutoSent: true,
      whatsappAutoUrl:
        'https://wa.me/919765400112?text=Hello%20Rohan%20Kulkarni%2C%20your%20Razorpay%20order%20SNC-2026-1003%20(%E2%82%B93499)%20is%20received.',
      createdAt: daysAgoIso(0),
      updatedAt: daysAgoIso(0),
    },
    {
      id: 'ord-1004',
      orderNumber: 'SNC-2026-1004',
      items: [
        {
          productId: 'prod-baby-01',
          sku: 'SNC-BBY-003',
          name: 'Organic Quilted Ergonomic Baby Shaping Pillow',
          image: '/src/assets/images/cat_baby_pillow_1797061600347.jpg',
          color: 'Natural Ivory',
          size: '0–12 Months',
          quantity: 2,
          unitPrice: 899,
          purchasePrice: 390,
          gstRate: 5,
          hsnCode: '94049019',
        },
      ],
      customerName: 'Sneha Gupta',
      customerEmail: 'sneha.g@example.com',
      customerPhone: '9910022334',
      deliveryAddress: {
        id: 'addr-4',
        label: 'Home',
        fullName: 'Sneha Gupta',
        phone: '9910022334',
        line1: 'Sector 45, Gurugram',
        city: 'Gurugram',
        state: 'Haryana',
        pincode: '122003',
      },
      subtotal: 1798,
      discountAmount: 0,
      gstAmount: 86,
      shippingCharge: 0,
      totalAmount: 1798,
      paymentMethod: 'Razorpay',
      paymentStatus: 'Paid',
      transactionId: 'pay_Rzp98177110',
      orderSource: 'Flipkart',
      shippingPartner: 'Shiprocket · Ekart Logistics',
      awbNumber: 'AWB551290882',
      expectedDeliveryDate: daysAgoIso(-3).slice(0, 10),
      status: 'Confirmed',
      trackingEvents: [
        {
          status: 'Confirmed',
          location: 'Sinchi NCR Hub',
          timestamp: daysAgoIso(1),
          note: 'Ready for courier manifest',
        },
      ],
      whatsappAutoSent: true,
      whatsappAutoUrl:
        'https://wa.me/919910022334?text=Hello%20Sneha%20Gupta%2C%20order%20SNC-2026-1004%20is%20Confirmed.',
      createdAt: daysAgoIso(1),
      updatedAt: daysAgoIso(1),
    },
  ];

  const returns: ReturnRequest[] = [
    {
      id: 'ret-501',
      orderId: 'ord-1001',
      orderNumber: 'SNC-2026-1001',
      sku: 'SNC-IDL-001',
      productId: 'prod-ganesha-01',
      productName: 'Sovereign Matte Bronze Ganesha Idol',
      customerName: 'Aarav Sharma',
      customerPhone: '9876543210',
      type: 'Replacement',
      reason: 'Outer gift box had minor corner dent during courier transit',
      customerImageUrl: '/src/assets/images/cat_religious_idol_1797061600249.jpg',
      pickupStatus: 'Scheduled',
      status: 'Requested',
      refundAmount: 0,
      restocked: false,
      createdAt: daysAgoIso(1),
    },
  ];

  const purchaseOrders: PurchaseOrder[] = [
    {
      id: 'po-1',
      poNumber: 'PO-2026-081',
      supplierId: 'sup-1',
      supplierName: 'Moradabad Artisan Brass Foundry',
      productId: 'prod-ganesha-01',
      sku: 'SNC-IDL-001',
      productName: 'Sovereign Matte Bronze Ganesha Idol',
      quantity: 40,
      unitCost: 1280,
      totalCost: 51200,
      invoiceNumber: 'MAF/26-27/119',
      status: 'Received',
      createdAt: daysAgoIso(20),
    },
    {
      id: 'po-2',
      poNumber: 'PO-2026-082',
      supplierId: 'sup-2',
      supplierName: 'Apex Luggage & Technical Packs Pvt Ltd',
      productId: 'prod-backpack-01',
      sku: 'SNC-BAG-002',
      productName: 'Nomad 28L Ballistic Commuter Backpack',
      quantity: 60,
      unitCost: 1450,
      totalCost: 87000,
      invoiceNumber: 'ALP/26-27/442',
      status: 'Received',
      createdAt: daysAgoIso(15),
    },
  ];

  const inventoryLogs: InventoryLog[] = [
    {
      id: 'inv-1',
      productId: 'prod-ganesha-01',
      sku: 'SNC-IDL-001',
      productName: 'Sovereign Matte Bronze Ganesha Idol',
      type: 'Stock In',
      quantity: 40,
      reason: 'PO-2026-081 Received from Moradabad Foundry',
      createdAt: daysAgoIso(20),
    },
    {
      id: 'inv-2',
      productId: 'prod-lifestyle-01',
      sku: 'SNC-LIF-005',
      productName: 'Noir Everyday Trio: Vacuum Flask, Zip Wallet & Shades',
      type: 'Damaged',
      quantity: 2,
      reason: 'Packaging moisture damage during monsoon transit',
      createdAt: daysAgoIso(4),
    },
  ];

  const coupons: Coupon[] = [
    {
      id: 'cpn-1',
      code: 'SINCHI10',
      description: '10% off on orders above ₹1,499',
      discountType: 'PERCENT',
      value: 10,
      minOrderAmount: 1499,
      active: true,
      expiresAt: '2027-12-31',
    },
    {
      id: 'cpn-2',
      code: 'FESTIVE300',
      description: 'Flat ₹300 off on orders above ₹2,499',
      discountType: 'FLAT',
      value: 300,
      minOrderAmount: 2499,
      active: true,
      expiresAt: '2027-12-31',
    },
  ];

  const reviews: ProductReview[] = [
    {
      id: 'rev-1',
      productId: 'prod-ganesha-01',
      customerName: 'Ananya Deshmukh',
      rating: 5,
      comment: 'Exceptional weight and matte bronze finish. Looks museum-grade in our foyer.',
      verified: true,
      createdAt: daysAgoIso(12),
    },
    {
      id: 'rev-2',
      productId: 'prod-backpack-01',
      customerName: 'Karthik Rao',
      rating: 5,
      comment: 'Minimalist black profile with zero loose threads. Fits my 16" MacBook effortlessly.',
      verified: true,
      createdAt: daysAgoIso(8),
    },
    {
      id: 'rev-3',
      productId: 'prod-baby-01',
      customerName: 'Neha Malhotra',
      rating: 5,
      comment: 'Ultra-soft organic cotton, breathable for humid nights, and easy to wash.',
      verified: true,
      createdAt: daysAgoIso(5),
    },
  ];

  const customers: CustomerProfile[] = [
    {
      id: 'cust-1',
      name: 'Aarav Sharma',
      email: 'aarav.sharma@example.com',
      phone: '9876543210',
      addresses: [
        {
          id: 'addr-1',
          label: 'Home',
          fullName: 'Aarav Sharma',
          phone: '9876543210',
          line1: 'B-42, Defence Colony',
          city: 'New Delhi',
          state: 'Delhi',
          pincode: '110024',
          isDefault: true,
        },
      ],
      wishlist: ['prod-ganesha-01', 'prod-kitchen-01'],
      createdAt: daysAgoIso(30),
    },
    {
      id: 'cust-2',
      name: 'Priya Nair',
      email: 'priya.nair@example.com',
      phone: '9820112233',
      addresses: [
        {
          id: 'addr-2',
          label: 'Office',
          fullName: 'Priya Nair',
          phone: '9820112233',
          line1: '14th Floor, Bandra Kurla Complex',
          city: 'Mumbai',
          state: 'Maharashtra',
          pincode: '400051',
          isDefault: true,
        },
      ],
      wishlist: ['prod-backpack-01'],
      createdAt: daysAgoIso(15),
    },
  ];

  const whatsappLogs: WhatsAppLog[] = [
    {
      id: 'wa-1',
      orderId: 'ord-1003',
      orderNumber: 'SNC-2026-1003',
      customerPhone: '9765400112',
      customerName: 'Rohan Kulkarni',
      message:
        'Sinchi Global Enterprises (sinchi.shop): Hello Rohan Kulkarni, your Razorpay order SNC-2026-1003 (₹3,499) is confirmed and queued for dispatch. Track anytime at sinchi.shop.',
      dispatchMode: 'Automated Direct Link',
      status: 'Sent',
      whatsappUrl:
        'https://wa.me/919765400112?text=Sinchi%20Global%20Enterprises%20(sinchi.shop)%3A%20Hello%20Rohan%20Kulkarni%2C%20your%20Razorpay%20order%20SNC-2026-1003%20(%E2%82%B93%2C499)%20is%20confirmed.',
      createdAt: daysAgoIso(0),
    },
  ];

  const activityLogs: ActivityLog[] = [
    {
      id: 'log-1',
      actor: 'System',
      action: 'Store Initialized',
      details: 'Sinchi Global Enterprises catalog, suppliers, and multi-marketplace sync ready.',
      createdAt: nowIso(),
    },
  ];

  return {
    products,
    orders,
    returns,
    suppliers,
    purchaseOrders,
    inventoryLogs,
    coupons,
    reviews,
    customers,
    whatsappLogs,
    activityLogs,
    settings: {
      businessName: 'Sinchi Global Enterprises',
      domain: 'sinchi.shop',
      supportEmail: 'support@sinchi.shop',
      supportPhone: '+91 8178113522',
      gstin: '07AABCS9182K1Z8',
      warehouseAddress: 'Plot 14, Okhla Industrial Estate Phase III, New Delhi 110020',
      bannerText: 'Complimentary Express Delivery on Prepaid Orders Above ₹999 · Use Code SINCHI10',
      bannerActive: true,
      freeShippingThreshold: 999,
      flatShippingFee: 79,
      razorpayKeyIdConfigured: Boolean(process.env.RAZORPAY_KEY_ID),
      razorpayKeyIdPreview: process.env.RAZORPAY_KEY_ID
        ? `${process.env.RAZORPAY_KEY_ID.slice(0, 12)}...`
        : '',
      whatsappCloudConfigured: Boolean(
        process.env.WHATSAPP_CLOUD_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID,
      ),
      whatsappAutoDispatch: true,
      googleAnalyticsId: '',
      metaPixelId: '',
      marketplaceLinks: {
        amazon: 'https://www.amazon.in',
        flipkart: 'https://www.flipkart.com',
        meesho: 'https://www.meesho.com',
        myntra: 'https://www.myntra.com',
      },
    },
    secrets: {},
  };
}

let cachedDb: StoreDatabase | null = null;

export function loadDatabase(): StoreDatabase {
  if (cachedDb) return cachedDb;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(DB_PATH)) {
      const raw = fs.readFileSync(DB_PATH, 'utf8');
      cachedDb = JSON.parse(raw) as StoreDatabase;
      return cachedDb;
    }
  } catch {
    // Fall through to seed in memory if filesystem is unavailable or corrupt
  }
  cachedDb = buildInitialDatabase();
  saveDatabase(cachedDb);
  return cachedDb;
}

export function saveDatabase(db: StoreDatabase): void {
  cachedDb = db;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpPath = `${DB_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), 'utf8');
    fs.renameSync(tmpPath, DB_PATH);
  } catch (err) {
    console.warn('Local disk snapshot skipped:', err instanceof Error ? err.message : err);
  }
  void syncAllToSupabase(db);
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function normalizeIndianPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  if (digits.startsWith('91') && digits.length === 12) return digits;
  return digits;
}

export function buildWhatsAppOrderMessage(order: Order, eventLabel?: string): string {
  const itemsSummary = order.items
    .map((item) => `${item.name} × ${item.quantity}`)
    .join(', ');
  const header = eventLabel
    ? `*Sinchi Global Enterprises (sinchi.shop)* — Order Update: *${eventLabel}*`
    : `*Sinchi Global Enterprises (sinchi.shop)* — Order Confirmation`;
  return [
    header,
    `Hello ${order.customerName},`,
    `Order ID: *${order.orderNumber}*`,
    `Items: ${itemsSummary}`,
    `Total: *₹${order.totalAmount.toLocaleString('en-IN')}* (${order.paymentMethod} · ${order.paymentStatus})`,
    `Courier: ${order.shippingPartner}`,
    `AWB: ${order.awbNumber}`,
    `Expected Delivery: ${order.expectedDeliveryDate}`,
    `Need help? Reply or WhatsApp +91 8178113522`,
  ].join('\n');
}

export function buildMerchantPaidWhatsAppMessage(order: Order): string {
  const itemsSummary = order.items
    .map((item) => `${item.name} × ${item.quantity} (₹${(item.unitPrice * item.quantity).toLocaleString('en-IN')})`)
    .join(', ');
  return [
    `*New Paid Order — Sinchi Global Enterprises (sinchi.shop)*`,
    `Order ID: *${order.orderNumber}*`,
    `Payment: *Razorpay ${order.paymentStatus}* (Txn: ${order.transactionId})`,
    `Amount Paid: *₹${order.totalAmount.toLocaleString('en-IN')}*`,
    `Customer: ${order.customerName} (+91 ${normalizeIndianPhone(order.customerPhone).slice(-10)})`,
    `Address: ${order.deliveryAddress.line1}, ${order.deliveryAddress.city}, ${order.deliveryAddress.state} - ${order.deliveryAddress.pincode}`,
    `Items: ${itemsSummary}`,
    `Courier / AWB: ${order.shippingPartner} · ${order.awbNumber}`,
  ].join('\n');
}

async function sendViaWhatsAppCloudApi(
  db: StoreDatabase,
  recipientDigits: string,
  message: string,
): Promise<{ dispatchMode: 'Cloud API' | 'Automated Direct Link'; status: 'Sent' | 'Queued' }> {
  const cloudToken = process.env.WHATSAPP_CLOUD_TOKEN || db.secrets.whatsappCloudToken;
  const phoneNumberId =
    process.env.WHATSAPP_PHONE_NUMBER_ID || db.secrets.whatsappPhoneNumberId;

  if (cloudToken && phoneNumberId && recipientDigits.length >= 10) {
    try {
      const resp = await fetch(
        `https://graph.facebook.com/v20.0/${encodeURIComponent(phoneNumberId)}/messages`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${cloudToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            to: recipientDigits,
            type: 'text',
            text: { body: message },
          }),
        },
      );
      if (resp.ok) {
        return { dispatchMode: 'Cloud API', status: 'Sent' };
      }
      return { dispatchMode: 'Automated Direct Link', status: 'Queued' };
    } catch {
      return { dispatchMode: 'Automated Direct Link', status: 'Queued' };
    }
  }
  return { dispatchMode: 'Automated Direct Link', status: 'Sent' };
}

export async function dispatchWhatsAppNotification(
  db: StoreDatabase,
  order: Order,
  eventLabel?: string,
): Promise<WhatsAppLog> {
  const message = buildWhatsAppOrderMessage(order, eventLabel);
  const cleanPhone = normalizeIndianPhone(order.customerPhone);
  const whatsappUrl = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
  const { dispatchMode, status } = await sendViaWhatsAppCloudApi(db, cleanPhone, message);

  const logEntry: WhatsAppLog = {
    id: `wa-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    orderId: order.id,
    orderNumber: order.orderNumber,
    customerPhone: order.customerPhone,
    customerName: order.customerName,
    message,
    dispatchMode,
    status,
    whatsappUrl,
    createdAt: new Date().toISOString(),
  };

  db.whatsappLogs.unshift(logEntry);
  if (db.whatsappLogs.length > 200) db.whatsappLogs.length = 200;
  order.whatsappAutoSent = true;
  order.whatsappAutoUrl = whatsappUrl;
  return logEntry;
}

export async function dispatchMerchantWhatsAppAlert(
  db: StoreDatabase,
  order: Order,
): Promise<WhatsAppLog> {
  const merchantRaw = db.settings.supportPhone || '+91 8178113522';
  const cleanMerchantPhone = normalizeIndianPhone(merchantRaw) || '918178113522';
  const message = buildMerchantPaidWhatsAppMessage(order);
  const whatsappUrl = `https://wa.me/${cleanMerchantPhone}?text=${encodeURIComponent(message)}`;
  const { dispatchMode, status } = await sendViaWhatsAppCloudApi(db, cleanMerchantPhone, message);

  const logEntry: WhatsAppLog = {
    id: `wa-desk-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    orderId: order.id,
    orderNumber: order.orderNumber,
    customerPhone: cleanMerchantPhone.slice(-10),
    customerName: `Sinchi Desk (${order.customerName})`,
    message,
    dispatchMode,
    status,
    whatsappUrl,
    createdAt: new Date().toISOString(),
  };

  db.whatsappLogs.unshift(logEntry);
  if (db.whatsappLogs.length > 200) db.whatsappLogs.length = 200;
  return logEntry;
}
