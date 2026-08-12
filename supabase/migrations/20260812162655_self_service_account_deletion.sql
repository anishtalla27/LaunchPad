begin;

-- Account deletion must run with elevated database privileges because clients
-- cannot delete rows from auth.users. Keep the callable surface deliberately
-- narrow: the function accepts no user id and can only delete auth.uid().
create or replace function public.delete_current_user_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := (select auth.uid());
begin
  if current_user_id is null then
    raise exception 'AUTH_REQUIRED' using errcode = '28000';
  end if;

  delete from auth.users
  where id = current_user_id;

  if not found then
    raise exception 'ACCOUNT_NOT_FOUND' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.delete_current_user_account() from public, anon;
grant execute on function public.delete_current_user_account() to authenticated;

comment on function public.delete_current_user_account() is
  'Permanently deletes only the authenticated user; ownership cascades remove LaunchPad data.';

commit;
