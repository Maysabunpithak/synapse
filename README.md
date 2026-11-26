This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

### เก็บประวัติและค่าใช้จ่าย AI บน Supabase

ระบบรองรับการซิงก์ข้อมูลจาก JSON ไปฐานข้อมูล Supabase โดยเก็บไฟล์ต้นฉบับไว้เป็นสำรอง:

| ไฟล์ต้นทาง | ตาราง Supabase |
| --- | --- |
| `server/behavior_history.json` | `synapse_behavior_logs` |
| `server/ai_cost_log.json` | `synapse_ai_cost_logs` |
| `server/presence_history.json` | `synapse_presence_logs` |

CSV เป็นข้อมูลชุดเดียวกับ JSON จึงไม่นำเข้าซ้ำ ค่าใช้จ่ายที่ไม่ทราบราคายังคงเป็น `null`
และข้อมูลต้นฉบับทุกฟิลด์อยู่ในคอลัมน์ `data` รวมถึง provider, token, source และผลลัพธ์คำสั่ง
เวลาเก่าที่ไม่มี timezone จะตีความเป็นเวลาไทยก่อนเก็บใน `logged_at` ส่วนค่าเดิมอยู่ใน `data.timestamp`

1. สร้างบัญชีและโปรเจกต์ที่ [Supabase Dashboard](https://supabase.com/dashboard)
   เลือก region ที่เหมาะกับเซิร์ฟเวอร์ของคุณและเก็บรหัสผ่านฐานข้อมูลไว้ส่วนตัว
2. เปิด SQL Editor แล้วรันไฟล์ [SQL สำหรับตารางล็อก](supabase/migrations/202611190001_synapse_logs.sql)
   ตารางเปิด RLS และไม่อนุญาตให้แอป/browser อ่านโดยตรง
   จากนั้นรัน [SQL แสดง cost เป็นคอลัมน์](supabase/migrations/202611190002_visible_ai_cost_columns.sql)
   เพื่อแสดง `cost_usd`, model, provider, tokens, ราคาต่อ token และ latency ใน Table Editor
   โดยตรง คอลัมน์เหล่านี้ดึงจาก `data` อัตโนมัติทั้งรายการเก่าและใหม่ ไม่ต้องนำเข้าซ้ำ
   หลังรันให้รีเฟรชตารางและเลื่อนไปทางขวาเพื่อดูคอลัมน์ที่เพิ่ม ค่า cost ที่ไม่ทราบยังเป็น `NULL`
3. คัดลอก Project URL และ Secret key จากการตั้งค่าโปรเจกต์ใส่ `.env` ที่โฟลเดอร์หลัก:

   ```dotenv
   SUPABASE_URL=https://your-project.supabase.co
   SUPABASE_SECRET_KEY=sb_secret_your_server_key
   SYNAPSE_LOG_SOURCE=synapse-home
   ```

   ห้ามใส่ Secret key ใน `mobile/.env`, `EXPO_PUBLIC_*`, `NEXT_PUBLIC_*` หรือ Git
   รองรับ key แบบเดิมผ่าน `SUPABASE_SERVICE_ROLE_KEY` ด้วย
   ดู [คำอธิบาย API keys ของ Supabase](https://supabase.com/docs/guides/getting-started/api-keys)
4. ตรวจจำนวนข้อมูลโดยยังไม่ส่งออก แล้วนำเข้าข้อมูลจริง:

   ```powershell
   npm run logs:migrate
   npm run logs:migrate -- --apply
   ```

5. รีสตาร์ต `node server/server.cjs` และ `node server/ai.cjs` หลังตั้งค่า
   ข้อมูลเก่าและใหม่จะถูกซิงก์อัตโนมัติ และลองใหม่ทุก 30 วินาทีเมื่อเชื่อมต่อไม่ได้
   ID คงที่ทำให้เรียกนำเข้าซ้ำได้โดยไม่เพิ่มแถวเดิมซ้ำ ส่วนเหตุการณ์ที่เหมือนกันจริงหลายครั้งยังคงเก็บครบ
6. ตรวจจำนวนแถวใน SQL Editor (เปลี่ยน source ให้ตรงกับ `.env`):

   ```sql
   select 'behavior' as kind, count(*) from public.synapse_behavior_logs where source = 'synapse-home'
   union all
   select 'ai_cost', count(*) from public.synapse_ai_cost_logs where source = 'synapse-home'
   union all
   select 'presence', count(*) from public.synapse_presence_logs where source = 'synapse-home';
   ```

เว็บและแอปยังอ่านผ่าน API และไฟล์ภายในเครื่องตามเดิม จึงใช้งานประวัติและ Auto ได้ขณะ Supabase
ขัดข้อง การซิงก์นี้เป็นการเพิ่มสำเนาบนคลาวด์ทางเดียว ไม่ใช่การแก้ไขข้อมูลสองทาง
อย่าลบไฟล์ JSON ต้นฉบับ: ไฟล์เหล่านี้เป็นข้อมูลสำรองและคิวสำหรับรายการที่ยังส่งไม่สำเร็จ
checkpoint อยู่ใน `server/data/supabase-sync/` ซึ่ง Git ไม่ติดตาม หากกู้คืนตาราง Supabase
เป็นตารางว่าง ให้รันคำสั่งนำเข้า `--apply` อีกครั้ง (คำสั่งนี้ไม่อาศัย checkpoint)
ใช้ `SYNAPSE_LOG_SOURCE` คงที่สำหรับบ้านเดิม และคนละชื่อสำหรับคนละบ้าน
รูปแบบล็อกเป็น append-only: การแก้เนื้อหาเหตุการณ์เก่าจะถูกนับเป็นรายการใหม่บนคลาวด์
หากยังไม่ได้ตั้งค่า Supabase ระบบจะทำงานแบบไฟล์เดิมโดยไม่ส่งข้อมูลออก

ทดสอบด้วย `node --test server/supabase_logs.test.cjs` โดยไม่เชื่อมต่อคลาวด์จริง

### หน้าดูค่าใช้จ่าย AI แบบย่อ (บาท)

**รหัสเครื่องที่รายงานสถานะบ้าน:** รัน
[SQL เพิ่มรหัสเครื่อง](supabase/migrations/202611190007_presence_device_identity.sql)
แล้วเปิด `synapse_presence_report` จะเห็น **เวลาไทย / สถานะ / รหัสเครื่อง / ชื่อเครื่อง**
รหัสเครื่องเป็น UUID ที่แอปสร้างและบันทึกไว้ต่อการติดตั้ง ไม่ใช่ `id` ของรายการล็อกหรือบัญชีผู้ใช้
ชื่อเครื่องใช้ยี่ห้อและรุ่น Android ต้องอัปเดต/รีโหลดแอปและรีสตาร์ต API เพื่อให้รายการใหม่มีข้อมูลนี้
รายการเก่าจะแสดง “ไม่ได้บันทึกรหัสเครื่อง” โดยไม่เดา ID ย้อนหลัง
ระบบ Auto ยังอิงรายงานล่าสุดตามเดิม ไม่ได้เปลี่ยนเป็นระบบตรวจหลายคนอยู่บ้าน

**ประวัติอยู่บ้านแบบย่อ:** รัน
[SQL หน้าดูสถานะบ้าน](supabase/migrations/202611190006_presence_report.sql)
แล้วเปิด Table Editor → `synapse_presence_report` จะแสดงเพียง **เวลาไทย / สถานะ**
โดยซ่อน ID, source, JSON และเวลานำเข้าจากหน้าดูนี้ ข้อมูลเดิมยังอยู่ครบในตารางต้นฉบับ
เวลาเป็นเวลาที่แอปรายงานสถานะ Wi-Fi ไม่ใช่เวลาที่เดินเข้าหรือออกบ้านอย่างแม่นยำ
รายการยืนยันสถานะซ้ำระบุว่า “ยืนยันว่ายังอยู่บ้าน/อยู่นอกบ้าน” ไม่ถือเป็นการเข้าบ้านครั้งใหม่

**History ประวัติการสั่งงานทั้งหมด:** รัน
[SQL เพิ่ม History](supabase/migrations/202611190005_command_history.sql)
แล้วเปิด Table Editor → `synapse_command_history` เพื่อดูเวลาไทย อุปกรณ์ คำสั่ง วิธีสั่งงาน
ผลลัพธ์ และข้อความที่บันทึก โดยใช้ประวัติทุกแถวใน `synapse_behavior_logs` ไม่จำกัด 20 รายการ
และไม่กรองตามช่วงเวลาของโปรไฟล์พฤติกรรม Supabase อาจแบ่งหน้าในการแสดงผล แต่ View ไม่ตัดประวัติ
รวมรายการที่ไม่สำเร็จและ feedback ที่เคยบันทึกไว้ โดยระบุ feedback แยกจากคำสั่งทั่วไป
ไม่ได้สำเนาข้อมูลซ้ำหรือดึงเหตุการณ์จากนอก Synapse การสั่งงานที่ไม่เคยถูกบันทึกจะไม่ปรากฏย้อนหลัง
หลังรีสตาร์ต API ตัวบันทึกประวัติรองรับอุปกรณ์ใหม่ในกลุ่ม switch/light/fan/cover/climate ด้วย
โดยชุดอุปกรณ์ที่ใช้เรียนรู้ Auto ยังคงเดิม

สำหรับประวัติอุปกรณ์ ให้รัน [SQL แสดงชื่ออุปกรณ์](supabase/migrations/202611190004_readable_behavior_logs.sql)
แล้วเปิด Table Editor → `synapse_behavior_report` เพื่อดู **เวลาไทย / อุปกรณ์ / คำสั่ง / ผลการสั่งงาน**
หรือเปิดตารางเดิม `synapse_behavior_logs` จะมี `device_name`, `command_action`, `command_result` เพิ่มขึ้น
รายการเก่าจะแสดงไฟห้องนั่งเล่น ไฟห้องนอน หรือพัดลมห้องนอนตาม ID ที่กำหนดไว้ในโปรเจกต์
โดยไม่แก้ไข JSON เดิมและไม่ต้องนำเข้าซ้ำ รายการใหม่เก็บชื่อไว้ในล็อกหลังรีสตาร์ต API
Schema Visualizer แสดงเฉพาะโครงสร้างคอลัมน์; ชื่ออุปกรณ์แต่ละรายการจะแสดงเมื่อเปิดดูข้อมูลตาราง

รัน [SQL หน้าดูค่าใช้จ่าย](supabase/migrations/202611190003_ai_cost_report.sql) ใน SQL Editor
ครั้งเดียว แล้วรีเฟรช Table Editor และเปิด **`synapse_ai_cost_report`**
จะเห็นเพียง 4 คอลัมน์: **เวลาไทย / อุปกรณ์ที่สั่ง / โมเดล / ค่าใช้จ่ายประมาณ_บาท**
เวลาไทยคือเวลาที่บันทึกการใช้ AI ไม่ใช่เวลานำข้อมูลขึ้นคลาวด์หรือเวลาที่เปิดดูตาราง
ใช้ตัวกรองคอลัมน์เวลาไทยเพื่อดูเฉพาะช่วงวันที่ที่ต้องการ ไม่ต้องรัน SELECT ทุกครั้ง
View นี้อ่านจากล็อกเดิมอัตโนมัติ ไม่ต้องนำเข้าซ้ำ และใช้สิทธิ์เข้าถึงของตารางเดิม
(ตาม [แนวทาง Supabase views](https://supabase.com/docs/guides/database/views))
ไม่ลบคอลัมน์เทคนิคออกจากตารางต้นฉบับ และไม่ต้องรัน migration 002 ก่อนใช้ View นี้

ตั้ง `AI_THB_PER_USD` ใน `.env` แล้วรีสตาร์ต AI service เพื่อเปลี่ยนอัตราสำหรับรายการใหม่
ค่าเริ่มต้น **35 บาท/USD เป็นอัตราประมาณ ไม่ใช่อัตราแลกเปลี่ยนสด** แต่ละรายการใหม่บันทึก
อัตราที่ใช้ไว้ จึงไม่เปลี่ยนค่าเงินบาทย้อนหลังเมื่อเปลี่ยนการตั้งค่า รายการเก่าที่ไม่เคยบันทึก
อัตราใช้ 35 ตามสูตรเดิมของโปรเจกต์ ค่าใช้จ่ายแสดงทศนิยม 8 ตำแหน่งเพื่อไม่ให้ค่าที่เล็กมาก
ปัดเป็น 0.00 ถ้าไม่มีราคาต่อ token ค่าเงินบาทยังเป็น `NULL` ไม่ใช่ศูนย์

หลังรีสตาร์ต `node server/ai.cjs` รายการใหม่จะเก็บชื่อและ ID อุปกรณ์จากคำสั่งที่ได้จริง
รวมกรณีใช้กฎสำรอง ค่าใช้จ่ายเป็น **ต่อหนึ่งการเรียก AI** หากสั่งหลายอุปกรณ์จะแสดงทุกชื่อ
ในแถวเดียวโดยไม่คูณค่าใช้จ่าย และชื่ออุปกรณ์ไม่ได้ยืนยันว่าฮาร์ดแวร์ทำงานสำเร็จ
รายการเก่าแสดง “ไม่ได้บันทึกอุปกรณ์” เพราะไม่มีข้อมูลเชื่อมโยง ห้ามเดาจากเวลาที่ใกล้กัน
คำสั่งลัดที่ไม่เรียก AI จะไม่มีแถวค่าใช้จ่าย AI ใหม่ตามพฤติกรรมเดิม

### Typhoon AI integration

The Express services support Gemini (default) or Typhoon for Thai command
interpretation and behavior prediction. Select the provider in the root `.env`:

To use Gemini first and automatically use Typhoon on HTTP 429 (quota/rate limit)
or 503 (temporary overload), configure both keys:

```dotenv
AI_PROVIDER=gemini
AI_FALLBACK_PROVIDER=typhoon
GEMINI_API_KEY=your-gemini-key
TYPHOON_API_KEY=your-typhoon-key
```

The backup receives the same prompt immediately, without waiting through Gemini
retries. Each new request tries Gemini first. Cost entries identify the actual
provider and `fallback_from`. Authentication and malformed-request errors do not
silently switch providers. If both services fail, the existing rule fallback is
used. To use Typhoon as the primary provider instead:

```dotenv
AI_PROVIDER=typhoon
TYPHOON_API_KEY=your-key-from-the-typhoon-playground
TYPHOON_MODEL=typhoon-v2.5-30b-a3b-instruct
```

Use the [Typhoon API documentation](https://docs.opentyphoon.ai/en/api-reference/)
to obtain a key. Keep keys in the server's root `.env`, never in mobile/public
environment variables. Restart both `node server/ai.cjs` (port 5000) and
`node server/server.cjs` (port 4000) after changing the provider. Set
`AI_PROVIDER=gemini` to switch back. Groq voice transcription is unchanged.

`server/ai_provider.cjs` handles the two API formats. Both services retain their
existing rule fallback when an AI request fails. Typhoon costs are recorded as
unknown unless `TYPHOON_PRICE_INPUT_PER_M` and `TYPHOON_PRICE_OUTPUT_PER_M` are
set; `/ai-cost` reports `unpriced_calls` and totals only known costs across the
historical log. It does not apply Gemini prices to Typhoon calls.

Run the mocked provider tests without API credentials or device actions:

```bash
node --test server/ai_provider.test.cjs
```

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## กติกา Auto กับปฏิทินวันหยุด

Auto เปิดอุปกรณ์เฉพาะวันจันทร์–ศุกร์ที่ Calendar ยืนยันว่าไม่ใช่วันหยุด โดยยังต้องผ่านเงื่อนไขประวัติการใช้งาน การอยู่บ้าน และช่วงพักหลังสั่งปิดตามเดิม วันหยุดและเสาร์–อาทิตย์พัก Auto แต่ยังสั่งเองและเก็บประวัติได้ตามปกติ การพักไม่ได้สั่งปิดอุปกรณ์ที่เปิดอยู่

ถ้าไม่ได้ตั้ง `CALENDARIFIC_API_KEY` หรือข้อมูลปฏิทินยังไม่พร้อม/หมดอายุ ระบบพัก Auto จนยืนยันปฏิทินได้ รายการเวลาที่จะเปิดอัตโนมัติจะไม่แสดงในวันที่พัก ประวัติวันหยุดไม่ปนกับการคำนวณเวลาเปิดในวันปกติ

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
"# synapse" 
