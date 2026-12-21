// Data layer backed by Supabase (Postgres + Auth + Storage).
// The vendored UMD bundle (vendor/supabase.js) exposes `window.supabase`.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';
import { CHECKLIST, todayISO, summariseEntry } from './program.js';
import { STORAGE_MODE } from './mode.js';
import { localApi, LOCAL_SESSION } from './local-store.js';

export const isLocal = STORAGE_MODE === 'local';

const BUCKET = 'meal-photos';
const SIGNED_URL_TTL = 60 * 60 * 6; // 6 hours

const cloudConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
export const isConfigured = isLocal || cloudConfigured;

export const sb = !isLocal && cloudConfigured
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    })
  : null;

/** Turn a Supabase `{ data, error }` result into a value or a thrown Error. */
function unwrap({ data, error }) {
  if (error) throw new Error(error.message || '資料庫錯誤');
  return data;
}

async function uid() {
  const { data } = await sb.auth.getSession();
  const id = data.session?.user?.id;
  if (!id) throw new Error('請先登入');
  return id;
}

async function withSignedUrls(photos) {
  if (!photos.length) return photos;
  const signed = unwrap(await sb.storage.from(BUCKET).createSignedUrls(photos.map((p) => p.path), SIGNED_URL_TTL));
  const byPath = new Map(signed.map((s) => [s.path, s.signedUrl]));
  return photos.map((p) => ({ ...p, url: byPath.get(p.path) || '' }));
}

const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

const cloudApi = {
  async settings() {
    const id = await uid();
    const row = unwrap(await sb.from('profiles').select('settings').eq('user_id', id).maybeSingle());
    return row?.settings || {};
  },

  /** Merge a patch into the settings; a `null` value removes that key. */
  async saveSettings(patch) {
    const id = await uid();
    const current = await cloudApi.settings();
    const next = { ...current };
    for (const [k, v] of Object.entries(patch)) {
      if (v === null) delete next[k];
      else next[k] = v;
    }
    unwrap(await sb.from('profiles').upsert({ user_id: id, settings: next, updated_at: new Date().toISOString() }));
    return next;
  },

  async foodsRange(from, to) {
    const id = await uid();
    const rows = unwrap(await sb.from('entries').select('date, foods:data->foods').eq('user_id', id).gte('date', from).lte('date', to));
    return rows.map((r) => ({ date: r.date, foods: r.foods ?? [] }));
  },

  /** Daily summaries in a date range, with a photo count per day. */
  async entries(from, to) {
    const id = await uid();
    const [rows, photos] = await Promise.all([
      sb.from('entries')
        .select('date, weight, body_fat, water_glasses, sleep_hours, mood, exercise_kcal, relax_mins, checklist_done, checklist_total, updated_at')
        .eq('user_id', id).gte('date', from).lte('date', to).order('date'),
      sb.from('photos').select('date').eq('user_id', id).gte('date', from).lte('date', to),
    ]).then((rs) => rs.map(unwrap));
    const counts = new Map();
    for (const p of photos) counts.set(p.date, (counts.get(p.date) || 0) + 1);
    return rows.map((r) => ({ ...r, photo_count: counts.get(r.date) || 0 }));
  },

  /**
   * The 四種快樂 part of each journal in a date range, in one request
   * (only `data->joy` is read, not the whole journal). Returns [{ date, joy }].
   */
  async joyRange(from, to) {
    const id = await uid();
    const rows = unwrap(
      await sb.from('entries').select('date, joy:data->joy').eq('user_id', id).gte('date', from).lte('date', to).order('date')
    );
    return rows.map((r) => ({ date: r.date, joy: r.joy ?? r.data?.joy ?? null }));
  },

  async entry(date) {
    const id = await uid();
    const [row, photos] = await Promise.all([
      sb.from('entries').select('data, updated_at').eq('user_id', id).eq('date', date).maybeSingle(),
      sb.from('photos').select('id, date, meal, path, created_at').eq('user_id', id).eq('date', date).order('id'),
    ]).then((rs) => rs.map(unwrap));
    return { date, data: row?.data ?? null, updatedAt: row?.updated_at ?? null, photos: await withSignedUrls(photos) };
  },

  /** `items` is the checklist that applies to this day (it differs per phase). */
  async saveEntry(date, data, items = CHECKLIST) {
    const id = await uid();
    unwrap(await sb.from('entries').upsert({ user_id: id, date, data, ...summariseEntry(data, items), updated_at: new Date().toISOString() }));
  },

  async uploadPhoto(date, meal, blob) {
    const id = await uid();
    const path = `${id}/${date}/${meal}-${crypto.randomUUID()}.${EXT[blob.type] || 'jpg'}`;
    unwrap(await sb.storage.from(BUCKET).upload(path, blob, { contentType: blob.type, upsert: false }));
    try {
      const row = unwrap(await sb.from('photos').insert({ user_id: id, date, meal, path }).select('id, date, meal, path, created_at').single());
      return (await withSignedUrls([row]))[0];
    } catch (err) {
      await sb.storage.from(BUCKET).remove([path]);
      throw err;
    }
  },

  /** The stored image file of a photo, as a Blob. */
  async downloadPhoto(photo) {
    return unwrap(await sb.storage.from(BUCKET).download(photo.path));
  },

  async deletePhoto(photo) {
    unwrap(await sb.from('photos').delete().eq('id', photo.id));
    await sb.storage.from(BUCKET).remove([photo.path]);
  },

  /** Download every record (photos as signed links) as a JSON file. */
  async exportAll() {
    const id = await uid();
    const [settings, entries, photos] = await Promise.all([
      cloudApi.settings(),
      sb.from('entries').select('date, data, updated_at').eq('user_id', id).order('date').then(unwrap),
      sb.from('photos').select('id, date, meal, path, created_at').eq('user_id', id).order('id').then(unwrap),
    ]);
    const payload = { exportedAt: new Date().toISOString(), settings, entries, photos: await withSignedUrls(photos) };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const a = Object.assign(document.createElement('a'), {
      href: URL.createObjectURL(blob),
      download: `slimpath-${todayISO()}.json`, // local date, not UTC
    });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  },
};

export const api = isLocal ? localApi : cloudApi;

// ---------- auth ----------
const redirectTo = () => `${location.origin}${location.pathname}`;

const cloudAuth = {
  async session() {
    const { data } = await sb.auth.getSession();
    return data.session;
  },
  onChange(cb) {
    return sb.auth.onAuthStateChange((event, session) => cb(event, session));
  },
  async signIn(email, password) {
    return unwrap(await sb.auth.signInWithPassword({ email, password }));
  },
  async signUp(email, password) {
    return unwrap(await sb.auth.signUp({ email, password, options: { emailRedirectTo: redirectTo() } }));
  },
  async sendReset(email) {
    return unwrap(await sb.auth.resetPasswordForEmail(email, { redirectTo: redirectTo() }));
  },
  async updatePassword(password) {
    return unwrap(await sb.auth.updateUser({ password }));
  },
  async signOut() {
    await sb.auth.signOut();
  },
};

// Local mode has no accounts: a fixed session that never changes.
const localAuth = {
  async session() {
    return LOCAL_SESSION;
  },
  onChange(cb) {
    setTimeout(() => cb('INITIAL_SESSION', LOCAL_SESSION), 0);
    return { data: { subscription: { unsubscribe() {} } } };
  },
  async signOut() {},
};

export const auth = isLocal ? localAuth : cloudAuth;
