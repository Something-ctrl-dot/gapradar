-- Run before importing the existing delivery history. All test writes roll back.
begin;
do $$
begin
  if exists (select 1 from public.competitor_delivery_ledger) then
    raise exception 'Run this test only before reconciliation, with scheduling disabled';
  end if;
  if not (select relrowsecurity from pg_class where oid='public.competitor_delivery_ledger'::regclass) then
    raise exception 'RLS missing';
  end if;
  if has_table_privilege('anon','public.competitor_delivery_ledger','SELECT') or
     has_table_privilege('authenticated','public.competitor_delivery_ledger','SELECT') or
     has_table_privilege('service_role','public.competitor_delivery_ledger','INSERT') or
     has_table_privilege('service_role','public.competitor_delivery_ledger','UPDATE') or
     has_table_privilege('service_role','public.competitor_delivery_ledger','DELETE') or
     not has_table_privilege('service_role','public.competitor_delivery_ledger','SELECT') then
    raise exception 'Incorrect ledger grants';
  end if;
  if has_function_privilege('anon','public.competitor_claim_delivery(text,text[],text,uuid)','EXECUTE') or
     has_function_privilege('authenticated','public.competitor_claim_delivery(text,text[],text,uuid)','EXECUTE') or
     has_function_privilege('anon','public.competitor_finish_delivery(text,text[],text,uuid,text,integer)','EXECUTE') or
     has_function_privilege('authenticated','public.competitor_finish_delivery(text,text[],text,uuid,text,integer)','EXECUTE') then
    raise exception 'Unsafe RPC grants';
  end if;
end $$;
set local role service_role;
do $$
declare
  ids text[] := array['fixture-2026-12-13T00-00-00-000Z','fixture-2026-12-14T00-00-00-000Z'];
  r text := repeat('a',64);
  other text := repeat('b',64);
  token uuid := '11111111-1111-4111-8111-111111111111';
  wrong uuid := '22222222-2222-4222-8222-222222222222';
begin
  if public.competitor_claim_delivery('slack',ids,r,token) is distinct from 'claimed' then raise exception 'Claim failed'; end if;
  if public.competitor_claim_delivery('slack',ids,other,wrong) is distinct from 'replay_blocked' then raise exception 'Pending replay not blocked'; end if;
  begin
    perform public.competitor_claim_delivery('slack',array[ids[2],ids[1]],r,token);
    raise exception 'Reversed order accepted';
  exception when sqlstate '22023' then null; end;
  begin
    perform public.competitor_finish_delivery('slack',ids,r,wrong,'delivered',200);
    raise exception 'Wrong claim accepted';
  exception when sqlstate '22023' then null; end;
  begin
    perform public.competitor_finish_delivery('slack',ids,r,token,'delivered',null);
    raise exception 'Missing HTTP status accepted';
  exception when sqlstate '22023' then null; end;
  if public.competitor_finish_delivery('slack',ids,r,token,'delivered',200) is distinct from 'recorded' then raise exception 'Finish failed'; end if;
  if public.competitor_claim_delivery('slack',ids,other,wrong) is distinct from 'replay_blocked' then raise exception 'Delivered replay not blocked'; end if;
  begin
    perform public.competitor_finish_delivery('slack',ids,r,token,'failed',404);
    raise exception 'Terminal outcome overwritten';
  exception when sqlstate '22023' then null; end;
  if public.competitor_claim_delivery('notion',ids,r,wrong) is distinct from 'claimed' then raise exception 'Channel isolation failed'; end if;
  if public.competitor_finish_delivery('notion',ids,r,wrong,'uncertain',null) is distinct from 'recorded' then raise exception 'Uncertain outcome failed'; end if;
  if public.competitor_claim_delivery('notion',ids,other,token) is distinct from 'replay_blocked' then raise exception 'Uncertain replay not blocked'; end if;
  begin
    update public.competitor_delivery_ledger set state='pending';
    raise exception 'Direct mutation allowed';
  exception when insufficient_privilege then null; end;
  if (select count(*) from public.competitor_delivery_ledger) <> 2 or
     not exists (select 1 from public.competitor_delivery_ledger where channel='slack' and state='delivered' and http_status=200) or
     not exists (select 1 from public.competitor_delivery_ledger where channel='notion' and state='uncertain' and http_status is null) then
    raise exception 'Unexpected final test rows';
  end if;
end $$;
reset role;
-- Test the failed state separately within the same rollback-only transaction.
delete from public.competitor_delivery_ledger where channel='notion';
set local role service_role;
do $$
declare
  ids text[] := array['fixture-2026-12-13T00-00-00-000Z','fixture-2026-12-14T00-00-00-000Z'];
  r text := repeat('c',64);
  token uuid := '33333333-3333-4333-8333-333333333333';
begin
  if public.competitor_claim_delivery('notion',ids,r,token) is distinct from 'claimed' then raise exception 'Failure test claim failed'; end if;
  if public.competitor_finish_delivery('notion',ids,r,token,'failed',404) is distinct from 'recorded' then raise exception 'Failure test outcome failed'; end if;
  if public.competitor_claim_delivery('notion',ids,r,token) is distinct from 'replay_blocked' then raise exception 'Failed replay not blocked'; end if;
end $$;
reset role;
select 'PASS: grants, claims, terminal states, replay protection and channel isolation' as result;
rollback;
