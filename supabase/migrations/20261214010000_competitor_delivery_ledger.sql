-- Day 7A: durable, synthetic-only delivery claims. No external HTTP from SQL.
begin;

create table public.competitor_delivery_ledger (
  channel text not null check (channel in ('slack','notion')),
  earlier_run_id text not null references public.competitor_collection_runs(run_id),
  later_run_id text not null references public.competitor_collection_runs(run_id),
  report_id text not null check (report_id ~ '^[a-f0-9]{64}$'),
  claim_id uuid,
  origin text not null check (origin in ('database_claim','local_journal_reconciled')),
  state text not null check (state in ('pending','delivered','failed','uncertain')),
  http_status integer check (http_status between 100 and 599),
  recorded_at timestamptz not null default now(),
  outcome_recorded_at timestamptz,
  primary key (channel, earlier_run_id, later_run_id),
  check (earlier_run_id <> later_run_id),
  check ((origin = 'database_claim' and claim_id is not null) or
         (origin = 'local_journal_reconciled' and claim_id is null and state = 'delivered')),
  check ((state = 'pending' and http_status is null and outcome_recorded_at is null) or
         (state <> 'pending' and outcome_recorded_at is not null)),
  check (state <> 'delivered' or (http_status is not null and
         ((channel = 'slack' and http_status = 200) or
          (channel = 'notion' and http_status between 200 and 299)))),
  check (state <> 'failed' or (http_status is not null and http_status between 300 and 499))
);

alter table public.competitor_delivery_ledger enable row level security;
revoke all on public.competitor_delivery_ledger from public, anon, authenticated, service_role;
grant select on public.competitor_delivery_ledger to service_role;

create function public.competitor_claim_delivery(p_channel text, p_run_ids text[], p_report_id text, p_claim_id uuid)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  n integer;
begin
  if (p_channel in ('slack','notion')) is not true or
     p_report_id is null or p_report_id !~ '^[a-f0-9]{64}$' or p_claim_id is null or
     array_ndims(p_run_ids) is distinct from 1 or array_lower(p_run_ids,1) is distinct from 1 or
     cardinality(p_run_ids) is distinct from 2 or p_run_ids[1] is null or p_run_ids[2] is null then
    raise exception 'Invalid delivery claim' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.competitor_collection_runs a
    join public.competitor_collection_runs b on b.run_id = p_run_ids[2]
    where a.run_id = p_run_ids[1] and a.observed_at < b.observed_at
      and a.provenance = 'SYNTHETIC_TEST_DATA' and b.provenance = 'SYNTHETIC_TEST_DATA'
  ) then
    raise exception 'Expected two ordered stored synthetic snapshots' using errcode = '22023';
  end if;
  insert into public.competitor_delivery_ledger(channel,earlier_run_id,later_run_id,report_id,claim_id,origin,state)
  values (p_channel,p_run_ids[1],p_run_ids[2],p_report_id,p_claim_id,'database_claim','pending')
  on conflict (channel,earlier_run_id,later_run_id) do nothing;
  get diagnostics n = row_count;
  if n = 1 then return 'claimed'; end if;
  -- Every existing state blocks replay; a changed report ID cannot bypass this.
  return 'replay_blocked';
end;
$$;

create function public.competitor_finish_delivery(p_channel text, p_run_ids text[], p_report_id text, p_claim_id uuid, p_state text, p_http_status integer)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  n integer;
begin
  if (p_channel in ('slack','notion')) is not true or
     p_report_id is null or p_report_id !~ '^[a-f0-9]{64}$' or p_claim_id is null or
     array_ndims(p_run_ids) is distinct from 1 or array_lower(p_run_ids,1) is distinct from 1 or
     cardinality(p_run_ids) is distinct from 2 or p_run_ids[1] is null or p_run_ids[2] is null or
     (p_state in ('delivered','failed','uncertain')) is not true or
     (p_http_status is not null and p_http_status not between 100 and 599) or
     (p_state = 'delivered' and ((p_channel = 'slack' and p_http_status = 200) or
          (p_channel = 'notion' and p_http_status between 200 and 299)) is not true) or
     (p_state = 'failed' and (p_http_status between 300 and 499) is not true) then
    raise exception 'Invalid delivery outcome' using errcode = '22023';
  end if;
  update public.competitor_delivery_ledger
     set state = p_state, http_status = p_http_status, outcome_recorded_at = now()
   where channel = p_channel and earlier_run_id = p_run_ids[1] and later_run_id = p_run_ids[2]
     and report_id = p_report_id and claim_id = p_claim_id and origin = 'database_claim' and state = 'pending';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'No matching pending delivery claim' using errcode = '22023'; end if;
  return 'recorded';
end;
$$;

revoke all on function public.competitor_claim_delivery(text,text[],text,uuid) from public, anon, authenticated, service_role;
revoke all on function public.competitor_finish_delivery(text,text[],text,uuid,text,integer) from public, anon, authenticated, service_role;
grant execute on function public.competitor_claim_delivery(text,text[],text,uuid) to service_role;
grant execute on function public.competitor_finish_delivery(text,text[],text,uuid,text,integer) to service_role;
commit;
