// Đọc chữ từ ảnh/PDF ngay trên máy và đoán các trường. Kết quả luôn phải được người dùng xem lại.
import { classify, norm } from './engine.js';

const loadScript = (src) => new Promise((ok, fail) => { if (document.querySelector(`script[src="${src}"]`)) return ok(); const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => fail(new Error('Không tải được ' + src)); document.head.append(s); });
const base = new URL('../vendor/', import.meta.url).href;

async function toCanvas(source, w, h) {
  const scale = Math.min(2.5, Math.max(1800 / w, Math.min(1, 2600 / w)));
  const c = document.createElement('canvas'); c.width = Math.round(w * scale); c.height = Math.round(h * scale);
  c.getContext('2d').drawImage(source, 0, 0, c.width, c.height);
  return c;
}
async function pages(blob) {
  if (blob.type === 'application/pdf') {
    const pdfjs = await import('../vendor/pdf.min.mjs');
    pdfjs.GlobalWorkerOptions.workerSrc = base + 'pdf.worker.min.mjs';
    const doc = await pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
    const out = [];
    for (let i = 1; i <= Math.min(doc.numPages, 8); i++) {
      const p = await doc.getPage(i), vp = p.getViewport({ scale: 2.2 });
      const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
      await p.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
      out.push(c);
    }
    return out;
  }
  const img = await createImageBitmap(blob);
  return [await toCanvas(img, img.width, img.height)];
}

// Chọn bộ đọc chữ: bản tăng tốc (SIMD) nếu điện thoại hỗ trợ, nếu không dùng bản thường.
export const coreName = () => (WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,10,1,8,0,65,0,253,15,253,98,11])) ? 'tesseract-core-simd-lstm.js' : 'tesseract-core-lstm.js');
export async function readText(blob, onProgress = () => {}) {
  await loadScript(base + 'tess/tesseract.min.js');
  const worker = await window.Tesseract.createWorker('vie', 1, {
    workerPath: base + 'tess/worker.min.js', corePath: base + 'tess/' + coreName(), langPath: base + 'tess/', workerBlobURL: false,
    logger: (m) => m.status === 'recognizing text' && onProgress(m.progress),
  });
  try {
    let text = '';
    for (const page of await pages(blob)) text += (await worker.recognize(page)).data.text + '\n';
    return text;
  } finally { await worker.terminate(); }
}

const toNum = (s) => +s.replace(/[.,]00$/, '').replace(/\D/g, '');
export function parseDocument(text, members = []) {
  const t = String(text).normalize('NFC');
  const lines = t.split(/\n+/).map((s) => s.trim()).filter(Boolean);
  const out = { items: [], date: '', facility: '', diagnosis: '', docType: 'Chứng từ', memberId: '', total: 0, facilityKind: '' };
  const low = t.toLowerCase();
  if (/giá trị gia tăng|hóa đơn điện tử|mã của cơ quan thuế|ký hiệu\s*:?\s*[12]c\d\d/.test(low)) out.docType = 'Hóa đơn điện tử';
  else if (/đơn thuốc|toa thuốc/.test(low)) out.docType = 'Đơn thuốc';
  else if (/giấy ra viện/.test(low)) out.docType = 'Giấy ra viện';
  else if (/kết quả (xét nghiệm|siêu âm|chụp)|phiếu kết quả/.test(low)) out.docType = 'Kết quả xét nghiệm';
  else if (/phiếu (thu|thanh toán|tính tiền)|biên lai|bảng kê/.test(low)) out.docType = 'Phiếu thu / bảng kê';
  const d = low.match(/ngày\s*(\d{1,2})\s*tháng\s*(\d{1,2})\s*năm\s*(20\d\d)/) || low.match(/(?<!sinh[^\n]{0,12})\b(\d{1,2})[/.-](\d{1,2})[/.-](20[2-9]\d)\b/);
  if (d && +d[2] <= 12 && +d[1] <= 31) out.date = `${d[3]}-${String(d[2]).padStart(2, '0')}-${String(d[1]).padStart(2, '0')}`;
  out.facility = (lines.find((l) => /bệnh viện|phòng khám|nhà thuốc|trung tâm y|nha khoa/i.test(l)) || '').replace(/\s{2,}.*/, '').slice(0, 80);
  if (/nhi đồng|đa khoa khu vực|bệnh viện (quận|huyện|nhân dân|đại học|từ dũ|hùng vương|chợ rẫy)/i.test(out.facility)) out.facilityKind = 'public';
  out.diagnosis = (t.match(/chẩn\s*đoán[^:\n]{0,30}:\s*([^\n]+)/i)?.[1] || '').trim().slice(0, 160);
  const flat = norm(t);
  out.memberId = members.find((m) => m.fullName && flat.includes(norm(m.fullName)))?.id || '';
  for (const l of lines) {
    if (/ngày\s*\d{1,2}\s*tháng|tháng\s*\d{1,2}\s*năm|ngày sinh|năm sinh/i.test(l)) continue;
    const money = l.match(/(?<![\d/])(\d{1,3}(?:[.,]\d{3})+|\d{4,8})(?:[.,]00)?\s*(?:đ|vnđ|vnd)?\s*[|\])]*$/i);
    if (!money) continue;
    const value = toNum(money[1]);
    if (value < 1000 || value > 500000000) continue;
    const name = l.slice(0, money.index).replace(/^[\d\s.)|\[-]+/, '').replace(/(\s+[\d.,x]+)+\s*$/i, '').replace(/[|_]+/g, ' ').trim();
    if (/tổng|cộng|thành tiền|thanh toán|tiền thuế|thuế suất|bằng chữ|tiền mặt|tiền thừa|còn lại|khách|bhyt|bảo hiểm|giảm giá/i.test(name)) { if (/tổng|cộng|thanh toán/i.test(name)) out.total = Math.max(out.total, value); continue; }
    if (name.replace(/[^\p{L}]/gu, '').length < 3 || /mã|số|điện thoại|mst|địa chỉ|tài khoản/i.test(name)) continue;
    out.items.push({ name: name.slice(0, 90), amount: value, cat: classify(name) });
  }
  return out;
}

// Câu lệnh để người dùng gửi ảnh cho Claude đọc khi máy đọc không nổi.
export const CLAUDE_PROMPT = `Đọc các chứng từ y tế trong ảnh đính kèm và chỉ trả về MỘT khối JSON, không giải thích thêm, theo mẫu:
{"date":"YYYY-MM-DD","facility":"tên cơ sở y tế","diagnosis":"chẩn đoán","hasPrescription":true,"noInvoice":false,"bhytPaid":0,"items":[{"name":"tên thuốc hoặc dịch vụ","amount":0}],"notes":"chỗ nào đọc không chắc"}
amount là thành tiền bằng đồng của từng dòng. Không tự đoán: chỗ nào không đọc được thì ghi vào notes. Gộp nhiều ảnh của cùng một lần khám, không tính trùng giữa đơn thuốc, phiếu thu và hóa đơn.`;
export function parseClaudeReply(s) {
  const m = String(s).match(/\{[\s\S]*\}/);
  if (!m) throw new Error('Không thấy khối dữ liệu trong nội dung vừa dán');
  const j = JSON.parse(m[0]);
  if (!Array.isArray(j.items)) throw new Error('Khối dữ liệu thiếu danh sách dòng chi phí');
  return {
    date: /^\d{4}-\d\d-\d\d$/.test(j.date) ? j.date : '', facility: String(j.facility || ''), diagnosis: String(j.diagnosis || ''), hasPrescription: !!j.hasPrescription, noInvoice: !!j.noInvoice, bhytPaid: +j.bhytPaid || 0, notes: String(j.notes || ''),
    items: j.items.map((i) => ({ name: String(i.name || ''), amount: +i.amount || 0, cat: classify(i.name) })),
  };
}
