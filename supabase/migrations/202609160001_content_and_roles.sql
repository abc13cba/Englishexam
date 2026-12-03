create extension if not exists pgcrypto;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'student' check (role in ('student', 'admin')),
  created_at timestamptz not null default now()
);

create table public.passages (
  id uuid primary key default gen_random_uuid(),
  source text not null check (source in ('교과서', '모의고사')),
  collection text not null,
  label text not null,
  title text not null,
  topic text not null,
  read_minutes smallint not null default 5 check (read_minutes between 1 and 99),
  published boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.passage_sentences (
  id uuid primary key default gen_random_uuid(),
  passage_id uuid not null references public.passages(id) on delete cascade,
  sort_order integer not null,
  en text not null,
  ko text not null,
  unique (passage_id, sort_order)
);

create table public.focus_units (
  id uuid primary key default gen_random_uuid(),
  sentence_id uuid not null references public.passage_sentences(id) on delete cascade,
  sort_order integer not null,
  phrase text not null,
  meaning text not null,
  level text not null default '중' check (level in ('최상', '상', '중', '하')),
  unique (sentence_id, sort_order)
);

create index passages_published_sort_order_idx on public.passages (published, sort_order);
create index passage_sentences_passage_id_sort_order_idx on public.passage_sentences (passage_id, sort_order);
create index focus_units_sentence_id_sort_order_idx on public.focus_units (sentence_id, sort_order);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger passages_set_updated_at
before update on public.passages
for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin'
  );
$$;

revoke all on table public.profiles, public.passages, public.passage_sentences, public.focus_units from anon, authenticated;
grant select on public.passages, public.passage_sentences, public.focus_units to anon, authenticated;
grant insert, update, delete on public.passages, public.passage_sentences, public.focus_units to authenticated;
grant select on public.profiles to authenticated;
grant execute on function public.is_admin() to anon, authenticated;

alter table public.profiles enable row level security;
alter table public.passages enable row level security;
alter table public.passage_sentences enable row level security;
alter table public.focus_units enable row level security;

create policy "users can read their own profile"
on public.profiles for select to authenticated
using ((select auth.uid()) = id);

create policy "admins can read profiles"
on public.profiles for select to authenticated
using ((select public.is_admin()));

create policy "admins can update profiles"
on public.profiles for update to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

create policy "visitors can read published passages"
on public.passages for select to anon, authenticated
using (published = true);

create policy "admins can read all passages"
on public.passages for select to authenticated
using ((select public.is_admin()));

create policy "admins can create passages"
on public.passages for insert to authenticated
with check ((select public.is_admin()));

create policy "admins can update passages"
on public.passages for update to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

create policy "admins can delete passages"
on public.passages for delete to authenticated
using ((select public.is_admin()));

create policy "visitors can read sentences in published passages"
on public.passage_sentences for select to anon, authenticated
using (exists (
  select 1 from public.passages
  where passages.id = passage_sentences.passage_id and passages.published = true
));

create policy "admins can manage passage sentences"
on public.passage_sentences for all to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

create policy "visitors can read focus units in published passages"
on public.focus_units for select to anon, authenticated
using (exists (
  select 1
  from public.passage_sentences
  join public.passages on passages.id = passage_sentences.passage_id
  where passage_sentences.id = focus_units.sentence_id and passages.published = true
));

create policy "admins can manage focus units"
on public.focus_units for all to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));
