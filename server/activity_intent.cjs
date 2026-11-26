const { LIGHT_MODES } = require('./server_helpers.cjs');
const groups = {
  away: ['ออกไปซื้อของ', 'ออกไปทำงาน', 'ไปทำงานแล้ว', 'ไม่อยู่บ้านแล้ว', 'ออกจากบ้าน', 'ไปข้างนอก'],
  home: ['มาถึงบ้านแล้ว', 'ถึงบ้านแล้ว', 'กลับบ้านแล้ว'],
  bedroom: ['ไปนอนที่ห้องแล้ว', 'ถึงห้องนอนแล้ว', 'ถึงห้องนอน'],
  relax: ['เหนื่อยแล้ว', 'อยากนอน', 'ขอพักหน่อย', 'พักผ่อน', 'ง่วง', 'จะนอน', 'งีบ'],
  task: ['อ่านหนังสือ', 'ทำการบ้าน', 'ขอแสงทำงานหน่อย', 'ทำงานที่บ้าน', 'ทำงาน', 'ประชุม'],
  screen: ['ดูซีรีส์', 'ดูละคร', 'ดูบอล', 'ดูหนัง', 'ดูทีวี', 'ดูจอ'],
};
function activityIntent(message, devices) {
  const t = String(message || '').normalize('NFC').replace(/\s+/g, '');
  const hold = speech => ({ commands: [], no_action: true, speech });
  const matches = [];
  let recognized = false;
  for (const [kind, phrases] of Object.entries(groups)) {
    for (const phrase of phrases) {
      let at = t.indexOf(phrase);
      while (at !== -1) {
        recognized = true;
        const prefix = t.slice(0, at);
        const negated = /(?:ไม่|ไม่ได้|ไม่อยาก|ไม่ต้อง|ไม่ต้องการ|อย่า|ห้าม)$/.test(prefix);
        matches.push({ kind, at, end: at + phrase.length, negated });
        at = t.indexOf(phrase, at + 1);
      }
    }
  }
  if (!recognized) return null;
  // Do not turn a future/conditional remark into an immediate device action.
  if (/ถ้า|เมื่อ|พรุ่งนี้|นาที|ชั่วโมง/.test(t)) return hold('ยังไม่เปลี่ยนอุปกรณ์ค่ะ หากต้องการสั่งตอนนี้ กรุณาบอกอีกครั้ง');
  // A complete departure phrase wins over the embedded word "ทำงาน".
  const kinds = [...new Set(matches.filter(m => !m.negated && !matches.some(other => other.at <= m.at && other.end >= m.end && other.end - other.at > m.end - m.at)).map(m => m.kind))];
  if (!kinds.length) return hold('รับทราบค่ะ จะคงสถานะอุปกรณ์เดิมไว้');
  if (kinds.length !== 1 || /(?:ไม่ต้อง|อย่า|ห้าม)(?:เปิด|ปิด)/.test(t)) return hold('ยังไม่เปลี่ยนอุปกรณ์ค่ะ กรุณาระบุว่าต้องการให้ทำอะไรเป็นอย่างเดียว');
  const kind = kinds[0];
  const controllable = devices.filter(d => /^(light|switch|fan)\./.test(d.id));
  let targets, action = 'on', extra = {}, speech;
  if (kind === 'away') {
    targets = controllable; action = 'off'; speech = 'ปิดอุปกรณ์ให้ก่อนออกจากบ้านค่ะ';
  } else if (kind === 'home') {
    targets = controllable.filter(d => d.name.includes('ไฟ') && d.name.includes('ห้องนั่งเล่น'));
    speech = 'เปิดไฟห้องนั่งเล่นให้ค่ะ ยินดีต้อนรับกลับบ้าน';
  } else if (kind === 'bedroom') {
    targets = controllable.filter(d => d.name.includes('ห้องนอน'));
    speech = 'เปิดอุปกรณ์ห้องนอนให้ค่ะ';
  } else {
    const lights = controllable.filter(d => d.id.startsWith('light.'));
    const living = lights.filter(d => d.name.includes('ห้องนั่งเล่น'));
    targets = living.length === 1 ? living : lights.length === 1 ? lights : [];
    const mode = LIGHT_MODES[kind];
    extra = { mode: kind, brightness: Math.max(1, Math.min(255, Math.round(mode.lux / 620 * 255))), hs_color: mode.hs };
    speech = `ตั้งไฟโหมด${{ relax: 'พักผ่อน', task: 'ทำงาน', screen: 'ดูจอ' }[kind]}ให้ค่ะ`;
  }
  if (!targets.length) return hold('ไม่พบอุปกรณ์ที่เหมาะกับคำสั่งนี้ค่ะ กรุณาตรวจการเชื่อมต่อหรือระบุชื่ออุปกรณ์');
  return { commands: targets.map(d => ({ entity_id: d.id, action, delay: 0, ...extra })), speech };
}
module.exports = { activityIntent };
