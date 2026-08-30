begin;

-- Repair any legacy dangling links before enforcing the relationships for all
-- future writes.
update public.inventory_materials as material
set used_for_product_id = null,
    used_for_product_name = ''
where material.used_for_product_id is not null
  and not exists (
    select 1
    from public.tracker_products as product
    where product.id = material.used_for_product_id
      and product.owner_id = material.owner_id
  );

update public.tracker_products as tracker
set saved_product_id = null
where tracker.saved_product_id is not null
  and not exists (
    select 1
    from public.products as product
    where product.id = tracker.saved_product_id
      and product.owner_id = tracker.owner_id
  );

update public.production_records as production
set saved_product_id = null
where production.saved_product_id is not null
  and not exists (
    select 1
    from public.products as product
    where product.id = production.saved_product_id
      and product.owner_id = production.owner_id
  );

update public.sales as sale
set saved_product_id = null
where sale.saved_product_id is not null
  and not exists (
    select 1
    from public.products as product
    where product.id = sale.saved_product_id
      and product.owner_id = sale.owner_id
  );

delete from public.production_material_usage as usage
where not exists (
  select 1
  from public.inventory_materials as material
  where material.id = usage.material_id
    and material.owner_id = usage.owner_id
);

alter table public.inventory_materials
  add constraint inventory_materials_product_owner_fkey
  foreign key (used_for_product_id, owner_id)
  references public.tracker_products (id, owner_id)
  on delete set null (used_for_product_id);

alter table public.production_material_usage
  add constraint production_material_usage_material_owner_fkey
  foreign key (material_id, owner_id)
  references public.inventory_materials (id, owner_id)
  on delete cascade;

create index tracker_products_saved_product_owner_idx
  on public.tracker_products (saved_product_id, owner_id);
create index production_records_saved_product_owner_idx
  on public.production_records (saved_product_id, owner_id);
create index sales_saved_product_owner_idx
  on public.sales (saved_product_id, owner_id);

alter table public.tracker_products
  add constraint tracker_products_saved_product_owner_fkey
  foreign key (saved_product_id, owner_id)
  references public.products (id, owner_id)
  on delete set null (saved_product_id);

alter table public.production_records
  add constraint production_records_saved_product_owner_fkey
  foreign key (saved_product_id, owner_id)
  references public.products (id, owner_id)
  on delete set null (saved_product_id);

alter table public.sales
  add constraint sales_saved_product_owner_fkey
  foreign key (saved_product_id, owner_id)
  references public.products (id, owner_id)
  on delete set null (saved_product_id);

create or replace function public.clear_unlinked_material_product_name()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.used_for_product_id is null then
    new.used_for_product_name = '';
  end if;
  return new;
end;
$$;

create trigger inventory_materials_clear_unlinked_product_name
before insert or update of used_for_product_id on public.inventory_materials
for each row execute function public.clear_unlinked_material_product_name();

commit;
