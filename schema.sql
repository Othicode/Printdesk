create table shops (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null unique default auth.uid() references auth.users on delete cascade,
  slug text not null unique,
  name text not null check (length(name) between 2 and 60),
  questions jsonb not null default '[
    {"q":"What size?","options":["A4","A5","A3"]},
    {"q":"Colour or black and white?","options":["Colour","Black and white"]},
    {"q":"How many copies?","options":[]}]'
);
create table orders (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops on delete cascade,
  customer uuid not null default auth.uid(),
  customer_name text not null check (length(customer_name) <= 60),
  phone text not null check (length(phone) <= 20),
  file_path text not null,
  file_name text not null,
  answers jsonb not null,
  status text not null default 'Received' check (status in ('Received','Printing','Ready for pickup','Declined')),
  created_at timestamptz not null default now()
);
alter table shops enable row level security;
alter table orders enable row level security;

create policy shops_read on shops for select using (true);
create policy shops_add on shops for insert to authenticated
  with check (owner = auth.uid() and coalesce((auth.jwt()->>'is_anonymous')::boolean, false) = false);
create policy shops_edit on shops for update to authenticated using (owner = auth.uid()) with check (owner = auth.uid());

create policy orders_add on orders for insert to authenticated
  with check (customer = auth.uid() and status = 'Received' and file_path like shop_id::text || '/' || auth.uid()::text || '/%');
create policy orders_read on orders for select to authenticated
  using (customer = auth.uid() or shop_id in (select id from shops where owner = auth.uid()));
create policy orders_edit on orders for update to authenticated
  using (shop_id in (select id from shops where owner = auth.uid()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('files', 'files', false, 20971520, array['application/pdf','image/jpeg','image/png',
  'application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document']);

-- file path is shop_id/customer_id/file
create policy files_add on storage.objects for insert to authenticated
  with check (bucket_id = 'files' and (storage.foldername(name))[2] = auth.uid()::text);
create policy files_read on storage.objects for select to authenticated using (
  bucket_id = 'files' and ((storage.foldername(name))[2] = auth.uid()::text
  or (storage.foldername(name))[1] in (select id::text from public.shops where owner = auth.uid())));
create policy files_delete on storage.objects for delete to authenticated using (
  bucket_id = 'files' and (storage.foldername(name))[1] in (select id::text from public.shops where owner = auth.uid()));
