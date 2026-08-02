begin;

create table public.ai_rate_limits (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  recent_ten_minutes timestamptz[] not null default '{}',
  recent_day timestamptz[] not null default '{}',
  updated_at timestamptz not null default now()
);

alter table public.ai_rate_limits enable row level security;
revoke all on public.ai_rate_limits from anon, authenticated, public;

create or replace function public.consume_ai_rate_limit()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := (select auth.uid());
  current_time timestamptz := clock_timestamp();
  short_requests timestamptz[];
  daily_requests timestamptz[];
  short_reset timestamptz;
  daily_reset timestamptz;
begin
  if current_user_id is null then
    raise exception 'AUTH_REQUIRED' using errcode = '28000';
  end if;

  insert into public.ai_rate_limits (owner_id)
  values (current_user_id)
  on conflict (owner_id) do nothing;

  select
    coalesce(array(select value from unnest(recent_ten_minutes) value where value > current_time - interval '10 minutes'), '{}'),
    coalesce(array(select value from unnest(recent_day) value where value > current_time - interval '24 hours'), '{}')
  into short_requests, daily_requests
  from public.ai_rate_limits
  where owner_id = current_user_id
  for update;

  short_reset := case when cardinality(short_requests) > 0 then short_requests[1] + interval '10 minutes' else current_time end;
  daily_reset := case when cardinality(daily_requests) > 0 then daily_requests[1] + interval '24 hours' else current_time end;

  if cardinality(short_requests) >= 20 then
    return jsonb_build_object('allowed', false, 'limit', 20, 'remaining', 0, 'reset_at', short_reset, 'window', '10m');
  end if;
  if cardinality(daily_requests) >= 150 then
    return jsonb_build_object('allowed', false, 'limit', 150, 'remaining', 0, 'reset_at', daily_reset, 'window', '24h');
  end if;

  short_requests := array_append(short_requests, current_time);
  daily_requests := array_append(daily_requests, current_time);
  update public.ai_rate_limits
  set recent_ten_minutes = short_requests, recent_day = daily_requests, updated_at = current_time
  where owner_id = current_user_id;

  return jsonb_build_object(
    'allowed', true,
    'limit', 20,
    'remaining', least(20 - cardinality(short_requests), 150 - cardinality(daily_requests)),
    'reset_at', case when cardinality(short_requests) > 0 then short_requests[1] + interval '10 minutes' else current_time end,
    'window', '10m'
  );
end;
$$;

revoke all on function public.consume_ai_rate_limit() from public, anon;
grant execute on function public.consume_ai_rate_limit() to authenticated;

commit;
