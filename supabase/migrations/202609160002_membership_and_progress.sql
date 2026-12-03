-- Run after 202609160001_content_and_roles.sql.

alter table public.profiles
  add column if not exists name text,
  add column if not exists status text not null default 'pending' check (status in ('pending', 'active')),
  add column if not exists depositor_name text;

alter table public.focus_units
  add column if not exists level text not null default '중' check (level in ('최상', '상', '중', '하'));

-- The existing trigger calls this function whenever Supabase Auth creates a user.
-- A failed trigger can block signups, so keep the insert deliberately small.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, name, status)
  values (new.id, new.raw_user_meta_data ->> 'name', 'pending')
  on conflict (id) do nothing;
  return new;
end;
$$;

create or replace function public.is_active_user()
returns boolean
language sql
stable
security definer set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and status = 'active'
  );
$$;

grant execute on function public.is_active_user() to anon, authenticated;
grant update (name, depositor_name) on public.profiles to authenticated;

create policy "users can update their own application details"
on public.profiles for update to authenticated
using ((select auth.uid()) = id)
with check ((select auth.uid()) = id);

-- Paid learning content is readable only after an operator manually marks the profile active.
drop policy if exists "visitors can read published passages" on public.passages;
drop policy if exists "visitors can read sentences in published passages" on public.passage_sentences;
drop policy if exists "visitors can read focus units in published passages" on public.focus_units;

revoke select on public.passages, public.passage_sentences, public.focus_units from anon;

create policy "active users can read published passages"
on public.passages for select to authenticated
using (published = true and (select public.is_active_user()));

create policy "active users can read sentences in published passages"
on public.passage_sentences for select to authenticated
using (
  (select public.is_active_user())
  and exists (
    select 1 from public.passages
    where passages.id = passage_sentences.passage_id and passages.published = true
  )
);

create policy "active users can read focus units in published passages"
on public.focus_units for select to authenticated
using (
  (select public.is_active_user())
  and exists (
    select 1
    from public.passage_sentences
    join public.passages on passages.id = passage_sentences.passage_id
    where passage_sentences.id = focus_units.sentence_id and passages.published = true
  )
);

create table public.study_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  passage_id uuid not null references public.passages(id) on delete cascade,
  module_type text not null check (module_type in ('anki', 'arrange', 'title', 'vocab')),
  state_data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, passage_id, module_type)
);

create trigger study_progress_set_updated_at
before update on public.study_progress
for each row execute function public.set_updated_at();

revoke all on table public.study_progress from anon, authenticated;
grant select, insert, update, delete on public.study_progress to authenticated;
alter table public.study_progress enable row level security;

create policy "active users can read their own progress"
on public.study_progress for select to authenticated
using ((select public.is_active_user()) and (select auth.uid()) = user_id);

create policy "active users can create their own progress"
on public.study_progress for insert to authenticated
with check ((select public.is_active_user()) and (select auth.uid()) = user_id);

create policy "active users can update their own progress"
on public.study_progress for update to authenticated
using ((select public.is_active_user()) and (select auth.uid()) = user_id)
with check ((select public.is_active_user()) and (select auth.uid()) = user_id);

create policy "active users can delete their own progress"
on public.study_progress for delete to authenticated
using ((select public.is_active_user()) and (select auth.uid()) = user_id);
