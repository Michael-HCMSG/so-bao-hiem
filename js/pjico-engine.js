// Tính hạn mức và kiểm tra chứng từ cho hợp đồng PJICO (Fullerton Health Việt Nam xử lý bồi thường).
import { money, addDays, daysBetween, norm } from './engine.js';

export const PTYPES = { outpatient: 'Khám ngoại trú', dental: 'Răng', physio: 'Vật lý trị liệu', inpatient: 'Nằm viện / phẫu thuật', accident: 'Tai nạn', maternity: 'Sinh con' };

const DENY = { supplement: 'Thực phẩm chức năng, thuốc bổ', cosmetic: 'Mỹ phẩm, thẩm mỹ', companion: 'Chi phí cho người nhà' };
const ASK = { vitamin: 'Vitamin (PJICO chưa nêu rõ)', vaccine: 'Tiêm phòng', checkup: 'Khám sức khỏe, tầm soát', device: 'Thiết bị, dụng cụ y tế', herbal: 'Thuốc đông y', other: 'Chưa nhận ra loại chi phí', dentalCosmetic: 'Răng thẩm mỹ', acne: 'Mụn, nám, rụng tóc' };

export function judge(item) {
  if (item.decision === 'pay') return { d: 'pay', why: 'Bạn đã xác nhận được trả' };
  if (item.decision === 'deny') return { d: 'deny', why: 'Bạn đã đánh dấu không trả' };
  if (DENY[item.cat]) return { d: 'review', why: `${DENY[item.cat]}: thường không được trả, chưa tính` };
  if (ASK[item.cat]) return { d: 'review', why: `${ASK[item.cat]}: chưa có điểm loại trừ của PJICO, hỏi FHVI` };
  return { d: 'pay', why: 'Tạm tính là trong phạm vi' };
}

const sum = (a) => a.reduce((s, x) => s + x, 0);

export function compute(pack, claims) {
  const L = pack.limits, used = {}, byVisit = {}, results = {};
  const get = (k) => used[k] || 0;
  const list = claims.filter((c) => !c.deleted && !c.history).sort((a, b) => (a.date + (a.createdAt || '')).localeCompare(b.date + (b.createdAt || '')));
  for (const c of list) {
    const lines = (c.items || []).map((i) => ({ ...i, amount: Math.max(0, +i.amount || 0) })).map((i) => ({ ...i, ...judge(i) }));
    const caps = [], warnings = [], takes = [];
    const inTerm = c.date >= pack.start && c.date <= pack.end;
    if (!inTerm) warnings.push('Ngày khám ngoài thời hạn hợp đồng, không tính vào hạn mức');
    const take = (key, limit, amount, label) => {
      const ok = Math.min(amount, Math.max(0, limit - get(key)));
      if (ok < amount) caps.push(`${label}: vượt ${money(amount - ok)}`);
      used[key] = get(key) + ok; takes.push([key, ok]);
      return ok;
    };
    const payable = lines.filter((l) => l.d === 'pay');
    let bhyt = +c.bhytPaid || 0;
    const net = payable.map((l) => { const cut = Math.min(bhyt, l.amount); bhyt -= cut; return { ...l, net: l.amount - cut }; });
    const total = (f = () => true) => sum(net.filter(f).map((l) => l.net));
    const days = c.type === 'inpatient' || c.type === 'maternity' ? Math.max(1, daysBetween(c.date, c.endDate || c.date)) : 1;
    const perDay = (amount, rate, label) => { const v = Math.min(amount, rate * days); if (v < amount) caps.push(`${label} ${money(rate)}/ngày × ${days} ngày: vượt ${money(amount - v)}`); return v; };
    let estimate = 0, allowance = 0;
    if (inTerm) {
      if (c.type === 'accident') estimate = take('accident', L.accidentMedical, total(), 'Chi phí y tế do tai nạn');
      else if (c.type === 'dental') estimate = take('dental', L.dental, total(), 'Răng');
      else if (c.type === 'physio') estimate = take('outpatient', L.outpatient, perDay(total(), L.physioDay, 'Vật lý trị liệu'), 'Ngoại trú cả năm');
      else if (c.type === 'inpatient') {
        const pre = total((l) => l.cat === 'preAdmission'), post = total((l) => l.cat === 'followUp');
        let v = 0;
        if (pre) v += take('preHos', L.preHos, pre, 'Trước nhập viện');
        if (post) v += take('postHos', L.postHos, post, 'Sau ra viện');
        v += perDay(total((l) => l.cat !== 'preAdmission' && l.cat !== 'followUp'), L.hospDay, 'Nằm viện');
        estimate = take('hospital', L.hospital, v, 'Nằm viện cả năm');
        allowance = (c.state ? L.allowState : L.allow) * days;
      } else if (c.type === 'maternity') {
        const cs = c.delivery === 'cs';
        estimate = cs ? take('caesarean', L.caesarean, total(), 'Sinh mổ') : take('maternity', L.maternity, perDay(total(), L.hospDay, 'Thai sản'), 'Thai sản');
        allowance = L.allow * days;
        warnings.push('Cách tính thai sản chỉ dựa trên tên quyền lợi trong app Fullerton, cần hỏi FHVI');
      } else {
        const key = c.date + '|' + norm(c.facility);
        const room = Math.max(0, L.visit - (byVisit[key] || 0));
        let v = total();
        if (v > room) { caps.push(`Một lần khám tối đa ${money(L.visit)}: vượt ${money(v - room)}`); v = room; }
        byVisit[key] = (byVisit[key] || 0) + v;
        estimate = take('outpatient', L.outpatient, v, 'Ngoại trú cả năm');
      }
    }
    let counted = estimate;
    if (c.status === 'paid') counted = +c.paidAmount || 0;
    if (c.status === 'rejected') { counted = 0; allowance = 0; }
    if (inTerm && counted !== estimate) {
      if (estimate) for (const [k, a] of takes) used[k] -= a - (a * counted) / estimate;
      else { const k = { accident: 'accident', dental: 'dental', inpatient: 'hospital', maternity: 'maternity' }[c.type] || 'outpatient'; used[k] = get(k) + counted; }
    }
    results[c.id] = { claimed: sum(lines.map((l) => l.amount)), estimate, counted, allowance, lines, caps: [...new Set(caps)], warnings, pending: c.status !== 'paid' && c.status !== 'rejected', review: sum(lines.filter((l) => l.d === 'review').map((l) => l.amount)) };
  }
  return { used, results };
}

export function limitRows(pack, used) {
  const L = pack.limits;
  return [['outpatient', 'Ngoại trú', L.outpatient, `Tối đa ${money(L.visit)} mỗi lần khám`], ['dental', 'Răng', L.dental, ''], ['hospital', 'Nằm viện', L.hospital, `${money(L.hospDay)}/ngày`], ['preHos', 'Trước nhập viện', L.preHos, ''], ['postHos', 'Sau ra viện', L.postHos, ''], ['accident', 'Chi phí y tế do tai nạn', L.accidentMedical, '']]
    .map(([key, label, limit, note]) => ({ key, label, limit, note, used: used[key] || 0, left: Math.max(0, Math.round(limit - (used[key] || 0))) }));
}

// Giấy tờ cần có, theo "Quy trình dịch vụ bồi thường và bảo lãnh" của FHVI.
export function docList(c) {
  const base = ['Giấy đề nghị bồi thường đã ký, ghi rõ họ tên', 'Hóa đơn GTGT (bản gốc), người mua là người được bảo hiểm, có dấu', 'Bảng kê chi tiết hoặc phiếu thu (bản gốc)'];
  const out = ['Toa thuốc / sổ khám có chẩn đoán và hướng điều trị, bác sĩ ký sống, ghi họ tên, có dấu', 'Phiếu chỉ định và kết quả xét nghiệm, chẩn đoán hình ảnh (nếu có)'];
  const hosp = ['Giấy ra viện (chẩn đoán, thời gian nằm viện, dấu tròn)', 'Giấy chứng nhận phẫu thuật / thủ thuật (nếu có)', 'Toa thuốc ra viện (nếu có)', 'Kết quả xét nghiệm kèm phiếu chỉ định'];
  if (c.type === 'dental') return [...base, 'Phiếu điều trị răng (chẩn đoán, phương pháp, bác sĩ ký, có dấu)', 'Phim X-quang hoặc kết quả (chỉ cần khi nhổ răng, chữa tủy)', 'Tiến trình điều trị tủy (nếu chữa tủy)'];
  if (c.type === 'physio') return [...base, ...out.slice(0, 1), 'Phiếu chỉ định vật lý trị liệu', 'Phiếu theo dõi vật lý trị liệu'];
  if (c.type === 'inpatient' || c.type === 'maternity') return [...base, ...hosp];
  if (c.type === 'accident') return [...base, ...(c.endDate ? hosp : out), 'Bản tường trình tai nạn có xác nhận', 'Kết quả đo nồng độ cồn hoặc xác nhận không đo (tai nạn nặng)', 'Giấy phép lái xe và đăng ký xe (tai nạn giao thông)', 'Xác nhận của công an / địa phương / phòng Nhân sự (tùy loại tai nạn)'];
  return [...base, ...out];
}

export function checks(pack, c) {
  const out = [], red = (text) => out.push({ level: 'red', text }), warn = (text) => out.push({ level: 'orange', text });
  const items = (c.items || []).filter((i) => i.amount || i.name);
  if (!c.diagnosis) red('Chưa có chẩn đoán. Hồ sơ cần chẩn đoán và hướng điều trị rõ ràng.');
  if (c.noInvoice) red('Không có hóa đơn GTGT: FHVI yêu cầu hóa đơn cho mọi chi phí.');
  else if (c.invoiceDate && c.invoiceDate !== c.date && c.type !== 'inpatient' && c.type !== 'maternity') warn('Hóa đơn khác ngày khám. Quy trình yêu cầu xuất hóa đơn cùng ngày thăm khám.');
  const drugs = items.filter((i) => ['drug', 'nasal', 'herbal'].includes(i.cat));
  if (drugs.length && !c.hasPrescription) red('Có tiền thuốc nhưng chưa đánh dấu có toa bác sĩ.');
  if (c.drugDate) { const d = daysBetween(c.date, c.drugDate); if (d > 5) red(`Mua thuốc sau ngày kê toa ${d} ngày, quá 5 ngày.`); if (d < 0) warn('Ngày mua thuốc trước ngày khám, kiểm tra lại.'); }
  if (items.length && items.every((i) => ['vitamin', 'supplement'].includes(i.cat))) red('Chỉ có vitamin / thuốc bổ: quy trình nêu hồ sơ này không được xét.');
  if (/tai kham dinh ky|theo doi che do/.test(norm(c.diagnosis))) warn('Tái khám định kỳ hoặc chỉ dặn ăn uống, nghỉ ngơi thì không được xét.');
  if (!c.history && (c.date < pack.start || c.date > pack.end)) warn('Ngày khám ngoài thời hạn hợp đồng.');
  const need = docList(c), missing = need.filter((d) => !c.checked?.includes(d));
  if (missing.length) warn(`Còn ${missing.length}/${need.length} giấy tờ chưa đánh dấu đã có.`);
  if (!c.files?.length) warn('Chưa có ảnh chứng từ.');
  return out;
}

// Ngày làm việc (thứ Hai đến thứ Sáu). Không trừ ngày lễ vì lịch lễ thay đổi theo năm.
export function addWorkdays(date, n) {
  let d = date;
  while (n > 0) { d = addDays(d, 1); const w = new Date(d + 'T00:00:00Z').getUTCDay(); if (w && w < 6) n--; }
  return d;
}

export const emailSubject = (p) => `HSYCBT-${p.company || ''}-${p.fullName || ''}-${p.dob ? p.dob.split('-').reverse().join('/') : ''}-${p.memberNo || ''}`;

// Điền các ô của mẫu Word. Trả về bảng {tên ô: chữ}.
export function claimFields(p, c) {
  const vi = (d) => (d ? d.split('-').reverse().join('/') : '');
  const box = (on) => (on ? '☒' : '☐');
  const acc = c.type === 'accident';
  const period = c.type === 'inpatient' || c.type === 'maternity' || c.endDate ? `${vi(c.date)} - ${vi(c.endDate || c.date)}` : vi(c.date);
  const meds = docList(c).filter((d) => c.checked?.includes(d) && !/Giấy đề nghị|Hóa đơn|Bảng kê/.test(d)).map((d) => d.split(/ \(| có | kèm /)[0]);
  if (meds.length > 5) meds.splice(4, meds.length, meds.slice(4).join(', '));
  const inv = (c.invoices || []).filter((x) => x.no || x.amount);
  if (inv.length > 4) inv.splice(3, inv.length, { no: inv.slice(3).map((x) => x.no).join(', '), amount: sum(inv.slice(3).map((x) => +x.amount || 0)) });
  const total = inv.length ? sum(inv.map((x) => +x.amount || 0)) : sum((c.items || []).map((i) => +i.amount || 0));
  const num = (n) => (n ? Math.round(n).toLocaleString('vi-VN') : '');
  const f = {
    name: p.fullName, dob: vi(p.dob), phone: p.phone, memberNo: p.memberNo, email: p.email, idNo: p.idNo, company: p.company, relativeOf: p.relativeOf || '',
    g_m: box(p.gender === 'm'), g_f: box(p.gender === 'f'),
    ac_work: acc ? (c.atWork ? 'Có' : 'Không') : '', ac_when: acc ? c.accidentWhen || vi(c.date) : '', ac_period: acc ? period : '', ac_place: acc ? c.accidentPlace || '' : '',
    il_dx: c.diagnosis || '', il_onset: acc ? '' : vi(c.onset || c.date), il_period: acc ? '' : period, il_place: acc ? '' : c.facility || '',
    sim_no: box(!c.similar), sim_yes: box(!!c.similar), similar: c.similar || '',
    ev_out: box(c.type === 'outpatient' || c.type === 'physio'), ev_in: box(c.type === 'inpatient'), ev_dental: box(c.type === 'dental'), ev_mat: box(c.type === 'maternity'), ev_acc: box(acc), ev_disab: box(false), ev_death: box(false), ev_allow: box(c.type === 'inpatient' || c.type === 'maternity'), ev_other: box(false), ev_text: '',
    total: num(total), bankOwner: p.bankOwner, bankNo: p.bankNo, bankName: p.bankName, bankBranch: p.bankBranch, bankAddr: p.bankAddr,
  };
  for (let i = 1; i <= 5; i++) f['med' + i] = meds[i - 1] || '';
  for (let i = 1; i <= 4; i++) { f['inv' + i] = inv[i - 1]?.no || ''; f['amt' + i] = num(+inv[i - 1]?.amount); }
  if (!inv.length) f.amt1 = num(total);
  return f;
}

export function accidentFields(p, c) {
  const t = c.tn || {}, vi = (d) => (d ? d.split('-').reverse().join('/') : '');
  const [y, m, d] = (t.date || c.date || '').split('-');
  const [hh = '', mm = ''] = (t.time || '').split(':');
  const [sy, sm, sd] = (t.signDate || '').split('-');
  return {
    name: p.fullName || '', address: t.address || p.address || '', company: p.company || '',
    time: `${hh || '……'} giờ ${mm || '……'} phút, ngày ${d || '…'} tháng ${m || '…'} năm ${y || '……'}`,
    place: t.place || '', before: t.before || '', after: t.after || '', witnessNote: t.w1name ? '' : 'Không có người chứng kiến',
    w1name: t.w1name || '', w1id: t.w1id || '', w1phone: t.w1phone || '', w1addr: t.w1addr || '', w2name: t.w2name || '', w2id: t.w2id || '', w2phone: t.w2phone || '', w2addr: t.w2addr || '',
    signDate: sd ? `ngày ${sd} tháng ${sm} năm ${sy}` : 'ngày …… tháng …… năm ……', signPlace: t.signPlace || '', vi: vi(t.date),
  };
}
