// Tìm kiếm thông minh chạy trên máy: hiểu từ đồng nghĩa Việt - Anh, gõ có dấu hay không dấu đều được.
const low = (s) => String(s ?? '').normalize('NFC').toLowerCase();
const fold = (s) => low(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
const clean = (s) => ' ' + s.replace(/[^\p{L}\p{N}]+/gu, ' ').trim() + ' ';
const list = (s) => s.split(',').map((x) => x.trim()).filter(Boolean);

// ask: người dùng hay gõ. find: chữ cần tìm trong quy định. clinic: chữ trong tên cơ sở. pj: quyền lợi PJICO có thể liên quan.
const C = (id, label, ask, find, clinic = '', pj = null) => ({ id, label, ask: list(ask), find: list(find), clinic: list(clinic), pj });
const OUT = /^(Điều trị ngoại trú|Tối đa mỗi lần khám)$/, IN = /nằm viện|nhập viện|ra viện/i;
export const CONCEPTS = [
  C('eye', 'Mắt', 'mắt, eye, eyes, cận thị, viễn thị, loạn thị, khúc xạ, mắt kính, đục thủy tinh thể, khô mắt', 'mắt, khúc xạ, thị lực, thủy tinh thể, eye, eyes, vision, optical', 'eye, mắt, benh vien mat', OUT),
  C('tooth', 'Răng', 'răng, nha khoa, nha sĩ, trám răng, nhổ răng, cạo vôi, niềng, implant, dental, tooth, teeth, dentist', 'răng, nha khoa, dental, dentist, tooth, teeth', 'dental, dentist, nha khoa, rang ham mat, răng', /răng/i),
  C('skin', 'Da, tóc', 'da liễu, mụn, nám, rụng tóc, dị ứng da, viêm da, skin, acne, dermatology', 'da liễu, mụn, nám, rụng tóc, viêm da, dermatology, skin, acne', 'dermatology, skin, da lieu, da liễu', OUT),
  C('ent', 'Tai mũi họng', 'tai mũi họng, viêm họng, viêm xoang, viêm mũi, viêm tai, rửa mũi, ent', 'tai mũi họng, mũi, họng, xoang, ear nose throat', 'ent, ear nose, tai mui hong, tai mũi họng', OUT),
  C('birth', 'Thai sản', 'thai sản, khám thai, mang thai, có thai, bầu, sinh mổ, sinh thường, sinh con, đẻ, phụ sản, maternity, pregnancy, caesarean', 'thai, thai sản, sinh mổ, sinh thường, sinh con, phụ sản, maternity, caesarean, delivery, antenatal, postnatal', 'maternity, obstetric, obstetrics, women, phu san, phụ sản, san nhi, sản nhi, tu du', /thai|sinh|sơ sinh/i),
  C('child', 'Trẻ em', 'nhi khoa, khám nhi, trẻ em, trẻ con, em bé, pediatric, children, kids', 'trẻ em, nhi khoa, pediatric, children', 'children, pediatric, pediatrics, paediatric, kid, kids, nhi dong, nhi đồng, benh vien nhi', OUT),
  C('accident', 'Tai nạn', 'tai nạn, té ngã, bị ngã, bỏng, chấn thương, gãy xương, ngộ độc, accident', 'tai nạn, chấn thương, bỏng, ngộ độc, thương tật, accident', 'trauma, chan thuong, chấn thương', /tai nạn/i),
  C('bone', 'Xương khớp', 'xương khớp, cột sống, đau lưng, thoát vị, khớp, orthopedic', 'xương, khớp, cột sống, orthopedic', 'orthopedic, orthopaedic, xuong khop, xương khớp, chan thuong chinh hinh, chấn thương chỉnh hình, spine', OUT),
  C('physio', 'Vật lý trị liệu', 'vật lý trị liệu, phục hồi chức năng, châm cứu, cấy chỉ, physiotherapy, physio', 'vật lý trị liệu, phục hồi chức năng, châm cứu, physiotherapy', 'physiotherapy, rehabilitation, phuc hoi chuc nang, phục hồi chức năng', /vật lý trị liệu/i),
  C('heart', 'Tim mạch', 'tim mạch, bệnh tim, huyết áp, heart, cardiology', 'tim mạch, bệnh tim, huyết áp, heart, cardio', 'heart, cardio, cardiology, benh vien tim, tim mach, tim mạch', OUT),
  C('inpatient', 'Nằm viện, phẫu thuật', 'nằm viện, nhập viện, nội trú, phẫu thuật, mổ, surgery, inpatient, hospitalization', 'nằm viện, nhập viện, nội trú, phẫu thuật, inpatient, surgery, hospitalization', '', IN),
  C('outpatient', 'Ngoại trú', 'ngoại trú, outpatient', 'ngoại trú, outpatient', '', OUT),
  C('vaccine', 'Tiêm phòng', 'tiêm phòng, tiêm ngừa, vắc xin, vaccine, chích ngừa', 'tiêm phòng, tiêm chủng, tiêm ngừa, vắc xin, vaccine, vaccination', 'vaccine, vaccination, tiem chung, tiêm chủng'),
  C('vitamin', 'Vitamin, thuốc bổ', 'vitamin, thuốc bổ, thực phẩm chức năng, canxi, supplement', 'vitamin, thuốc bổ, thực phẩm chức năng, supplement'),
  C('checkup', 'Khám sức khỏe, tầm soát', 'khám sức khỏe tổng quát, khám tổng quát, tầm soát, khám định kỳ, checkup, check up', 'khám sức khỏe, tổng quát, tầm soát, định kỳ, checkup, screening', '', null),
  C('claim', 'Nộp hồ sơ bồi thường', 'bồi thường, nộp hồ sơ, nộp giấy tờ, hoàn tiền, claim, reimbursement', 'bồi thường, hồ sơ, nộp, claim, reimbursement'),
  C('direct', 'Bảo lãnh viện phí', 'bảo lãnh viện phí, bảo lãnh, tạm ứng, direct billing, cashless', 'bảo lãnh, tạm ứng, direct billing'),
  C('invoice', 'Hóa đơn, chứng từ', 'hóa đơn, biên lai, chứng từ, phiếu thu, invoice, receipt', 'hóa đơn, biên lai, chứng từ, phiếu thu, invoice'),
];
const FILLER = new Set(list('khám, chữa, bệnh, viện, đi, bị, chi, phí, bảo, hiểm, được, trả, không, có, của, tôi, mình, con, ở, đâu, nào, gì, về, cho, muốn, hỏi, tiền, liên, quan, nội, dung, thế, như, thì, là, và, bao, nhiêu, phòng, cơ, sở').map(fold));

export function parse(q) {
  const accented = fold(q) !== low(q);
  const norm = accented ? low : fold;
  let rest = clean(norm(q));
  const concepts = [];
  const asks = CONCEPTS.flatMap((c) => c.ask.map((a) => ({ c, a: clean(norm(a)) }))).sort((x, y) => y.a.length - x.a.length);
  for (const { c, a } of asks) {
    if (!rest.includes(a)) continue;
    if (!concepts.includes(c)) concepts.push(c);
    rest = rest.split(a).join(' ');
  }
  let words = rest.split(' ').filter(Boolean);
  const kept = words.filter((w) => !FILLER.has(fold(w)));
  words = concepts.length || kept.length ? kept : words; // chỉ toàn từ đệm thì tìm nguyên văn
  const hasWords = (text) => { const t = clean(norm(text)); return words.every((w) => t.includes(' ' + w)); };
  // Chữ có dấu so đúng dấu (mắt khác mặt, mát); chữ không dấu chỉ dùng cho tên tiếng Anh hoặc tên viết không dấu.
  const has = (text, terms) => { const t = clean(low(text)); return terms.some((x) => t.includes(' ' + x + ' ')); };
  return {
    concepts, words,
    empty: !concepts.length && !words.length,
    test: (text) => (concepts.length || words.length) > 0 && concepts.every((c) => has(text, c.find)) && hasWords(text),
    clinic: (name, extra = '') => {
      const kinds = concepts.filter((c) => c.clinic.length); // nội dung không gắn với loại cơ sở thì bỏ qua khi tìm cơ sở
      return (kinds.length || words.length) > 0 && kinds.every((c) => has(name, c.clinic)) && hasWords(name + ' ' + extra);
    },
  };
}
export const explain = (s) => (s.concepts.length ? 'Đang tìm cả từ đồng nghĩa: ' + s.concepts.map((c) => `${c.label} (${[...new Set([...c.find, ...c.clinic])].slice(0, 5).join(', ')})`).join('; ') : '');
