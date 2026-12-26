// Giao diện.
import * as db from './db.js';
import * as E from './engine.js';
import * as ocr from './ocr.js';
import * as X from './export.js';
import * as A from './extras.js';
import * as C from './clinics.js';
import * as PJ from './pjico.js';
import * as SM from './smart.js';

export const VERSION = '1.5.0';
const { money, viDate, TYPES, CONDITIONS, CATS } = E;
const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const view = $('#view');
const S = { pack: null, members: [], claims: [], bhyt: [], who: '', draft: null, locked: false, asked: {} };
const RELATIONS = { self: 'Bản thân', spouse: 'Vợ/chồng', child: 'Con', parent: 'Bố/mẹ' };

function toast(msg, ms = 3500) { const t = $('#toast'); t.textContent = msg; t.style.display = 'block'; clearTimeout(t._h); if (ms) t._h = setTimeout(() => (t.style.display = 'none'), ms); }
const go = (hash) => { if (location.hash === hash) render(); else location.hash = hash; };
async function reload() {
  S.pack = await db.getKV('pack', null);
  S.members = (await db.live('members')).sort((a, b) => (a.order || 0) - (b.order || 0));
  const all = await db.live('claims');
  S.claims = all.filter((c) => c.ins !== 'pjico'); // hạn mức Bảo Việt không tính hồ sơ PJICO
  S.pj = all.filter((c) => c.ins === 'pjico');
  S.ins = await db.getKV('ins', '');
  await PJ.load();
  S.bhyt = await db.live('bhyt');
  S.who = await db.getKV('who', '');
}
const member = (id) => S.members.find((m) => m.id === id);
const computed = {};
function calc(m) { return (computed[m.id] ||= E.computeMember(S.pack, m, S.claims)); }
const resetCalc = () => Object.keys(computed).forEach((k) => delete computed[k]);
const resultOf = (c) => { const m = member(c.memberId); return m && S.pack ? calc(m).results[c.id] : null; };
const opt = (obj, val) => Object.entries(obj).map(([k, v]) => `<option value="${k}" ${k === val ? 'selected' : ''}>${esc(v)}</option>`).join('');
const memberOpts = (val) => S.members.map((m) => `<option value="${m.id}" ${m.id === val ? 'selected' : ''}>${esc(m.name)}</option>`).join('');
const bar = (left, limit) => { const p = limit ? Math.round((left / limit) * 100) : 0; return `<div class="bar ${p < 35 ? 'low' : ''}" role="img" aria-label="Còn ${p}%"><i style="width:${p}%"></i></div>`; };
const field = (label, name, value = '', type = 'text', extra = '') => `<label>${label}<input name="${name}" type="${type}" value="${esc(value)}" ${extra}></label>`;
const check = (label, name, on) => `<label class="check"><input type="checkbox" name="${name}" ${on ? 'checked' : ''}> ${label}</label>`;
const formData = (f) => Object.fromEntries([...f.elements].filter((e) => e.name).map((e) => [e.name, e.type === 'checkbox' ? e.checked : e.value]));

/* ---------- Trang chủ ---------- */
function deadlines() {
  return S.claims.filter((c) => !c.history && (c.status || 'draft') === 'draft').map((c) => ({ c, due: E.addDays(c.endDate || c.date, S.pack?.claimDays || 365) })).sort((a, b) => a.due.localeCompare(b.due));
}
function home() {
  if (!S.pack || !S.members.length) return `<h1>Bắt đầu</h1>
    <div class="card"><strong>Bước 1. Nạp file gói quyền lợi ${S.pack ? '✓' : ''}</strong><p class="small">File "goi-quyen-loi-....json" được gửi kèm app. Không có file này app chưa biết hạn mức.</p><label>Chọn file<input type="file" data-change="pack" accept=".json,application/json"></label></div>
    <div class="card"><strong>Bước 2. Thêm người được bảo hiểm ${S.members.length ? '✓' : ''}</strong><a class="btn" href="#/nguoi/moi">Thêm người</a></div>
    <div class="card"><strong>Đã dùng app trên máy khác?</strong><p class="small">Khôi phục từ file sao lưu hoặc đồng bộ Google Drive.</p><a class="btn" href="#/caidat">Mở Cài đặt</a></div>`;
  const year = S.pack.start.slice(0, 4), dl = deadlines()[0];
  return `<div class="row"><h1>Gia đình</h1><a href="#/caidat">Cài đặt</a></div>
    <p class="small">Ngoại trú ${year}: tối đa ${money(S.pack.limits.outpatient)} mỗi người</p>
    <form data-submit="search"><label>Tra cứu quyền lợi<input name="q" placeholder="Gõ: vitamin, nhổ răng, sinh mổ…" enterkeyhint="search"></label></form>
    <button class="primary" data-act="new">Chụp hóa đơn / đơn thuốc</button>
    ${S.members.map((m) => {
      const used = calc(m).used.outpatient || 0, L = S.pack.limits.outpatient, el = E.eligibility(S.pack, m, 'common', today()), warn = E.ageWarning(S.pack, m);
      return `<a class="card" style="text-decoration:none" href="#/nguoi/${m.id}"><div class="row"><strong>${esc(m.name)}</strong><strong class="${L - used < L * 0.35 ? 'orange' : ''}">còn ${money(L - used)}</strong></div>${bar(L - used, L)}<p class="small">${warn ? `<span class="red">${esc(warn)}</span>` : today() < el.from ? `Khám bệnh thường được trả từ ${viDate(el.from)}` : used ? 'Đã dùng ' + money(used) : 'Chưa sử dụng'}</p></a>`;
    }).join('')}
    ${dl ? `<a class="card" style="text-decoration:none" href="#/hoso/${dl.c.id}"><div class="row"><span>Hạn nộp hồ sơ gần nhất</span><strong class="orange">${viDate(dl.due)}</strong></div><p class="small">${deadlines().length} hồ sơ chưa nộp</p></a>` : ''}
    <a class="btn" href="#/hoi">Hỏi trước khi đi khám</a>
    <a class="btn" href="#/pk">Phòng khám bảo lãnh</a>`;
}

/* ---------- Người ---------- */
function memberPage(id) {
  const m = member(id);
  if (!m || !S.pack) return memberForm(id);
  const { used, results } = calc(m), rows = E.limitRows(S.pack, used), main = ['outpatient', 'inpatient', 'dental', 'nasal', 'accident'];
  const mine = S.claims.filter((c) => c.memberId === id && !c.history).sort((a, b) => b.date.localeCompare(a.date));
  const paid = mine.filter((c) => c.status === 'paid').reduce((s, c) => s + (+c.paidAmount || 0), 0);
  const pending = mine.reduce((s, c) => s + (results[c.id]?.pending ? results[c.id].estimate : 0), 0);
  const line = (r) => `<div class="card"><div class="row"><span>${r.label}</span><strong>${r.unit === 'day' ? `còn ${r.left}/${r.limit} ngày` : 'còn ' + money(r.left)}</strong></div>${bar(r.left, r.limit)}${r.note ? `<p class="small">${r.note}</p>` : ''}</div>`;
  return `<div class="row"><h1>${esc(m.name)}</h1><a href="#/nguoi/${id}/sua">Sửa</a></div>
    ${E.ageWarning(S.pack, m) ? `<div class="card red">${esc(E.ageWarning(S.pack, m))}</div>` : ''}
    <div class="card"><div class="row"><span>Đã được Bảo Việt trả</span><strong class="green">${money(paid)}</strong></div><div class="row"><span>Đang chờ, tạm tính</span><strong class="orange">${money(pending)}</strong></div></div>
    ${rows.filter((r) => main.includes(r.key) || r.used).map(line).join('')}
    <details><summary>Xem tất cả hạn mức</summary><div style="display:flex;flex-direction:column;gap:10px">${rows.filter((r) => !main.includes(r.key) && !r.used).map(line).join('')}</div></details>
    <h2>Các lần khám trong năm</h2>${mine.map(claimCard).join('') || '<p class="small">Chưa có.</p>'}
    <button class="primary" data-act="new" data-id="${id}">Thêm chứng từ</button>`;
}
function memberForm(id) {
  const m = member(id) || { relation: S.members.length ? 'child' : 'self' };
  return `<h1>${m.id ? 'Sửa thông tin' : 'Thêm người'}</h1>
    <form class="card" data-submit="member" data-id="${m.id || ''}">
    ${field('Tên gọi trong app', 'name', m.name, 'text', 'required')}
    ${field('Họ tên đầy đủ (để nhận ra trên chứng từ)', 'fullName', m.fullName)}
    <label>Quan hệ<select name="relation">${opt(RELATIONS, m.relation)}</select></label>
    ${field('Ngày sinh', 'dob', m.dob, 'date')}
    ${field('Ngày bắt đầu được bảo hiểm (để trống = đầu hợp đồng)', 'start', m.start, 'date')}
    ${field('Số thẻ bảo lãnh (nếu có)', 'cardNo', m.cardNo)}
    <button class="primary">Lưu</button></form>
    ${m.id ? `<button class="danger" data-act="del-member" data-id="${m.id}">Xóa người này</button>` : ''}`;
}

/* ---------- Hồ sơ khám ---------- */
const claimCard = (c) => {
  const r = resultOf(c);
  return `<a class="card" style="text-decoration:none" href="#/hoso/${c.id}"><div class="row"><strong>${esc(c.diagnosis || TYPES[c.type])}</strong><span>${viDate(c.date)}</span></div><p class="small">${esc(member(c.memberId)?.name)} · ${esc(c.facility || '')}</p>${c.history ? '<p class="small">Hồ sơ cũ, không trừ hạn mức</p>' : `<div class="row small"><span>${X.STATUS[c.status || 'draft']}</span><strong>${r ? money(r.counted) : ''}</strong></div>`}</a>`;
};
const newDraft = (memberId, extra = {}) => ({ id: '', memberId: memberId || S.members[0]?.id, date: today(), type: 'outpatient', condition: 'common', facility: '', facilityKind: 'private', diagnosis: '', items: [], status: 'draft', files: [], hasPrescription: false, ...extra });
const docList = (c) => S.pack.documents[c.condition === 'accident' ? 'accident' : c.type] || S.pack.documents[c.type === 'inpatient' ? 'inpatient' : 'outpatient'];

function claimForm() {
  const c = S.draft;
  if (!c) return home();
  const preview = S.pack && !c.history ? E.computeMember(S.pack, member(c.memberId), [...S.claims.filter((x) => x.id !== c.id), { ...c, id: c.id || 'xem-truoc', createdAt: c.createdAt || '9' }]).results[c.id || 'xem-truoc'] : null;
  const itemRow = (it, i) => {
    const j = preview?.lines[i];
    return `<div class="item" data-item="${i}"><div class="grid2"><input aria-label="Tên" data-f="name" value="${esc(it.name)}" placeholder="Tên thuốc / dịch vụ" style="grid-column:1/-1"><input aria-label="Số tiền" data-f="amount" inputmode="numeric" value="${it.amount || ''}" placeholder="Số tiền"><select aria-label="Loại" data-f="cat">${opt(CATS, it.cat)}</select></div>
      ${j ? `<p class="small ${{ pay: 'green', deny: 'red', review: 'orange' }[j.d]}">${{ pay: 'Được trả', deny: 'Không trả', review: 'Cần xác nhận' }[j.d]}: ${esc(j.why)}</p>` : ''}
      <div class="grid2"><select aria-label="Quyết định" data-f="decision">${opt({ '': 'Theo app', pay: 'Tôi xác nhận: được trả', deny: 'Không trả' }, it.decision || '')}</select><button type="button" class="danger" data-act="del-item" data-i="${i}">Xóa dòng</button></div>
      <label class="check"><input type="checkbox" data-f="noInvoice" ${it.noInvoice ? 'checked' : ''}> Dòng này không có hóa đơn GTGT</label></div>`;
  };
  return `<h1>${c.history ? 'Hồ sơ bệnh sử cũ' : 'Kiểm tra chứng từ'}</h1>
    <div class="card"><strong>1. Thêm ảnh hoặc tệp</strong><label>Chụp ảnh<input type="file" accept="image/*" capture="environment" data-change="files"></label><label>Chọn từ máy (ảnh, PDF, Word, Excel, CSV)<input type="file" multiple accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx,.csv" data-change="files"></label>
      ${c.files.map((f) => `<div class="row small"><span>${esc(f.name)}</span><a href="#" data-act="open-file" data-id="${f.id}">Xem</a></div>`).join('')}
      ${c.files.length ? '<button type="button" class="primary" data-act="ocr">Đọc chữ trên máy</button><button type="button" data-act="ask-claude">Nhờ Claude đọc</button>' : ''}
      ${c.showClaude ? '<p class="small">Đã chép câu lệnh. Mở Claude, đính kèm ảnh, dán câu lệnh, gửi. Rồi chép câu trả lời dán vào đây:</p><textarea id="reply" aria-label="Câu trả lời của Claude"></textarea><button type="button" data-act="use-reply">Dùng kết quả này</button>' : ''}
      ${c.ocrNote ? `<p class="small orange">${esc(c.ocrNote)}</p>` : ''}</div>
    <form class="card" data-submit="claim"><strong>2. Thông tin lần khám</strong>
      <label>Người khám<select name="memberId">${memberOpts(c.memberId)}</select></label>
      <div class="grid2">${field('Ngày khám / nhập viện', 'date', c.date, 'date', 'required')}<label>Hình thức<select name="type">${opt(TYPES, c.type)}</select></label></div>
      ${c.type === 'inpatient' ? field('Ngày ra viện', 'endDate', c.endDate, 'date') : ''}
      <label>Loại bệnh<select name="condition">${opt(CONDITIONS, c.condition)}</select></label>
      ${field('Bệnh viện / phòng khám / nhà thuốc', 'facility', c.facility)}
      <label>Loại cơ sở<select name="facilityKind">${opt({ private: 'Tư nhân', public: 'Công lập (khoa thường)', service: 'Công lập (khoa dịch vụ)' }, c.facilityKind)}</select></label>
      ${field('Chẩn đoán', 'diagnosis', c.diagnosis)}
      ${check('Có đơn thuốc / chỉ định của bác sĩ', 'hasPrescription', c.hasPrescription)}
      ${check('Cả lần khám không có hóa đơn GTGT', 'noInvoice', c.noInvoice)}
      <div class="grid2">${field('BHYT đã trả (đ)', 'bhytPaid', c.bhytPaid || '', 'text', 'inputmode="numeric"')}${field('BHYT trả bao nhiêu %', 'bhytPercent', c.bhytPercent || '', 'text', 'inputmode="numeric"')}</div>
      ${c.condition === 'birth' ? check('Sinh mổ', 'cesarean', c.cesarean) : ''}
      <strong>3. Các dòng chi phí</strong>${c.items.map(itemRow).join('')}
      <button type="button" data-act="add-item">Thêm dòng</button>
      <label>Kết quả xét nghiệm, chẩn đoán hình ảnh<textarea name="results">${esc(c.results)}</textarea></label>
      <label>Ghi chú<textarea name="notes">${esc(c.notes)}</textarea></label>
      ${preview ? `<div class="row"><span>Tổng chi phí</span><strong>${money(preview.claimed)}</strong></div><div class="row"><span>Tạm tính được trả</span><strong class="green">${money(preview.estimate)}</strong></div>${preview.review ? `<p class="small orange">Chưa tính ${money(preview.review)} đang cần xác nhận</p>` : ''}${[...preview.warnings, ...preview.caps].map((w) => `<p class="small orange">${esc(w)}</p>`).join('')}` : ''}
      <button type="button" data-act="recalc">Tính lại</button>
      <button class="primary">Đúng, lưu</button></form>`;
}

const gcal = (d) => `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent('Còn 30 ngày nộp hồ sơ bảo hiểm')}&dates=${d.replace(/-/g, '')}/${E.addDays(d, 1).replace(/-/g, '')}`;
function claimPage(id) {
  const c = S.claims.find((x) => x.id === id);
  if (!c) return records();
  const m = member(c.memberId), r = resultOf(c);
  return `<h1>${esc(c.diagnosis || TYPES[c.type])}</h1>
    <p class="small">${esc(m?.name)} · ${viDate(c.date)} · ${esc(c.facility)}${c.createdBy ? ' · nhập bởi ' + esc(c.createdBy) : ''}</p>
    <button class="primary" data-act="related" data-id="${id}">Xem lịch sử bệnh án liên quan</button><div id="related" style="display:flex;flex-direction:column;gap:10px"></div>
    ${r ? `<div class="card">${r.lines.map((l) => `<div class="item"><div class="row"><span>${esc(l.name)}</span><strong>${money(l.amount)}</strong></div><p class="small ${{ pay: 'green', deny: 'red', review: 'orange' }[l.d]}">${esc(l.why)}</p></div>`).join('')}<div class="row"><span>Tổng</span><strong>${money(r.claimed)}</strong></div><div class="row"><span>Tạm tính được trả</span><strong class="green">${money(r.estimate)}</strong></div>${r.allowance ? `<div class="row"><span>Trợ cấp được thêm (ước tính)</span><strong class="green">${money(r.allowance)}</strong></div>` : ''}${[...r.warnings, ...r.caps].map((w) => `<p class="small orange">${esc(w)}</p>`).join('')}</div>` : ''}
    ${c.results || c.notes ? `<div class="card"><pre>${esc([c.results, c.notes].filter(Boolean).join('\n\n'))}</pre></div>` : ''}
    ${c.files?.length ? `<div class="card"><strong>Chứng từ</strong>${c.files.map((f) => `<div class="row"><span>${esc(f.name)}</span><a href="#" data-act="open-file" data-id="${f.id}">Xem</a></div>`).join('')}</div>` : ''}
    ${r ? `<form class="card" data-submit="status" data-id="${id}"><strong>Trạng thái bồi thường</strong><select name="status" aria-label="Trạng thái">${opt(X.STATUS, c.status || 'draft')}</select>${field('Ngày nộp', 'submittedDate', c.submittedDate, 'date')}${field('Số tiền Bảo Việt thực trả (đ)', 'paidAmount', c.paidAmount ?? '', 'text', 'inputmode="numeric"')}<button class="primary">Cập nhật</button></form>
    <div class="card"><strong>Giấy tờ cần có</strong>${docList(c).map((d, i) => `<label class="check"><input type="checkbox" data-change="doc" data-id="${id}" data-i="${i}" ${c.checked?.includes(d) ? 'checked' : ''}> ${esc(d)}</label>`).join('')}<button data-act="dossier" data-id="${id}">Xuất hồ sơ PDF</button>${(c.status || 'draft') === 'draft' ? `<button data-act="remind" data-id="${id}">Nhắc hạn nộp (file Lịch)</button><a class="btn" target="_blank" rel="noopener" href="${gcal(E.addDays(E.addDays(c.endDate || c.date, S.pack.claimDays), -30))}">Nhắc hạn trong Google Lịch</a>` : ''}</div>` : ''}
    <button data-act="edit" data-id="${id}">Sửa</button><button class="danger" data-act="del-claim" data-id="${id}">Xóa hồ sơ</button>`;
}

function records() {
  const f = S.filter || {};
  let list = S.claims.filter((c) => (!f.who || c.memberId === f.who) && (!f.q || E.norm([c.diagnosis, c.facility, c.results, c.notes, ...(c.items || []).map((i) => i.name)].join(' ')).includes(E.norm(f.q)))).sort((a, b) => b.date.localeCompare(a.date));
  const group = f.group || 'date';
  const keyOf = (c) => (group === 'facility' ? c.facility || 'Chưa ghi cơ sở' : group === 'disease' ? E.groupOf(c.diagnosis)[0] || 'Khác' : c.history ? 'Bệnh sử cũ' : 'Năm ' + c.date.slice(0, 4));
  const groups = list.reduce((g, c) => ((g[keyOf(c)] ||= []).push(c), g), {});
  return `<h1>Hồ sơ bệnh án</h1>
    <form data-submit="filter" class="card"><div class="grid2"><select name="who" aria-label="Người"><option value="">Tất cả mọi người</option>${memberOpts(f.who)}</select><select name="group" aria-label="Xếp theo">${opt({ date: 'Theo lần khám', facility: 'Theo bệnh viện', disease: 'Theo nhóm bệnh' }, group)}</select></div><input name="q" aria-label="Tìm" placeholder="Tìm bệnh, thuốc, bệnh viện…" value="${esc(f.q)}"><button>Lọc</button></form>
    ${Object.entries(groups).map(([k, v]) => `<h2>${esc(k)}</h2>${v.map(claimCard).join('')}`).join('') || '<p class="small">Chưa có hồ sơ.</p>'}
    <button data-act="new-history">Thêm hồ sơ cũ (không trừ hạn mức)</button>
    <button data-act="history-pdf">Xuất bệnh sử ra PDF (chọn một người ở trên)</button>
    <button data-act="excel">Xuất chi phí ra Excel</button>`;
}

/* ---------- Định nghĩa ---------- */
const hitAll = (q) => { const words = E.norm(q).split(' ').filter(Boolean); return (s) => { const t = ' ' + E.norm(s).replace(/[^a-z0-9]+/g, ' ') + ' '; return words.every((w) => t.includes(' ' + w)); }; };
const pageBtn = (p) => (S.pack.pages?.[p] ? `<button type="button" data-act="rulepage" data-p="${p}">Xem trang gốc (trang ${p})</button>` : '');
const defCard = (d, open) => `<details class="card" ${open ? 'open' : ''}><summary>${d.n}. ${esc(d.t)}</summary><p>${esc(d.a)}</p>${pageBtn(d.p)}</details>`;
const hotCard = (h) => `<div class="card"><strong class="orange">${esc(h.t)}</strong><span>${esc(h.a)}</span><p class="small">${esc(h.self)}</p><p class="small"><b>${esc(h.rel)}</b></p>${pageBtn(h.p)}</div>`;
function defResults(q) {
  if (!q) return S.pack.definitions.map((d) => defCard(d)).join('');
  const hit = hitAll(q), name = S.pack.definitions.filter((d) => hit(d.t)), rest = S.pack.definitions.filter((d) => !name.includes(d) && hit(d.a));
  return [...name, ...rest].map((d, i) => defCard(d, i === 0)).join('') || '<div class="card">Không có định nghĩa nào chứa từ này.</div>';
}
function defPage() {
  if (!S.pack) return home();
  if (!S.pack.definitions) return '<h1>Định nghĩa</h1><div class="card">File gói quyền lợi đang dùng là bản cũ. Vào <a href="#/caidat">Cài đặt</a>, chọn "Nạp file gói mới" và chọn file gói bản 2.</div>';
  return `<h1>Định nghĩa</h1><p class="small">Theo Quy tắc 6028. Câu chữ có rút gọn, khi tranh chấp hãy xem trang gốc.</p>
    <h2>Cần lưu ý</h2>${S.pack.hot.map(hotCard).join('')}
    <h2>Cả ${S.pack.definitions.length} định nghĩa</h2><label>Tìm<input data-defq placeholder="Gõ: nội trú, lần khám, tai nạn…" enterkeyhint="search"></label><div id="def-list">${defResults('')}</div>`;
}

/* ---------- Tra cứu, hỏi trước khi khám, AI ---------- */
function search() {
  if (!S.pack) return home();
  const q = S.q || '', sm = SM.parse(q), hit = sm.test;
  const topics = q ? S.pack.topics.filter((t) => hit(t.t + ' ' + t.a + ' ' + t.k)) : S.pack.topics;
  const excl = q ? S.pack.exclusions.filter((e) => hit(e.text)) : [];
  const inArea = (c) => (c.area === C.filter.area ? 0 : 1);
  const found = q ? C.find(q).sort((a, b) => inArea(a) - inArea(b)).slice(0, 15) : [];
  const defs = q ? (S.pack.definitions || []).filter((d) => hit(d.t)) : [];
  const clinics = q && !C.data && S.clinics ? S.clinics.filter((c) => sm.clinic(c)).slice(0, 15) : [];
  const V = { yes: ['Được trả', 'green'], no: ['Không trả', 'red'], cond: ['Có điều kiện', 'orange'], info: ['Thông tin', ''] };
  return `<h1>Tra cứu</h1>
    <form data-submit="search"><label>Tìm mọi thứ, rồi bấm tìm trên bàn phím<input name="q" value="${esc(q)}" placeholder="Ví dụ: khám mắt, sinh mổ, nộp hồ sơ" enterkeyhint="search"></label></form>
    ${q && sm.concepts.length ? `<p class="small">${esc(SM.explain(sm))}</p>` : ''}
    <a class="btn" href="#/hoi">Hỏi trước khi đi khám</a>
    <a class="btn" href="#/dn">Định nghĩa · Bệnh có sẵn, bệnh đặc biệt</a>
    ${defs.length ? '<h2>Định nghĩa</h2>' + defs.map((d, i) => defCard(d, i === 0)).join('') : ''}
    ${topics.map((t) => `<div class="card"><strong>${esc(t.t)}</strong><span class="small ${V[t.v][1]}">${V[t.v][0]}</span><span>${esc(t.a)}</span><p class="small">${esc(t.s)}</p></div>`).join('')}
    ${excl.length ? '<h2>Điểm loại trừ liên quan</h2>' + excl.map((e) => `<div class="card"><strong class="red">Loại trừ ${e.n}</strong><span>${esc(e.text)}</span></div>`).join('') : ''}
    ${clinics.length ? `<h2>Trong danh sách phòng khám đã nạp</h2><div class="card">${clinics.map((c) => `<span>${esc(c)}</span>`).join('')}</div>` : ''}
    ${found.length ? '<h2>Phòng khám bảo lãnh</h2>' + found.map(C.card).join('') : ''}
    ${q && !defs.length && !topics.length && !excl.length && !found.length ? '<div class="card">Không thấy trong bộ quy định. Hãy hỏi thêm bên dưới hoặc hỏi Bảo Việt.</div>' : ''}
    <details><summary>Cả 38 điểm loại trừ</summary><div class="card">${S.pack.exclusions.map((e) => `<p class="small"><b>${e.n}.</b> ${esc(e.text)}</p>`).join('')}</div></details>
    <form class="card" data-submit="ai"><strong>Hỏi AI</strong><label>Câu hỏi (không ghi tên, bệnh án)<textarea name="q">${esc(q)}</textarea></label><button name="go" value="claude">Hỏi Claude (chép câu hỏi)</button><button name="go" value="free">Hỏi AI miễn phí trong app</button><pre id="answer"></pre></form>
    <a class="btn" href="#/pk">Danh sách phòng khám bảo lãnh</a>`;
}
function ask() {
  if (!S.pack || !S.members.length) return home();
  const a = { memberId: S.members[0].id, type: 'outpatient', condition: 'common', date: today() < S.pack.start ? S.pack.start : today(), dx: '', ...S.asked };
  const m = member(a.memberId), el = E.eligibility(S.pack, m, a.condition, a.date), dx = E.screenDiagnosis(a.dx);
  const rows = E.limitRows(S.pack, calc(m).used), keys = a.condition === 'accident' ? ['accident'] : { outpatient: ['outpatient'], dental: ['dental', 'scaling', 'outpatient'], inpatient: ['inpatient', 'hosp', 'surgery'], antenatal: ['antenatal', 'outpatient'], maternityOut: ['maternityOut', 'outpatient'], physio: ['physioDays', 'outpatient'] }[a.type];
  return `<h1>Hỏi trước khi đi khám</h1>
    <form class="card" data-submit="ask"><label>Ai khám<select name="memberId">${memberOpts(a.memberId)}</select></label><label>Hình thức<select name="type">${opt(TYPES, a.type)}</select></label><label>Loại bệnh<select name="condition">${opt(CONDITIONS, a.condition)}</select></label>${field('Ngày đi', 'date', a.date, 'date')}${field('Bệnh hoặc dịch vụ (nếu biết)', 'dx', a.dx)}<button class="primary">Kiểm tra</button></form>
    <div class="card"><strong class="${el.ok ? 'green' : 'red'}">${el.ok ? 'Đã qua thời gian chờ' : esc(el.reason)}</strong>${dx.special.length ? `<p class="small orange">"${esc(dx.special.join(', '))}" thuộc nhóm bệnh đặc biệt (định nghĩa 7). ${m.relation === 'self' ? 'Nhân viên không phải chờ khi khám, nằm viện.' : 'Người thân chờ 365 ngày.'}</p>` : ''}${dx.wait37.length ? `<p class="small orange">"${esc(dx.wait37.join(', '))}" thuộc danh mục chờ 365 ngày (loại trừ số 37). ${m.relation === 'self' ? 'Nhân viên không phải chờ khi khám, nằm viện.' : 'Người thân chờ 365 ngày.'}</p>` : ''}${a.dx && m.relation !== 'self' ? '<p class="small">Nếu bệnh này đã được chẩn đoán trước ngày hiệu lực, hoặc có dấu hiệu trong 36 tháng trước đó, thì là <a href="#/dn">bệnh có sẵn</a> (chờ 365 ngày).</p>' : ''}${dx.exclusions.map((n) => `<p class="small red">Loại trừ ${n}: ${esc(S.pack.exclusions[n - 1].text)}</p>`).join('')}
    ${rows.filter((r) => keys.includes(r.key)).map((r) => `<div class="row"><span>${r.label}</span><strong>${r.unit === 'day' ? r.left + ' ngày' : money(r.left)}</strong></div>`).join('')}${a.type === 'dental' ? '<p class="small">TP.HCM, Hà Nội: khoa răng bệnh viện hoặc nha khoa trong hệ thống bảo lãnh.</p>' : ''}</div>
    <div class="card"><strong>Cần mang về</strong>${docList(a).map((d) => `<span>• ${esc(d)}</span>`).join('')}</div>
    <div class="card"><strong>Trình tự</strong><span>1. ${a.type === 'inpatient' ? 'Đưa thẻ bảo lãnh và CCCD/giấy khai sinh tại bệnh viện trong hệ thống.' : 'Khám, nhờ bác sĩ ghi rõ chẩn đoán trên đơn.'}</span><span>2. Lấy hóa đơn điện tử ngay khi trả tiền.</span><span>3. Chụp toàn bộ giấy tờ vào app.</span><span>4. Nộp Bảo Việt trong 1 năm (từ 3.000.000đ trở xuống nộp được qua BaoViet Direct).</span></div>`;
}

/* ---------- BHYT nhà nước ---------- */
function bhytPage() {
  const list = S.bhyt.filter((b) => b.kind !== 'card').sort((a, b) => b.date.localeCompare(a.date));
  const years = [...new Set(list.map((b) => b.date.slice(0, 4)))];
  const edit = S.bhytEdit || {};
  return `<h1>BHYT nhà nước</h1><p class="small">Mục riêng, không tính vào hạn mức Bảo Việt</p>
    ${S.members.map((m) => { const c = S.bhyt.find((b) => b.id === 'card-' + m.id) || {}; return `<details class="card"><summary>${esc(m.name)} ${c.until ? `· thẻ ${c.until < today() ? '<span class="red">hết hạn</span>' : 'đến ' + viDate(c.until)}` : ''}</summary><form data-submit="card" data-id="${m.id}" style="display:flex;flex-direction:column;gap:8px">${field('Số thẻ', 'number', c.number)}${field('Nơi đăng ký khám ban đầu', 'place', c.place)}${field('Hạn thẻ', 'until', c.until, 'date')}<button>Lưu thẻ</button></form></details>`; }).join('')}
    ${years.map((y) => { const l = list.filter((b) => b.date.startsWith(y)), t = l.reduce((s, b) => s + (+b.total || 0), 0), p = l.reduce((s, b) => s + (+b.paid || 0), 0); return `<div class="card"><strong>Năm ${y}</strong><div class="row"><span>Số lần khám</span><strong>${l.length}</strong></div><div class="row"><span>Tổng chi phí</span><strong>${money(t)}</strong></div><div class="row"><span>BHYT thanh toán</span><strong class="green">${money(p)}</strong></div><div class="row"><span>Gia đình tự trả</span><strong>${money(t - p)}</strong></div></div>`; }).join('')}
    <form class="card" data-submit="bhyt" data-id="${edit.id || ''}"><strong>${edit.id ? 'Sửa lần khám' : 'Thêm lần khám BHYT'}</strong><label>Người khám<select name="memberId">${memberOpts(edit.memberId)}</select></label>${field('Ngày', 'date', edit.date || today(), 'date', 'required')}${field('Cơ sở khám', 'facility', edit.facility)}${field('Chẩn đoán', 'diagnosis', edit.diagnosis)}<div class="grid2">${field('Tổng chi phí (đ)', 'total', edit.total, 'text', 'inputmode="numeric"')}${field('BHYT trả (đ)', 'paid', edit.paid, 'text', 'inputmode="numeric"')}</div><label>Ảnh / tệp đính kèm<input type="file" name="attach" multiple></label><button class="primary">Lưu</button></form>
    ${list.map((b) => `<div class="card"><div class="row"><strong>${esc(b.diagnosis || 'Khám')}</strong><span>${viDate(b.date)}</span></div><p class="small">${esc(member(b.memberId)?.name)} · ${esc(b.facility)} · BHYT trả ${money(b.paid)}</p>${(b.files || []).map((f) => `<a href="#" data-act="open-file" data-id="${f.id}">${esc(f.name)}</a>`).join('')}<div class="grid2"><button data-act="edit-bhyt" data-id="${b.id}">Sửa</button><button class="danger" data-act="del-bhyt" data-id="${b.id}">Xóa</button></div></div>`).join('')}
    <button data-act="excel-bhyt">Xuất Excel chi phí BHYT</button>`;
}

/* ---------- Cài đặt ---------- */
async function settings() {
  const lock = await db.getKV('lock', {}), last = await db.getKV('lastSync', ''), lastBackup = await db.getKV('lastBackup', '');
  return `<h1>Cài đặt</h1>
    <div class="card"><strong>Người được bảo hiểm</strong>${S.members.map((m) => `<a href="#/nguoi/${m.id}/sua">${esc(m.name)} (${RELATIONS[m.relation]})</a>`).join('')}<a class="btn" href="#/nguoi/moi">Thêm người</a></div>
    <label class="card">Ai đang dùng máy này (ghi vào hồ sơ bạn nhập)<select data-change="who"><option value="">Chưa chọn</option>${S.members.filter((m) => ['self', 'spouse'].includes(m.relation)).map((m) => `<option ${S.who === m.name ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select></label>
    <div class="card"><strong>Gói quyền lợi</strong><p class="small">${S.pack ? esc(S.pack.name) : 'Chưa nạp'}</p><label>Nạp file gói mới<input type="file" data-change="pack" accept=".json,application/json"></label>${S.pack ? `<details><summary>Điểm cần hỏi lại Bảo Việt</summary>${S.pack.unclear.map((u) => `<p class="small">${esc(u)}</p>`).join('')}</details>` : ''}</div>
    <div class="card"><strong>Sao lưu</strong><p class="small">Lần gần nhất: ${lastBackup ? viDate(lastBackup.slice(0, 10)) : 'chưa có'}. File sao lưu chứa hồ sơ sức khỏe, không gửi cho người khác.</p><button data-act="backup">Tải file sao lưu</button><label>Khôi phục / gộp từ file<input type="file" data-change="restore" accept=".json,application/json"></label></div>
    <form class="card" data-submit="sync"><strong>Đồng bộ Google Drive</strong><p class="small">Hai máy đăng nhập cùng một tài khoản Google của gia đình. ${last ? 'Lần đồng bộ: ' + new Date(last).toLocaleString('vi-VN') : ''}</p>${field('Mã ứng dụng Google (Client ID)', 'clientId', await db.getKV('clientId', ''))}<button class="primary">Đồng bộ ngay</button></form>
    <form class="card" data-submit="lock"><strong>Khóa app</strong><p class="small">${lock.hash ? 'Đang bật khóa PIN' : 'Chưa bật'}${lock.cred ? ' và vân tay/khuôn mặt' : ''}</p>${field('Đặt PIN mới (ít nhất 4 số)', 'pin', '', 'password', 'inputmode="numeric" autocomplete="new-password"')}<button>Lưu PIN</button>${lock.hash ? '<button type="button" data-act="bio">Bật vân tay / khuôn mặt</button><button type="button" class="danger" data-act="unlock-off">Tắt khóa</button>' : ''}</form>
    <form class="card" data-submit="key"><strong>AI miễn phí trong app (tùy chọn)</strong><p class="small">Nội dung gửi lên gói miễn phí của Google có thể được người thật đọc. Chỉ hỏi quy định, không ghi tên hay bệnh án. Để trống là tắt.</p>${field('Khóa Gemini API', 'key', await db.getKV('aiKey', ''), 'password', 'autocomplete="off"')}<button>Lưu khóa</button></form>
    <div class="card"><strong>Phòng khám bảo lãnh</strong><a class="btn" href="#/pk">Mở danh sách của Bảo Việt</a><p class="small">${S.clinics?.length ? S.clinics.length + ' dòng đã nạp' : 'Ngoài ra có thể nạp file riêng (ví dụ danh sách HR gửi).'}</p><label>Nạp file Excel hoặc CSV<input type="file" data-change="clinics" accept=".xlsx,.csv"></label></div>
    <button data-act="remind-all">Đưa tất cả hạn nộp vào Lịch</button>
    <p class="small">Phiên bản ${VERSION}</p>`;
}

/* ---------- Khóa ---------- */
async function lockScreen() {
  const l = await db.getKV('lock', {});
  return `<h1>Sổ bảo hiểm</h1><form class="card" data-submit="unlock">${field('Nhập PIN', 'pin', '', 'password', 'inputmode="numeric" autocomplete="off" required')}<button class="primary">Mở</button></form>${l.cred ? '<button data-act="unlock-bio">Mở bằng vân tay / khuôn mặt</button>' : ''}`;
}

/* ---------- Điều hướng ---------- */
async function render() {
  const [, page = '', id, sub] = location.hash.split('/');
  resetCalc();
  let html;
  if (S.locked) html = await lockScreen();
  else if (page === 'nguoi') html = id === 'moi' ? memberForm() : sub === 'sua' ? memberForm(id) : memberPage(id);
  else if (page === 'chung-tu') html = claimForm();
  else if (page === 'hoso') html = id ? claimPage(id) : records();
  else if (page === 'tracuu') html = search();
  else if (page === 'hoi') html = ask();
  else if (page === 'dn') html = defPage();
  else if (page === 'bhyt') html = bhytPage();
  else if (page === 'pk') html = C.page();
  else if (page === 'caidat') html = await settings();
  else if (page === 'pj') html = PJ.render(id, sub);
  else html = PJ.switcher('bv') + home();
  view.innerHTML = html;
  if (page === 'pj' || (S.ins === 'pjico' && ['bhyt', 'caidat'].includes(page))) {
    $('#nav').innerHTML = S.locked ? '' : PJ.nav.map(([h, t]) => (h === 'chup' ? `<a href="#/pj/moi" data-act="pj-new">${t}</a>` : `<a href="${h}" class="${location.hash === h ? 'on' : ''}">${t}</a>`)).join('');
    return;
  }
  const nav = [['', 'Trang chủ'], ['tracuu', 'Tra cứu'], ['chup', 'Chụp'], ['hoso', 'Hồ sơ'], ['bhyt', 'BHYT']];
  $('#nav').innerHTML = S.locked ? '' : nav.map(([p, t]) => (p === 'chup' ? `<a href="#/chung-tu" data-act="new">${t}</a>` : `<a href="#/${p}" class="${page === p || (page === 'dn' && p === 'tracuu') ? 'on' : ''}">${t}</a>`)).join('');
}
window.addEventListener('hashchange', () => { render(); scrollTo(0, 0); autoClinics(); });
// Mở màn hình Phòng khám thì tự kiểm tra bản mới (mỗi lần mở app một lần).
let checked = false;
async function autoClinics() {
  if (checked || S.locked || location.hash !== '#/pk' || !navigator.onLine) return;
  checked = true;
  try { if (await C.update()) { if (location.hash === '#/pk') await render(); toast('Đã cập nhật danh sách phòng khám'); } } catch (e) { checked = false; toast(e.message); }
}
document.addEventListener('input', (e) => {
  if (e.target.dataset.pj) return PJ.input(e.target);
  if (e.target.hasAttribute('data-defq')) { $('#def-list').innerHTML = defResults(e.target.value); return; }
  const k = e.target.dataset.clinic;
  if (!k) return;
  C.filter[k] = e.target.value;
  $('#clinic-list').innerHTML = C.results();
});

/* ---------- Đọc lại biểu mẫu đang sửa ---------- */
function syncDraft() {
  const f = $('form[data-submit="claim"]'), c = S.draft;
  if (!f || !c) return;
  Object.assign(c, formData(f));
  c.items = $$('[data-item]', f).map((el) => {
    const v = (k) => $(`[data-f="${k}"]`, el);
    const old = c.items[+el.dataset.item], name = v('name').value, chosen = v('cat').value;
    const cat = name !== old.name && chosen === old.cat ? E.classify(name) : chosen;
    return { name, amount: +v('amount').value.replace(/\D/g, ''), cat, decision: v('decision').value, noInvoice: v('noInvoice').checked };
  });
  for (const k of ['bhytPaid', 'bhytPercent']) c[k] = +String(c[k] || '').replace(/\D/g, '');
}
async function addFiles(list) {
  const out = [];
  for (const file of list) {
    const rec = await db.put('files', { name: file.name || 'anh.jpg', type: file.type || 'application/octet-stream', blob: file });
    out.push({ id: rec.id, name: rec.name });
  }
  return out;
}
const filesOf = async (c) => (await Promise.all((c.files || []).map((f) => db.get('files', f.id)))).filter((f) => f?.blob);
function applyRead(r) {
  const c = S.draft, fresh = !c.items.length;
  for (const k of ['facility', 'diagnosis', 'memberId', 'facilityKind']) if (r[k] && (fresh || !c[k])) c[k] = r[k];
  if (r.date && fresh) c.date = r.date;
  if (r.hasPrescription || r.docType === 'Đơn thuốc') c.hasPrescription = true;
  if (r.noInvoice) c.noInvoice = true;
  if (r.bhytPaid) c.bhytPaid = r.bhytPaid;
  // Cùng một khoản trên đơn thuốc, phiếu thu và hóa đơn chỉ tính một lần.
  for (const it of r.items) if (!c.items.some((x) => x.amount === it.amount && E.norm(x.name).slice(0, 8) === E.norm(it.name).slice(0, 8))) c.items.push(it);
  if (r.notes) c.notes = [c.notes, r.notes].filter(Boolean).join('\n');
}

/* ---------- Hành động ---------- */
const acts = {
  async 'clinic-update'() { toast('Đang tải…', 0); const changed = await C.update(); await render(); toast(changed ? 'Đã nạp danh sách mới' : 'Đang là bản mới nhất'); },
  'clinic-pdf': () => C.showPdf(),
  async 'clinic-save'() { await X.save(await db.getKV('clinicPdf'), `Phong kham Bao Viet ${C.data.updated}.pdf`); },
  new: (el) => {
    if (!S.pack || !S.members.length) { go('#/'); return toast(!S.pack ? 'Chưa chụp được: hãy nạp file gói quyền lợi ở Bước 1 trước' : 'Chưa chụp được: hãy bấm "Thêm người" ở Bước 2 trước', 7000); }
    S.draft = newDraft(el.dataset.id); go('#/chung-tu'); },
  'new-history': () => { if (!S.members.length) return go('#/nguoi/moi'); S.draft = newDraft(S.filter?.who, { history: true }); go('#/chung-tu'); },
  edit: (el) => { S.draft = structuredClone(S.claims.find((c) => c.id === el.dataset.id)); S.draft.files ||= []; go('#/chung-tu'); },
  'add-item': () => { syncDraft(); S.draft.items.push({ name: '', amount: 0, cat: 'other' }); render(); },
  'del-item': (el) => { syncDraft(); S.draft.items.splice(+el.dataset.i, 1); render(); },
  recalc: () => { syncDraft(); render(); },
  async ocr() {
    syncDraft();
    const c = S.draft, files = (await filesOf(c)).filter((f) => /^image\/|pdf$/.test(f.type));
    if (!files.length) return toast('Chỉ đọc được ảnh hoặc PDF');
    let found = 0;
    for (let i = 0; i < files.length; i++) {
      toast(`Đang đọc tệp ${i + 1}/${files.length}… lần đầu có thể mất vài phút`, 0);
      const r = ocr.parseDocument(await ocr.readText(files[i].blob, (p) => toast(`Đang đọc tệp ${i + 1}/${files.length}: ${Math.round(p * 100)}%`, 0)), S.members);
      found += r.items.length; applyRead(r);
    }
    c.ocrNote = found ? 'Máy có thể đọc sai. Đối chiếu từng dòng và số tiền với bản giấy trước khi lưu.' : 'Máy chưa tách được dòng nào. Hãy nhập tay hoặc bấm "Nhờ Claude đọc".';
    toast('Đọc xong'); render();
  },
  async 'ask-claude'() {
    syncDraft(); S.draft.showClaude = true; render();
    try { await navigator.clipboard.writeText(ocr.CLAUDE_PROMPT); toast('Đã chép câu lệnh'); } catch { $('#reply').value = ocr.CLAUDE_PROMPT; toast('Hãy tự chép câu lệnh trong ô, rồi xóa ô để dán trả lời', 6000); }
  },
  'use-reply': () => { const text = $('#reply').value; syncDraft(); applyRead(ocr.parseClaudeReply(text)); S.draft.showClaude = false; render(); toast('Đã điền. Hãy kiểm tra lại'); },
  async 'open-file'(el) {
    const f = await db.get('files', el.dataset.id);
    if (!f?.blob) return toast('Tệp chưa có trên máy này, hãy đồng bộ');
    if (!f.type.startsWith('image/')) return X.save(f.blob, f.name); // PDF, Word, Excel: mở bằng ứng dụng của máy
    const url = URL.createObjectURL(f.blob), box = document.createElement('div');
    box.id = 'viewer'; box.innerHTML = `<button type="button">Đóng</button><img src="${url}" alt="${esc(f.name)}">`;
    box.firstChild.onclick = () => { box.remove(); URL.revokeObjectURL(url); };
    document.body.append(box);
  },
  rulepage(el) {
    const box = document.createElement('div');
    box.id = 'viewer'; box.innerHTML = `<button type="button">Đóng</button><img src="${S.pack.pages[el.dataset.p]}" alt="Trang ${el.dataset.p} của Quy tắc">`;
    box.firstChild.onclick = () => box.remove();
    document.body.append(box);
  },
  related(el) {
    const c = S.claims.find((x) => x.id === el.dataset.id), list = E.related(c, S.claims);
    $('#related').innerHTML = list.map(claimCard).join('') || '<p class="small">Chưa thấy hồ sơ cũ liên quan.</p>';
  },
  async dossier(el) {
    const c = S.claims.find((x) => x.id === el.dataset.id);
    toast('Đang tạo PDF…', 0); await X.claimDossier(c, member(c.memberId), resultOf(c), docList(c), await filesOf(c)); toast('Đã tạo PDF');
  },
  async 'history-pdf'() {
    const m = member(S.filter?.who);
    if (!m) return toast('Chọn một người ở ô lọc rồi bấm Lọc');
    toast('Đang tạo PDF…', 0); await X.history(m, S.claims.filter((c) => c.memberId === m.id), filesOf); toast('Đã tạo PDF');
  },
  excel: () => X.excel('Chi phi bao hiem.xlsx', X.claimSheets(S.members, S.claims, resultOf)),
  'excel-bhyt': () => X.excel('Chi phi BHYT.xlsx', [{ name: 'BHYT', head: ['Người', 'Ngày', 'Cơ sở', 'Chẩn đoán', 'Tổng chi phí', 'BHYT trả', 'Tự trả'], rows: S.bhyt.filter((b) => b.kind !== 'card').sort((a, b) => a.date.localeCompare(b.date)).map((b) => [member(b.memberId)?.name || '', viDate(b.date), b.facility, b.diagnosis, +b.total || 0, +b.paid || 0, (+b.total || 0) - (+b.paid || 0)]) }]),
  remind: (el) => { const d = deadlines().find((x) => x.c.id === el.dataset.id); return X.calendar([{ date: E.addDays(d.due, -30), title: 'Còn 30 ngày nộp hồ sơ bảo hiểm' }, { date: E.addDays(d.due, -7), title: 'Còn 7 ngày nộp hồ sơ bảo hiểm' }]); },
  'remind-all': () => { const l = deadlines(); if (!l.length) return toast('Không có hồ sơ chưa nộp'); return X.calendar(l.map((d) => ({ date: E.addDays(d.due, -30), title: 'Còn 30 ngày nộp hồ sơ bảo hiểm' }))); },
  async 'del-claim'(el) { if (!confirm('Xóa hồ sơ này?')) return; await db.remove('claims', el.dataset.id); await reload(); go('#/hoso'); },
  async 'del-member'(el) { if (!confirm('Xóa người này? Hồ sơ của họ vẫn được giữ.')) return; await db.remove('members', el.dataset.id); await reload(); go('#/caidat'); },
  'edit-bhyt': (el) => { S.bhytEdit = S.bhyt.find((b) => b.id === el.dataset.id); render(); $('form[data-submit="bhyt"]').scrollIntoView(); },
  async 'del-bhyt'(el) { if (!confirm('Xóa lần khám này?')) return; await db.remove('bhyt', el.dataset.id); await reload(); render(); },
  async backup() { await X.save(new Blob([JSON.stringify(await db.snapshot())], { type: 'application/json' }), `So bao hiem sao luu ${today()}.json`); await db.setKV('lastBackup', new Date().toISOString()); render(); },
  async bio() { if (!(await A.hasBiometric())) return toast('Máy hoặc trình duyệt này không hỗ trợ'); await A.addBiometric(); toast('Đã bật'); render(); },
  async 'unlock-bio'() { await A.unlockBiometric(); S.locked = false; render(); },
  async 'unlock-off'() { if (!confirm('Tắt khóa app?')) return; await db.setKV('lock', {}); render(); },
};

const submits = {
  search: (f) => { S.q = formData(f).q; go('#/tracuu'); },
  filter: (f) => { S.filter = formData(f); render(); },
  ask: (f) => { S.asked = formData(f); render(); },
  async member(f) {
    const old = member(f.dataset.id) || { order: S.members.length };
    const m = await db.put('members', { ...old, ...formData(f) });
    await reload(); go(S.pack ? `#/nguoi/${m.id}` : '#/');
  },
  async claim() {
    syncDraft();
    const { showClaude, ocrNote, ...c } = S.draft;
    if (!c.history && S.pack && (c.date < S.pack.start || c.date > S.pack.end) && !confirm('Ngày khám nằm ngoài thời hạn hợp đồng. Lưu vào bệnh sử cũ?')) return;
    if (S.pack && (c.date < S.pack.start || c.date > S.pack.end)) c.history = true;
    c.items = c.items.filter((i) => i.name || i.amount);
    c.createdAt ||= new Date().toISOString(); c.createdBy ||= S.who;
    const saved = await db.put('claims', c);
    S.draft = null; await reload(); go('#/hoso/' + saved.id); toast('Đã lưu');
  },
  async status(f) {
    const c = S.claims.find((x) => x.id === f.dataset.id), v = formData(f);
    if (v.status === 'paid' && v.paidAmount === '') return toast('Nhập số tiền Bảo Việt thực trả');
    await db.put('claims', { ...c, ...v, paidAmount: v.paidAmount === '' ? '' : +v.paidAmount.replace(/\D/g, '') });
    await reload(); render(); toast('Đã cập nhật');
  },
  async card(f) { await db.put('bhyt', { id: 'card-' + f.dataset.id, kind: 'card', date: '', ...formData(f) }); await reload(); render(); toast('Đã lưu thẻ'); },
  async bhyt(f) {
    const { attach, ...v } = formData(f), old = S.bhyt.find((b) => b.id === f.dataset.id) || {};
    for (const k of ['total', 'paid']) v[k] = +v[k].replace(/\D/g, '');
    await db.put('bhyt', { ...old, ...v, files: [...(old.files || []), ...(await addFiles(f.elements.attach.files))] });
    S.bhytEdit = null; await reload(); render(); toast('Đã lưu');
  },
  async sync(f) {
    const { clientId } = formData(f);
    if (!clientId) return toast('Nhập Client ID theo hướng dẫn cài đặt');
    await db.setKV('clientId', clientId.trim());
    const n = await A.sync(clientId.trim(), (m) => toast(m, 0));
    await reload(); render(); toast(`Đồng bộ xong, nhận ${n} thay đổi`);
  },
  async lock(f) { const { pin } = formData(f); if (!/^\d{4,}$/.test(pin)) return toast('PIN cần ít nhất 4 chữ số'); await A.setPin(pin); render(); toast('Đã lưu PIN'); },
  async unlock(f) { if (!(await A.checkPin(formData(f).pin))) return toast('Sai PIN'); S.locked = false; render(); },
  async key(f) { await db.setKV('aiKey', formData(f).key.trim()); toast('Đã lưu'); },
  async ai(f, button) {
    const q = formData(f).q.trim();
    if (!q) return toast('Hãy gõ câu hỏi');
    if (button?.value === 'free') {
      const key = await db.getKV('aiKey', '');
      if (!key) return toast('Chưa có khóa AI. Vào Cài đặt để bật');
      $('#answer').textContent = 'Đang hỏi…';
      try { $('#answer').textContent = (await A.gemini(key, S.pack, q)) + '\n\n(AI có thể sai. Bảo Việt mới là bên quyết định.)'; } catch (e) { $('#answer').textContent = e.message; }
      return;
    }
    const text = A.claudePrompt(S.pack, q);
    try { await navigator.clipboard.writeText(text); toast('Đã chép. Mở Claude và dán vào ô chat', 6000); window.open('https://claude.ai/new', '_blank', 'noopener'); } catch { $('#answer').textContent = text; }
  },
};

async function readClinics(file) {
  if (/\.csv$/i.test(file.name)) return (await file.text()).split(/\r?\n/).map((l) => l.replace(/[",;]+/g, ' ').trim()).filter(Boolean);
  await new Promise((ok, fail) => { if (window.ExcelJS) return ok(); const s = document.createElement('script'); s.src = 'vendor/exceljs.min.js'; s.onload = ok; s.onerror = fail; document.head.append(s); });
  const wb = new window.ExcelJS.Workbook(); await wb.xlsx.load(await file.arrayBuffer());
  const out = [];
  wb.eachSheet((ws) => ws.eachRow((row) => { const t = []; row.eachCell((c) => t.push(c.text)); if (t.join('').trim()) out.push(t.join(' · ')); }));
  return out;
}
const changes = {
  async pack(el) {
    const p = JSON.parse(await el.files[0].text());
    if (p.kind === 'pjico-pack') { await PJ.importPack(p); await db.setKV('ins', 'pjico'); await reload(); go('#/pj'); return toast('Đã nạp ' + p.name); }
    if (p.kind !== 'benefit-pack' || !p.limits) throw new Error('Đây không phải file gói quyền lợi');
    await db.setKV('pack', p); await reload(); render(); toast('Đã nạp ' + p.name);
  },
  async files(el) { const added = await addFiles(el.files); syncDraft(); S.draft.files.push(...added); render(); },
  async restore(el) { const n = await db.merge(JSON.parse(await el.files[0].text())); await reload(); render(); toast(`Đã gộp ${n} mục`); },
  async clinics(el) { await db.setKV('clinics', await readClinics(el.files[0])); S.clinics = await db.getKV('clinics', []); render(); toast(`Đã nạp ${S.clinics.length} dòng`); },
  async who(el) { await db.setKV('who', el.value); await reload(); },
  async doc(el) {
    const c = S.claims.find((x) => x.id === el.dataset.id), d = docList(c)[+el.dataset.i];
    const set = new Set(c.checked || []); el.checked ? set.add(d) : set.delete(d);
    await db.put('claims', { ...c, checked: [...set] }); await reload();
  },
};

Object.assign(acts, PJ.acts); Object.assign(submits, PJ.submits); Object.assign(changes, PJ.changes);
PJ.init({ S, toast, go, render, reload, esc, field, opt, check, formData, addFiles, filesOf, today, bar });

const fail = (e) => { console.error(e); toast('Lỗi: ' + (e.message || e), 6000); };
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  e.preventDefault();
  Promise.resolve().then(() => acts[el.dataset.act](el)).catch(fail);
});
document.addEventListener('submit', (e) => { e.preventDefault(); Promise.resolve().then(() => submits[e.target.dataset.submit](e.target, e.submitter)).catch(fail); });
document.addEventListener('change', (e) => {
  const key = e.target.dataset.change;
  if (key) return void Promise.resolve().then(() => changes[key](e.target)).catch(fail);
  PJ.onFormChange(e.target);
  if (e.target.closest('form[data-submit="claim"]') && e.target.matches('select, input[type=checkbox], input[type=date]')) { const y = scrollY; syncDraft(); render().then(() => scrollTo(0, y)); }
});
// Khóa lại khi rời app quá 2 phút.
let away = 0;
document.addEventListener('visibilitychange', async () => {
  if (document.hidden) away = Date.now();
  else if (away && Date.now() - away > 120000 && (await db.getKV('lock'))?.hash) { S.locked = true; render(); }
});

// Tải sẵn bộ đọc chữ và xuất file một lần, để dùng được cả khi mất mạng.
async function warmCache() {
  await navigator.serviceWorker.ready;
  const cache = await caches.open('sbh-vendor');
  const files = ['tess/tesseract.min.js', 'tess/worker.min.js', 'tess/tesseract-core-simd-lstm.js', 'tess/tesseract-core-simd-lstm.wasm', 'tess/vie.traineddata.gz', 'exceljs.min.js', 'pdf-lib.min.js', 'fontkit.umd.min.js', 'pdf.min.mjs', 'pdf.worker.min.mjs', 'jszip.min.js', 'DejaVuSans.ttf', 'DejaVuSans-Bold.ttf'];
  for (const f of files) { const url = new URL('vendor/' + f, location.href).href; if (!(await cache.match(url))) await cache.add(url).catch(() => {}); }
}

(async () => {
  await db.upgradeIfNeeded();
  await reload();
  S.clinics = await db.getKV('clinics', []);
  await C.load();
  S.locked = !!(await db.getKV('lock'))?.hash;
  if (S.ins === 'pjico' && ['', '#', '#/'].includes(location.hash)) history.replaceState(null, '', '#/pj');
  await render();
  autoClinics();
  navigator.storage?.persist?.();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').then(warmCache).catch(() => {});
})().catch(fail);
