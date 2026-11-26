-- A compact presence history for Table Editor; keep raw records unchanged.
begin;

create or replace view public.synapse_presence_report
with (security_invoker = true)
as
select
  logged_at at time zone 'Asia/Bangkok' as "เวลาไทย",
  case
    when data ->> 'event' = 'confirmation' then
      case data ->> 'atHome'
        when 'true' then 'ยืนยันว่ายังอยู่บ้าน'
        when 'false' then 'ยืนยันว่ายังอยู่นอกบ้าน'
        else 'ยังไม่ทราบสถานะ'
      end
    when data ->> 'atHome' = 'true' then 'ตรวจพบว่าอยู่บ้าน'
    when data ->> 'atHome' = 'false' then 'ตรวจพบว่าอยู่นอกบ้าน'
    else 'ไม่ทราบสถานะ'
  end as "สถานะ"
from public.synapse_presence_logs
order by logged_at desc nulls last, id;

revoke all on public.synapse_presence_report from public, anon, authenticated;
grant select on public.synapse_presence_report to service_role;
comment on view public.synapse_presence_report is
  'Presence observations in Bangkok time. Confirmations are not new arrivals. Timestamps indicate when the app reported a state, not the exact physical arrival/departure time.';

notify pgrst, 'reload schema';
commit;
