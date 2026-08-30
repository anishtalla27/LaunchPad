begin;

-- Client-generated record ids are unique within an account, not globally. The
-- original schema made `id` the primary key on most tables even though every
-- relationship and RLS policy is owner-scoped. That allowed one account's
-- deterministic/sample id to block another account's insert before RLS could
-- create the second row. Make ownership part of each key so equal ids can safely
-- coexist without weakening any policy or relationship.
--
-- Existing (id, owner_id) UNIQUE constraints remain because current foreign keys
-- depend on them. The composite primary keys give PostgREST an owner-scoped
-- conflict target while preserving those dependencies during a zero-data-loss
-- migration.

alter table public.products
  drop constraint products_pkey,
  add constraint products_pkey primary key (id, owner_id);

alter table public.product_drafts
  drop constraint product_drafts_pkey,
  add constraint product_drafts_pkey primary key (id, owner_id);

alter table public.fixed_costs
  drop constraint fixed_costs_pkey,
  add constraint fixed_costs_pkey primary key (product_id, id, owner_id);

alter table public.variable_costs
  drop constraint variable_costs_pkey,
  add constraint variable_costs_pkey primary key (product_id, id, owner_id);

alter table public.pricing_data
  drop constraint pricing_data_pkey,
  add constraint pricing_data_pkey primary key (product_id, owner_id);

alter table public.pricing_experiments
  drop constraint pricing_experiments_pkey,
  add constraint pricing_experiments_pkey primary key (id, owner_id);

alter table public.ai_results
  drop constraint ai_results_pkey,
  add constraint ai_results_pkey primary key (id, owner_id);

alter table public.tracker_products
  drop constraint tracker_products_pkey,
  add constraint tracker_products_pkey primary key (id, owner_id);

alter table public.inventory_materials
  drop constraint inventory_materials_pkey,
  add constraint inventory_materials_pkey primary key (id, owner_id);

alter table public.production_records
  drop constraint production_records_pkey,
  add constraint production_records_pkey primary key (id, owner_id);

alter table public.production_material_usage
  drop constraint production_material_usage_pkey,
  add constraint production_material_usage_pkey primary key (id, owner_id);

alter table public.sales
  drop constraint sales_pkey,
  add constraint sales_pkey primary key (id, owner_id);

alter table public.expenses
  drop constraint expenses_pkey,
  add constraint expenses_pkey primary key (id, owner_id);

alter table public.goals
  drop constraint goals_pkey,
  add constraint goals_pkey primary key (id, owner_id);

alter table public.events
  drop constraint events_pkey,
  add constraint events_pkey primary key (id, owner_id);

alter table public.feedback
  drop constraint feedback_pkey,
  add constraint feedback_pkey primary key (id, owner_id);

commit;
