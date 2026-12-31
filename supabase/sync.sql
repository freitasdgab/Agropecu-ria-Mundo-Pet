-- Sincronização automática: rode no SQL Editor do Supabase
create table if not exists public.sync_records (
  store text not null,
  id text not null,
  data jsonb,
  deleted boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (store, id)
);

create or replace function public.touch_sync_record() returns trigger language plpgsql as $$
begin
  new.updated_at = clock_timestamp();
  return new;
end $$;

drop trigger if exists touch_sync_record on public.sync_records;
create trigger touch_sync_record before insert or update on public.sync_records
  for each row execute function public.touch_sync_record();

alter table public.sync_records enable row level security;
drop policy if exists "logados_sync" on public.sync_records;
create policy "logados_sync" on public.sync_records for all to authenticated using (true) with check (true);
grant select, insert, update on public.sync_records to authenticated;
