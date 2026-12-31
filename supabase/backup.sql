-- Backup automático todo dia às 20h (Brasília = 23h UTC). Guarda os últimos 14 dias.
create extension if not exists pg_cron;

create table if not exists public.backups (
  day date primary key,
  data jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.backups enable row level security;
drop policy if exists "logados_backups" on public.backups;
create policy "logados_backups" on public.backups for select to authenticated using (true);
grant select on public.backups to authenticated;

create or replace function public.make_backup() returns void language sql as $$
  insert into public.backups (day, data)
  select (now() at time zone 'America/Sao_Paulo')::date,
         jsonb_agg(jsonb_build_object('store', store, 'id', id, 'data', data))
  from public.sync_records where not deleted
  having count(*) > 0
  on conflict (day) do update set data = excluded.data, created_at = now();
  delete from public.backups where day < current_date - 14;
$$;
revoke execute on function public.make_backup() from public, anon, authenticated;

create or replace function public.restore_backup(p_day date) returns void language plpgsql as $$
declare saved jsonb;
begin
  select data into saved from public.backups where day = p_day;
  if saved is null then raise exception 'Backup não encontrado'; end if;

  update public.sync_records r set deleted = true, data = null
  where not r.deleted and not exists (
    select 1 from jsonb_array_elements(saved) b
    where b->>'store' = r.store and b->>'id' = r.id);

  insert into public.sync_records (store, id, data, deleted)
  select b->>'store', b->>'id', b->'data', false from jsonb_array_elements(saved) b
  on conflict (store, id) do update set data = excluded.data, deleted = false;
end $$;

select cron.schedule('backup-20h', '0 23 * * *', 'select public.make_backup()');
-- primeiro backup agora
select public.make_backup();
