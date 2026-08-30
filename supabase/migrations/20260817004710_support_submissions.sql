create table public.support_submissions (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  email text check (email is null or char_length(email) <= 254),
  category text not null default 'Other' check (category in ('Question', 'Issue', 'Feedback', 'Other')),
  subject text check (subject is null or char_length(subject) <= 120),
  message text not null check (char_length(btrim(message)) between 1 and 2000),
  page_url text not null default 'https://www.launchpad143.com/terms'
    check (page_url in ('https://launchpad143.com/terms', 'https://www.launchpad143.com/terms')),
  status text not null default 'new' check (status in ('new', 'in_progress', 'resolved'))
);

comment on table public.support_submissions is
  'Questions, issue reports, and feedback submitted from the public Terms page.';

alter table public.support_submissions enable row level security;

revoke all on table public.support_submissions from anon, authenticated;
grant insert on table public.support_submissions to anon, authenticated;

create policy "support_submissions_public_insert"
on public.support_submissions
for insert
to anon, authenticated
with check (
  status = 'new'
  and category in ('Question', 'Issue', 'Feedback', 'Other')
  and page_url in ('https://launchpad143.com/terms', 'https://www.launchpad143.com/terms')
);
