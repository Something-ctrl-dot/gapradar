-- Run AFTER competitor-sync-db.mjs. Entire test transaction rolls back.
begin;
-- Effective role grants, RLS and read-only service-role direct table access.
do $$
declare t text; r text; p text;
begin
  foreach t in array array['competitor_collection_runs','competitor_price_observations','competitor_document_observations'] loop
    if not exists (select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname=t and c.relrowsecurity) then
      raise exception 'RLS missing: %', t;
    end if;
    foreach r in array array['anon','authenticated','service_role'] loop
      foreach p in array array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER'] loop
        if has_table_privilege(r,'public.'||t,p) is distinct from (r='service_role' and p='SELECT') then
          raise exception 'Unexpected privilege: % % %',r,t,p;
        end if;
      end loop;
    end loop;
  end loop;
  foreach r in array array['anon','authenticated','service_role'] loop
    if has_function_privilege(r,'public.competitor_store_fixture_run(text,text)','EXECUTE') is distinct from (r='service_role') then
      raise exception 'Unexpected RPC privilege: %',r;
    end if;
  end loop;
end $$;
-- Verify real SQL role denial for all three tables and RPC.
set local role anon;
do $$
declare t text;
begin
  foreach t in array array['competitor_collection_runs','competitor_price_observations','competitor_document_observations'] loop
    begin execute format('select 1 from public.%I limit 1', t); raise exception 'anon unexpectedly read %', t;
    exception when insufficient_privilege then null; end;
  end loop;
  begin perform public.competitor_store_fixture_run('{}',''); raise exception 'anon unexpectedly executed RPC';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
set local role authenticated;
do $$
declare t text;
begin
  foreach t in array array['competitor_collection_runs','competitor_price_observations','competitor_document_observations'] loop
    begin execute format('select 1 from public.%I limit 1', t); raise exception 'authenticated unexpectedly read %', t;
    exception when insufficient_privilege then null; end;
  end loop;
  begin perform public.competitor_store_fixture_run('{}',''); raise exception 'authenticated unexpectedly executed RPC';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
set local role service_role;
do $$
declare
  v jsonb; o jsonb; txt text; stamp text := '2099-01-01T00:00:00.000Z';
  rid text := 'fixture-2099-01-01T00-00-00-000Z';
  n bigint;
begin
  select count(*) into n from public.competitor_collection_runs where run_id in ('fixture-2026-12-13T00-00-00-000Z','fixture-2026-12-14T00-00-00-000Z');
  if n <> 2 then raise exception 'Sync the two fixture runs before running this check'; end if;
  -- A direct mutation must be denied even to the service role.
  begin update public.competitor_collection_runs set provenance='SYNTHETIC_TEST_DATA' where false; raise exception 'Direct update unexpectedly allowed';
  exception when insufficient_privilege then null; end;
  -- Construct a new run with a valid price first, followed by a duplicate price.
  -- Failure should roll back the inserted parent and first child. Outer transaction always rolls back.
  if exists(select 1 from public.competitor_collection_runs where run_id=rid) then raise exception 'Reserved test run already exists'; end if;
  select payload into strict v from public.competitor_collection_runs where run_id='fixture-2026-12-13T00-00-00-000Z';
  o := v->'prices'->0;
  o := jsonb_set(o,'{observedAt}',to_jsonb(stamp));
  o := jsonb_set(o,'{evidenceReference}',to_jsonb('fixture:product:'||(o->>'productId')||':'||stamp));
  v := jsonb_set(jsonb_set(jsonb_set(jsonb_set(v,'{runId}',to_jsonb(rid)),'{observedAt}',to_jsonb(stamp)),'{prices}',jsonb_build_array(o,o)),'{documents}','[]'::jsonb);
  txt := v::text;
  begin
    perform public.competitor_store_fixture_run(txt,encode(sha256(convert_to(txt,'UTF8')),'hex'));
    raise exception 'Duplicate price unexpectedly accepted';
  exception when unique_violation then null;
  end;
  if exists(select 1 from public.competitor_collection_runs where run_id=rid) or
     exists(select 1 from public.competitor_price_observations where run_id=rid) or
     exists(select 1 from public.competitor_document_observations where run_id=rid) then raise exception 'Atomic rollback failed'; end if;
end $$;
reset role;
select 'PASS: RLS, role grants, SQL denial, direct mutation denial, atomic rollback' as verification;
rollback;
