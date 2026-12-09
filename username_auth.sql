create table if not exists public.username_directory (
  user_id uuid primary key references auth.users on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,30}$'),
  email text not null unique
);

alter table public.username_directory enable row level security;
revoke all on table public.username_directory from public, anon, authenticated;
grant select on table public.username_directory to service_role;

create or replace function public.sync_username_directory()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  username_value text;
begin
  username_value := lower(trim(coalesce(new.raw_user_meta_data ->> 'username', '')));
  if username_value = '' then
    delete from public.username_directory where user_id = new.id;
    return new;
  end if;
  if username_value !~ '^[a-z0-9_]{3,30}$' or new.email is null then
    raise exception 'A valid username and email are required';
  end if;

  insert into public.username_directory (user_id, username, email)
  values (new.id, username_value, lower(new.email))
  on conflict (user_id) do update
    set username = excluded.username, email = excluded.email;
  return new;
end;
$$;

revoke all on function public.sync_username_directory() from public, anon, authenticated;

drop trigger if exists sync_username_directory_insert on auth.users;
create trigger sync_username_directory_insert
after insert on auth.users
for each row execute function public.sync_username_directory();

drop trigger if exists sync_username_directory_update on auth.users;
create trigger sync_username_directory_update
after update of email, raw_user_meta_data on auth.users
for each row execute function public.sync_username_directory();
