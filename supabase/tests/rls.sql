begin;

create extension if not exists pgtap with schema extensions;
select plan(30);

insert into auth.users (id, email, is_anonymous)
values
  ('11111111-1111-4111-8111-111111111111', null, true),
  ('22222222-2222-4222-8222-222222222222', 'permanent@example.test', false)
on conflict (id) do nothing;

select extensions.is(
  (select count(*)::integer from pg_class as classes
    join pg_namespace as namespaces on namespaces.oid = classes.relnamespace
    where namespaces.nspname = 'public'
      and classes.relname = any (array[
        'products', 'product_drafts', 'fixed_costs', 'variable_costs',
        'pricing_data', 'pricing_experiments', 'ai_results', 'tracker_products',
        'inventory_materials', 'production_records', 'production_material_usage',
        'sales', 'expenses', 'goals', 'events', 'feedback',
        'user_data_migrations', 'user_activity'
      ])
      and classes.relrowsecurity),
  18,
  'RLS is enabled on every owner-scoped table'
);

select extensions.is(
  (select count(*)::integer from pg_policies
    where schemaname = 'public'
      and tablename = any (array[
        'products', 'product_drafts', 'fixed_costs', 'variable_costs',
        'pricing_data', 'pricing_experiments', 'ai_results', 'tracker_products',
        'inventory_materials', 'production_records', 'production_material_usage',
        'sales', 'expenses', 'goals', 'events', 'feedback',
        'user_data_migrations', 'user_activity'
      ])),
  69,
  'owner data tables have CRUD policies and activity has a read-only policy'
);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated","is_anonymous":true}', true);

insert into public.products (id, product_info_id, product_name)
values ('sample-product-user-a', 'rls-info-a', 'User A sample');
insert into public.product_drafts (id, editing_product_id, app_state)
values ('draft-a', 'sample-product-user-a', '{}'::jsonb);
insert into public.fixed_costs (id, product_id, name, cost_type, category)
values ('fixed-a', 'sample-product-user-a', 'Table', 'monthly', 'Other');
insert into public.variable_costs (id, product_id, name, category)
values ('variable-a', 'sample-product-user-a', 'Thread', 'Materials');
insert into public.pricing_data (product_id, selling_price, units_per_month)
values ('sample-product-user-a', 8, 20);
insert into public.pricing_experiments (id, product_id, experiment_type)
values ('experiment-a', 'sample-product-user-a', 'lab');
insert into public.ai_results (id, product_id, result_type)
values ('result-a', 'sample-product-user-a', 'business-results');
insert into public.tracker_products (id, saved_product_id, name)
values ('sample-tracker-user-a', 'sample-product-user-a', 'User A sample');
insert into public.inventory_materials (id, name, used_for_product_id, used_for_product_name)
values ('material-a', 'Beads', 'sample-tracker-user-a', 'User A sample');
insert into public.production_records (id, tracker_product_id, saved_product_id, product_name, quantity_made)
values ('production-a', 'sample-tracker-user-a', 'sample-product-user-a', 'User A sample', 2);
insert into public.production_material_usage (id, production_record_id, material_id, quantity_used)
values ('usage-a', 'production-a', 'material-a', 2);
insert into public.sales (id, product_name, saved_product_id, tracker_product_id, quantity, price_per_unit)
values ('sale-a', 'User A sample', 'sample-product-user-a', 'sample-tracker-user-a', 1, 8);
insert into public.expenses (id, name, amount, category)
values ('expense-a', 'Table', 10, 'Booth Fee');
insert into public.goals (id, name, goal_type, target)
values ('goal-a', 'Sell 20', 'units', 20);
insert into public.events (id, name)
values ('event-a', 'Market');
insert into public.feedback (id, comment, category)
values ('feedback-a', 'Great colors', 'Loved it');
insert into public.user_data_migrations (migration_version, payload_checksum)
values (1, 'checksum-a');
do $$ begin perform public.touch_user_activity(); end $$;

select extensions.ok(
  (select bool_and(row_count = 1) from (values
    ((select count(*) from public.products)),
    ((select count(*) from public.product_drafts)),
    ((select count(*) from public.fixed_costs)),
    ((select count(*) from public.variable_costs)),
    ((select count(*) from public.pricing_data)),
    ((select count(*) from public.pricing_experiments)),
    ((select count(*) from public.ai_results)),
    ((select count(*) from public.tracker_products)),
    ((select count(*) from public.inventory_materials)),
    ((select count(*) from public.production_records)),
    ((select count(*) from public.production_material_usage)),
    ((select count(*) from public.sales)),
    ((select count(*) from public.expenses)),
    ((select count(*) from public.goals)),
    ((select count(*) from public.events)),
    ((select count(*) from public.feedback)),
    ((select count(*) from public.user_data_migrations)),
    ((select count(*) from public.user_activity))
  ) as counts(row_count)),
  'an anonymous user can insert and select its own row in every owner-scoped table'
);

do $$
declare table_name text;
begin
  foreach table_name in array array[
    'products', 'product_drafts', 'fixed_costs', 'variable_costs',
    'pricing_data', 'pricing_experiments', 'ai_results', 'tracker_products',
    'inventory_materials', 'production_records', 'production_material_usage',
    'sales', 'expenses', 'goals', 'events', 'feedback',
    'user_data_migrations'
  ] loop
    execute format('update public.%I set owner_id = owner_id', table_name);
  end loop;
end;
$$;

select extensions.is(
  (select product_name from public.products where id = 'sample-product-user-a'),
  'User A sample',
  'anonymous users can update their own records without changing ownership'
);

select extensions.throws_ok(
  $$update public.user_activity set last_active_at = now() + interval '1 year'$$,
  '42501',
  null,
  'clients cannot forge future activity timestamps directly'
);

select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated","is_anonymous":false}', true);

select extensions.ok(
  (select bool_and(row_count = 0) from (values
    ((select count(*) from public.products)),
    ((select count(*) from public.product_drafts)),
    ((select count(*) from public.fixed_costs)),
    ((select count(*) from public.variable_costs)),
    ((select count(*) from public.pricing_data)),
    ((select count(*) from public.pricing_experiments)),
    ((select count(*) from public.ai_results)),
    ((select count(*) from public.tracker_products)),
    ((select count(*) from public.inventory_materials)),
    ((select count(*) from public.production_records)),
    ((select count(*) from public.production_material_usage)),
    ((select count(*) from public.sales)),
    ((select count(*) from public.expenses)),
    ((select count(*) from public.goals)),
    ((select count(*) from public.events)),
    ((select count(*) from public.feedback)),
    ((select count(*) from public.user_data_migrations)),
    ((select count(*) from public.user_activity))
  ) as counts(row_count)),
  'a permanent user cannot select any anonymous user rows'
);

update public.products set product_name = 'Changed by B' where id = 'sample-product-user-a';
delete from public.products where id = 'sample-product-user-a';

select extensions.throws_ok(
  $$insert into public.products (id, owner_id, product_info_id, product_name)
    values ('spoofed-owner', '11111111-1111-4111-8111-111111111111', 'spoofed-info', 'Spoofed')$$,
  '42501',
  null,
  'a permanent user cannot spoof another owner on insert'
);

select extensions.throws_ok(
  $$insert into public.fixed_costs (id, product_id, name, cost_type, category)
    values ('cross-owner-cost', 'sample-product-user-a', 'Cross owner', 'monthly', 'Other')$$,
  '23503',
  null,
  'product child rows cannot cross owner boundaries'
);

select extensions.throws_ok(
  $$insert into public.production_records (id, tracker_product_id, product_name, quantity_made)
    values ('cross-owner-production', 'sample-tracker-user-a', 'Cross owner', 1)$$,
  '23503',
  null,
  'production records cannot reference another owner tracker product'
);

select extensions.throws_ok(
  $$insert into public.production_material_usage (id, production_record_id, material_id, quantity_used)
    values ('cross-owner-usage', 'production-a', 'material-a', 1)$$,
  '23503',
  null,
  'material usage cannot reference another owner production record'
);

select extensions.throws_ok(
  $$insert into public.sales (id, product_name, tracker_product_id, quantity, price_per_unit)
    values ('cross-owner-sale', 'Cross owner', 'sample-tracker-user-a', 1, 8)$$,
  '23503',
  null,
  'sales cannot reference another owner tracker product'
);

insert into public.products (id, product_info_id, product_name)
values ('sample-product-user-b', 'rls-info-b', 'User B sample');
insert into public.tracker_products (id, saved_product_id, name)
values ('sample-tracker-user-b', 'sample-product-user-b', 'User B sample');
insert into public.production_records (id, tracker_product_id, saved_product_id, product_name, quantity_made)
values ('production-b', 'sample-tracker-user-b', 'sample-product-user-b', 'User B sample', 1);
insert into public.inventory_materials (id, name)
values ('material-b', 'Cord');
do $$ begin perform public.touch_user_activity(); end $$;

select extensions.throws_ok(
  $$insert into public.tracker_products (id, saved_product_id, name)
    values ('cross-owner-saved-tracker', 'sample-product-user-a', 'Cross owner')$$,
  '23503',
  null,
  'tracker products cannot reference another owner saved product'
);

select extensions.throws_ok(
  $$insert into public.production_records (id, tracker_product_id, saved_product_id, product_name, quantity_made)
    values ('cross-owner-saved-production', 'sample-tracker-user-b', 'sample-product-user-a', 'Cross owner', 1)$$,
  '23503',
  null,
  'production records cannot reference another owner saved product'
);

select extensions.throws_ok(
  $$insert into public.sales (id, product_name, saved_product_id, tracker_product_id, quantity, price_per_unit)
    values ('cross-owner-saved-sale', 'Cross owner', 'sample-product-user-a', 'sample-tracker-user-b', 1, 8)$$,
  '23503',
  null,
  'sales cannot reference another owner saved product'
);

select extensions.throws_ok(
  $$insert into public.inventory_materials (id, name, used_for_product_id, used_for_product_name)
    values ('cross-owner-material-link', 'Cross owner', 'sample-tracker-user-a', 'User A sample')$$,
  '23503',
  null,
  'materials cannot reference another owner tracker product'
);

select extensions.throws_ok(
  $$insert into public.production_material_usage (id, production_record_id, material_id, quantity_used)
    values ('cross-owner-material-usage', 'production-b', 'material-a', 1)$$,
  '23503',
  null,
  'material usage cannot reference another owner material'
);

-- A second user must be able to import the same deterministic offline ids. This
-- is the real browser-upgrade case that exposed the original global-primary-key
-- bug; every relationship must resolve within the second owner's graph.
insert into public.products (id, product_info_id, product_name)
values ('sample-product-user-a', 'rls-info-b-collision', 'User B same-id sample');
insert into public.product_drafts (id, editing_product_id, app_state)
values ('draft-a', 'sample-product-user-a', '{}'::jsonb);
insert into public.fixed_costs (id, product_id, name, cost_type, category)
values ('fixed-a', 'sample-product-user-a', 'Table', 'monthly', 'Other');
insert into public.variable_costs (id, product_id, name, category)
values ('variable-a', 'sample-product-user-a', 'Thread', 'Materials');
insert into public.pricing_data (product_id, selling_price, units_per_month)
values ('sample-product-user-a', 9, 18);
insert into public.pricing_experiments (id, product_id, experiment_type)
values ('experiment-a', 'sample-product-user-a', 'lab');
insert into public.ai_results (id, product_id, result_type)
values ('result-a', 'sample-product-user-a', 'business-results');
insert into public.tracker_products (id, saved_product_id, name)
values ('sample-tracker-user-a', 'sample-product-user-a', 'User B same-id sample');
insert into public.inventory_materials (id, name, used_for_product_id, used_for_product_name)
values ('material-a', 'Cord', 'sample-tracker-user-a', 'User B same-id sample');
insert into public.production_records (id, tracker_product_id, saved_product_id, product_name, quantity_made)
values ('production-a', 'sample-tracker-user-a', 'sample-product-user-a', 'User B same-id sample', 1);
insert into public.production_material_usage (id, production_record_id, material_id, quantity_used)
values ('usage-a', 'production-a', 'material-a', 1);
insert into public.sales (id, product_name, saved_product_id, tracker_product_id, quantity, price_per_unit)
values ('sale-a', 'User B same-id sample', 'sample-product-user-a', 'sample-tracker-user-a', 1, 9);
insert into public.expenses (id, name, amount, category)
values ('expense-a', 'Table', 10, 'Booth Fee');
insert into public.goals (id, name, goal_type, target)
values ('goal-a', 'Sell 18', 'units', 18);
insert into public.events (id, name)
values ('event-a', 'Market');
insert into public.feedback (id, comment, category)
values ('feedback-a', 'Great colors', 'Loved it');

select extensions.ok(
  (select bool_and(row_count = 1) from (values
    ((select count(*) from public.products where id = 'sample-product-user-a')),
    ((select count(*) from public.product_drafts where id = 'draft-a')),
    ((select count(*) from public.fixed_costs where id = 'fixed-a')),
    ((select count(*) from public.variable_costs where id = 'variable-a')),
    ((select count(*) from public.pricing_data where product_id = 'sample-product-user-a')),
    ((select count(*) from public.pricing_experiments where id = 'experiment-a')),
    ((select count(*) from public.ai_results where id = 'result-a')),
    ((select count(*) from public.tracker_products where id = 'sample-tracker-user-a')),
    ((select count(*) from public.inventory_materials where id = 'material-a')),
    ((select count(*) from public.production_records where id = 'production-a')),
    ((select count(*) from public.production_material_usage where id = 'usage-a')),
    ((select count(*) from public.sales where id = 'sale-a')),
    ((select count(*) from public.expenses where id = 'expense-a')),
    ((select count(*) from public.goals where id = 'goal-a')),
    ((select count(*) from public.events where id = 'event-a')),
    ((select count(*) from public.feedback where id = 'feedback-a'))
  ) as counts(row_count)),
  'a second user can import the same ids across every related data table'
);

select extensions.is(
  (select count(*)::integer from public.products where id = 'sample-product-user-b'),
  1,
  'a permanent user can create and read its own namespaced sample import'
);

select extensions.is(
  (select owner_id::text from public.user_activity),
  '22222222-2222-4222-8222-222222222222',
  'the permanent user activity row defaults to the authenticated owner'
);

select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated","is_anonymous":true}', true);

select extensions.is(
  (select product_name from public.products where id = 'sample-product-user-a'),
  'User A sample',
  'cross-owner update and delete attempts leave the anonymous user product unchanged'
);

select extensions.is(
  (select count(*)::integer from public.production_material_usage where id = 'usage-a'),
  1,
  'each owner sees only its own same-id relationship graph'
);

select extensions.is(
  (select owner_id::text from public.user_activity),
  '11111111-1111-4111-8111-111111111111',
  'the anonymous user activity row defaults to the authenticated owner'
);

delete from public.production_material_usage;
delete from public.sales;
delete from public.production_records;
delete from public.fixed_costs;
delete from public.variable_costs;
delete from public.pricing_data;
delete from public.pricing_experiments;
delete from public.ai_results;
delete from public.product_drafts;
delete from public.inventory_materials;
delete from public.tracker_products;
delete from public.expenses;
delete from public.goals;
delete from public.events;
delete from public.feedback;
delete from public.user_data_migrations;
delete from public.products;

select extensions.ok(
  (select bool_and(row_count = 0) from (values
    ((select count(*) from public.products)),
    ((select count(*) from public.product_drafts)),
    ((select count(*) from public.fixed_costs)),
    ((select count(*) from public.variable_costs)),
    ((select count(*) from public.pricing_data)),
    ((select count(*) from public.pricing_experiments)),
    ((select count(*) from public.ai_results)),
    ((select count(*) from public.tracker_products)),
    ((select count(*) from public.inventory_materials)),
    ((select count(*) from public.production_records)),
    ((select count(*) from public.production_material_usage)),
    ((select count(*) from public.sales)),
    ((select count(*) from public.expenses)),
    ((select count(*) from public.goals)),
    ((select count(*) from public.events)),
    ((select count(*) from public.feedback)),
    ((select count(*) from public.user_data_migrations))
  ) as counts(row_count)),
  'an anonymous user can delete its own rows from every user-data table'
);

reset role;
select extensions.is(
  (select count(*)::integer from public.products where id = 'sample-product-user-a'),
  1,
  'two same-id sample imports coexist and deleting one owner does not remove the other'
);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated","is_anonymous":false}', true);
select extensions.lives_ok(
  $$select public.delete_current_user_account()$$,
  'a signed-in user can permanently delete its own account'
);
reset role;

select extensions.is(
  (select count(*)::integer from auth.users where id = '22222222-2222-4222-8222-222222222222'),
  0,
  'self-service deletion removes the authenticated auth user'
);
select extensions.is(
  (select count(*)::integer from public.products where id = 'sample-product-user-b'),
  0,
  'self-service deletion cascades through the account owner data'
);

insert into auth.users (id, email, is_anonymous, created_at)
values
  ('33333333-3333-4333-8333-333333333333', null, true, now() - interval '100 days'),
  ('44444444-4444-4444-8444-444444444444', null, true, now() - interval '100 days'),
  ('55555555-5555-4555-8555-555555555555', 'retained@example.test', false, now() - interval '100 days');
insert into public.user_activity (owner_id, last_active_at)
values ('44444444-4444-4444-8444-444444444444', now() - interval '1 day');

select extensions.is(
  public.delete_inactive_anonymous_users(),
  1::bigint,
  'the retention function deletes only inactive anonymous users older than 90 days'
);
select extensions.is(
  (select count(*)::integer from auth.users where id = '44444444-4444-4444-8444-444444444444'),
  1,
  'recent activity retains an anonymous user even when the account is old'
);
select extensions.is(
  (select count(*)::integer from auth.users where id = '55555555-5555-4555-8555-555555555555'),
  1,
  'retention never deletes permanent users'
);

select * from extensions.finish();
rollback;
