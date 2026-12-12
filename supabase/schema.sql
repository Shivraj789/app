-- Sinchi Global Enterprises (sinchi.shop) PostgreSQL Schema for Supabase
-- Run this script once in your Supabase SQL Editor to enable full Postgres persistence.

create table if not exists public.sinchi_products (
  id text primary key,
  sku text unique not null,
  name text not null,
  brand text not null default 'Sinchi Global',
  category text not null,
  subcategory text not null default '',
  description text not null default '',
  images jsonb not null default '[]'::jsonb,
  video_url text default '',
  mrp numeric not null,
  selling_price numeric not null,
  purchase_price numeric not null default 0,
  discount_percent numeric not null default 0,
  gst_rate numeric not null default 18,
  hsn_code text not null default '9999',
  stock_quantity integer not null default 0,
  low_stock_threshold integer not null default 8,
  weight_kg numeric not null default 0.5,
  dimensions_cm text not null default '',
  colors jsonb not null default '[]'::jsonb,
  sizes jsonb not null default '[]'::jsonb,
  supplier_id text default '',
  supplier_name text default '',
  warranty text default '',
  return_policy text default '',
  status text not null default 'Active',
  featured boolean not null default false,
  bestseller boolean not null default false,
  new_arrival boolean not null default false,
  rating numeric not null default 5,
  review_count integer not null default 0,
  marketplaces jsonb not null default '["sinchi.shop"]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.sinchi_orders (
  id text primary key,
  order_number text unique not null,
  items jsonb not null default '[]'::jsonb,
  customer_name text not null,
  customer_email text default '',
  customer_phone text not null,
  delivery_address jsonb not null,
  subtotal numeric not null,
  discount_amount numeric not null default 0,
  coupon_code text default '',
  gst_amount numeric not null default 0,
  shipping_charge numeric not null default 0,
  total_amount numeric not null,
  payment_method text not null,
  payment_status text not null,
  transaction_id text default '',
  razorpay_order_id text default '',
  order_source text not null default 'sinchi.shop',
  shipping_partner text default '',
  awb_number text default '',
  expected_delivery_date text default '',
  status text not null default 'Pending',
  tracking_events jsonb not null default '[]'::jsonb,
  whatsapp_auto_sent boolean not null default false,
  whatsapp_auto_url text default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.sinchi_returns (
  id text primary key,
  order_id text not null,
  order_number text not null,
  sku text not null,
  product_id text default '',
  product_name text not null,
  customer_name text not null,
  customer_phone text not null,
  type text not null,
  reason text not null,
  customer_image_url text default '',
  pickup_status text not null default 'Pending Pickup',
  status text not null default 'Requested',
  refund_amount numeric not null default 0,
  refund_transaction_id text default '',
  restocked boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.sinchi_suppliers (
  id text primary key,
  name text not null,
  contact_person text default '',
  phone text default '',
  email text default '',
  gstin text default '',
  city text default '',
  categories text default '',
  notes text default ''
);

create table if not exists public.sinchi_purchase_orders (
  id text primary key,
  po_number text unique not null,
  supplier_id text not null,
  supplier_name text not null,
  product_id text not null,
  sku text not null,
  product_name text not null,
  quantity integer not null,
  unit_cost numeric not null,
  total_cost numeric not null,
  invoice_number text default '',
  status text not null default 'Ordered',
  created_at timestamptz not null default now()
);

create table if not exists public.sinchi_inventory_logs (
  id text primary key,
  product_id text not null,
  sku text not null,
  product_name text not null,
  type text not null,
  quantity integer not null,
  reason text default '',
  created_at timestamptz not null default now()
);

create table if not exists public.sinchi_coupons (
  id text primary key,
  code text unique not null,
  description text default '',
  discount_type text not null,
  value numeric not null,
  min_order_amount numeric not null default 0,
  active boolean not null default true,
  expires_at text default '2027-12-31'
);

create table if not exists public.sinchi_reviews (
  id text primary key,
  product_id text not null,
  customer_name text not null,
  rating integer not null,
  comment text not null,
  verified boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.sinchi_customers (
  id text primary key,
  name text not null,
  email text default '',
  phone text default '',
  addresses jsonb not null default '[]'::jsonb,
  wishlist jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.sinchi_whatsapp_logs (
  id text primary key,
  order_id text not null,
  order_number text not null,
  customer_phone text not null,
  customer_name text not null,
  message text not null,
  dispatch_mode text not null,
  status text not null,
  whatsapp_url text default '',
  created_at timestamptz not null default now()
);

create table if not exists public.sinchi_activity_logs (
  id text primary key,
  actor text not null,
  action text not null,
  details text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.sinchi_store_settings (
  id text primary key default 'default',
  settings jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- Enable Row Level Security (server accesses via secret key; public read only on active products/coupons/reviews)
alter table public.sinchi_products enable row level security;
alter table public.sinchi_orders enable row level security;
alter table public.sinchi_returns enable row level security;
alter table public.sinchi_suppliers enable row level security;
alter table public.sinchi_purchase_orders enable row level security;
alter table public.sinchi_inventory_logs enable row level security;
alter table public.sinchi_coupons enable row level security;
alter table public.sinchi_reviews enable row level security;
alter table public.sinchi_customers enable row level security;
alter table public.sinchi_whatsapp_logs enable row level security;
alter table public.sinchi_activity_logs enable row level security;
alter table public.sinchi_store_settings enable row level security;

drop policy if exists "Public read active products" on public.sinchi_products;
create policy "Public read active products" on public.sinchi_products
  for select using (status in ('Active', 'Out of Stock'));

drop policy if exists "Public read active coupons" on public.sinchi_coupons;
create policy "Public read active coupons" on public.sinchi_coupons
  for select using (active = true);

drop policy if exists "Public read reviews" on public.sinchi_reviews;
create policy "Public read reviews" on public.sinchi_reviews
  for select using (true);
