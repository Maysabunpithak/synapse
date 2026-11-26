-- Display device names directly on the original history table.
-- Historical mapping matches server/behavior_analyzer.cjs ENTITY_LABELS.
begin;

alter table public.synapse_behavior_logs
  add column if not exists device_name text generated always as (
    coalesce(nullif(data ->> 'device_name', ''),
      case data ->> 'entity_id'
        when 'light.a60_rgb_w_wifi' then 'ไฟห้องนั่งเล่น'
        when 'switch.smart_plug_socket_1' then 'ไฟห้องนอน'
        when 'switch.smart_plug_2_socket_1' then 'พัดลมห้องนอน'
        else coalesce(data ->> 'entity_id', 'ไม่ระบุอุปกรณ์')
      end)
  ) stored,
  add column if not exists command_action text generated always as (
    case data ->> 'ai_action'
      when 'on' then 'เปิด'
      when 'off' then 'ปิด'
      when 'adjust_brightness' then 'ปรับความสว่าง'
      else coalesce(data ->> 'ai_action', 'ไม่ระบุคำสั่ง')
    end
  ) stored,
  add column if not exists command_result text generated always as (
    case data ->> 'success'
      when 'true' then 'สำเร็จ'
      when 'false' then 'ไม่สำเร็จ'
      else 'ไม่ทราบผล'
    end
  ) stored;

create or replace view public.synapse_behavior_report
with (security_invoker = true)
as
select
  logged_at at time zone 'Asia/Bangkok' as "เวลาไทย",
  device_name as "อุปกรณ์",
  command_action as "คำสั่ง",
  command_result as "ผลการสั่งงาน"
from public.synapse_behavior_logs
order by logged_at desc nulls last, id;

revoke all on public.synapse_behavior_report from public, anon, authenticated;
grant select on public.synapse_behavior_report to service_role;
comment on view public.synapse_behavior_report is
  'Readable device history. Device labels use saved names or the legacy Synapse mapping. Result reflects the recorded success flag, not independent hardware verification.';

notify pgrst, 'reload schema';
commit;
