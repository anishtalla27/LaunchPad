begin;

create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id, email, is_anonymous)
values
  ('11111111-1111-4111-8111-111111111111', null, true),
  ('22222222-2222-4222-8222-222222222222', null, true)
on conflict (id) do nothing;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated","is_anonymous":true}', true);

insert into public.products (id, product_info_id, product_name)
values ('rls-product-a', 'rls-info-a', 'User A product');

insert into public.fixed_costs (id, product_id, name, cost_type, category)
values ('rls-fixed-a', 'rls-product-a', 'User A fixed cost', 'monthly', 'Other');

select extensions.is(
  (select owner_id::text from public.products where id = 'rls-product-a'),
  '11111111-1111-4111-8111-111111111111',
  'owner_id defaults to the authenticated user'
);

select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated","is_anonymous":true}', true);

select extensions.is(
  (select count(*)::integer from public.products where id = 'rls-product-a'),
  0,
  'user B cannot select user A product'
);

select extensions.is(
  (select count(*)::integer from public.fixed_costs where product_id = 'rls-product-a'),
  0,
  'user B cannot select a child row belonging to user A'
);

update public.products set product_name = 'Changed by B' where id = 'rls-product-a';
delete from public.products where id = 'rls-product-a';
update public.fixed_costs set name = 'Changed child by B' where product_id = 'rls-product-a';
delete from public.fixed_costs where product_id = 'rls-product-a';

select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated","is_anonymous":true}', true);

select extensions.is(
  (select product_name from public.products where id = 'rls-product-a'),
  'User A product',
  'user B cannot update user A product'
);
select extensions.is(
  (select count(*)::integer from public.products where id = 'rls-product-a'),
  1,
  'user B cannot delete user A product'
);
select extensions.is(
  (select name from public.fixed_costs where product_id = 'rls-product-a' and id = 'rls-fixed-a'),
  'User A fixed cost',
  'user B cannot update user A child row'
);
select extensions.is(
  (select count(*)::integer from public.fixed_costs where product_id = 'rls-product-a'),
  1,
  'user B cannot delete user A child row'
);

select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated","is_anonymous":true}', true);
select extensions.throws_ok(
  $$insert into public.products (id, owner_id, product_info_id, product_name)
    values ('spoofed-owner', '11111111-1111-4111-8111-111111111111', 'spoofed-info', 'Spoofed')$$,
  '42501',
  null,
  'user B cannot insert a row owned by user A'
);

select extensions.throws_ok(
  $$insert into public.fixed_costs (id, product_id, name, cost_type, category)
    values ('cross-owner-child', 'rls-product-a', 'Cross-owner child', 'monthly', 'Other')$$,
  '23503',
  null,
  'user B cannot attach its own child row to user A product'
);

select * from extensions.finish();
rollback;
