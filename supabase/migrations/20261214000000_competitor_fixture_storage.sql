-- Day 2B: isolated synthetic fixture storage. No customer tables are modified.
-- Apply once through the Supabase SQL editor as the database owner.
begin;

create table public.competitor_collection_runs (
  run_id text primary key,
  observed_at timestamptz not null,
  provenance text not null check (provenance = 'SYNTHETIC_TEST_DATA'),
  content_hash text not null check (content_hash ~ '^[a-f0-9]{64}$'),
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  stored_at timestamptz not null default now()
);
create table public.competitor_price_observations (
  run_id text not null references public.competitor_collection_runs(run_id),
  product_id text not null check (product_id ~ '^[a-z0-9][a-z0-9-]{0,63}$'),
  selling_price_paise bigint not null check (selling_price_paise between 0 and 1000000000),
  mrp_paise bigint check (mrp_paise between selling_price_paise and 1000000000),
  pack_weight_grams integer check (pack_weight_grams between 1 and 1000000),
  price_per_100g_paise bigint,
  observation jsonb not null,
  primary key (run_id, product_id),
  check (price_per_100g_paise is not distinct from
    case when pack_weight_grams is null then null else round(selling_price_paise::numeric * 100 / pack_weight_grams)::bigint end)
);
create table public.competitor_document_observations (
  run_id text not null references public.competitor_collection_runs(run_id),
  document_id text not null check (document_id ~ '^[a-z0-9][a-z0-9-]{0,63}$'),
  sha256 text not null check (sha256 ~ '^[a-f0-9]{64}$'),
  observation jsonb not null,
  primary key (run_id, document_id)
);

alter table public.competitor_collection_runs enable row level security;
alter table public.competitor_price_observations enable row level security;
alter table public.competitor_document_observations enable row level security;
revoke all on public.competitor_collection_runs, public.competitor_price_observations, public.competitor_document_observations from public, anon, authenticated, service_role;
grant select on public.competitor_collection_runs, public.competitor_price_observations, public.competitor_document_observations to service_role;

-- Deliberately limited to synthetic fixture payloads; no live adapter or external URL input.
-- The hash is over the exact UTF-8 JSON payload (excluding contentHash), matching Day 2A.
-- An identical replay is harmless; a different payload for the same run is rejected.
create function public.competitor_store_fixture_run(p_payload text, p_hash text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v jsonb;
  o jsonb;
  v_run text;
  v_time text;
  v_stamp timestamptz;
  v_id text;
  v_inserted integer;
  v_old public.competitor_collection_runs%rowtype;
  v_price numeric;
  v_mrp numeric;
  v_weight numeric;
  v_unit numeric;
begin
  if p_payload is null or octet_length(p_payload) > 262144 or p_hash is null or
      p_hash !~ '^[a-f0-9]{64}$' or
      encode(sha256(convert_to(p_payload, 'UTF8')), 'hex') is distinct from p_hash then
    raise exception 'Invalid competitor payload or hash' using errcode = '22023';
  end if;
  v := p_payload::jsonb;
  if jsonb_typeof(v) is distinct from 'object' or
     not (v ?& array['schemaVersion','runId','provenance','observedAt','status','prices','documents']) or
     (v - array['schemaVersion','runId','provenance','observedAt','status','prices','documents']) <> '{}'::jsonb or
     v->'schemaVersion' is distinct from '1'::jsonb or
     v->>'provenance' is distinct from 'SYNTHETIC_TEST_DATA' or v->>'status' is distinct from 'completed' or
     jsonb_typeof(v->'prices') is distinct from 'array' or jsonb_typeof(v->'documents') is distinct from 'array' then
    raise exception 'Invalid fixture envelope' using errcode = '22023';
  end if;
  if jsonb_array_length(v->'prices') > 25 or jsonb_array_length(v->'documents') > 25 or
     jsonb_array_length(v->'prices') + jsonb_array_length(v->'documents') = 0 then
    raise exception 'Invalid fixture size' using errcode = '22023';
  end if;
  v_time := v->>'observedAt';
  v_run := v->>'runId';
  if v_time is null or v_time !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\.[0-9]{3}Z$' or
     v_run is distinct from ('fixture-' || replace(replace(v_time, ':', '-'), '.', '-')) then
    raise exception 'Invalid fixture identity' using errcode = '22023';
  end if;
  v_stamp := v_time::timestamptz;
  if to_char(v_stamp at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') <> v_time then
    raise exception 'Invalid fixture timestamp' using errcode = '22023';
  end if;
  insert into public.competitor_collection_runs(run_id, observed_at, provenance, content_hash, payload)
    values (v_run, v_stamp, 'SYNTHETIC_TEST_DATA', p_hash, v)
    on conflict (run_id) do nothing;
  get diagnostics v_inserted = row_count;
  if v_inserted = 0 then
    select * into strict v_old from public.competitor_collection_runs where run_id = v_run;
    if v_old.content_hash is distinct from p_hash or v_old.payload is distinct from v then
      raise exception 'Competitor run identity conflict' using errcode = '23505';
    end if;
    return 'already_exists';
  end if;

  for o in select value from jsonb_array_elements(v->'prices') loop
    v_id := o->>'productId';
    if jsonb_typeof(o) is distinct from 'object' or not (o ?& array['sourceId','provenance','collectionMethod','sourceUrl','evidenceReference','observedAt','market','productId','currency','sellingPricePaise','mrpPaise','packWeightGrams','availability','promotion','pricePer100gPaise']) or
       (o - array['sourceId','provenance','collectionMethod','sourceUrl','evidenceReference','observedAt','market','productId','currency','sellingPricePaise','mrpPaise','packWeightGrams','availability','promotion','pricePer100gPaise']) <> '{}'::jsonb or
       v_id is null or v_id !~ '^[a-z0-9][a-z0-9-]{0,63}$' or
       o->>'sourceId' is distinct from 'synthetic-fixture' or o->>'provenance' is distinct from 'SYNTHETIC_TEST_DATA' or
       o->>'collectionMethod' is distinct from 'synthetic_fixture' or o->>'market' is distinct from 'synthetic-india-direct' or
       o->>'observedAt' is distinct from v_time or o->>'sourceUrl' is distinct from ('https://example.test/product/' || v_id) or
       o->>'evidenceReference' is distinct from ('fixture:product:' || v_id || ':' || v_time) or
       o->>'currency' is distinct from 'INR' or (o->>'availability' in ('in_stock','out_of_stock','unknown')) is not true or
       jsonb_typeof(o->'sellingPricePaise') is distinct from 'number' or
       (jsonb_typeof(o->'mrpPaise') in ('number','null')) is not true or
       (jsonb_typeof(o->'packWeightGrams') in ('number','null')) is not true or
       (jsonb_typeof(o->'pricePer100gPaise') in ('number','null')) is not true or
       (jsonb_typeof(o->'promotion') in ('string','null')) is not true or length(o->>'promotion') > 200 then
      raise exception 'Invalid fixture price observation' using errcode = '22023';
    end if;
    v_price := (o->>'sellingPricePaise')::numeric;
    v_mrp := (o->>'mrpPaise')::numeric;
    v_weight := (o->>'packWeightGrams')::numeric;
    v_unit := (o->>'pricePer100gPaise')::numeric;
    if v_price <> trunc(v_price) or v_mrp <> trunc(v_mrp) or v_weight <> trunc(v_weight) or v_unit <> trunc(v_unit) then
      raise exception 'Noninteger fixture value' using errcode = '22023';
    end if;
    insert into public.competitor_price_observations(run_id, product_id, selling_price_paise, mrp_paise, pack_weight_grams, price_per_100g_paise, observation)
      values (v_run, v_id, v_price::bigint, v_mrp::bigint, v_weight::integer, v_unit::bigint, o);
  end loop;

  for o in select value from jsonb_array_elements(v->'documents') loop
    v_id := o->>'documentId';
    if jsonb_typeof(o) is distinct from 'object' or not (o ?& array['sourceId','provenance','collectionMethod','sourceUrl','evidenceReference','observedAt','market','documentId','sha256','contentType']) or
       (o - array['sourceId','provenance','collectionMethod','sourceUrl','evidenceReference','observedAt','market','documentId','sha256','contentType']) <> '{}'::jsonb or
       v_id is null or v_id !~ '^[a-z0-9][a-z0-9-]{0,63}$' or
       o->>'sourceId' is distinct from 'synthetic-fixture' or o->>'provenance' is distinct from 'SYNTHETIC_TEST_DATA' or
       o->>'collectionMethod' is distinct from 'synthetic_fixture' or o->>'market' is distinct from 'synthetic-india-direct' or
       o->>'observedAt' is distinct from v_time or o->>'sourceUrl' is distinct from ('https://example.test/document/' || v_id) or
       o->>'evidenceReference' is distinct from ('fixture:document:' || v_id || ':' || v_time) or
       o->>'contentType' is distinct from 'text/plain; charset=utf-8' then
      raise exception 'Invalid fixture document observation' using errcode = '22023';
    end if;
    insert into public.competitor_document_observations(run_id, document_id, sha256, observation)
      values (v_run, v_id, o->>'sha256', o);
  end loop;
  return 'created';
end;
$$;
revoke all on function public.competitor_store_fixture_run(text,text) from public, anon, authenticated, service_role;
grant execute on function public.competitor_store_fixture_run(text,text) to service_role;
commit;
