-- History uses every stored activity row, without the mobile API's 20-row limit
-- or the behavior profile's date/device filters. No duplicate storage is needed.
begin;

create or replace view public.synapse_command_history
with (security_invoker = true)
as
select
  logged_at at time zone 'Asia/Bangkok' as "เวลาไทย",
  coalesce(nullif(data ->> 'device_name', ''),
    case data ->> 'entity_id'
      when 'light.a60_rgb_w_wifi' then 'ไฟห้องนั่งเล่น'
      when 'switch.smart_plug_socket_1' then 'ไฟห้องนอน'
      when 'switch.smart_plug_2_socket_1' then 'พัดลมห้องนอน'
      else coalesce(data ->> 'entity_id', 'ไม่ระบุอุปกรณ์')
    end) as "อุปกรณ์",
  case data ->> 'ai_action'
    when 'on' then 'เปิด'
    when 'off' then 'ปิด'
    when 'adjust_brightness' then 'ปรับความสว่าง'
    else coalesce(data ->> 'ai_action', 'ไม่ระบุคำสั่ง')
  end as "คำสั่ง",
  case
    when data ->> 'voice_input' = 'feedback-negative' then 'ข้อมูลตอบกลับหลังปิดด้วยตนเอง'
    when data ->> 'source' = 'sample' then 'ข้อมูลตัวอย่าง'
    when data ->> 'source' = 'voice' then 'สั่งด้วยเสียง'
    when data ->> 'source' = 'scene' then 'โหมด / ชุดกิจวัตร'
    when data ->> 'source' = 'automatic' then 'อัตโนมัติ'
    when data ->> 'source' in ('ui', 'mobile', 'manual') then 'กดในแอป'
    when data ->> 'voice_input' in ('ui-toggle', 'mobile-light-control') then 'กดเอง / ปรับในแอป'
    when data ->> 'voice_input' in ('phone-home-trigger', 'auto-schedule') then 'อัตโนมัติ'
    when data ->> 'voice_input' = 'switch' then 'สวิตช์ / ปุ่มแอปเดิม'
    when nullif(data ->> 'voice_input', '') is not null then 'คำสั่งเดิม (ไม่ระบุช่องทาง)'
    else 'ไม่ระบุวิธีสั่งงาน'
  end as "วิธีสั่งงาน",
  case data ->> 'success'
    when 'true' then 'สำเร็จ'
    when 'false' then 'ไม่สำเร็จ'
    else 'ไม่ทราบผล'
  end as "ผลการสั่งงาน",
  data ->> 'voice_input' as "ข้อความที่บันทึก"
from public.synapse_behavior_logs
order by logged_at desc nulls last, id;

revoke all on public.synapse_command_history from public, anon, authenticated;
grant select on public.synapse_command_history to service_role;
comment on view public.synapse_command_history is
  'All saved Synapse command/activity history, including failures and feedback. No profile filter or row limit. Legacy unknown sources remain unknown. Not an audit of actions outside Synapse.';

notify pgrst, 'reload schema';
commit;
