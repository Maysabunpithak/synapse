-- Show AI usage directly in Table Editor, including existing rows.
-- Generated columns follow data automatically; the uploader stays unchanged.
begin;

alter table public.synapse_ai_cost_logs
  add column if not exists cost_usd numeric
    generated always as ((data ->> 'cost_usd')::numeric) stored,
  add column if not exists model text
    generated always as (data ->> 'model') stored,
  add column if not exists provider text
    generated always as (coalesce(data ->> 'provider',
      case when data ->> 'model' like 'gemini%' then 'gemini'
           when data ->> 'model' like 'typhoon%' then 'typhoon' end)) stored,
  add column if not exists input_tokens bigint
    generated always as ((data ->> 'input_tokens')::bigint) stored,
  add column if not exists output_tokens bigint
    generated always as ((data ->> 'output_tokens')::bigint) stored,
  add column if not exists total_tokens bigint
    generated always as ((data ->> 'total_tokens')::bigint) stored,
  add column if not exists price_input numeric
    generated always as ((data ->> 'price_input')::numeric) stored,
  add column if not exists price_output numeric
    generated always as ((data ->> 'price_output')::numeric) stored,
  add column if not exists latency_sec numeric
    generated always as ((data ->> 'latency_sec')::numeric) stored;

comment on column public.synapse_ai_cost_logs.cost_usd is
  'Recorded estimated AI cost in USD. NULL means unknown pricing, not free.';
comment on column public.synapse_ai_cost_logs.price_input is 'USD per million input tokens; NULL if unknown.';
comment on column public.synapse_ai_cost_logs.price_output is 'USD per million output tokens; NULL if unknown.';

notify pgrst, 'reload schema';
commit;
