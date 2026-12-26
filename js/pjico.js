// Màn hình hợp đồng PJICO. Tách riêng để không đụng vào dữ liệu và cách tính của Bảo Việt.
import * as db from './db.js';
import * as SM from './smart.js';
import * as E from './engine.js';
import * as P from './pjico-engine.js';
import * as ocr from './ocr.js';
import * as X from './export.js';
import * as A from './extras.js';

const { money, viDate, CATS, addDays, daysBetween, norm } = E;
let H; // các hàm dùng chung do app.js đưa vào
let pack = null, me = {}, draft = null, ready = null, lang = 'vi';
const clinic = { q: '', city: 'Ho Chi Minh', list: 'network' };
const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const digits = (s) => +String(s ?? '').replace(/\D/g, '') || 0;

export async function load() {
  pack = await db.getKV('pjicoPack', null);
  me = await db.getKV('pjicoProfile', {});
  lang = await db.getKV('pjLang', 'vi');
}
export async function importPack(p) {
  if (!p.limits || !p.forms) throw new Error('File gói PJICO bị thiếu dữ liệu');
  await db.setKV('pjicoPack', p);
  // Chỉ điền ô còn trống, không ghi đè thông tin bạn đã sửa.
  const old = await db.getKV('pjicoProfile', {});
  await db.setKV('pjicoProfile', { ...p.card, ...Object.fromEntries(Object.entries(old).filter(([, v]) => v)) });
  await load();
}
export function init(ctx) { H = ctx; }

const claims = () => H.S.pj;
const calc = () => P.compute(pack, claims());
const byId = (id) => claims().find((c) => c.id === id);
const esc = (s) => H.esc(s);
const card = (inner, cls = '') => `<div class="card ${cls}">${inner}</div>`;
const line = (k, v) => `<div class="row"><span>${k}</span><strong>${v}</strong></div>`;
const field = (...a) => H.field(...a), opt = (...a) => H.opt(...a), chk = (...a) => H.check(...a);
const area = (label, name, value, hint = '') => `<label>${label}<textarea name="${name}" placeholder="${esc(hint)}">${esc(value)}</textarea></label>`;

export const switcher = (cur) => `<div class="grid2"><button class="${cur === 'bv' ? 'primary' : ''}" data-act="pj-switch" data-to="bv">Bảo Việt</button><button class="${cur === 'pj' ? 'primary' : ''}" data-act="pj-switch" data-to="pjico">PJICO</button></div>`;

const needPack = () => `${switcher('pj')}<h1>PJICO</h1>${card('<strong>Nạp file gói PJICO</strong><p class="small">Chọn file <b>goi-pjico-2026.json</b>. File chứa thẻ, quyền lợi, danh sách phòng khám và mẫu giấy. Nó chỉ nằm trên máy này.</p><label>Chọn file<input type="file" data-change="pack" accept=".json,application/json"></label>')}`;

function countdown() {
  const t = H.today(), end = daysBetween(t, pack.end);
  const due = me.deadline;
  return card(`<strong class="${end < 15 ? 'red' : ''}">${end > 0 ? `Hợp đồng còn ${end} ngày (đến ${viDate(pack.end)})` : end === 0 ? 'Hôm nay là ngày cuối của hợp đồng' : `Hợp đồng đã hết hạn ngày ${viDate(pack.end)}`}</strong>
    ${due ? `<span>Hạn nộp hồ sơ: <b>${viDate(due)}</b> (${daysBetween(t, due) >= 0 ? 'còn ' + daysBetween(t, due) + ' ngày' : 'đã quá hạn'})</span><button data-act="pj-remind">Nhắc hạn nộp (file Lịch)</button>` : '<p class="small orange">Chưa biết hạn cuối nộp hồ sơ. Hãy hỏi phòng Nhân sự hoặc FHVI rồi ghi vào mục Thẻ.</p>'}`);
}

const claimCard = (c, r) => `<a class="card" style="text-decoration:none" href="#/pj/hs/${c.id}"><div class="row"><strong>${esc(c.diagnosis || P.PTYPES[c.type])}</strong><span>${viDate(c.date)}</span></div><p class="small">${esc(c.facility)}</p><div class="row small"><span>${c.history ? 'Hồ sơ cũ' : X.STATUS[c.status || 'draft']}</span><strong>${r ? money(r.counted) : ''}</strong></div></a>`;

function home() {
  const { used, results } = calc();
  const list = [...claims()].sort((a, b) => b.date.localeCompare(a.date));
  const paid = list.filter((c) => c.status === 'paid').reduce((s, c) => s + (+c.paidAmount || 0), 0);
  const pend = list.reduce((s, c) => s + (results[c.id]?.pending ? results[c.id].estimate : 0), 0);
  return `${switcher('pj')}<h1>PJICO</h1><p class="small">${esc(me.fullName)} · thẻ ${esc(me.memberNo)}</p>
    ${countdown()}
    ${card(line('Đã được trả', `<span class="green">${money(paid)}</span>`) + line('Đang chờ, tạm tính', `<span class="orange">${money(pend)}</span>`) + '<p class="small">Hạn mức còn lại chỉ trừ các lần khám bạn đã nhập vào app.</p>')}
    <button class="primary" data-act="pj-new">Thêm chứng từ</button>
    ${P.limitRows(pack, used).map((r) => card(line(r.label, 'còn ' + money(r.left)) + H.bar(r.left, r.limit) + (r.note ? `<p class="small">${r.note}</p>` : ''))).join('')}
    <h2>Các lần khám</h2>${list.slice(0, 5).map((c) => claimCard(c, results[c.id])).join('') || '<p class="small">Chưa có.</p>'}
    <a class="btn" href="#/pj/tc">Tra quyền lợi · Quy trình</a><a class="btn" href="#/pj/pk">Phòng khám PJICO</a><a class="btn" href="#/bhyt">BHYT nhà nước</a><a class="btn" href="#/caidat">Cài đặt, khóa app, sao lưu</a>`;
}

/* ---------- Hồ sơ ---------- */
const newDraft = () => ({ id: '', ins: 'pjico', memberId: H.S.members.find((m) => m.relation === 'self')?.id || 'pjico-self', date: H.today(), type: 'outpatient', facility: '', diagnosis: '', items: [], invoices: [], files: [], status: 'draft' });

function form() {
  const c = draft;
  if (!c) return home();
  const r = P.compute(pack, [...claims().filter((x) => x.id !== c.id), { ...c, id: c.id || 'thu', createdAt: c.createdAt || '9' }]).results[c.id || 'thu'];
  const item = (it, i) => {
    const j = r?.lines[i];
    return `<div class="item" data-item="${i}"><input aria-label="Tên" data-f="name" value="${esc(it.name)}" placeholder="Tên thuốc / dịch vụ"><div class="grid2"><input aria-label="Số tiền" data-f="amount" inputmode="numeric" value="${it.amount || ''}" placeholder="Số tiền"><select aria-label="Loại" data-f="cat">${opt(CATS, it.cat)}</select></div>
      ${j ? `<p class="small ${{ pay: 'green', deny: 'red', review: 'orange' }[j.d]}">${esc(j.why)}</p>` : ''}
      <div class="grid2"><select aria-label="Quyết định" data-f="decision">${opt({ '': 'Theo app', pay: 'Tôi xác nhận: được trả', deny: 'Không trả' }, it.decision || '')}</select><button type="button" class="danger" data-act="pj-del-item" data-i="${i}">Xóa dòng</button></div></div>`;
  };
  const inv = [...c.invoices, {}, {}, {}, {}].slice(0, Math.max(4, c.invoices.length));
  return `<h1>Chứng từ PJICO</h1>
    ${card(`<strong>1. Thêm ảnh hoặc tệp</strong><label>Chụp ảnh<input type="file" accept="image/*" capture="environment" data-change="pj-files"></label><label>Chọn từ máy<input type="file" multiple accept="image/*,application/pdf" data-change="pj-files"></label>
      ${c.files.map((f, i) => `<div class="row small"><span>${esc(f.name)}</span><span><a href="#" data-act="open-file" data-id="${f.id}">Xem</a> · <a href="#" data-act="pj-del-file" data-i="${i}">Bỏ</a></span></div>`).join('')}
      ${c.files.length ? '<button type="button" class="primary" data-act="pj-ocr">Đọc chữ trên máy</button><button type="button" data-act="pj-claude">Nhờ Claude đọc</button>' : ''}
      ${c.showClaude ? '<p class="small">Đã chép câu lệnh. Mở Claude, đính kèm ảnh, dán, gửi. Chép câu trả lời dán vào đây:</p><textarea id="reply" aria-label="Câu trả lời của Claude"></textarea><button type="button" data-act="pj-reply">Dùng kết quả này</button>' : ''}
      ${c.ocrNote ? `<p class="small orange">${esc(c.ocrNote)}</p>` : ''}`)}
    <form class="card" data-submit="pj-claim"><strong>2. Thông tin lần khám</strong>
      <div class="grid2">${field('Ngày khám / nhập viện', 'date', c.date, 'date', 'required')}<label>Hình thức<select name="type">${opt(P.PTYPES, c.type)}</select></label></div>
      ${['inpatient', 'maternity', 'accident'].includes(c.type) ? field('Ngày ra viện (nếu có nằm viện)', 'endDate', c.endDate, 'date') : ''}
      ${c.type === 'inpatient' ? chk('Bệnh viện công', 'state', c.state) : ''}
      ${c.type === 'maternity' ? `<label>Kiểu sinh<select name="delivery">${opt({ normal: 'Sinh thường', cs: 'Sinh mổ' }, c.delivery || 'normal')}</select></label>` : ''}
      ${field('Bệnh viện / phòng khám', 'facility', c.facility)}
      ${field('Chẩn đoán', 'diagnosis', c.diagnosis)}
      ${field('Ngày bắt đầu có triệu chứng', 'onset', c.onset, 'date')}
      ${field('Đã từng bị tương tự? Ghi khi nào, mức độ (để trống = chưa)', 'similar', c.similar)}
      ${c.type === 'accident' ? field('Giờ và ngày xảy ra tai nạn', 'accidentWhen', c.accidentWhen) + field('Nơi xảy ra tai nạn', 'accidentPlace', c.accidentPlace) + chk('Tai nạn liên quan công việc', 'atWork', c.atWork) : ''}
      ${chk('Có toa thuốc / chỉ định của bác sĩ', 'hasPrescription', c.hasPrescription)}
      ${field('Ngày mua thuốc', 'drugDate', c.drugDate, 'date')}
      ${field('Ngày trên hóa đơn', 'invoiceDate', c.invoiceDate, 'date')}
      ${chk('Không có hóa đơn GTGT', 'noInvoice', c.noInvoice)}
      ${field('BHYT đã trả (đ)', 'bhytPaid', c.bhytPaid || '', 'text', 'inputmode="numeric"')}
      <strong>3. Các dòng chi phí</strong>${c.items.map(item).join('')}<button type="button" data-act="pj-add-item">Thêm dòng</button>
      <strong>4. Hóa đơn (ghi vào giấy đề nghị)</strong>
      ${inv.map((v, i) => `<div class="grid2" data-inv><input aria-label="Số hóa đơn ${i + 1}" data-f="no" value="${esc(v.no)}" placeholder="Số hóa đơn"><input aria-label="Số tiền hóa đơn ${i + 1}" data-f="amount" inputmode="numeric" value="${v.amount || ''}" placeholder="Số tiền"></div>`).join('')}
      ${area('Ghi chú', 'notes', c.notes)}
      ${r ? line('Tổng chi phí', money(r.claimed)) + line('Tạm tính được trả', `<span class="green">${money(r.estimate)}</span>`) + (r.review ? `<p class="small orange">Chưa tính ${money(r.review)} đang cần xác nhận</p>` : '') + [...r.warnings, ...r.caps].map((w) => `<p class="small orange">${esc(w)}</p>`).join('') : ''}
      <button type="button" data-act="pj-recalc">Tính lại</button><button class="primary">Đúng, lưu</button></form>`;
}

function sync() {
  const f = $('form[data-submit="pj-claim"]'), c = draft;
  if (!f || !c) return;
  Object.assign(c, H.formData(f));
  c.items = $$('[data-item]', f).map((el) => {
    const v = (k) => $(`[data-f="${k}"]`, el);
    const old = c.items[+el.dataset.item], name = v('name').value, chosen = v('cat').value;
    return { name, amount: digits(v('amount').value), cat: name !== old.name && chosen === old.cat ? E.classify(name) : chosen, decision: v('decision').value };
  });
  c.invoices = $$('[data-inv]', f).map((el) => ({ no: $('[data-f="no"]', el).value.trim(), amount: digits($('[data-f="amount"]', el).value) })).filter((x) => x.no || x.amount);
  c.bhytPaid = digits(c.bhytPaid);
}
const redraw = () => { const y = scrollY; return H.render().then(() => scrollTo(0, y)); };
function applyRead(r) {
  const c = draft, fresh = !c.items.length;
  for (const k of ['facility', 'diagnosis']) if (r[k] && (fresh || !c[k])) c[k] = r[k];
  if (r.date && fresh) c.date = r.date;
  if (r.hasPrescription || r.docType === 'Đơn thuốc') c.hasPrescription = true;
  if (r.bhytPaid) c.bhytPaid = r.bhytPaid;
  for (const it of r.items) if (!c.items.some((x) => x.amount === it.amount && norm(x.name).slice(0, 8) === norm(it.name).slice(0, 8))) c.items.push(it);
  if (r.notes) c.notes = [c.notes, r.notes].filter(Boolean).join('\n');
}

const missingProfile = () => [['fullName', 'họ tên'], ['dob', 'ngày sinh'], ['phone', 'số điện thoại'], ['email', 'email'], ['bankNo', 'số tài khoản'], ['bankName', 'tên ngân hàng'], ['bankOwner', 'người thụ hưởng']].filter(([k]) => !me[k]).map(([, v]) => v);

function detail(id) {
  const c = byId(id);
  if (!c) return records();
  const r = calc().results[id], list = P.checks(pack, c), need = P.docList(c), miss = missingProfile();
  const wait = c.status === 'submitted' && c.submittedDate ? `<p class="small">FHVI nêu thời gian xử lý 07 ngày làm việc (vượt phân cấp: 12). Dự kiến có kết quả khoảng <b>${viDate(P.addWorkdays(c.submittedDate, 7))}</b> đến <b>${viDate(P.addWorkdays(c.submittedDate, 12))}</b>, chưa trừ ngày lễ.</p>` : '';
  const kit = ready?.id === id ? ready : null;
  return `<h1>${esc(c.diagnosis || P.PTYPES[c.type])}</h1><p class="small">${P.PTYPES[c.type]} · ${viDate(c.date)} · ${esc(c.facility)}</p>
    ${r ? card(r.lines.map((l) => `<div class="item">${line(esc(l.name), money(l.amount))}<p class="small ${{ pay: 'green', deny: 'red', review: 'orange' }[l.d]}">${esc(l.why)}</p></div>`).join('') + line('Tổng', money(r.claimed)) + line('Tạm tính được trả', `<span class="green">${money(r.estimate)}</span>`) + (r.allowance ? line('Trợ cấp nằm viện (ước tính)', money(r.allowance)) : '') + [...r.warnings, ...r.caps].map((w) => `<p class="small orange">${esc(w)}</p>`).join('')) : ''}
    ${card('<strong>Kiểm tra trước khi nộp</strong>' + (list.map((x) => `<p class="small ${x.level}">• ${esc(x.text)}</p>`).join('') || '<p class="small green">Không thấy thiếu sót theo các mục app kiểm được.</p>'))}
    ${card('<strong>Giấy tờ đã có</strong>' + need.map((d, i) => `<label class="check"><input type="checkbox" data-change="pj-doc" data-id="${id}" data-i="${i}" ${c.checked?.includes(d) ? 'checked' : ''}> ${esc(d)}</label>`).join(''))}
    ${card(`<strong>Giấy đề nghị bồi thường (mẫu FHVI)</strong>${miss.length ? `<p class="small orange">Còn thiếu: ${miss.join(', ')}. <a href="#/pj/the">Điền ở mục Thẻ</a></p>` : ''}<p class="small">App điền sẵn file Word. Bạn in ra, ký, ghi rõ họ tên, rồi chụp bản đã ký thêm vào chứng từ.</p><button data-act="pj-docx" data-id="${id}">Tải giấy đề nghị đã điền</button>`)}
    ${c.type === 'accident' ? card(`<strong>Bản tường trình tai nạn</strong><a class="btn" href="#/pj/tn/${id}">Điền và tải bản tường trình</a>`) : ''}
    ${card(`<strong>Nộp qua email</strong><p class="small">Mỗi hồ sơ một email mới, tổng tệp không quá 25MB.</p>${`<label class="check"><input type="checkbox" data-change="pj-signed" data-id="${id}" ${c.signed ? 'checked' : ''}> Đã thêm ảnh giấy đề nghị CÓ CHỮ KÝ vào chứng từ</label>`}
      <button class="primary" data-act="pj-prepare" data-id="${id}">1. Tạo tệp đính kèm</button>
      ${kit ? `<p class="small">${kit.files.map((f) => `${esc(f.name)} (${(f.size / 1048576).toFixed(1)}MB)`).join('<br>')}</p>${kit.total > 25 * 1048576 ? '<p class="small red">Vượt 25MB. Hãy bỏ bớt ảnh hoặc nộp qua app Fullerton.</p>' : ''}
      <button data-act="pj-share">2a. Gửi tệp sang ứng dụng email</button><button data-act="pj-save-files">2b. Lưu tệp về máy</button>
      <button data-act="pj-copy" data-text="tpa-submissionclaim@fullertonhealth.com">Chép địa chỉ nhận</button><button data-act="pj-copy" data-text="${esc(P.emailSubject(me))}">Chép tiêu đề</button>
      <a class="btn" href="mailto:tpa-submissionclaim@fullertonhealth.com?subject=${encodeURIComponent(P.emailSubject(me))}&body=${encodeURIComponent(mailBody(c))}">Mở email soạn sẵn (tự đính kèm tệp đã lưu)</a>
      <p class="small">Tiêu đề: ${esc(P.emailSubject(me))}</p>` : ''}`)}
    <form class="card" data-submit="pj-status" data-id="${id}"><strong>Trạng thái</strong><select name="status" aria-label="Trạng thái">${opt(X.STATUS, c.status || 'draft')}</select>${field('Ngày nộp', 'submittedDate', c.submittedDate, 'date')}${field('Số tiền thực trả (đ)', 'paidAmount', c.paidAmount ?? '', 'text', 'inputmode="numeric"')}<button class="primary">Cập nhật</button>${wait}</form>
    ${c.files?.length ? card('<strong>Chứng từ</strong>' + c.files.map((f) => `<div class="row"><span>${esc(f.name)}</span><a href="#" data-act="open-file" data-id="${f.id}">Xem</a></div>`).join('')) : ''}
    <button data-act="pj-related" data-id="${id}">Xem lịch sử bệnh án liên quan</button><div id="related" style="display:flex;flex-direction:column;gap:10px"></div>
    <button data-act="pj-edit" data-id="${id}">Sửa</button><button class="danger" data-act="pj-del" data-id="${id}">Xóa hồ sơ</button>`;
}

const mailBody = (c) => `Kính gửi Fullerton Health Việt Nam,\n\nTôi gửi hồ sơ yêu cầu bồi thường bảo hiểm sức khỏe:\n- Họ tên: ${me.fullName || ''}\n- Số thẻ: ${me.memberNo || ''}\n- Công ty: ${me.company || ''}\n- Ngày khám: ${viDate(c.date)} tại ${c.facility || ''}\n- Số tiền yêu cầu: ${money((c.items || []).reduce((s, i) => s + +i.amount, 0))}\n\nChứng từ đính kèm trong email này. Nhờ anh/chị xác nhận đã nhận và báo nếu cần bổ sung.\n\nTrân trọng,\n${me.fullName || ''}\n${me.phone || ''}`;

function records() {
  const { results } = calc();
  const list = [...claims()].sort((a, b) => b.date.localeCompare(a.date));
  return `<h1>Hồ sơ PJICO</h1>${list.map((c) => claimCard(c, results[c.id])).join('') || '<p class="small">Chưa có hồ sơ.</p>'}
    <button data-act="pj-excel">Xuất chi phí ra Excel</button>`;
}

function accidentPage(id) {
  const c = byId(id);
  if (!c) return records();
  const t = c.tn || {};
  const w = (n, label) => `<strong>${label}</strong>${field('Họ tên', `w${n}name`, t[`w${n}name`])}${field('Số CCCD', `w${n}id`, t[`w${n}id`])}${field('Số điện thoại', `w${n}phone`, t[`w${n}phone`])}${field('Địa chỉ', `w${n}addr`, t[`w${n}addr`])}`;
  return `<h1>Tường trình tai nạn</h1><p class="small">Viết đúng sự việc. Tai nạn giao thông, sinh hoạt, lao động cần thêm xác nhận của công an, địa phương hoặc phòng Nhân sự.</p>
    <form class="card" data-submit="pj-accident" data-id="${id}">
    ${field('Địa chỉ thường trú', 'address', t.address || me.address)}
    <div class="grid2">${field('Ngày tai nạn', 'date', t.date || c.date, 'date')}${field('Giờ', 'time', t.time, 'time')}</div>
    ${field('Nơi xảy ra (ghi chính xác)', 'place', t.place || c.accidentPlace)}
    ${area('Diễn biến ngay TRƯỚC và TRONG lúc xảy ra', 'before', t.before)}
    ${area('Diễn biến SAU tai nạn đến khi tới bệnh viện', 'after', t.after)}
    ${w(1, 'Người chứng kiến thứ nhất (nếu có)')}${w(2, 'Người chứng kiến thứ hai')}
    <div class="grid2">${field('Nơi lập', 'signPlace', t.signPlace)}${field('Ngày lập', 'signDate', t.signDate || H.today(), 'date')}</div>
    <button class="primary">Lưu và tải file Word</button></form>`;
}

/* ---------- Thẻ và thông tin ---------- */
function cardPage() {
  return `<h1>Thẻ và thông tin</h1>
    ${card(`<strong>${esc(me.company)}</strong>${line('Mã số thẻ', esc(me.memberNo))}${line('Họ tên', esc(me.fullName))}${line('CCCD', esc(me.idNo))}<p class="small">Đưa thẻ này kèm CCCD bản gốc hoặc VNeID tại quầy bảo hiểm tư nhân TRƯỚC khi khám.</p><a class="btn" href="tel:+842839256193">Gọi số trên thẻ: (028) 3925 6193</a><a class="btn" href="tel:+842839256194">Gọi số trong quy trình: (028) 3925 6194</a><a class="btn" href="mailto:tpa-inquiry@fullertonhealth.com">Email hỏi đáp</a>`)}
    <form class="card" data-submit="pj-profile"><strong>Thông tin điền vào giấy đề nghị</strong><p class="small">Chỉ lưu trên máy này: không đồng bộ Google Drive, không nằm trong file sao lưu. Nên đặt PIN ở mục Cài đặt.</p>
    ${field('Họ tên (có dấu)', 'fullName', me.fullName)}${field('Ngày sinh', 'dob', me.dob, 'date')}<label>Giới tính<select name="gender">${opt({ '': 'Chọn', m: 'Nam', f: 'Nữ' }, me.gender || '')}</select></label>
    ${field('Số điện thoại', 'phone', me.phone, 'tel')}${field('Email', 'email', me.email, 'email')}${field('Số CCCD', 'idNo', me.idNo)}${field('Mã số thẻ bảo hiểm', 'memberNo', me.memberNo)}${field('Tên công ty', 'company', me.company)}${field('Địa chỉ thường trú', 'address', me.address)}
    <strong>Tài khoản nhận tiền</strong>${field('Người thụ hưởng', 'bankOwner', me.bankOwner)}${field('Số tài khoản', 'bankNo', me.bankNo, 'text', 'inputmode="numeric" autocomplete="off"')}${field('Ngân hàng', 'bankName', me.bankName)}${field('Chi nhánh', 'bankBranch', me.bankBranch)}${field('Địa chỉ ngân hàng', 'bankAddr', me.bankAddr)}
    <strong>Hạn</strong>${field('Hạn cuối nộp hồ sơ (hỏi HCNS / FHVI)', 'deadline', me.deadline, 'date')}
    <button class="primary">Lưu</button></form>`;
}

/* ---------- Tra cứu ---------- */
const en = () => lang === 'en';
const langBar = () => `<div class="grid2"><button class="${en() ? '' : 'primary'}" data-act="pj-lang" data-to="vi">Tiếng Việt</button><button class="${en() ? 'primary' : ''}" data-act="pj-lang" data-to="en">English</button></div>`;
const GROUP_EN = { 'Tai nạn': 'Accident', 'Nằm viện và tử vong/thương tật do bệnh': 'Hospitalization, death and disablement by illness', 'Thai sản': 'Maternity', 'Ngoại trú và răng': 'Outpatient and dental' };
const place = (s) => (en() ? s : pack.clinics.cityVi?.[s] || s);
const remark = (i) => (en() ? pack.clinics.remarksEn || pack.clinics.remarks : pack.clinics.remarksVi || pack.clinics.remarks)[i] || '';
// Ghi chú nêu đích danh khách có bảo hiểm gốc PJICO không được bảo lãnh.
const noPjico = (i) => /original insurer[^.]{0,90}pjico/i.test(pack.clinics.remarks[i] || '');
function benefitList(q) {
  const list = q ? pack.benefits.filter((b) => SM.parse(q).test([b.g, b.vi, b.en].join(' '))) : pack.benefits;
  return benefitCards(list) || card('Không thấy quyền lợi có từ này.');
}
function benefitCards(list) {
  const groups = list.reduce((g, b) => ((g[b.g] ||= []).push(b), g), {});
  return Object.entries(groups).map(([g, v]) => `<h2>${esc(en() ? GROUP_EN[g] || g : g)}</h2>` + card(v.map((b) => `<div class="item">${line(esc(en() ? b.en : b.vi), esc((en() && b.vEn) || b.v))}</div>`).join(''))).join('');
}
function searchResults(q) {
  if (!q.trim()) return benefitList('');
  const s = SM.parse(q), C = pack.clinics;
  const direct = pack.benefits.filter((b) => s.test([b.g, b.vi, b.en].join(' ')));
  const related = pack.benefits.filter((b) => !direct.includes(b) && s.concepts.some((c) => c.pj?.test(b.vi)));
  const steps = PROCESS.filter(([t, a]) => s.test(t + ' ' + a));
  const find = (rows) => rows.filter((r) => s.clinic(r[0], [r[1], r[2], r[3]].join(' '))).sort((a, b) => (b[3] === clinic.city) - (a[3] === clinic.city));
  const yes = find(C.network), no = find(C.excluded);
  // Cơ sở ghi rõ không bảo lãnh điều trị mắt.
  const noEye = s.concepts.some((c) => c.id === 'eye') ? C.network.filter((r) => /does not apply to eye/i.test(C.remarks[r[5]] || '')) : [];
  const out = [s.concepts.length ? `<p class="small">${esc(SM.explain(s))}</p>` : ''];
  if (noEye.length) out.push(card(`<p class="small red"><b>Không bảo lãnh điều trị mắt:</b> ${noEye.map((r) => esc(r[0])).join(', ')}</p>`));
  if (direct.length) out.push('<h2>Quyền lợi khớp</h2>', benefitCards(direct));
  if (related.length) out.push('<h2>Quyền lợi có thể liên quan</h2><p class="small orange">App suy ra từ loại khám. Danh sách quyền lợi không ghi riêng và chưa có điều khoản loại trừ, hãy hỏi FHVI trước.</p>', benefitCards(related));
  if (steps.length) out.push('<h2>Quy trình</h2>', ...steps.map(([t, a]) => card(`<strong>${esc(t)}</strong><p class="small">${esc(a)}</p>`)));
  if (yes.length) out.push(`<h2>Cơ sở bảo lãnh (${yes.length})</h2>`, yes.slice(0, 10).map((r) => clinicCard(r, false)).join(''), yes.length > 10 ? '<a class="btn" href="#/pj/pk">Xem tiếp ở Phòng khám</a>' : '');
  if (no.length) out.push(`<h2 class="red">Cơ sở loại trừ (${no.length})</h2>`, no.slice(0, 5).map((r) => clinicCard(r, true)).join(''));
  if (!direct.length && !related.length && !steps.length && !yes.length && !no.length) out.push(card('Không thấy trong dữ liệu PJICO. Thử từ ngắn hơn, hoặc dùng mục Hỏi Claude bên dưới.'));
  return out.join('');
}
const PROCESS = [
  ['Bảo lãnh viện phí', 'Đưa thẻ và CCCD ở quầy bảo hiểm tư nhân trước khi khám. Ngoại trú chờ khoảng 30 phút, nội trú 24 giờ. Không bảo lãnh: điều trị tai nạn, ngoài giờ quầy, thiếu thẻ hoặc giấy tờ, chi phí trước nhập viện và tái khám sau ra viện, dưỡng nhi, chi phí theo yêu cầu, trợ cấp.'],
  ['Tự trả rồi nộp', 'Email: tpa-submissionclaim@fullertonhealth.com (tối đa 25MB), app Fullerton (tối đa 25 tệp, 10MB mỗi tệp), hoặc nộp trực tiếp. Bản gốc gửi bưu điện bảo đảm, có yêu cầu hay không tùy hợp đồng.'],
  ['Thời gian xử lý', '07 ngày làm việc (trong phân cấp), 12 ngày (trên phân cấp). Thiếu chứng từ được báo trong 05 ngày làm việc và nhắc 3 lần, sau đó tạm đóng hồ sơ. Tiền chuyển trong 05 ngày làm việc.'],
  ['Không được xét', 'Tái khám định kỳ 3 hoặc 6 tháng, chỉ dặn ăn uống nghỉ ngơi, toa không có thuốc điều trị hoặc chỉ có vitamin, thuốc bổ.'],
  ['Văn phòng FHVI', 'TP.HCM: Tầng 01 L\'Mak, 127 Hồng Hà, (028) 3926 0820. Hà Nội: Tầng 08 Mipec, 229 Tây Sơn, (024) 3938 6130.'],
  ['Điều app chưa biết', 'Điểm loại trừ, thời gian chờ, bảng tỷ lệ thương tật, hạn cuối nộp hồ sơ. Các tài liệu đã nhận không nêu.'],
];
function searchPage() {
  return `<h1>Tra quyền lợi PJICO</h1>${langBar()}<input data-pj="q" aria-label="Tìm mọi thứ về PJICO" placeholder="Ví dụ: khám mắt, sinh mổ, nộp hồ sơ">
    <div id="pj-benefits" style="display:flex;flex-direction:column;gap:10px">${searchResults('')}</div>
    <h2>Quy trình và liên hệ</h2>${PROCESS.map(([t, a]) => `<details class="card"><summary>${t}</summary><p>${esc(a)}</p></details>`).join('')}
    <form class="card" data-submit="pj-ask"><strong>Hỏi Claude</strong>${area('Câu hỏi (không ghi tên, số thẻ)', 'q', '')}<button>Chép câu hỏi và mở Claude</button><pre id="answer"></pre></form>`;
}

function clinicResults() {
  const C = pack.clinics, sm = SM.parse(clinic.q), ok = sm.clinic;
  const list = C[clinic.list].filter((r) => (!clinic.city || r[3] === clinic.city || (clinic.list === 'excluded' && !r[3])) && (!clinic.q || ok(r[0], [r[1], r[2], r[3]].join(' '))));
  const bad = clinic.list === 'excluded';
  const other = clinic.q ? C[bad ? 'network' : 'excluded'].filter((r) => ok(r[0], [r[1], r[2]].join(' '))).length : 0;
  return `<p class="small">${list.length} cơ sở${list.length > 60 ? ', hiện 60 đầu tiên. Gõ tên hoặc quận để thu hẹp.' : ''}</p>
    ${other ? `<p class="small orange">Danh sách ${bad ? 'bảo lãnh' : 'LOẠI TRỪ'} có ${other} cơ sở khớp từ này, hãy xem cả hai.</p>` : ''}
    ${list.slice(0, 60).map((r) => clinicCard(r, bad)).join('')}`;
}
function clinicCard(r, bad) {
  return card(`<strong class="${bad ? 'red' : ''}">${esc(r[0])}</strong><span class="small">${esc([r[1], r[2], place(r[3]), place(r[4])].filter(Boolean).join(', '))}</span>${noPjico(r[5]) ? `<p class="small red"><b>${en() ? 'No direct billing for PJICO customers' : 'KHÔNG bảo lãnh cho khách PJICO'}</b></p>` : ''}${remark(r[5]) ? `<p class="small orange">${esc(remark(r[5]))}</p>` : ''}`);
}
function clinicPage() {
  const cities = [...new Set(pack.clinics.network.map((r) => r[3]).filter(Boolean))].sort();
  return `<h1>Phòng khám PJICO</h1><p class="small">Danh sách xuất từ app Fullerton ngày 26/12/2026. Xem app Fullerton để có bản mới nhất.</p>
    ${langBar()}${pack.clinics.remarksVi ? '' : '<p class="small red">File gói trên máy chưa có bản tiếng Việt. Vào Cài đặt, nạp file gói PJICO mới.</p>'}
    <div class="grid2"><button class="${clinic.list === 'network' ? 'primary' : ''}" data-act="pj-list" data-to="network">Bảo lãnh (${pack.clinics.network.length})</button><button class="${clinic.list === 'excluded' ? 'primary' : ''}" data-act="pj-list" data-to="excluded">Loại trừ (${pack.clinics.excluded.length})</button></div>
    ${clinic.list === 'excluded' ? '<p class="small red">Danh sách không bảo hiểm: khám tại đây có thể không được trả.</p>' : ''}
    <label>Tìm theo tên, địa chỉ, quận<input data-pj="clinic" value="${esc(clinic.q)}" placeholder="Ví dụ: vinmec, tan binh"></label>
    <label>Tỉnh, thành<select data-change="pj-city"><option value="">Tất cả</option>${cities.map((c) => `<option value="${esc(c)}" ${c === clinic.city ? 'selected' : ''}>${esc(place(c))}</option>`).join('')}</select></label>
    <div id="pj-clinics" style="display:flex;flex-direction:column;gap:10px">${clinicResults()}</div>`;
}

export function render(page, id) {
  if (!pack) return needPack();
  return ({ moi: form, hs: () => (id ? detail(id) : records()), tn: () => accidentPage(id), the: cardPage, tc: searchPage, pk: clinicPage }[page] || home)();
}
export const nav = [['#/pj', 'Trang chủ'], ['#/pj/tc', 'Tra cứu'], ['chup', 'Chụp'], ['#/pj/hs', 'Hồ sơ'], ['#/pj/the', 'Thẻ']];

/* ---------- Tạo file ---------- */
const loadZip = () => new Promise((ok, fail) => { if (window.JSZip) return ok(); const s = document.createElement('script'); s.src = 'vendor/jszip.min.js'; s.onload = ok; s.onerror = () => fail(new Error('Không tải được bộ tạo file Word')); document.head.append(s); });
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
export async function fillDocx(b64, values) {
  await loadZip();
  const zip = await window.JSZip.loadAsync(b64, { base64: true });
  const xml = (s) => String(s ?? '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]).replace(/\r?\n/g, '</w:t><w:br/><w:t xml:space="preserve">');
  const doc = await zip.file('word/document.xml').async('string');
  zip.file('word/document.xml', doc.replace(/\{\{(\w+)\}\}/g, (_, k) => xml(values[k])));
  return zip.generateAsync({ type: 'blob', mimeType: DOCX, compression: 'DEFLATE' });
}
const stamp = (c) => c.date.split('-').reverse().join('-');
async function claimDoc(c) { return new File([await fillDocx(pack.forms.claim, P.claimFields(me, c))], `Giay de nghi boi thuong ${stamp(c)}.docx`, { type: DOCX }); }

async function evidence(c) {
  const files = await H.filesOf(c);
  if (!files.length) return null;
  const bytes = await X.bundle(files);
  return new File([bytes], `Chung tu ${stamp(c)}.pdf`, { type: 'application/pdf' });
}

/* ---------- Hành động ---------- */
const save = async (c) => { const saved = await db.put('claims', c); await H.reload(); return saved; };
export const acts = {
  async 'pj-switch'(el) { await db.setKV('ins', el.dataset.to === 'pjico' ? 'pjico' : ''); H.S.ins = el.dataset.to === 'pjico' ? 'pjico' : ''; H.go(H.S.ins ? '#/pj' : '#/'); },
  'pj-new': () => { if (!pack) return H.go('#/pj'); draft = newDraft(); H.go('#/pj/moi'); },
  'pj-edit': (el) => { draft = structuredClone(byId(el.dataset.id)); draft.files ||= []; draft.invoices ||= []; H.go('#/pj/moi'); },
  'pj-add-item': () => { sync(); draft.items.push({ name: '', amount: 0, cat: 'other' }); return redraw(); },
  'pj-del-item': (el) => { sync(); draft.items.splice(+el.dataset.i, 1); return redraw(); },
  'pj-del-file': (el) => { sync(); draft.files.splice(+el.dataset.i, 1); return redraw(); },
  'pj-recalc': () => { sync(); return redraw(); },
  async 'pj-ocr'() {
    sync();
    const files = (await H.filesOf(draft)).filter((f) => /^image\/|pdf$/.test(f.type));
    if (!files.length) return H.toast('Chỉ đọc được ảnh hoặc PDF');
    let found = 0;
    for (let i = 0; i < files.length; i++) {
      H.toast(`Đang đọc tệp ${i + 1}/${files.length}… lần đầu có thể mất vài phút`, 0);
      const r = ocr.parseDocument(await ocr.readText(files[i].blob), []);
      found += r.items.length; applyRead(r);
    }
    draft.ocrNote = found ? 'Máy có thể đọc sai. Đối chiếu từng dòng với bản giấy.' : 'Máy chưa tách được dòng nào. Hãy nhập tay hoặc bấm "Nhờ Claude đọc".';
    H.toast('Đọc xong'); return redraw();
  },
  async 'pj-claude'() {
    sync(); draft.showClaude = true; await redraw();
    try { await navigator.clipboard.writeText(ocr.CLAUDE_PROMPT); H.toast('Đã chép câu lệnh'); } catch { $('#reply').value = ocr.CLAUDE_PROMPT; }
  },
  'pj-reply': () => { const t = $('#reply').value; sync(); applyRead(ocr.parseClaudeReply(t)); draft.showClaude = false; return redraw(); },
  async 'pj-docx'(el) { await X.save(await claimDoc(byId(el.dataset.id)), `Giay de nghi boi thuong ${stamp(byId(el.dataset.id))}.docx`); },
  async 'pj-prepare'(el) {
    const c = byId(el.dataset.id);
    H.toast('Đang tạo tệp…', 0);
    const files = [await evidence(c), c.signed ? null : await claimDoc(c)].filter(Boolean);
    ready = { id: c.id, files, total: files.reduce((s, f) => s + f.size, 0) };
    await redraw();
    H.toast(c.signed ? 'Đã tạo tệp' : 'Đã tạo tệp. Lưu ý giấy đề nghị này CHƯA ký', 6000);
  },
  // Gọi chia sẻ ngay khi bấm, không chờ gì trước đó, nếu không điện thoại sẽ chặn.
  async 'pj-share'() {
    const data = { files: ready.files, title: P.emailSubject(me) };
    if (!navigator.canShare?.(data)) return H.toast('Máy không chia sẻ được các tệp này. Hãy bấm "Lưu tệp về máy" rồi đính kèm vào email', 7000);
    navigator.clipboard?.writeText(P.emailSubject(me)).catch(() => {});
    try { await navigator.share(data); } catch (e) { if (e.name !== 'AbortError') throw e; }
  },
  async 'pj-save-files'() { for (const f of ready.files) { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; document.body.append(a); a.click(); a.remove(); await new Promise((ok) => setTimeout(ok, 700)); } },
  async 'pj-copy'(el) { await navigator.clipboard.writeText(el.dataset.text); H.toast('Đã chép'); },
  'pj-related': (el) => {
    const c = byId(el.dataset.id), list = E.related(c, [...claims(), ...H.S.claims]);
    $('#related').innerHTML = list.map((x) => (x.ins === 'pjico' ? claimCard(x) : `<a class="card" href="#/hoso/${x.id}"><strong>${esc(x.diagnosis)}</strong><span class="small">${viDate(x.date)} · Bảo Việt</span></a>`)).join('') || '<p class="small">Chưa thấy hồ sơ cũ liên quan.</p>';
  },
  async 'pj-del'(el) { if (!confirm('Xóa hồ sơ này?')) return; await db.remove('claims', el.dataset.id); await H.reload(); H.go('#/pj/hs'); },
  async 'pj-lang'(el) { lang = el.dataset.to; await db.setKV('pjLang', lang); return redraw(); },
  'pj-list': (el) => { clinic.list = el.dataset.to; clinic.city = el.dataset.to === 'excluded' ? '' : 'Ho Chi Minh'; return redraw(); },
  'pj-remind': () => X.calendar([-14, -7, -2].map((n) => ({ date: addDays(me.deadline, n), title: `Còn ${-n} ngày nộp hồ sơ bảo hiểm` })).filter((e) => e.date >= H.today()).concat({ date: me.deadline, title: 'Hôm nay là hạn nộp hồ sơ bảo hiểm' })),
  async 'pj-excel'() {
    const { results } = calc();
    const rows = [...claims()].sort((a, b) => a.date.localeCompare(b.date)).map((c) => { const r = results[c.id] || {}; return [viDate(c.date), P.PTYPES[c.type], c.facility || '', c.diagnosis || '', r.claimed || 0, r.estimate || 0, c.status === 'paid' ? +c.paidAmount || 0 : '', X.STATUS[c.status || 'draft']]; });
    await X.excel('Chi phi PJICO.xlsx', [{ name: 'PJICO', head: ['Ngày', 'Loại', 'Cơ sở', 'Chẩn đoán', 'Tổng chi phí', 'Tạm tính', 'Thực trả', 'Trạng thái'], rows }]);
  },
};
export const submits = {
  async 'pj-claim'() {
    sync();
    const { showClaude, ocrNote, ...c } = draft;
    c.items = c.items.filter((i) => i.name || i.amount);
    c.createdAt ||= new Date().toISOString();
    const saved = await save(c);
    draft = null; ready = null; H.go('#/pj/hs/' + saved.id); H.toast('Đã lưu');
  },
  async 'pj-status'(f) {
    const v = H.formData(f);
    if (v.status === 'paid' && v.paidAmount === '') return H.toast('Nhập số tiền thực trả');
    await save({ ...byId(f.dataset.id), ...v, paidAmount: v.paidAmount === '' ? '' : digits(v.paidAmount) });
    await H.render(); H.toast('Đã cập nhật');
  },
  async 'pj-profile'(f) { me = H.formData(f); await db.setKV('pjicoProfile', me); await H.render(); H.toast('Đã lưu trên máy'); },
  async 'pj-accident'(f) {
    const c = await save({ ...byId(f.dataset.id), tn: H.formData(f) });
    await X.save(await fillDocx(pack.forms.accident, P.accidentFields(me, c)), `Tuong trinh tai nan ${stamp(c)}.docx`);
    H.toast('Đã lưu. In ra, ký và xin xác nhận');
  },
  async 'pj-ask'(f) {
    const q = H.formData(f).q.trim();
    if (!q) return H.toast('Hãy gõ câu hỏi');
    const text = `Tôi hỏi về bảo hiểm sức khỏe PJICO (Fullerton Health xử lý bồi thường). Trả lời ngắn gọn, nói rõ chỗ nào dữ liệu không nêu.\n\nCâu hỏi: ${q}\n\nQuyền lợi:\n${pack.benefits.map((b) => `- ${b.vi}: ${b.v}`).join('\n')}\n\nQuy trình:\n${PROCESS.map(([t, a]) => `- ${t}: ${a}`).join('\n')}`;
    try { await navigator.clipboard.writeText(text); H.toast('Đã chép. Mở Claude và dán vào ô chat', 6000); window.open('https://claude.ai/new', '_blank', 'noopener'); } catch { $('#answer').textContent = text; }
  },
};
export const changes = {
  async 'pj-files'(el) { const added = await H.addFiles(el.files); sync(); draft.files.push(...added); ready = null; return redraw(); },
  async 'pj-doc'(el) {
    const c = byId(el.dataset.id), d = P.docList(c)[+el.dataset.i], set = new Set(c.checked || []);
    el.checked ? set.add(d) : set.delete(d); ready = null;
    await save({ ...c, checked: [...set] }); return redraw();
  },
  async 'pj-signed'(el) { ready = null; await save({ ...byId(el.dataset.id), signed: el.checked }); return redraw(); },
  'pj-city': (el) => { clinic.city = el.value; $('#pj-clinics').innerHTML = clinicResults(); },
};
export function input(el) {
  if (el.dataset.pj === 'q') $('#pj-benefits').innerHTML = searchResults(el.value);
  if (el.dataset.pj === 'clinic') { clinic.q = el.value; $('#pj-clinics').innerHTML = clinicResults(); }
}
export function onFormChange(target) { if (target.closest('form[data-submit="pj-claim"]') && target.matches('select, input[type=checkbox], input[type=date]')) { sync(); redraw(); } }
