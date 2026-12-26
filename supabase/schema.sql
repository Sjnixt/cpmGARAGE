create table if not exists public.listings (
  id uuid primary key default gen_random_uuid(),
  seller text not null check (char_length(trim(seller)) between 1 and 32),
  title text not null check (char_length(trim(title)) between 1 and 70),
  description text not null check (char_length(trim(description)) between 1 and 500),
  price bigint not null check (price between 1 and 999999999),
  image_url text check (image_url is null or (char_length(image_url) <= 500 and image_url like 'https://%')),
  created_at timestamptz not null default now()
);

alter table public.listings enable row level security;

drop policy if exists "Anyone can view listings" on public.listings;
create policy "Anyone can view listings"
  on public.listings for select
  using (true);

drop policy if exists "Anyone can publish a listing" on public.listings;
create policy "Anyone can publish a listing"
  on public.listings for insert
  with check (
    char_length(trim(seller)) between 1 and 32
    and char_length(trim(title)) between 1 and 70
    and char_length(trim(description)) between 1 and 500
    and price between 1 and 999999999
    and (image_url is null or (char_length(image_url) <= 500 and image_url like 'https://%'))
  );

grant select, insert on public.listings to anon, authenticated;
