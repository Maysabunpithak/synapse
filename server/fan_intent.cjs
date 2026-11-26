// Resolve short temperature statements before the generative parser. A negated
// feeling does not imply the opposite feeling or an instruction to switch off.
function fanIntent(message, devices) {
  const t = String(message || '').normalize('NFC').replace(/\s+/g, '')
    .replace(/((?:พัดลม|ลม)(?:มัน)?)แลง(?=ไป|เกิน)/g, '$1แรง');
  const hold = speech => ({ commands: [], no_action: true, speech });
  const blockedOn = /(?:ไม่ต้อง|อย่า|ห้าม|ไม่อยาก|ไม่ให้|ยังไม่ต้อง)(?:ช่วย)?เปิด(?:เครื่อง)?พัดลม/.test(t);
  const blockedOff = /(?:ไม่ต้อง|อย่า|ห้าม|ไม่อยาก|ไม่ให้|ยังไม่ต้อง)(?:ช่วย)?ปิด(?:เครื่อง)?พัดลม/.test(t);
  if (blockedOn || blockedOff) return hold('รับทราบค่ะ จะคงสถานะพัดลมเดิมไว้');
  const explicitOn = /เปิด(?:เครื่อง)?พัดลม/.test(t);
  const explicitOff = /(?<!เ)ปิด(?:เครื่อง)?พัดลม/.test(t);
  if (explicitOn && explicitOff) return hold('ต้องการเปิดหรือปิดพัดลมคะ กรุณาระบุอีกครั้ง');
  const negated = /(?:ไม่(?:ได้|ค่อย|รู้สึก|ได้รู้สึก)?|ไม่ได้รู้สึกว่า)(?:ร้อน|หนาว|เย็น|อบอ้าว|เหงื่อออก|ลมแรง)/g;
  const positive = t.replace(negated, '')
    .replace(/(?:พัดลม|ลม)(?:มัน)?(?:ไม่|ไม่ได้|ไม่ค่อย)แรง(?:ไป|เกินไป|เกิน)?/g, '');
  const hot = /ร้อน|อบอ้าว|เหงื่อออก/.test(positive);
  const cold = /หนาว|เย็น(?:ไป|เกิน|พอแล้ว)|(?:พัดลม|ลม)(?:มัน)?แรง(?:ไป|เกิน)/.test(positive);
  let action = explicitOn ? 'on' : explicitOff ? 'off' : null;
  if (!action) {
    if (hot && cold) return hold('ต้องการเปิดหรือปิดพัดลมคะ กรุณาระบุอีกครั้ง');
    if (hot) action = 'on';
    else if (cold) action = 'off';
    else if (/ร้อน|หนาว|เย็น|อบอ้าว|เหงื่อออก|ลม.*แรง/.test(t)) return hold('รับทราบค่ะ จะคงสถานะพัดลมเดิมไว้');
    else return null;
  }
  // Do not take over instructions about another device or delayed commands.
  if (/ไฟ|แอร์|นาที|ชั่วโมง|ถ้า|เมื่อ/.test(t)) return null;
  const fans = devices.filter(d => d.name.includes('พัดลม') || d.id.startsWith('fan.'));
  const named = fans.filter(d => t.includes(d.name.replace(/\s+/g, '')));
  const fan = named.length === 1 ? named[0] : fans.length === 1 ? fans[0] : null;
  if (!fan) return hold(fans.length ? 'ต้องการพัดลมเครื่องไหนคะ กรุณาระบุชื่อห้อง' : 'ไม่พบพัดลมที่เชื่อมต่อค่ะ');
  return { commands: [{ action, entity_id: fan.id, delay: 0 }], speech: `${action === 'on' ? 'เปิด' : 'ปิด'}${fan.name}ให้ค่ะ` };
}
module.exports = { fanIntent };
