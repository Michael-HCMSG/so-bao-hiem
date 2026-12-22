// Khóa app, đồng bộ Google Drive, hỏi AI.
import * as db from './db.js';

/* ---------- Khóa bằng PIN và vân tay/khuôn mặt ---------- */
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
async function hashPin(pin, salt) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: new TextEncoder().encode(salt), iterations: 150000, hash: 'SHA-256' }, key, 256));
}
export async function setPin(pin) { const salt = crypto.randomUUID(); await db.setKV('lock', { ...(await db.getKV('lock', {})), salt, hash: await hashPin(pin, salt) }); }
export const checkPin = async (pin) => { const l = await db.getKV('lock'); return !!l && (await hashPin(pin, l.salt)) === l.hash; };
export const hasBiometric = async () => !!(await window.PublicKeyCredential?.isUserVerifyingPlatformAuthenticatorAvailable?.().catch(() => false));
export async function addBiometric() {
  const cred = await navigator.credentials.create({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)), rp: { name: 'Sổ bảo hiểm' }, user: { id: crypto.getRandomValues(new Uint8Array(16)), name: 'chu-may', displayName: 'Chủ máy' }, pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required' } } });
  await db.setKV('lock', { ...(await db.getKV('lock', {})), cred: [...new Uint8Array(cred.rawId)] });
}
export async function unlockBiometric() {
  const l = await db.getKV('lock');
  await navigator.credentials.get({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)), allowCredentials: [{ type: 'public-key', id: new Uint8Array(l.cred) }], userVerification: 'required' } });
  return true; // trình duyệt báo lỗi nếu không xác thực được
}

/* ---------- Google Drive: mỗi máy gộp dữ liệu qua các file do chính app tạo ---------- */
let token = null;
const loadGis = () => new Promise((ok, fail) => { if (window.google?.accounts) return ok(); const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.onload = ok; s.onerror = () => fail(new Error('Không tải được đăng nhập Google, kiểm tra mạng')); document.head.append(s); });
async function signIn(clientId) {
  if (token && token.until > Date.now()) return;
  await loadGis();
  token = await new Promise((ok, fail) => window.google.accounts.oauth2.initTokenClient({ client_id: clientId, scope: 'https://www.googleapis.com/auth/drive.file', callback: (r) => (r.error ? fail(new Error(r.error)) : ok({ value: r.access_token, until: Date.now() + (r.expires_in - 60) * 1000 })), error_callback: (e) => fail(new Error(e.message || 'Đăng nhập bị hủy')) }).requestAccessToken());
}
async function api(url, opt = {}) {
  const r = await fetch(url, { ...opt, headers: { ...opt.headers, Authorization: 'Bearer ' + token.value } });
  if (!r.ok) throw new Error('Google Drive báo lỗi ' + r.status);
  return r;
}
async function listFiles() {
  let files = [], page = '';
  do { const j = await (await api(`https://www.googleapis.com/drive/v3/files?pageSize=1000&q=trashed%3Dfalse&fields=nextPageToken,files(id,name,modifiedTime)${page ? '&pageToken=' + page : ''}`)).json(); files = files.concat(j.files); page = j.nextPageToken; } while (page);
  return files;
}
async function upload(name, obj, id) {
  const boundary = 'sbh' + crypto.randomUUID();
  const body = `--${boundary}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify(id ? {} : { name })}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify(obj)}\r\n--${boundary}--`;
  await api(`https://www.googleapis.com/upload/drive/v3/files${id ? '/' + id : ''}?uploadType=multipart`, { method: id ? 'PATCH' : 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + boundary }, body });
}
const download = async (id) => (await api(`https://www.googleapis.com/drive/v3/files/${id}?alt=media`)).json();
export async function sync(clientId, say) {
  say('Đang đăng nhập Google…'); await signIn(clientId);
  say('Đang tải dữ liệu chung…');
  const remote = await listFiles();
  let got = 0;
  const main = remote.filter((f) => f.name === 'sbh-data.json');
  for (const f of main) got += await db.merge(await download(f.id));
  // Tệp chứng từ: mỗi tệp một file riêng để không phải tải lại tất cả.
  const sent = await db.getKV('sent', {});
  for (const f of await db.all('files')) {
    const name = `sbh-file-${f.id}.json`, there = remote.find((r) => r.name === name);
    if (!there || (f.deleted && sent[f.id] !== 'deleted')) { say('Đang gửi chứng từ…'); await upload(name, await db.packFile(f), there?.id); sent[f.id] = f.deleted ? 'deleted' : 'ok'; }
  }
  for (const r of remote) {
    const id = r.name.match(/^sbh-file-(.+)\.json$/)?.[1];
    if (!id) continue;
    const mine = await db.get('files', id);
    if (!mine || (!mine.deleted && sent[id] !== 'ok')) { const item = await download(r.id); if (!mine || item.updatedAt > mine.updatedAt) { await db.putRaw('files', await db.unpackFile(item)); got++; } sent[id] = item.deleted ? 'deleted' : 'ok'; }
  }
  await db.setKV('sent', sent);
  say('Đang gửi dữ liệu…');
  await upload('sbh-data.json', await db.snapshot({ files: false }), main[0]?.id);
  await db.setKV('lastSync', new Date().toISOString());
  return got;
}

/* ---------- Hỏi AI ---------- */
export function context(pack, question) {
  const words = question.toLowerCase().split(/\s+/).filter((w) => w.length > 2);
  const score = (s) => words.filter((w) => s.toLowerCase().includes(w)).length;
  const topics = [...pack.topics].sort((a, b) => score(b.t + b.a + b.k) - score(a.t + a.a + a.k)).slice(0, 6);
  return `Quyền lợi gói ${pack.name}:\n${topics.map((t) => `- ${t.t}: ${t.a} (${t.s})`).join('\n')}\nĐiểm loại trừ:\n${pack.exclusions.map((e) => `${e.n}. ${e.text}`).join('\n')}`;
}
export const claudePrompt = (pack, q) => `Tôi hỏi về bảo hiểm sức khỏe. Dựa trên trích quy định dưới đây, trả lời ngắn gọn, nói rõ chỗ nào quy định không nêu.\n\nCâu hỏi: ${q}\n\n${context(pack, q)}`;
export async function gemini(key, pack, q) {
  const root = 'https://generativelanguage.googleapis.com/v1beta/';
  const list = await (await fetch(root + 'models?pageSize=200', { headers: { 'x-goog-api-key': key } })).json();
  if (list.error) throw new Error('Khóa AI không dùng được: ' + list.error.message);
  const model = list.models.filter((m) => m.supportedGenerationMethods?.includes('generateContent') && /flash/.test(m.name) && !/image|tts|audio|live|preview|exp/.test(m.name)).map((m) => m.name).sort().pop();
  if (!model) throw new Error('Không tìm thấy mô hình AI phù hợp');
  const r = await (await fetch(`${root}${model}:generateContent`, { method: 'POST', headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' }, body: JSON.stringify({ contents: [{ parts: [{ text: claudePrompt(pack, q) }] }] }) })).json();
  if (r.error) throw new Error(r.error.message);
  return r.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') || 'AI không trả lời được';
}
