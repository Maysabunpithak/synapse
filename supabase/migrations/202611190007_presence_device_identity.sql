begin;

alter table public.synapse_presence_logs
  add column if not exists client_device_id text
    generated always as (data ->> 'client_device_id') stored,
  add column if not exists client_device_name text
    generated always as (data ->> 'client_device_name') stored;

-- Keep the existing first two columns, so CREATE OR REPLACE works for both
-- versions of the presence report previously supplied. Append device columns.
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
  end as "สถานะ",
  coalesce(client_device_id, 'ไม่ได้บันทึกรหัสเครื่อง') as "รหัสเครื่อง",
  coalesce(client_device_name, 'ไม่ระบุชื่อเครื่อง') as "ชื่อเครื่อง"
from public.synapse_presence_logs
order by logged_at desc nulls last, id;

revoke all on public.synapse_presence_report from public, anon, authenticated;
grant select on public.synapse_presence_report to service_role;
comment on column public.synapse_presence_logs.client_device_id is
  'Client-reported random app installation UUID; not the log row ID, hardware ID, or authenticated account identity.';

notify pgrst, 'reload schema';
commit;
