function createRoomConversation({ now = Date.now, ttl = 5 * 60 * 1000 } = {}) {
  const pending = new Map();
  const hold = speech => ({ no_action: true, commands: [], speech });
  return function resolve(message, sessionId, devices) {
    const t = String(message || '').normalize('NFC').replace(/[\s.!?。]/g, '');
    for (const [key, value] of pending) if (value.expires <= now()) pending.delete(key);
    const valid = typeof sessionId === 'string' && /^[a-zA-Z0-9-]{16,80}$/.test(sessionId);
    const going = /^(?:ฉัน|ผม|เรา)?(?:กำลังจะไป|จะไป|กำลังไป)ห้องนอน(?:แล้ว)?(?:นะ|ครับ|ค่ะ|คะ|นะครับ|นะคะ)?$/.test(t);
    const arrived = /^(?:ฉัน|ผม|เรา)?(?:ถึงแล้ว|มาถึงแล้ว|เข้ามาแล้ว)(?:นะ|ครับ|ค่ะ|คะ|นะครับ|นะคะ)?$/.test(t);
    if (/(?:ไม่ไป|ไม่อยากไป|ไม่ต้องไป|ไม่ได้จะไป)ห้องนอน/.test(t)) {
      if (valid) pending.delete(sessionId);
      return hold('รับทราบค่ะ จะไม่เปลี่ยนสถานะอุปกรณ์ห้องนอน');
    }
    const cancel = /ยกเลิก|ไม่ไป|ไม่ต้องไป|ออกจากบ้าน|ไปข้างนอก|ออกไป|ไม่อยู่บ้าน/.test(t);
    if (cancel && valid) {
      const hadPending = pending.delete(sessionId);
      if (hadPending && /ยกเลิก|ไม่ไป|ไม่ต้องไป/.test(t)) return hold('รับทราบค่ะ จะไม่ส่งคำสั่งเพิ่ม อุปกรณ์ที่สั่งเปิดไปแล้วจะคงสถานะเดิม');
    }
    if (going) {
      const targets = devices.filter(d => /^(light|switch|fan)\./.test(d.id) && d.name.includes('ห้องนอน'));
      if (!targets.length) return hold('ยังไม่พบอุปกรณ์ห้องนอนค่ะ กรุณาตรวจการเชื่อมต่อแล้วลองใหม่');
      if (valid) {
        if (pending.size >= 1000 && !pending.has(sessionId)) pending.delete(pending.keys().next().value);
        pending.set(sessionId, { room: 'ห้องนอน', expires: now() + ttl });
      }
      return { commands: targets.map(d => ({ entity_id: d.id, action: 'on', delay: 0 })), speech: 'เปิดไฟและพัดลมห้องนอนให้เลยค่ะ' };
    }
    if (!arrived) return null;
    const context = valid ? pending.get(sessionId) : null;
    if (!context) return hold('ถึงห้องไหนคะ กรุณาบอกชื่อห้อง เช่น ถึงห้องนอนแล้ว');
    pending.delete(sessionId);
    return hold('รับทราบว่าถึงห้องนอนแล้วค่ะ ส่งคำสั่งเปิดไปตอนที่คุณบอกว่าจะไปแล้ว จึงไม่สั่งซ้ำค่ะ');
  };
}
module.exports = { createRoomConversation };
