-- Schema opcional para sincronização na nuvem (Supabase / PostgreSQL)
-- Execute no SQL Editor do seu projeto Supabase quando configurar o arquivo .env

create extension if not exists "pgcrypto";

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  sku text not null,
  name text not null,
  category text not null,
  unit text not null,
  cost_price numeric(12, 2) not null default 0,
  sale_price numeric(12, 2) not null default 0,
  stock numeric(12, 3) not null default 0,
  min_stock numeric(12, 3) not null default 0,
  supplier text not null default '',
  expiry_date date,
  notes text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text not null default '',
  email text,
  document text,
  address text,
  pet_info text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.sales (
  id uuid primary key default gen_random_uuid(),
  code integer not null,
  customer_id uuid references public.customers(id) on delete set null,
  customer_name text not null default 'Consumidor final',
  subtotal numeric(12, 2) not null default 0,
  discount numeric(12, 2) not null default 0,
  total numeric(12, 2) not null default 0,
  estimated_profit numeric(12, 2) not null default 0,
  payment_method text not null,
  paid boolean not null default true,
  paid_at timestamptz,
  status text not null default 'concluida',
  seller_name text,
  notes text,
  sold_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.sale_items (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references public.sales(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  unit text not null,
  quantity numeric(12, 3) not null,
  unit_price numeric(12, 2) not null,
  unit_cost numeric(12, 2) not null,
  subtotal numeric(12, 2) not null
);

create table if not exists public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  type text not null,
  quantity numeric(12, 3) not null,
  previous_stock numeric(12, 3) not null,
  new_stock numeric(12, 3) not null,
  reason text not null default '',
  sale_id uuid references public.sales(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  description text not null,
  category text not null,
  supplier text,
  amount numeric(12, 2) not null default 0,
  due_date date not null,
  paid boolean not null default true,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.app_settings (
  id integer primary key default 1,
  store_name text not null default 'Agropecuária Mundo Pet',
  store_phone text not null default '',
  store_city text not null default '',
  low_stock_alert_enabled boolean not null default true,
  staff_names jsonb not null default '["Dono", "Atendente"]'::jsonb,
  owner_auth_enabled boolean not null default false,
  owner_password_hash text,
  owner_password_salt text,
  last_backup_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.sales add column if not exists seller_name text;
alter table public.products add column if not exists photo text;
alter table public.sales add column if not exists paid_at timestamptz;
alter table public.app_settings add column if not exists staff_names jsonb not null default '["Dono", "Atendente"]'::jsonb;
alter table public.app_settings add column if not exists owner_auth_enabled boolean not null default false;
alter table public.app_settings add column if not exists owner_password_hash text;
alter table public.app_settings add column if not exists owner_password_salt text;

create index if not exists idx_sales_sold_at on public.sales (sold_at desc);
create index if not exists idx_sale_items_sale_id on public.sale_items (sale_id);
create index if not exists idx_stock_movements_product_id on public.stock_movements (product_id);
create index if not exists idx_stock_movements_created_at on public.stock_movements (created_at desc);
create index if not exists idx_expenses_due_date on public.expenses (due_date desc);

-- Ative RLS antes de usar em produção com login de usuários:
alter table public.products enable row level security;
alter table public.customers enable row level security;
alter table public.sales enable row level security;
alter table public.sale_items enable row level security;
alter table public.stock_movements enable row level security;
alter table public.expenses enable row level security;
alter table public.app_settings enable row level security;

-- Somente usuários logados acessam os dados.
-- IMPORTANTE: desative o cadastro público no Supabase (Authentication) e crie os usuários no painel.
drop policy if exists "logados_products" on public.products;
create policy "logados_products" on public.products for all to authenticated using (true) with check (true);
drop policy if exists "logados_customers" on public.customers;
create policy "logados_customers" on public.customers for all to authenticated using (true) with check (true);
drop policy if exists "logados_sales" on public.sales;
create policy "logados_sales" on public.sales for all to authenticated using (true) with check (true);
drop policy if exists "logados_sale_items" on public.sale_items;
create policy "logados_sale_items" on public.sale_items for all to authenticated using (true) with check (true);
drop policy if exists "logados_stock_movements" on public.stock_movements;
create policy "logados_stock_movements" on public.stock_movements for all to authenticated using (true) with check (true);
drop policy if exists "logados_expenses" on public.expenses;
create policy "logados_expenses" on public.expenses for all to authenticated using (true) with check (true);
drop policy if exists "logados_app_settings" on public.app_settings;
create policy "logados_app_settings" on public.app_settings for all to authenticated using (true) with check (true);
