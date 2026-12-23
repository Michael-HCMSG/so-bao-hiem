// Phần "bộ não": phân loại dòng chi phí và tính hạn mức. Không đụng tới giao diện.
export const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/\s+/g, ' ').trim();
const nfc = (s) => String(s || '').toLowerCase().normalize('NFC');
export const money = (n) => Math.round(n || 0).toLocaleString('vi-VN') + 'đ';
export const DAY = 86400000;
export const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
export const addDays = (d, n) => new Date(Date.parse(d) + n * DAY).toISOString().slice(0, 10);
export const viDate = (d) => (d ? d.split('-').reverse().join('/') : '');
export const ageAt = (dob, at) => { if (!dob) return null; const [y, m, d] = dob.split('-').map(Number), [Y, M, D] = at.split('-').map(Number); return Y - y - (M < m || (M === m && D < d) ? 1 : 0); };

export const TYPES = { outpatient: 'Khám ngoại trú', inpatient: 'Nằm viện / phẫu thuật', dental: 'Răng', antenatal: 'Khám thai định kỳ', maternityOut: 'Biến chứng thai sản ngoại trú', physio: 'Vật lý trị liệu' };
export const CONDITIONS = { common: 'Bệnh thông thường', special: 'Bệnh đặc biệt / có sẵn / danh mục chờ 365 ngày', accident: 'Tai nạn', maternity: 'Biến chứng thai sản', birth: 'Sinh con' };
export const CATS = {
  exam: 'Công khám', test: 'Xét nghiệm', imaging: 'Chẩn đoán hình ảnh / nội soi', drug: 'Thuốc điều trị', vitamin: 'Vitamin',
  supplement: 'Thực phẩm chức năng / khoáng chất', cosmetic: 'Mỹ phẩm / thẩm mỹ', nasal: 'Xịt, nhỏ mũi nước muối', herbal: 'Thuốc đông y', acne: 'Trị mụn, nám, rụng tóc',
  procedure: 'Thủ thuật', surgery: 'Phẫu thuật', room: 'Giường, viện phí nội trú', device: 'Thiết bị, dụng cụ, bộ phận giả', vaccine: 'Tiêm phòng', checkup: 'Khám sức khỏe / tầm soát',
  dentalCare: 'Điều trị răng', scaling: 'Cạo vôi răng', dentalCosmetic: 'Niềng, tẩy trắng, răng giả, implant', physio: 'Vật lý trị liệu', ambulance: 'Xe cứu thương',
  preAdmission: 'Khám trước nhập viện', followUp: 'Tái khám sau xuất viện', homeNurse: 'Y tá tại nhà', rehab: 'Phục hồi chức năng', newborn: 'Dưỡng nhi', companion: 'Chi phí cho người nhà', other: 'Khác (cần xem lại)',
};

// Thứ tự quan trọng: quy tắc đứng trước được ưu tiên.
const RULES = [
  ['companion', /người nhà|giường phụ/],
  ['dentalCosmetic', /niềng|tẩy trắng|implant|răng giả|răng sứ|veneer|chỉnh nha/],
  ['scaling', /cạo vôi|lấy cao răng|cao răng|vôi răng/],
  ['dentalCare', /trám răng|hàn răng|nhổ răng|tủy răng|nha chu|viêm nướu|viêm lợi/],
  ['nasal', /xịt mũi|nhỏ mũi|rửa mũi|nước biển|xisat|sterimar|xlear|natri clorid 0[,.]9.*(mũi|nhỏ)/],
  ['vaccine', /vắc ?xin|vaccine|tiêm phòng/],
  ['checkup', /khám sức khỏe|tầm soát|khám tổng quát/],
  ['supplement', /thực phẩm (chức năng|bảo vệ)|tpcn|tpbvsk|men vi sinh|probiotic|omega|dầu cá|tăng đề kháng|kẽm|zin ?c|canxi|calcium|sắt hữu cơ|siro ăn ngon/],
  ['vitamin', /vitamin|multivit|vit\.? ?[abcde]\b/],
  ['cosmetic', /sữa rửa mặt|kem dưỡng|kem chống nắng|dưỡng ẩm|dược mỹ phẩm|mỹ phẩm|thẩm mỹ|dầu gội/],
  ['acne', /trị mụn|isotretinoin|adapalen|benzoyl|minoxidil|hydroquinon/],
  ['herbal', /thuốc thang|sắc thuốc|đông y|y học cổ truyền|dược liệu/],
  ['device', /nẹp chỉnh|máy (xông|đo)|nhiệt kế|khẩu trang|gọng kính|tròng kính|kính thuốc|nạng|xe lăn/],
  ['physio', /vật lý trị liệu|cấy chỉ|sóng ngắn|kéo giãn|hồng ngoại/],
  ['ambulance', /cứu thương|cấp cứu 115|vận chuyển cấp cứu/],
  ['surgery', /phẫu thuật|mổ /],
  ['room', /tiền giường|ngày giường|phòng nội trú|viện phí nội trú/],
  ['imaging', /siêu âm|x[- ]?quang|xquang|ct[- ]scan|\bmri\b|nội soi|điện tim|điện não|\becg\b/],
  ['test', /xét nghiệm|công thức máu|nước tiểu|đường huyết|cholesterol|triglycerid|\btest\b|huyết đồ|\bcrp\b|\bast\b|\balt\b|creatinin/],
  ['procedure', /thủ thuật|khí dung|hút mũi|thay băng|khâu /],
  ['exam', /công khám|tiền khám|khám bệnh|phí khám|^khám /],
  ['drug', /thuốc|viên|siro|\bsiro|\bmg\b|\d ?mg|\bml\b|gói|ống|chai|tuýp|lọ\b|amoxicillin|paracetamol|cefu|augmentin|hapacol/],
];
export function classify(name) {
  const t = nfc(name);
  for (const [cat, re] of RULES) if (re.test(t)) return cat;
  return 'other';
}

// Định nghĩa 7 "Bệnh đặc biệt" và danh mục chờ 365 ngày (điểm loại trừ chung số 37) của Quy tắc 6028.
const DX_SPECIAL = ['huyết áp', 'đái tháo đường', 'tiểu đường', 'ung thư', 'khối u', 'bướu', 'u xơ', 'u nang', 'u tuyến', 'u máu', 'tim mạch', 'bệnh tim', 'suy tim', 'van tim', 'rối loạn nhịp', 'mạch vành', 'nhồi máu', 'đột quỵ', 'tai biến mạch', 'giãn tĩnh mạch', 'suy tĩnh mạch', 'loét dạ dày', 'loét tá tràng', 'loét ruột', 'viêm gan', 'xơ gan', 'suy gan', 'sỏi ', 'thận hư', 'suy thận', 'chạy thận', 'lọc máu', 'thay máu', 'suy tủy', 'bệnh bạch cầu', 'bạch cầu cấp', 'bạch cầu mạn', 'viêm khớp mạn', 'viêm khớp mãn', 'thoái hóa cột sống', 'thoái hóa đốt sống', 'đục thủy tinh thể', 'parkinson', 'alzheimer', 'mất trí nhớ', 'sa sút trí tuệ', 'tràn khí màng phổi', 'lupus'];
const DX_WAIT37 = ['amidan', 'viêm va', 'vẹo vách ngăn', 'viêm tai giữa', 'viêm xoang', 'viêm đa xoang', 'hen ', 'suyễn', 'tiền đình', 'polyp', 'pôlíp', 'thoát vị đĩa đệm', 'gút', 'gout', 'trĩ', 'ống cổ tay', 'rối loạn chuyển hóa', 'rối loạn lipid', 'dây chằng', 'sụn chêm'];
const DX_EXCL = [
  [15, /lậu|giang mai|sùi mào gà|\bhpv\b|\bhiv\b|herpes sinh dục/], [16, /bẩm sinh|di truyền/], [17, /khám sức khỏe|tầm soát|tiêm (chủng|phòng)/], [18, /cận thị|viễn thị|loạn thị|lão thị|tật khúc xạ|đục thủy tinh|\blác\b/],
  [21, /thẩm mỹ/], [22, /mụn|nám|rụng tóc/], [25, /vô sinh|hiếm muộn/], [26, /suy dinh dưỡng|béo phì|còi xương/], [27, /mất ngủ|rối loạn giấc ngủ|trầm cảm|rối loạn lo âu|tự kỷ|tăng động|tâm thần|suy nhược|stress/],
];
const wordHit = (text, w) => new RegExp('(^|[^\\p{L}])' + w.trim() + (w.endsWith(' ') ? '($|[^\\p{L}])' : ''), 'u').test(text);
// Cùng một chữ có hai cách bỏ dấu (hoá / hóa, thuỷ / thủy): đưa về một kiểu trước khi so.
const tone = (s) => s.replace(/oá/g, 'óa').replace(/oà/g, 'òa').replace(/uỷ/g, 'ủy').replace(/uỵ(?=$|[^\p{L}])/gu, 'ụy');
export function screenDiagnosis(dx) {
  const t = tone(nfc(dx)), hits = (list) => list.filter((w) => wordHit(t, tone(w))).map((w) => w.trim());
  return { special: hits(DX_SPECIAL), wait37: hits(DX_WAIT37), exclusions: DX_EXCL.filter(([, re]) => re.test(t)).map(([n]) => n) };
}

export function eligibility(pack, member, condition, date) {
  const w = pack.waiting[member.relation === 'self' ? 'self' : 'relative'];
  const start = member.start && member.start > pack.start ? member.start : pack.start;
  const days = condition === 'accident' ? 0 : w[condition] ?? w.common;
  const from = addDays(start, days);
  if (date < pack.start || date > pack.end) return { ok: false, from, reason: `Ngoài thời hạn hợp đồng ${viDate(pack.start)} - ${viDate(pack.end)}` };
  if (date < from) return { ok: false, from, reason: `Đang trong thời gian chờ ${days} ngày, được trả từ ${viDate(from)}` };
  if (member.relation === 'child' && (condition === 'birth' || condition === 'maternity')) return { ok: false, from, reason: 'Quyền lợi thai sản không áp dụng cho con' };
  return { ok: true, from };
}

export function ageWarning(pack, member) {
  const a = ageAt(member.dob, member.start || pack.start);
  if (a === null) return '';
  const g = pack.ages;
  if ((member.relation === 'spouse' || member.relation === 'parent') && a > g.parentMax) return `${a} tuổi: quá giới hạn dưới 66 tuổi khi tham gia lần đầu`;
  if (member.relation === 'child' && a > g.studentMax) return `${a} tuổi: quá độ tuổi con được tham gia`;
  if (member.relation === 'child' && a > g.childMax) return `${a} tuổi: chỉ được tham gia nếu đang học dài hạn và chưa kết hôn`;
  if (member.relation === 'child' && a < g.childMin) return 'Dưới 1 tuổi: chỉ tham gia khi công ty có mở rộng (từ 15 ngày tuổi, phí tăng 30%)';
  return '';
}

// Quyết định từng dòng: 'pay' | 'deny' | 'review' kèm lý do.
export function judgeItem(item, claim, items) {
  if (item.decision === 'pay') return { d: 'pay', why: 'Bạn đã xác nhận được trả' };
  if (item.decision === 'deny') return { d: 'deny', why: 'Bạn đã đánh dấu không trả' };
  const deny = (why) => ({ d: 'deny', why }), review = (why) => ({ d: 'review', why }), pay = (why = 'Thuộc phạm vi') => ({ d: 'pay', why });
  switch (item.cat) {
    case 'supplement': return deny('Loại trừ 24: thực phẩm chức năng, khoáng chất');
    case 'cosmetic': return deny('Loại trừ 21, 24: mỹ phẩm, thẩm mỹ');
    case 'vaccine': return claim.condition === 'accident' ? review('Tiêm sau tai nạn/bị cắn: cần xác nhận') : deny('Loại trừ 17: tiêm phòng');
    case 'checkup': return deny('Loại trừ 17: khám sức khỏe, tầm soát');
    case 'device': return deny('Loại trừ 23: thiết bị, dụng cụ y tế');
    case 'dentalCosmetic': return deny('Không thuộc răng cơ bản');
    case 'companion': return deny('Loại trừ 38: chi phí cho người nhà');
    case 'herbal': return review('Thuốc đông y: cần xác nhận với Bảo Việt');
    case 'other': return review('Chưa nhận ra loại chi phí, hãy chọn loại');
    case 'vitamin': {
      const drugs = items.filter((i) => i.cat === 'drug').reduce((s, i) => s + i.amount, 0);
      const vits = items.filter((i) => i.cat === 'vitamin').reduce((s, i) => s + i.amount, 0);
      return drugs > 0 && vits <= drugs ? pay('Vitamin kê kèm thuốc điều trị, không quá tiền thuốc') : deny('Loại trừ 24: vitamin không đi kèm thuốc điều trị tương ứng');
    }
    case 'acne': return claim.type === 'inpatient' ? pay() : pay('Chỉ trả khi có viêm, có kháng sinh/kháng viêm; tối đa 500.000đ/năm');
    default: return pay();
  }
}

const claimSort = (a, b) => (a.date + (a.createdAt || '')).localeCompare(b.date + (b.createdAt || ''));
const sum = (a) => a.reduce((s, x) => s + x, 0);

// Tính tất cả hồ sơ của một người theo thứ tự thời gian, trả về số đã dùng và kết quả từng hồ sơ.
export function computeMember(pack, member, claims) {
  const L = pack.limits;
  const used = {}, byVisit = {}, byDay = {}, results = {};
  const get = (k) => used[k] || 0;
  const list = claims.filter((c) => c.memberId === member.id && !c.deleted && !c.history && c.date >= pack.start && c.date <= pack.end).sort(claimSort);
  for (const claim of list) {
    const warnings = [];
    const lines = (claim.items || []).map((it) => ({ ...it, amount: Math.max(0, +it.amount || 0) }));
    const judged = lines.map((it) => ({ ...it, ...judgeItem(it, claim, lines) }));
    const el = eligibility(pack, member, claim.condition || 'common', claim.date);
    if (!el.ok) { warnings.push(el.reason); judged.forEach((j) => { j.d = 'deny'; j.why = el.reason; }); }
    const dx = screenDiagnosis(claim.diagnosis);
    if (dx.exclusions.length) warnings.push(`Chẩn đoán có thể thuộc điểm loại trừ ${dx.exclusions.join(', ')}: kiểm tra trước khi nộp`);
    const waitHit = [...dx.special, ...dx.wait37];
    if (waitHit.length && (claim.condition || 'common') === 'common' && member.relation !== 'self') warnings.push(`"${waitHit[0]}" có thể thuộc nhóm chờ 365 ngày: chọn lại Loại bệnh nếu đúng`);
    if (claim.type === 'dental' && claim.facilityKind === 'private') warnings.push('Nha khoa tư tại TP.HCM/Hà Nội: chỉ trả nếu thuộc hệ thống bảo lãnh của Bảo Việt');
    if (claim.type === 'outpatient' && judged.some((j) => j.cat === 'drug') && !claim.hasPrescription) warnings.push('Chưa đánh dấu có đơn thuốc: thuốc không có đơn không được trả');

    const visitKey = claim.date + '|' + norm(claim.facility);
    const days = claim.type === 'inpatient' ? Math.max(1, daysBetween(claim.date, claim.endDate || claim.date)) : 1;
    let payable = 0, noInvoicePaid = 0;
    const takes = []; // [khóa hạn mức, số tiền] của hồ sơ này
    const caps = [];
    const take = (key, limit, amount, label) => {
      const room = Math.max(0, limit - get(key));
      const ok = Math.min(amount, room);
      if (ok < amount) caps.push(`${label}: vượt ${money(amount - ok)}`);
      used[key] = get(key) + ok; takes.push([key, ok]);
      return ok;
    };
    // BHYT đã trả thì Bảo Việt chỉ xét phần còn lại: trừ dần vào các dòng được trả.
    let bhyt = +claim.bhytPaid || 0;
    const payLines = judged.filter((j) => j.d === 'pay').map((j) => { const cut = Math.min(bhyt, j.amount); bhyt -= cut; return { ...j, net: j.amount - cut }; });
    // Chi phí không có hóa đơn GTGT: tối đa 200.000đ cho cả lần khám.
    for (const j of payLines) if (j.noInvoice || claim.noInvoice) {
      const room = Math.max(0, L.noInvoiceVisit - (byVisit[visitKey + '|noinv'] || 0) - noInvoicePaid);
      const ok = Math.min(j.net, room);
      if (ok < j.net) caps.push(`Không có hóa đơn GTGT: chỉ tính tối đa ${money(L.noInvoiceVisit)}`);
      noInvoicePaid += ok; j.net = ok;
    }
    byVisit[visitKey + '|noinv'] = (byVisit[visitKey + '|noinv'] || 0) + noInvoicePaid;
    const total = (f) => sum(payLines.filter(f).map((j) => j.net));

    if (claim.condition === 'accident') {
      payable = take('accident', L.accidentMedical, total(() => true), 'Chi phí y tế do tai nạn');
    } else if (claim.type === 'inpatient') {
      if (claim.condition === 'birth' || claim.condition === 'maternity') {
        let v = take('maternity', L.maternity, total(() => true), 'Thai sản');
        payable = take('inpatient', L.inpatient, v, 'Tổng nội trú');
      } else {
        const special = ['surgery', 'preAdmission', 'followUp', 'homeNurse', 'rehab', 'ambulance', 'newborn'];
        const names = { surgery: 'Phẫu thuật', preAdmission: 'Khám trước nhập viện', followUp: 'Tái khám sau xuất viện', homeNurse: 'Y tá tại nhà', rehab: 'Phục hồi chức năng', ambulance: 'Xe cứu thương', newborn: 'Dưỡng nhi' };
        let v = 0;
        for (const c of special) { const t = total((j) => j.cat === c); if (t) v += take(c, L[c], t, names[c]); }
        const hosp = total((j) => !special.includes(j.cat));
        if (hosp) {
          const dayLeft = Math.max(0, L.hospDays - get('hospDays'));
          const d = Math.min(days, dayLeft);
          const capped = Math.min(hosp, L.hospDay * d);
          if (capped < hosp) caps.push(`Nằm viện ${money(L.hospDay)}/ngày × ${d} ngày: vượt ${money(hosp - capped)}`);
          v += take('hosp', L.hospYear, capped, 'Nằm viện cả năm');
          used.hospDays = get('hospDays') + d;
        }
        payable = take('inpatient', L.inpatient, v, 'Tổng nội trú');
      }
    } else {
      let v;
      if (claim.type === 'dental') {
        const sc = total((j) => j.cat === 'scaling');
        v = total((j) => j.cat !== 'scaling') + (sc ? take('scaling', L.scaling, sc, 'Cạo vôi răng') : 0);
        v = take('dental', L.dental, v, 'Răng');
      } else if (claim.type === 'antenatal') v = take('antenatal', L.antenatal, total(() => true), 'Khám thai');
      else if (claim.type === 'maternityOut') v = take('maternityOut', L.maternityOut, total(() => true), 'Biến chứng thai sản ngoại trú');
      else if (claim.type === 'physio') {
        const t = total(() => true);
        if (get('physioDays') >= L.physioDays) { v = 0; caps.push('Đã hết 60 ngày vật lý trị liệu'); }
        else { v = Math.min(t, L.physioDay); if (v < t) caps.push(`Vật lý trị liệu ${money(L.physioDay)}/ngày`); used.physioDays = get('physioDays') + 1; }
      } else {
        const nasal = total((j) => j.cat === 'nasal'), acne = total((j) => j.cat === 'acne');
        v = total((j) => j.cat !== 'nasal' && j.cat !== 'acne') + (nasal ? take('nasal', L.nasal, nasal, 'Xịt, nhỏ mũi') : 0) + (acne ? take('acne', L.acne, acne, 'Mụn, nám, rụng tóc') : 0);
        const visitRoom = Math.max(0, L.visit - (byVisit[visitKey] || 0));
        if (v > visitRoom) { caps.push(`Một lần khám tối đa ${money(L.visit)}: vượt ${money(v - visitRoom)}`); v = visitRoom; }
        byVisit[visitKey] = (byVisit[visitKey] || 0) + v;
      }
      payable = take('outpatient', L.outpatient, v, 'Ngoại trú cả năm');
    }
    const estimate = payable;
    // Khi đã có kết quả thật thì thay số tạm tính bằng số Bảo Việt trả.
    let counted = estimate;
    if (claim.status === 'paid') counted = +claim.paidAmount || 0;
    if (claim.status === 'rejected') counted = 0;
    if (counted !== estimate) {
      const ratio = estimate ? counted / estimate : 0;
      if (estimate) for (const [k, a] of takes) used[k] -= a - a * ratio;
      else if (counted) {
        const key = claim.condition === 'accident' ? 'accident' : claim.type === 'inpatient' ? 'inpatient' : 'outpatient';
        used[key] = get(key) + counted;
      }
    }
    // Trợ cấp nằm viện (khoản được trả thêm, không trừ vào chi phí).
    let allowance = 0;
    if (claim.type === 'inpatient' && el.ok && claim.status !== 'rejected' && claim.condition !== 'accident') {
      const left = Math.max(0, L.hospDays - get('allowDays'));
      const d = Math.min(days, left);
      const rate = claim.facilityKind === 'public' ? ((+claim.bhytPercent || 0) >= 60 ? L.allowPublicBhyt : L.allowPublic) : L.allowPrivate;
      allowance = rate * d; used.allowDays = get('allowDays') + d;
      if (claim.condition === 'birth' && claim.facilityKind === 'public') allowance += take('birthAllow', claim.cesarean ? L.birthCS : L.birthNatural, claim.cesarean ? L.birthCS : L.birthNatural, 'Trợ cấp sinh con');
      if (claim.facilityKind === 'public' && (+claim.bhytPercent || 0) >= 60 && judged.some((j) => j.cat === 'surgery') && claim.condition !== 'birth') allowance += take('bhytSurgery', L.bhytSurgery, L.bhytSurgery, 'Trợ cấp phẫu thuật');
    }
    results[claim.id] = {
      claimed: sum(lines.map((l) => l.amount)), estimate, counted, allowance, warnings, caps: [...new Set(caps)], lines: judged,
      pending: claim.status !== 'paid' && claim.status !== 'rejected',
      review: sum(judged.filter((j) => j.d === 'review').map((j) => j.amount)),
    };
  }
  return { used, results };
}

// Danh sách thanh hạn mức để hiển thị.
export function limitRows(pack, used) {
  const L = pack.limits, u = (k) => used[k] || 0;
  const row = (key, label, limit, val, note = '', unit = 'money') => ({ key, label, limit, used: val, left: Math.max(0, limit - val), note, unit });
  return [
    row('outpatient', 'Ngoại trú (gồm răng, thai, trị liệu)', L.outpatient, u('outpatient'), `Tối đa ${money(L.visit)} cho một lần khám`),
    row('dental', 'Răng', L.dental, u('dental')),
    row('scaling', 'Cạo vôi răng', L.scaling, u('scaling')),
    row('nasal', 'Xịt, nhỏ mũi nước muối', L.nasal, u('nasal')),
    row('acne', 'Mụn, nám, rụng tóc (có viêm)', L.acne, u('acne')),
    row('physioDays', 'Vật lý trị liệu (ngày)', L.physioDays, u('physioDays'), `Tối đa ${money(L.physioDay)}/ngày`, 'day'),
    row('antenatal', 'Khám thai định kỳ', L.antenatal, u('antenatal')),
    row('maternityOut', 'Biến chứng thai sản ngoại trú', L.maternityOut, u('maternityOut')),
    row('inpatient', 'Nội trú (tổng)', L.inpatient, u('inpatient')),
    row('hosp', 'Viện phí nằm viện', L.hospYear, u('hosp'), `${money(L.hospDay)}/ngày`),
    row('hospDays', 'Số ngày nằm viện', L.hospDays, u('hospDays'), '', 'day'),
    row('surgery', 'Phẫu thuật', L.surgery, u('surgery')),
    row('preAdmission', 'Khám trước nhập viện', L.preAdmission, u('preAdmission')),
    row('followUp', 'Tái khám sau xuất viện', L.followUp, u('followUp')),
    row('homeNurse', 'Y tá tại nhà', L.homeNurse, u('homeNurse')),
    row('rehab', 'Phục hồi chức năng', L.rehab, u('rehab')),
    row('maternity', 'Thai sản nội trú', L.maternity, u('maternity')),
    row('accident', 'Chi phí y tế do tai nạn', L.accidentMedical, u('accident')),
    row('ambulance', 'Xe cứu thương', L.ambulance, u('ambulance')),
  ];
}

// Tìm hồ sơ liên quan theo nhóm bệnh và từ trùng nhau trong chẩn đoán.
const GROUPS = { 'Hô hấp, tai mũi họng': /hong|amidan|xoang|mui|tai |phe quan|phoi|ho |ho$|cam |cum|va |hen|thanh quan|ho hap/, 'Tiêu hóa': /da day|ruot|tieu chay|tao bon|gan|mat |trao nguoc|giun|san |ky sinh/, 'Da liễu': /\bda\b|mun|me day|cham|nam |viem da|di ung/, 'Mắt': /mat\b|ket mac|can thi|khuc xa/, 'Tim mạch, chuyển hóa': /huyet ap|tim|lipid|mo mau|duong huyet|dai thao|tuyen giap/, 'Răng miệng': /rang|nuou|loi /, 'Cơ xương khớp': /khop|cot song|lung|gay|xuong|co /, 'Sản phụ khoa': /thai|sinh|phu khoa|am dao|tu cung/ };
export const groupOf = (dx) => { const t = norm(dx) + ' '; return Object.keys(GROUPS).filter((g) => GROUPS[g].test(t)); };
const STOP = new Set(['viem', 'cap', 'benh', 'roi', 'loan', 'man', 'tinh', 'theo', 'doi', 'khac', 'khong', 'xac', 'dinh']);
export function related(claim, all) {
  const g = groupOf(claim.diagnosis), words = norm(claim.diagnosis).split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !STOP.has(w));
  return all.filter((c) => c.id !== claim.id && !c.deleted && c.memberId === claim.memberId)
    .map((c) => ({ c, score: groupOf(c.diagnosis).filter((x) => g.includes(x)).length * 2 + words.filter((w) => norm(c.diagnosis).includes(w)).length }))
    .filter((x) => x.score > 0).sort((a, b) => b.score - a.score || b.c.date.localeCompare(a.c.date)).map((x) => x.c);
}
