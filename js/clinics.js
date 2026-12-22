// Danh sách phòng khám bảo lãnh: tải bản mới nhất từ kho của app, lưu trên máy để xem cả khi mất mạng.
import * as db from './db.js';

// Trình duyệt không cho lấy thẳng từ web Bảo Việt, nên GitHub tải hằng ngày và app đọc bản sao này.
const [owner, repo] = location.hostname.endsWith('.github.io') ? [location.hostname.split('.')[0], location.pathname.split('/')[1]] : ['michael-hcmsg', 'so-bao-hiem'];
export const DATA_URL = `https://raw.githubusercontent.com/${owner}/${repo}/main/data/`;

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const norm = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, ' ');
const vi = (d) => (d ? d.split('-').reverse().join('/') : 'không rõ');

export let data = null;
export const load = async () => (data = await db.getKV('clinicData', null));

export async function update() {
  const get = async (f) => { const r = await fetch(DATA_URL + f, { cache: 'no-store' }); if (!r.ok) throw new Error('Chưa tải được danh sách (mã ' + r.status + ')'); return r; };
  const next = await (await get('phong-kham.json')).json();
  if (!next.items?.length) throw new Error('File danh sách bị lỗi');
  const changed = !data || data.updated !== next.updated || JSON.stringify(data.items) !== JSON.stringify(next.items);
  if (changed || !(await db.getKV('clinicPdf', null))) await db.setKV('clinicPdf', await (await get('phong-kham.pdf')).blob());
  await db.setKV('clinicData', (data = { ...next, checkedAt: new Date().toISOString() }));
  return changed;
}

export function find(q, area = '', kind = '') {
  const words = norm(q).split(' ').filter(Boolean);
  return (data?.items || []).filter((c) => {
    const t = ' ' + norm([c.name, c.address, c.area].join(' '));
    return (!area || c.area === area) && (!kind || c[kind]) && words.every((w) => t.includes(' ' + w));
  });
}

export function card(c) {
  const kinds = [c.in && 'Nội trú', c.out && 'Ngoại trú', c.dental && 'Nha khoa'].filter(Boolean).join(' · ');
  const stop = /tạm (dừng|ngưng)/i.test(c.name + ' ' + c.note);
  return `<div class="card"><strong class="${stop ? 'red' : ''}">${esc(c.name)}</strong><span>${esc(c.address)}</span>
    <span class="small">${esc(c.area)}${c.public ? ' · Công lập' : ''} · Bảo lãnh: ${kinds || 'xem ghi chú'}</span>
    ${c.hours ? `<span class="small">Giờ nhận bảo lãnh: ${esc(c.hours)}</span>` : ''}
    ${c.insurance ? `<span class="small">Bảo hiểm y tế và bảo lãnh: ${esc(c.insurance)}</span>` : ''}
    ${c.note ? `<span class="small orange">${esc(c.note)}</span>` : ''}
    <span>${c.phone.map((p) => `<a href="tel:${esc(p.replace(/[^\d+]/g, ''))}">${esc(p)}</a>`).join(' &nbsp; ')}</span></div>`;
}

export const filter = { q: '', area: 'Hồ Chí Minh', kind: '' };
export function results() {
  const list = find(filter.q, filter.area, filter.kind);
  return `<p class="small">${list.length} cơ sở</p>${list.map(card).join('')}`;
}
export function page() {
  const areas = [...new Set((data?.items || []).map((c) => c.area))];
  const opt = (v, label, cur) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(label)}</option>`;
  return `<h1>Phòng khám bảo lãnh</h1>
    <div class="card"><span>${data ? `Danh sách Bảo Việt ngày <b>${vi(data.updated)}</b>, ${data.items.length} cơ sở` : 'Chưa có danh sách trên máy'}</span>
    <button class="primary" data-act="clinic-update">Tải danh sách mới nhất</button>
    ${data ? '<button data-act="clinic-pdf">Xem bản PDF gốc</button><button data-act="clinic-save">Lưu / chia sẻ file PDF</button>' : ''}</div>
    ${data ? `<label>Tìm theo tên hoặc địa chỉ<input data-clinic="q" value="${esc(filter.q)}" placeholder="Ví dụ: nhi đồng, Phú Nhuận"></label>
    <div class="grid2"><label>Khu vực<select data-clinic="area">${opt('', 'Tất cả', filter.area)}${areas.map((a) => opt(a, a, filter.area)).join('')}</select></label>
    <label>Loại bảo lãnh<select data-clinic="kind">${opt('', 'Tất cả', filter.kind)}${opt('in', 'Nội trú', filter.kind)}${opt('out', 'Ngoại trú', filter.kind)}${opt('dental', 'Nha khoa', filter.kind)}</select></label></div>
    <div id="clinic-list" style="display:flex;flex-direction:column;gap:10px">${results()}</div>` : ''}`;
}

export async function showPdf() {
  const blob = await db.getKV('clinicPdf', null);
  if (!blob) throw new Error('Chưa có file PDF, hãy bấm "Tải danh sách mới nhất"');
  const box = document.createElement('div');
  box.id = 'viewer';
  box.innerHTML = '<button type="button">Đóng</button><p style="color:#fff;margin:0">Vuốt ngang để xem hết bảng, chụm hai ngón để phóng to.</p>';
  box.firstChild.onclick = () => box.remove();
  document.body.append(box);
  const base = new URL('../vendor/', import.meta.url).href;
  const pdfjs = await import('../vendor/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = base + 'pdf.worker.min.mjs';
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
  for (let n = 1; n <= doc.numPages && box.isConnected; n++) {
    const pg = await doc.getPage(n), viewport = pg.getViewport({ scale: 1400 / pg.getViewport({ scale: 1 }).width });
    const c = document.createElement('canvas');
    c.width = viewport.width; c.height = viewport.height; c.style.cssText = 'width:250%;max-width:1400px;height:auto;flex:none;background:#fff';
    box.append(c);
    await pg.render({ canvasContext: c.getContext('2d'), viewport }).promise;
  }
}
