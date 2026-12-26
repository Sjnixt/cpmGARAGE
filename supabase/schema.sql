create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
  bio text not null default '' check (char_length(bio) <= 240),
  created_at timestamptz not null default now()
);

create table if not exists public.listings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references public.profiles(id) on delete set null,
  seller text not null check (char_length(trim(seller)) between 1 and 20),
  title text not null check (char_length(trim(title)) between 1 and 70),
  description text not null check (char_length(trim(description)) between 1 and 500),
  price bigint not null check (price between 1 and 999999999),
  image_url text check (image_url is null or (char_length(image_url) <= 500 and image_url like 'https://%')),
  created_at timestamptz not null default now()
);

alter table public.listings add column if not exists owner_id uuid;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'listings_owner_id_fkey'
      and conrelid = 'public.listings'::regclass
  ) then
    alter table public.listings
      add constraint listings_owner_id_fkey
      foreign key (owner_id) references public.profiles(id) on delete set null;
  end if;
end;
$$;

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 1000),
  created_at timestamptz not null default now(),
  read_at timestamptz,
  check (sender_id <> recipient_id)
);

create index if not exists listings_owner_id_idx on public.listings(owner_id);
create index if not exists messages_listing_created_idx on public.messages(listing_id, created_at);
create index if not exists messages_sender_created_idx on public.messages(sender_id, created_at desc);
create index if not exists messages_recipient_created_idx on public.messages(recipient_id, created_at desc);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  requested_username text;
begin
  requested_username := lower(coalesce(new.raw_user_meta_data ->> 'username', ''));
  if requested_username !~ '^[a-z0-9_]{3,20}$' then
    requested_username := 'surucu_' || substr(replace(new.id::text, '-', ''), 1, 12);
  end if;

  insert into public.profiles (id, username)
  values (new.id, requested_username);
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.listings enable row level security;
alter table public.messages enable row level security;

drop policy if exists "profiles_public_read" on public.profiles;
create policy "profiles_public_read"
  on public.profiles for select
  using (true);

drop policy if exists "profiles_owner_update" on public.profiles;
create policy "profiles_owner_update"
  on public.profiles for update
  using (id = auth.uid())
  with check (id = auth.uid());

drop policy if exists "Anyone can view listings" on public.listings;
drop policy if exists "Anyone can publish a listing" on public.listings;
drop policy if exists "listings_public_read" on public.listings;
create policy "listings_public_read"
  on public.listings for select
  using (true);

drop policy if exists "listings_owner_insert" on public.listings;
create policy "listings_owner_insert"
  on public.listings for insert
  with check (
    owner_id = auth.uid()
    and exists (
      select 1 from public.profiles
      where id = auth.uid() and username = seller
    )
  );

drop policy if exists "listings_owner_update" on public.listings;
create policy "listings_owner_update"
  on public.listings for update
  using (owner_id = auth.uid())
  with check (
    owner_id = auth.uid()
    and exists (
      select 1 from public.profiles
      where id = auth.uid() and username = seller
    )
  );

drop policy if exists "listings_owner_delete" on public.listings;
create policy "listings_owner_delete"
  on public.listings for delete
  using (owner_id = auth.uid());

drop policy if exists "messages_participant_read" on public.messages;
create policy "messages_participant_read"
  on public.messages for select
  using (sender_id = auth.uid() or recipient_id = auth.uid());

drop policy if exists "messages_listing_owner_insert" on public.messages;
create policy "messages_listing_owner_insert"
  on public.messages for insert
  with check (
    sender_id = auth.uid()
    and sender_id <> recipient_id
    and exists (
      select 1 from public.listings
      where id = listing_id and owner_id = recipient_id
    )
  );

drop policy if exists "messages_recipient_mark_read" on public.messages;
create policy "messages_recipient_mark_read"
  on public.messages for update
  using (recipient_id = auth.uid())
  with check (recipient_id = auth.uid());

grant usage on schema public to anon, authenticated;
revoke insert, update, delete on public.listings from anon;
grant select on public.profiles, public.listings to anon, authenticated;
grant update (username, bio) on public.profiles to authenticated;
grant insert (owner_id, seller, title, description, price, image_url) on public.listings to authenticated;
grant update (seller, title, description, price, image_url) on public.listings to authenticated;
grant delete on public.listings to authenticated;
grant select on public.messages to authenticated;
grant insert (listing_id, sender_id, recipient_id, body) on public.messages to authenticated;
grant update (read_at) on public.messages to authenticated;
