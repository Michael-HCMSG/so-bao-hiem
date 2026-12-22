// Lưu dữ liệu ngay trên điện thoại (IndexedDB). Dữ liệu tách khỏi phần mềm nên cập nhật bản mới không mất.
export const SCHEMA = 1; // Khi đổi cấu trúc dữ liệu: tăng số này và thêm bước vào MIGRATIONS.
const MIGRATIONS = {}; // ví dụ: 2: (data) => { ...; return data; }
export const STORES = ['members', 'claims', 'bhyt', 'files', 'kv', 'backups'];
let dbp;
function open() {
  return (dbp ||= new Promise((ok, fail) => {
    const r = indexedDB.open('so-bao-hiem', 1);
    r.onupgradeneeded = () => { for (const s of STORES) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s, { keyPath: 'id' }); };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => fail(r.error);
  }));
}
async function tx(store, mode, fn) {
  const db = await open();
  return new Promise((ok, fail) => {
    const t = db.transaction(store, mode);
    const req = fn(t.objectStore(store));
    t.oncomplete = () => ok(req?.result);
    t.onerror = t.onabort = () => fail(t.error);
  });
}
export const all = (s) => tx(s, 'readonly', (o) => o.getAll());
export const get = (s, id) => tx(s, 'readonly', (o) => o.get(id));
export const putRaw = (s, v) => tx(s, 'readwrite', (o) => o.put(v));
export const put = async (s, v) => { v.id ||= crypto.randomUUID(); v.updatedAt = new Date().toISOString(); await putRaw(s, v); return v; };
// Xóa mềm để khi đồng bộ, máy kia cũng biết là đã xóa.
export const remove = async (s, id) => { const v = await get(s, id); if (v) await put(s, s === 'files' ? { id, deleted: true } : { ...v, deleted: true }); };
export const live = async (s) => (await all(s)).filter((x) => !x.deleted);
export const getKV = async (id, def) => (await get('kv', id))?.value ?? def;
export const setKV = (id, value) => put('kv', { id, value });

const b64 = (blob) => new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(blob); });
export const packFile = async (f) => (f.blob ? { ...f, blob: undefined, data: await b64(f.blob) } : f);
export const unpackFile = async (f) => (f.data ? { ...f, data: undefined, blob: await (await fetch(f.data)).blob() } : f);
const SHARED_KV = ['pack', 'clinics']; // cài đặt riêng của từng máy (PIN, khóa AI) không đem đi

export async function snapshot({ files = true } = {}) {
  const out = { app: 'so-bao-hiem', schema: SCHEMA, at: new Date().toISOString(), members: await all('members'), claims: await all('claims'), bhyt: await all('bhyt'), kv: (await all('kv')).filter((k) => SHARED_KV.includes(k.id)), files: [] };
  if (files) out.files = await Promise.all((await all('files')).map(packFile));
  return out;
}
export function migrate(data) {
  if (data.app !== 'so-bao-hiem') throw new Error('Đây không phải file sao lưu của app');
  if (data.schema > SCHEMA) throw new Error('File sao lưu thuộc bản app mới hơn. Hãy cập nhật app trước.');
  for (let v = data.schema + 1; v <= SCHEMA; v++) data = MIGRATIONS[v](data);
  return { ...data, schema: SCHEMA };
}
// Gộp dữ liệu: bản ghi nào sửa sau thì giữ. Không bao giờ xóa trắng dữ liệu đang có.
export async function merge(raw) {
  const data = migrate(raw);
  let changed = 0;
  for (const s of ['members', 'claims', 'bhyt', 'kv', 'files']) for (const item of data[s] || []) {
    const mine = await get(s, item.id);
    if (mine && (mine.updatedAt || '') >= (item.updatedAt || '')) continue;
    await putRaw(s, s === 'files' ? await unpackFile(item) : item);
    changed++;
  }
  return changed;
}
export async function upgradeIfNeeded() {
  const have = await getKV('schema', 0);
  if (have && have < SCHEMA) {
    await putRaw('backups', { id: 'truoc-nang-cap-' + have, data: await snapshot() }); // tự sao lưu trước khi đổi
    const next = migrate({ ...(await snapshot()), schema: have });
    for (const s of ['members', 'claims', 'bhyt', 'kv', 'files']) for (const item of next[s]) await putRaw(s, s === 'files' ? await unpackFile(item) : item);
  }
  if (have !== SCHEMA) await setKV('schema', SCHEMA);
}
