begin;

create table if not exists public.synapse_behavior_logs (
  id text primary key check (id ~ '^[a-f0-9]{64}$'),
  source text not null,
  logged_at timestamptz,
  data jsonb not null check (jsonb_typeof(data) = 'object'),
  received_at timestamptz not null default now()
);
create table if not exists public.synapse_ai_cost_logs (
  id text primary key check (id ~ '^[a-f0-9]{64}$'),
  source text not null,
  logged_at timestamptz,
  data jsonb not null check (jsonb_typeof(data) = 'object'),
  received_at timestamptz not null default now()
);
create table if not exists public.synapse_presence_logs (
  id text primary key check (id ~ '^[a-f0-9]{64}$'),
  source text not null,
  logged_at timestamptz,
  data jsonb not null check (jsonb_typeof(data) = 'object'),
  received_at timestamptz not null default now()
);

create index if not exists synapse_behavior_source_time on public.synapse_behavior_logs (source, logged_at desc);
create index if not exists synapse_cost_source_time on public.synapse_ai_cost_logs (source, logged_at desc);
create index if not exists synapse_presence_source_time on public.synapse_presence_logs (source, logged_at desc);

alter table public.synapse_behavior_logs enable row level security;
alter table public.synapse_ai_cost_logs enable row level security;
alter table public.synapse_presence_logs enable row level security;
revoke all on public.synapse_behavior_logs, public.synapse_ai_cost_logs, public.synapse_presence_logs from anon, authenticated;
grant select, insert on public.synapse_behavior_logs, public.synapse_ai_cost_logs, public.synapse_presence_logs to service_role;

comment on table public.synapse_behavior_logs is 'Synapse device activity, original fields retained in data; server-only access';
comment on table public.synapse_ai_cost_logs is 'Synapse AI usage and cost; null costs mean unknown, not zero';
comment on table public.synapse_presence_logs is 'Synapse home/away observations; server-only access';

commit;
