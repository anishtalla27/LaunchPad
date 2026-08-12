begin;

create extension if not exists pg_cron with schema pg_catalog;

create table public.user_activity (
  owner_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  last_active_at timestamptz not null default now()
);

alter table public.user_activity enable row level security;
revoke all on public.user_activity from anon, authenticated, public;

create policy "user_activity_select_own"
on public.user_activity for select
to authenticated
using ((select auth.uid()) = owner_id);

grant select on public.user_activity to authenticated;

create or replace function public.touch_user_activity()
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := (select auth.uid());
  touched_at timestamptz := clock_timestamp();
begin
  if current_user_id is null then
    raise exception 'AUTH_REQUIRED' using errcode = '28000';
  end if;

  insert into public.user_activity (owner_id, last_active_at)
  values (current_user_id, touched_at)
  on conflict (owner_id) do update
    set last_active_at = excluded.last_active_at;

  return touched_at;
end;
$$;

revoke all on function public.touch_user_activity() from public, anon;
grant execute on function public.touch_user_activity() to authenticated;

create or replace function public.delete_inactive_anonymous_users()
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  deleted_count bigint;
begin
  delete from auth.users as users
  where users.is_anonymous is true
    and coalesce(
      (select activity.last_active_at from public.user_activity as activity where activity.owner_id = users.id),
      users.created_at
    ) < now() - interval '90 days';
  get diagnostics deleted_count = row_count;
  return deleted_count;
end;
$$;

revoke all on function public.delete_inactive_anonymous_users() from public, anon, authenticated;

select cron.schedule(
  'launchpad-anonymous-retention',
  '15 3 * * *',
  $cleanup$
    select public.delete_inactive_anonymous_users();
  $cleanup$
);

commit;
