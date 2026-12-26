// Xuất Excel, PDF, lịch nhắc.
import { TYPES, CATS, viDate, money, addDays } from './engine.js';

const loadScript = (src) => new Promise((ok, fail) => { if (document.querySelector(`script[src="${src}"]`)) return ok(); const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = fail; document.head.append(s); });
const base = new URL('../vendor/', import.meta.url).href;

export async function save(blob, name) {
  const file = new File([blob], name, { type: blob.type });
  if (navigator.canShare?.({ files: [file] }) && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}

export async function excel(name, sheets) {
  await loadScript(base + 'exceljs.min.js');
  const wb = new window.ExcelJS.Workbook();
  for (const s of sheets) {
    const ws = wb.addWorksheet(s.name);
    ws.addRow(s.head).font = { bold: true };
    s.rows.forEach((r) => ws.addRow(r));
    ws.columns.forEach((c, i) => { c.width = Math.min(50, Math.max(12, ...[s.head, ...s.rows].map((r) => String(r[i] ?? '').length + 2))); if (s.rows.some((r) => typeof r[i] === 'number')) c.numFmt = '#,##0'; });
    ws.views = [{ state: 'frozen', ySplit: 1 }];
  }
  await save(new Blob([await wb.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), name);
}

async function newPdf({ blank = false } = {}) {
  await loadScript(base + 'pdf-lib.min.js'); await loadScript(base + 'fontkit.umd.min.js');
  const { PDFDocument, rgb } = window.PDFLib;
  const doc = await PDFDocument.create(); doc.registerFontkit(window.fontkit);
  const font = await doc.embedFont(await (await fetch(base + 'DejaVuSans.ttf')).arrayBuffer(), { subset: false });
  const bold = await doc.embedFont(await (await fetch(base + 'DejaVuSans-Bold.ttf')).arrayBuffer(), { subset: false });
  const A4 = [595, 842]; let page, y;
  const next = () => { page = doc.addPage(A4); y = 800; };
  if (!blank) next();
  const text = (s, { size = 10, b = false, indent = 0 } = {}) => {
    const f = b ? bold : font, max = 515 - indent;
    for (const para of String(s).split('\n')) {
      let line = '';
      const flush = () => { if (y < 50) next(); page.drawText(line, { x: 40 + indent, y, size, font: f, color: rgb(0.08, 0.1, 0.13) }); y -= size * 1.5; line = ''; };
      for (const w of para.replace(/[^\u0020-\u024F\u1E00-\u1EFF\u2013\u2014\u2018-\u201D\u2022\u2026]/g, ' ').split(' ')) {
        const t = line ? line + ' ' + w : w;
        if (f.widthOfTextAtSize(t, size) > max && line) { flush(); line = w; } else line = t;
      }
      flush();
    }
  };
  // Đính kèm chứng từ gốc vào cuối file.
  const attach = async (rec) => {
    const bytes = new Uint8Array(await rec.blob.arrayBuffer());
    if (rec.type === 'application/pdf') {
      try { const src = await PDFDocument.load(bytes, { ignoreEncryption: true }); (await doc.copyPages(src, src.getPageIndices())).forEach((p) => doc.addPage(p)); return true; } catch { return false; }
    }
    if (!rec.type.startsWith('image/')) return false;
    const bmp = await createImageBitmap(rec.blob);
    const k = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = bmp.width * k; c.height = bmp.height * k; c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const jpg = await doc.embedJpg(await (await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.85))).arrayBuffer());
    const p = doc.addPage(A4), s = Math.min(555 / jpg.width, 802 / jpg.height);
    p.drawImage(jpg, { x: (595 - jpg.width * s) / 2, y: (842 - jpg.height * s) / 2, width: jpg.width * s, height: jpg.height * s });
    return true;
  };
  const done = async (name) => save(new Blob([await doc.save()], { type: 'application/pdf' }), name);
  return { text, attach, done, gap: () => { y -= 8; }, bytes: () => doc.save() };
}

export async function bundle(files) {
  const pdf = await newPdf({ blank: true });
  const skipped = [];
  for (const f of files) if (!(await pdf.attach(f))) skipped.push(f.name);
  if (skipped.length) throw new Error('Không ghép được tệp: ' + skipped.join(', '));
  return pdf.bytes();
}

export async function claimDossier(claim, member, result, checklist, files) {
  const pdf = await newPdf();
  pdf.text('HỒ SƠ YÊU CẦU BỒI THƯỜNG (bản tổng hợp)', { size: 15, b: true }); pdf.gap();
  pdf.text(`Người được bảo hiểm: ${member.fullName || member.name}${member.cardNo ? ' · Thẻ: ' + member.cardNo : ''}`);
  pdf.text(`${TYPES[claim.type]} · Ngày ${viDate(claim.date)} · ${claim.facility || ''}`);
  pdf.text(`Chẩn đoán: ${claim.diagnosis || '(chưa ghi)'}`); pdf.gap();
  for (const l of result?.lines || claim.items || []) pdf.text(`• ${l.name}: ${money(l.amount)}`);
  pdf.gap(); pdf.text(`Tổng chi phí: ${money((claim.items || []).reduce((s, i) => s + +i.amount, 0))}`, { b: true });
  pdf.gap(); pdf.text('Giấy tờ cần nộp kèm (đối chiếu trước khi gửi):', { b: true });
  checklist.forEach((c) => pdf.text(`[${claim.checked?.includes(c) ? 'x' : ' '}] ${c}`, { indent: 8 }));
  const skipped = [];
  for (const f of files) if (!(await pdf.attach(f))) skipped.push(f.name);
  if (skipped.length) pdf.text('Tệp chưa ghép được, gửi kèm riêng: ' + skipped.join(', '));
  await pdf.done(`Ho so boi thuong ${claim.date}.pdf`);
}

export async function history(member, claims, filesOf, title = 'BỆNH SỬ') {
  const pdf = await newPdf();
  pdf.text(`${title}: ${member.fullName || member.name}`, { size: 15, b: true });
  if (member.dob) pdf.text('Ngày sinh: ' + viDate(member.dob));
  const list = [...claims].sort((a, b) => b.date.localeCompare(a.date));
  for (const c of list) {
    pdf.gap(); pdf.text(`${viDate(c.date)} · ${c.facility || ''}`, { b: true });
    pdf.text(`Chẩn đoán: ${c.diagnosis || '(chưa ghi)'}`, { indent: 8 });
    const drugs = (c.items || []).filter((i) => ['drug', 'vitamin', 'supplement', 'herbal', 'nasal'].includes(i.cat)).map((i) => i.name);
    if (drugs.length) pdf.text('Thuốc: ' + drugs.join('; '), { indent: 8 });
    if (c.results) pdf.text('Kết quả: ' + c.results, { indent: 8 });
    if (c.notes) pdf.text('Ghi chú: ' + c.notes, { indent: 8 });
  }
  for (const c of list) for (const f of await filesOf(c)) await pdf.attach(f);
  await pdf.done('Benh su.pdf');
}

export function claimSheets(members, claims, resultsOf) {
  const who = (id) => members.find((m) => m.id === id)?.name || '';
  const list = claims.filter((c) => !c.history).sort((a, b) => a.date.localeCompare(b.date));
  return [
    { name: 'Theo lần khám', head: ['Người', 'Ngày', 'Loại', 'Cơ sở', 'Chẩn đoán', 'Tổng chi phí', 'Tạm tính', 'Bảo Việt trả', 'Trợ cấp', 'Trạng thái'], rows: list.map((c) => { const r = resultsOf(c) || {}; return [who(c.memberId), viDate(c.date), TYPES[c.type], c.facility || '', c.diagnosis || '', r.claimed || 0, r.estimate || 0, c.status === 'paid' ? +c.paidAmount || 0 : '', r.allowance || 0, STATUS[c.status || 'draft']]; }) },
    { name: 'Từng dòng', head: ['Người', 'Ngày', 'Tên thuốc/dịch vụ', 'Loại', 'Số tiền', 'Kết luận', 'Lý do'], rows: list.flatMap((c) => (resultsOf(c)?.lines || []).map((l) => [who(c.memberId), viDate(c.date), l.name, CATS[l.cat], l.amount, { pay: 'Được trả', deny: 'Không trả', review: 'Cần xác nhận' }[l.d], l.why])) },
  ];
}
export const STATUS = { draft: 'Chưa nộp', submitted: 'Đã nộp, chờ trả', paid: 'Đã trả', rejected: 'Bị từ chối' };

// File lịch (.ics): mở bằng ứng dụng Lịch để điện thoại tự báo. Nội dung cố ý không ghi tên bệnh.
export async function calendar(events) {
  const d = (s) => s.replace(/-/g, '');
  const body = events.map((e, i) => ['BEGIN:VEVENT', `UID:${d(e.date)}-${i}@so-bao-hiem`, `DTSTAMP:${d(new Date().toISOString().slice(0, 10))}T000000Z`, `DTSTART;VALUE=DATE:${d(e.date)}`, `DTEND;VALUE=DATE:${d(addDays(e.date, 1))}`, `SUMMARY:${e.title}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${e.title}`, 'TRIGGER:PT9H', 'END:VALARM', 'END:VEVENT'].join('\r\n')).join('\r\n');
  await save(new Blob([`BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//so-bao-hiem//VI\r\n${body}\r\nEND:VCALENDAR\r\n`], { type: 'text/calendar' }), 'Nhac han bao hiem.ics');
}
