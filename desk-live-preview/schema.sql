begin;
create table public.mochi_vault (
 owner uuid primary key default auth.uid() references auth.users(id) on delete cascade,
 revision bigint not null check(revision>0),
 payload text not null check(octet_length(payload) between 40 and 16000000)
);
alter table public.mochi_vault enable row level security;
revoke all on public.mochi_vault from public, anon, authenticated;
grant select, insert, update(revision,payload) on public.mochi_vault to authenticated;
create policy own_records on public.mochi_vault for all to authenticated
using (owner=(select auth.uid())) with check (owner=(select auth.uid()));
commit;
