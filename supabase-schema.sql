-- Run this in your Supabase SQL Editor (shared between the ZORIQ website and ZORIQ Inbox mobile app)

create table if not exists public.contact_inquiries (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  business_name text not null,
  email text not null,
  phone text not null,
  service text not null,
  budget text not null,
  message text not null,
  status text not null default 'new' check (status in ('new', 'replied', 'archived')),
  replied_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.inquiry_replies (
  id uuid primary key default gen_random_uuid(),
  inquiry_id uuid not null references public.contact_inquiries(id) on delete cascade,
  recipient_email text not null,
  subject text not null,
  body text not null,
  sent_via text not null default 'api',
  created_at timestamptz not null default now()
);

alter table public.contact_inquiries enable row level security;
alter table public.inquiry_replies enable row level security;

-- Website visitors can insert new inquiries
create policy "Allow public insert on contact_inquiries"
  on public.contact_inquiries
  for insert
  to anon
  with check (true);

-- ZORIQ Inbox app can read & update inquiries (use Supabase Auth or restrict via service role in production if preferred)
create policy "Allow read on contact_inquiries"
  on public.contact_inquiries
  for select
  to anon, authenticated
  using (true);

create policy "Allow update on contact_inquiries"
  on public.contact_inquiries
  for update
  to anon, authenticated
  using (true)
  with check (true);

create policy "Allow read/insert on inquiry_replies"
  on public.inquiry_replies
  for all
  to anon, authenticated
  using (true)
  with check (true);
