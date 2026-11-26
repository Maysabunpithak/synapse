-- Focused, read-only table view for the Supabase Table Editor.
-- Does not require migration 002. Original logs and IDs remain unchanged.
begin;

create or replace view public.synapse_ai_cost_report
with (security_invoker = true)
as
select
  logged_at at time zone 'Asia/Bangkok' as "เวลาไทย",
  case
    when jsonb_typeof(data -> 'device_names') = 'array' then
      coalesce((select string_agg(name, ', ' order by position)
        from jsonb_array_elements_text(data -> 'device_names')
          with ordinality as names(name, position)), 'ไม่มีคำสั่งอุปกรณ์')
    else 'ไม่ได้บันทึกอุปกรณ์'
  end as "อุปกรณ์ที่สั่ง",
  coalesce(data ->> 'model', 'ไม่ระบุโมเดล') as "โมเดล",
  round((data ->> 'cost_usd')::numeric *
    coalesce((data ->> 'thb_per_usd')::numeric, 35), 8) as "ค่าใช้จ่ายประมาณ_บาท"
from public.synapse_ai_cost_logs
order by logged_at desc nulls last, id;

revoke all on public.synapse_ai_cost_report from public, anon, authenticated;
grant select on public.synapse_ai_cost_report to service_role;
comment on view public.synapse_ai_cost_report is
  'AI cost per request: Bangkok time, requested devices, model, estimated THB. Uses saved exchange rate; legacy rows use 35 THB/USD. NULL cost means unpriced, not free. Multiple devices share one request cost; old device names are unknown.';

notify pgrst, 'reload schema';
commit;
