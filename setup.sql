-- Run this once in Supabase: SQL Editor, paste everything, Run.
-- It makes a place for dreams and recordings that only their owner can open.

create table if not exists public.dreams (
  id      uuid primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  data    jsonb not null default '{}',
  updated bigint not null,
  deleted boolean not null default false
);

alter table public.dreams enable row level security;
revoke all on public.dreams from anon;
grant select, insert, update, delete on public.dreams to authenticated;

drop policy if exists "Only my dreams" on public.dreams;
create policy "Only my dreams" on public.dreams for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

insert into storage.buckets (id, name, public)
values ('recordings', 'recordings', false)
on conflict (id) do update set public = false;

drop policy if exists "Only my recordings" on storage.objects;
create policy "Only my recordings" on storage.objects for all to authenticated
  using (bucket_id = 'recordings' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'recordings' and (storage.foldername(name))[1] = (select auth.uid())::text);
