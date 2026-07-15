begin;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table public.products (
  id text primary key,
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  journey_mode text check (journey_mode in ('create', 'improve')),
  product_info_id text not null,
  product_name text not null default '',
  product_description text not null default '',
  target_customer text not null default '',
  special_feature text not null default '',
  category text not null default '',
  current_challenge text not null default '',
  improvement_goal text not null default '',
  inspiration text not null default '',
  improvement_draft jsonb not null default '{}'::jsonb,
  summary jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, owner_id)
);

create table public.product_drafts (
  id text primary key,
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  editing_product_id text,
  app_state jsonb not null,
  pricing_lab_draft jsonb,
  pricing_strategy_draft jsonb,
  results_cache jsonb,
  schema_version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, owner_id),
  foreign key (editing_product_id, owner_id)
    references public.products(id, owner_id) on delete set null (editing_product_id)
);

create table public.fixed_costs (
  id text not null,
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  product_id text not null,
  name text not null default '',
  total_cost numeric,
  cost_type text not null check (cost_type in ('one-time', 'monthly')),
  months_of_use numeric,
  category text not null,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (product_id, id),
  foreign key (product_id, owner_id)
    references public.products(id, owner_id) on delete cascade
);

create table public.variable_costs (
  id text not null,
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  product_id text not null,
  name text not null default '',
  price_per_pack numeric,
  units_per_pack numeric,
  units_per_product numeric,
  category text not null,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (product_id, id),
  foreign key (product_id, owner_id)
    references public.products(id, owner_id) on delete cascade
);

create table public.pricing_data (
  product_id text primary key,
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  selling_price numeric,
  units_per_month numeric,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (product_id, owner_id),
  foreign key (product_id, owner_id)
    references public.products(id, owner_id) on delete cascade
);

create table public.pricing_experiments (
  id text primary key,
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  product_id text not null,
  experiment_type text not null,
  experiment_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, owner_id),
  foreign key (product_id, owner_id)
    references public.products(id, owner_id) on delete cascade
);

create table public.ai_results (
  id text primary key,
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  product_id text not null,
  result_type text not null,
  context_key text,
  payload jsonb not null default '{}'::jsonb,
  generated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, owner_id),
  foreign key (product_id, owner_id)
    references public.products(id, owner_id) on delete cascade
);

create table public.tracker_products (
  id text primary key,
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  saved_product_id text,
  name text not null,
  quantity_made numeric not null default 0,
  quantity_sold numeric not null default 0,
  cost_per_item numeric,
  selling_price numeric,
  low_stock_at numeric,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, owner_id)
);

create table public.inventory_materials (
  id text primary key,
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  quantity_available numeric not null default 0,
  unit_type text not null default 'pieces',
  cost numeric,
  supplier text not null default '',
  used_for_product_id text,
  used_for_product_name text not null default '',
  low_stock_at numeric,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, owner_id)
);

create table public.production_records (
  id text primary key,
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  tracker_product_id text,
  saved_product_id text,
  product_name text not null,
  quantity_made numeric not null check (quantity_made > 0),
  produced_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (id, owner_id),
  foreign key (tracker_product_id, owner_id)
    references public.tracker_products(id, owner_id) on delete set null (tracker_product_id)
);

create table public.production_material_usage (
  id text primary key,
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  production_record_id text not null,
  material_id text not null,
  quantity_used numeric not null check (quantity_used > 0),
  created_at timestamptz not null default now(),
  unique (id, owner_id),
  foreign key (production_record_id, owner_id)
    references public.production_records(id, owner_id) on delete cascade
);

create table public.sales (
  id text primary key,
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  sale_date date,
  product_name text not null,
  saved_product_id text,
  tracker_product_id text,
  quantity numeric not null check (quantity > 0),
  price_per_unit numeric not null,
  buyer text,
  note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, owner_id),
  foreign key (tracker_product_id, owner_id)
    references public.tracker_products(id, owner_id) on delete set null (tracker_product_id)
);

create table public.expenses (
  id text primary key,
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  expense_date date,
  name text not null,
  amount numeric not null check (amount >= 0),
  category text not null,
  note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, owner_id)
);

create table public.goals (
  id text primary key,
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  goal_type text not null check (goal_type in ('money', 'units', 'custom')),
  target numeric,
  deadline date,
  unit_label text,
  current_value numeric,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, owner_id)
);

create table public.events (
  id text primary key,
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  event_date date,
  location text not null default '',
  expected_customers numeric,
  booth_fee numeric,
  event_goal text not null default '',
  completed boolean not null default false,
  units_sold numeric,
  revenue_actual numeric,
  expenses_actual numeric,
  what_went_well text not null default '',
  improvements text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, owner_id)
);

create table public.feedback (
  id text primary key,
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  feedback_date date,
  source text not null default '',
  comment text not null,
  category text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, owner_id)
);

create table public.user_data_migrations (
  owner_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  migration_version integer not null,
  payload_checksum text not null,
  completed_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- RLS predicates filter by owner_id on every request. PostgreSQL does not
-- automatically index foreign-key columns, so add both ownership and
-- relationship indexes explicitly.
do $$
declare
  table_name text;
  tables text[] := array[
    'products', 'product_drafts', 'fixed_costs', 'variable_costs',
    'pricing_data', 'pricing_experiments', 'ai_results', 'tracker_products',
    'inventory_materials', 'production_records', 'production_material_usage',
    'sales', 'expenses', 'goals', 'events', 'feedback', 'user_data_migrations'
  ];
begin
  foreach table_name in array tables loop
    execute format(
      'create index %I on public.%I (owner_id)',
      table_name || '_owner_id_idx', table_name
    );
  end loop;
end;
$$;

create index product_drafts_editing_product_owner_idx
  on public.product_drafts (editing_product_id, owner_id);
create index fixed_costs_product_owner_idx
  on public.fixed_costs (product_id, owner_id);
create index variable_costs_product_owner_idx
  on public.variable_costs (product_id, owner_id);
create index pricing_experiments_product_owner_idx
  on public.pricing_experiments (product_id, owner_id);
create index ai_results_product_owner_idx
  on public.ai_results (product_id, owner_id);
create index tracker_products_saved_product_idx
  on public.tracker_products (saved_product_id);
create index inventory_materials_used_for_product_idx
  on public.inventory_materials (used_for_product_id);
create index production_records_tracker_product_owner_idx
  on public.production_records (tracker_product_id, owner_id);
create index production_records_saved_product_idx
  on public.production_records (saved_product_id);
create index production_material_usage_record_owner_idx
  on public.production_material_usage (production_record_id, owner_id);
create index production_material_usage_material_idx
  on public.production_material_usage (material_id);
create index sales_tracker_product_owner_idx
  on public.sales (tracker_product_id, owner_id);
create index sales_saved_product_idx
  on public.sales (saved_product_id);

do $$
declare
  table_name text;
  tables text[] := array[
    'products', 'product_drafts', 'fixed_costs', 'variable_costs',
    'pricing_data', 'pricing_experiments', 'ai_results', 'tracker_products',
    'inventory_materials', 'production_records', 'production_material_usage',
    'sales', 'expenses', 'goals', 'events', 'feedback', 'user_data_migrations'
  ];
begin
  foreach table_name in array tables loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('revoke all on public.%I from anon, public', table_name);
    execute format('grant select, insert, update, delete on public.%I to authenticated', table_name);

    execute format(
      'create policy %I on public.%I for select to authenticated using ((select auth.uid()) = owner_id)',
      table_name || '_select_own', table_name
    );
    execute format(
      'create policy %I on public.%I for insert to authenticated with check ((select auth.uid()) = owner_id)',
      table_name || '_insert_own', table_name
    );
    execute format(
      'create policy %I on public.%I for update to authenticated using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id)',
      table_name || '_update_own', table_name
    );
    execute format(
      'create policy %I on public.%I for delete to authenticated using ((select auth.uid()) = owner_id)',
      table_name || '_delete_own', table_name
    );
  end loop;
end;
$$;

do $$
declare
  table_name text;
  tables text[] := array[
    'products', 'product_drafts', 'fixed_costs', 'variable_costs',
    'pricing_data', 'pricing_experiments', 'ai_results', 'tracker_products',
    'inventory_materials', 'sales', 'expenses', 'goals', 'events', 'feedback',
    'user_data_migrations'
  ];
begin
  foreach table_name in array tables loop
    execute format(
      'create trigger set_%I_updated_at before update on public.%I for each row execute function public.set_updated_at()',
      table_name, table_name
    );
  end loop;
end;
$$;

commit;
