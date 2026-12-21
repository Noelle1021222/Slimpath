// Local mode: the same data interface as api.js, stored in this browser's IndexedDB.
// Nothing leaves the device; clearing the browser's site data deletes it.
import { CHECKLIST, summariseEntry, todayISO, checklistFor, locate } from './program.js';

const DB_NAME = 'slimpath';
const DB_VERSION = 1;
let dbPromise = null;

function openDb() {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
      if (!db.objectStoreNames.contains('entries')) db.createObjectStore('entries', { keyPath: 'date' });
      if (!db.objectStoreNames.contains('photos')) {
        const photos = db.createObjectStore('photos', { keyPath: 'id', autoIncrement: true });
        photos.createIndex('date', 'date');
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(new Error('無法開啟瀏覽器資料庫'));
  });
  return dbPromise;
}

/** Run `fn(stores)` in one transaction and resolve with its return value once committed. */
async function tx(names, mode, fn) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const t = db.transaction(names, mode);
    const stores = Object.fromEntries([names].flat().map((n) => [n, t.objectStore(n)]));
    let result;
    Promise.resolve(fn(stores)).then((r) => { result = r; }, reject);
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error || new Error('儲存失敗'));
    t.onabort = () => reject(t.error || new Error('儲存失敗'));
  });
}
const req = (r) => new Promise((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
const range = (from, to) => IDBKeyRange.bound(from, to);

async function photosBetween(from, to) {
  return tx('photos', 'readonly', ({ photos }) => req(photos.index('date').getAll(range(from, to))));
}
const withUrl = (p) => ({ id: p.id, date: p.date, meal: p.meal, path: `local/${p.id}`, created_at: p.created_at, url: URL.createObjectURL(p.blob) });

// Ask the browser not to evict this data under storage pressure (best effort).
navigator.storage?.persist?.().catch(() => {});

export const localApi = {
  async settings() {
    return (await tx('kv', 'readonly', ({ kv }) => req(kv.get('settings')))) || {};
  },
  async saveSettings(patch) {
    const next = { ...(await localApi.settings()) };
    for (const [k, v] of Object.entries(patch)) {
      if (v === null) delete next[k];
      else next[k] = v;
    }
    await tx('kv', 'readwrite', ({ kv }) => req(kv.put(next, 'settings')));
    return next;
  },
  async entries(from, to) {
    const [rows, photos] = await Promise.all([
      tx('entries', 'readonly', ({ entries }) => req(entries.getAll(range(from, to)))),
      photosBetween(from, to),
    ]);
    const counts = new Map();
    for (const p of photos) counts.set(p.date, (counts.get(p.date) || 0) + 1);
    return rows.map((r) => ({ date: r.date, ...r.summary, updated_at: r.updated_at, photo_count: counts.get(r.date) || 0 }));
  },
  async joyRange(from, to) {
    const rows = await tx('entries', 'readonly', ({ entries }) => req(entries.getAll(range(from, to))));
    return rows.map((r) => ({ date: r.date, joy: r.data?.joy ?? null }));
  },
  /** Food items per day in a range (for weekly 想少吃 counts). */
  async foodsRange(from, to) {
    const rows = await tx('entries', 'readonly', ({ entries }) => req(entries.getAll(range(from, to))));
    return rows.map((r) => ({ date: r.date, foods: r.data?.foods ?? [] }));
  },
  async entry(date) {
    const [row, photos] = await Promise.all([
      tx('entries', 'readonly', ({ entries }) => req(entries.get(date))),
      photosBetween(date, date),
    ]);
    return { date, data: row?.data ?? null, updatedAt: row?.updated_at ?? null, photos: photos.map(withUrl) };
  },
  async saveEntry(date, data, items = CHECKLIST) {
    const row = { date, data, summary: summariseEntry(data, items), updated_at: new Date().toISOString() };
    await tx('entries', 'readwrite', ({ entries }) => req(entries.put(row)));
  },
  async uploadPhoto(date, meal, blob) {
    const rec = { date, meal, blob, created_at: new Date().toISOString() };
    rec.id = await tx('photos', 'readwrite', ({ photos }) => req(photos.add(rec)));
    return withUrl(rec);
  },
  async downloadPhoto(photo) {
    const rec = await tx('photos', 'readonly', ({ photos }) => req(photos.get(photo.id)));
    if (!rec) throw new Error('找不到這張照片');
    return rec.blob;
  },
  async deletePhoto(photo) {
    await tx('photos', 'readwrite', ({ photos }) => req(photos.delete(photo.id)));
  },
  /** Everything, photos included as data URLs, so the file is a complete backup. */
  async exportAll() {
    const [settings, entries, photos] = await Promise.all([
      localApi.settings(),
      tx('entries', 'readonly', ({ entries }) => req(entries.getAll())),
      tx('photos', 'readonly', ({ photos }) => req(photos.getAll())),
    ]);
    const toDataUrl = (blob) => new Promise((resolve) => { const r = new FileReader(); r.onload = () => resolve(r.result); r.readAsDataURL(blob); });
    const payload = {
      app: 'slimpath',
      schemaVersion: 2,
      exportedAt: new Date().toISOString(),
      storage: 'local',
      profileId: settings.profileId ?? null,
      settings,
      entries: entries.map((e) => ({ date: e.date, data: e.data, updated_at: e.updated_at })),
      photos: await Promise.all(photos.map(async (p) => ({ id: p.id, date: p.date, meal: p.meal, created_at: p.created_at, dataUrl: await toDataUrl(p.blob) }))),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `slimpath-${todayISO()}.json` });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  },
  /**
   * Replace everything on this device with a backup made by exportAll().
   * Validates the whole file first, so a bad file changes nothing.
   */
  async importAll(payload) {
    if (!payload || typeof payload !== 'object' || !Array.isArray(payload.entries) || typeof payload.settings !== 'object') {
      throw new Error('這不是 Slimpath 的備份檔');
    }
    const isDate = (d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d);
    const entries = payload.entries.filter((e) => e && isDate(e.date));
    const photoRows = Array.isArray(payload.photos) ? payload.photos.filter((p) => p && isDate(p.date) && typeof p.dataUrl === 'string' && p.dataUrl.startsWith('data:image/')) : [];
    const photos = await Promise.all(photoRows.map(async (p) => ({
      ...(Number.isInteger(p.id) ? { id: p.id } : {}),
      date: p.date,
      meal: p.meal,
      created_at: p.created_at || new Date().toISOString(),
      blob: await (await fetch(p.dataUrl)).blob(),
    })));
    const settings = { ...payload.settings };
    if (payload.profileId && !settings.profileId) settings.profileId = payload.profileId;
    // Every request is queued synchronously: requests in one transaction run in order,
    // and nothing awaits in between (an await could let the transaction auto-commit early).
    await tx(['kv', 'entries', 'photos'], 'readwrite', (st) => {
      st.kv.clear();
      st.entries.clear();
      st.photos.clear();
      st.kv.put(settings, 'settings');
      for (const e of entries) {
        const data = e.data && typeof e.data === 'object' ? e.data : {};
        const items = settings.startDate ? checklistFor(locate(settings.startDate, e.date)?.phase.id) : CHECKLIST;
        st.entries.put({ date: e.date, data, summary: summariseEntry(data, items), updated_at: e.updated_at || new Date().toISOString() });
      }
      for (const p of photos) st.photos.put(p);
    });
    return { entries: entries.length, photos: photos.length };
  },
};

export const LOCAL_SESSION = { user: { id: 'local', email: '' } };
