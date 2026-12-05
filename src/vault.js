// Lockbox vault core: reads and writes standard KeePass (.kdbx) files.
import * as K from 'kdbxweb';
const kdbxweb = K.default && K.default.Kdbx ? K.default : K;
import { argon2d, argon2id } from 'hash-wasm';

const PV = kdbxweb.ProtectedValue;

kdbxweb.CryptoEngine.setArgon2Impl(
  async (password, salt, memory, iterations, length, parallelism, type, version) => {
    if (version !== 0x13) throw new Error('This vault uses an old Argon2 version that Lockbox does not support.');
    const fn = type === kdbxweb.CryptoEngine.Argon2TypeArgon2id ? argon2id : argon2d;
    const out = await fn({
      password: new Uint8Array(password),
      salt: new Uint8Array(salt),
      parallelism,
      iterations,
      memorySize: memory, // KiB
      hashLength: length,
      outputType: 'binary',
    });
    return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength);
  }
);

// ---------- item types ----------
// Every type maps onto ordinary KeePass fields, so KeePassXC / KeePassium / Strongbox
// show the same data. The type itself lives in entry CustomData (invisible elsewhere).
export const TYPES = {
  login: {
    label: 'Login', plural: 'Logins', icon: 'key', questions: true,
    fields: [
      { key: 'UserName', label: 'username', autocomplete: 'off' },
      { key: 'Password', label: 'password', secret: true, kind: 'password' },
      { key: 'URL', label: 'website', kind: 'url', placeholder: 'https://' },
      { key: 'otp', label: 'one-time password', secret: true, kind: 'otp', placeholder: 'otpauth://… or setup key' },
    ],
  },
  card: {
    label: 'Credit Card', plural: 'Credit Cards', icon: 'card', questions: true,
    fields: [
      { key: 'Cardholder Name', label: 'cardholder name' },
      { key: 'Card Number', label: 'number', secret: true, kind: 'cardnumber', inputmode: 'numeric' },
      { key: 'Expiry Date', label: 'expiry date', placeholder: 'MM/YY' },
      { key: 'CVV', label: 'verification number', secret: true, inputmode: 'numeric' },
      { key: 'PIN', label: 'PIN', secret: true, inputmode: 'numeric' },
      { key: 'URL', label: 'website', kind: 'url', placeholder: 'https://' },
    ],
  },
  identity: {
    label: 'Identity', plural: 'Identities', icon: 'user', questions: true,
    fields: [
      { key: 'First Name', label: 'first name' },
      { key: 'Last Name', label: 'last name' },
      { key: 'Email', label: 'email', kind: 'email' },
      { key: 'Phone', label: 'phone', kind: 'tel' },
      { key: 'Address', label: 'address', multiline: true },
      { key: 'Birthday', label: 'birth date', placeholder: 'MM/DD/YYYY' },
    ],
  },
  note: { label: 'Secure Note', plural: 'Secure Notes', icon: 'note', questions: false, fields: [] },
};
export const TYPE_KEYS = Object.keys(TYPES);

const TYPE_KEY = 'Lockbox.Type';
const FAV_KEY = 'Lockbox.Favorite';
const BUILTIN = new Set(['Title', 'UserName', 'Password', 'URL', 'Notes']);
const OTP_LEGACY = new Set(['TOTP Seed', 'TOTP Settings', 'TimeOtp-Secret-Base32', 'TimeOtp-Secret', 'TimeOtp-Secret-Hex',
  'TimeOtp-Length', 'TimeOtp-Period', 'TimeOtp-Algorithm']);
const Q_RE = /^Security Question (\d+)$/;
const A_RE = /^Security Answer (\d+)$/;

export const str = (v) => (v == null ? '' : v instanceof PV ? v.getText() : String(v));
export const get = (e, k) => str(e.fields.get(k));
export const isProtected = (e, k) => e.fields.get(k) instanceof PV;

function setField(e, k, val, secret) {
  if (!val && !BUILTIN.has(k)) { e.fields.delete(k); return; }
  e.fields.set(k, secret ? PV.fromString(val || '') : val || '');
}

export function typeOf(e) {
  const t = e.customData?.get(TYPE_KEY)?.value;
  if (t && TYPES[t]) return t;
  if (e.fields.has('Card Number')) return 'card';
  if ((e.fields.has('First Name') || e.fields.has('Last Name')) && !get(e, 'Password')) return 'identity';
  if (!get(e, 'UserName') && !get(e, 'Password') && !get(e, 'URL') && get(e, 'Notes')) return 'note';
  return 'login';
}

function setCustom(e, key, value) {
  if (!e.customData) e.customData = new Map();
  if (value == null) e.customData.delete(key);
  else e.customData.set(key, { value: String(value), lastModified: new Date() });
}

export const isFavorite = (e) => e.customData?.get(FAV_KEY)?.value === '1';
export function setFavorite(e, on) { setCustom(e, FAV_KEY, on ? '1' : null); e.times.update(); }

export function questionsOf(e) {
  const qs = new Map();
  for (const [k] of e.fields) {
    let m = k.match(Q_RE);
    if (m) (qs.get(m[1]) || qs.set(m[1], {}).get(m[1])).q = get(e, k);
    m = k.match(A_RE);
    if (m) (qs.get(m[1]) || qs.set(m[1], {}).get(m[1])).a = get(e, k);
  }
  return [...qs.entries()].sort((a, b) => a[0] - b[0]).map(([, v]) => ({ q: v.q || '', a: v.a || '' }));
}

/** Fields that are not part of the item type's layout (kept and shown as "other fields"). */
// KeePassXC keeps some of its own data in entry fields: passkeys, browser settings, and
// extra website URLs. Lockbox shows what is useful, hides the rest, and never drops any of it.
const URL_RE = /^KP2A_URL(_\d+)?$/;
const INTERNAL_RE = /^(KPEX_|KPXC_|KPH: |KeePassXC-Browser Settings$|KeePassHttp Settings$|_etm_)/;
export const isInternalField = (k) => INTERNAL_RE.test(k);

/** Extra websites KeePassXC's browser extension also fills on (KP2A_URL, KP2A_URL_1, …). */
export function urlsOf(e) {
  return [...e.fields.keys()].filter((k) => URL_RE.test(k))
    .sort((a, b) => (+(a.split('_')[2] || 0)) - (+(b.split('_')[2] || 0)))
    .map((k) => get(e, k)).filter(Boolean);
}

/** A passkey saved by KeePassXC (sign-in without a password). */
export function passkeyOf(e) {
  const rp = get(e, 'KPEX_PASSKEY_RELYING_PARTY');
  if (!rp && !e.fields.has('KPEX_PASSKEY_PRIVATE_KEY_PEM')) return null;
  return { site: rp, username: get(e, 'KPEX_PASSKEY_USERNAME') };
}

export function expiryOf(e) {
  if (!e.times.expires || !e.times.expiryTime) return null;
  const at = new Date(e.times.expiryTime);
  return { at, expired: at.getTime() <= Date.now() };
}
const isoDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function hiddenFieldsOf(e) {
  const out = [];
  for (const [k, v] of e.fields) if (INTERNAL_RE.test(k)) out.push({ name: k, value: str(v), secret: v instanceof PV });
  return out;
}

export function customFieldsOf(e) {
  const type = typeOf(e);
  const t = TYPES[type];
  const known = new Set([...BUILTIN, ...t.fields.map((f) => f.key), ...(type === 'login' ? [...OTP_LEGACY, 'otp'] : [])]);
  const out = [];
  for (const [k, v] of e.fields) {
    if (known.has(k) || Q_RE.test(k) || A_RE.test(k) || URL_RE.test(k) || INTERNAL_RE.test(k)) continue;
    out.push({ name: k, value: str(v), secret: v instanceof PV });
  }
  return out;
}

// ---------- drafts (what the editor works on) ----------
export function draftFrom(e, group) {
  const type = typeOf(e);
  const fields = {};
  for (const f of TYPES[type].fields) fields[f.key] = get(e, f.key);
  if (type === 'login' && !fields.otp) fields.otp = legacyOtpUri(e) || '';
  const otpOpts = type === 'login' ? otpOptions(fields.otp) : undefined;
  return {
    type,
    title: get(e, 'Title'),
    fields,
    questions: questionsOf(e),
    custom: customFieldsOf(e),
    notes: get(e, 'Notes'),
    tags: e.tags.join(', '),
    favorite: isFavorite(e),
    otpOpts,
    urls: urlsOf(e),
    expires: expiryOf(e) ? isoDay(expiryOf(e).at) : '',
    hidden: hiddenFieldsOf(e),
    group: group?.uuid.id || e.parentGroup?.uuid.id,
  };
}

export function blankDraft(type, groupId) {
  const fields = {};
  for (const f of TYPES[type].fields) fields[f.key] = '';
  return { type, title: '', fields, questions: [], custom: [], notes: '', tags: '', favorite: false, group: groupId, otpOpts: type === 'login' ? { ...OTP_DEFAULTS } : undefined, urls: [], expires: '', hidden: [] };
}

const norm = (d) => JSON.stringify({ ...d, questions: d.questions.filter((q) => q.q || q.a), custom: d.custom.filter((c) => c.name), urls: (d.urls || []).map((u) => u.trim()).filter(Boolean) });
export const draftChanged = (a, b) => norm(a) !== norm(b);

export function applyDraft(db, e, d, { isNew }) {
  if (!isNew) e.pushHistory();
  const t = TYPES[d.type];
  setCustom(e, TYPE_KEY, d.type);
  setCustom(e, FAV_KEY, d.favorite ? '1' : null);
  setField(e, 'Title', d.title.trim());
  // wipe everything we manage, then rewrite
  for (const k of [...e.fields.keys()]) {
    if (BUILTIN.has(k)) continue;
    e.fields.delete(k);
  }
  if (!e.fields.has('UserName')) setField(e, 'UserName', '');
  if (!e.fields.has('Password')) setField(e, 'Password', '', true);
  if (!e.fields.has('URL')) setField(e, 'URL', '');
  for (const f of t.fields) {
    let v = d.fields[f.key] || '';
    if (f.kind === 'otp') v = normalizeOtp(v, d.title, d.otpOpts);
    setField(e, f.key, v, f.secret || f.key === 'Password');
  }
  let n = 0;
  for (const q of d.questions) {
    if (!q.q && !q.a) continue;
    n++;
    setField(e, `Security Question ${n}`, q.q || `Question ${n}`);
    setField(e, `Security Answer ${n}`, q.a || '', true);
  }
  for (const c of d.custom) if (c.name && !BUILTIN.has(c.name) && !URL_RE.test(c.name)) setField(e, c.name, c.value, c.secret);
  for (const f of d.hidden || []) setField(e, f.name, f.value, f.secret);
  (d.urls || []).map((u) => u.trim()).filter(Boolean).forEach((u, i) => setField(e, i ? `KP2A_URL_${i}` : 'KP2A_URL', u));
  if (d.expires) { e.times.expires = true; e.times.expiryTime = new Date(`${d.expires}T00:00:00`); }
  else if (e.times.expires) { e.times.expires = false; }
  setField(e, 'Notes', d.notes);
  e.tags = d.tags.split(',').map((s) => s.trim()).filter(Boolean);
  e.icon = { login: 0, card: 66, identity: 9, note: 2 }[d.type] ?? 0;
  e.times.update();
  if (d.group && e.parentGroup?.uuid.id !== d.group) {
    const g = findGroup(db, d.group);
    if (g) db.move(e, g);
  }
  db.cleanup({ historyRules: true });
}

// ---------- one-time passwords ----------
function legacyOtpUri(e) {
  const seed = get(e, 'TOTP Seed') || get(e, 'TimeOtp-Secret-Base32');
  if (!seed) return '';
  let period = 30, digits = 6, algo = 'SHA1';
  const s = get(e, 'TOTP Settings');
  let steam = false;
  if (s) { const [p, d] = s.split(';'); period = +p || 30; if (/^s/i.test(d || '')) steam = true; else digits = +d || 6; }
  if (get(e, 'TimeOtp-Period')) period = +get(e, 'TimeOtp-Period') || 30;
  if (get(e, 'TimeOtp-Length')) digits = +get(e, 'TimeOtp-Length') || 6;
  const a = get(e, 'TimeOtp-Algorithm');
  if (/256/.test(a)) algo = 'SHA256'; else if (/512/.test(a)) algo = 'SHA512';
  const secret = seed.replace(/\s/g, '').toUpperCase();
  if (steam) return `otpauth://totp/Steam?secret=${secret}&period=30&digits=5&issuer=Steam&encoder=steam`;
  return `otpauth://totp/Lockbox?secret=${secret}&period=${period}&digits=${digits}&algorithm=${algo}`;
}

export function otpOf(e) {
  return get(e, 'otp') || legacyOtpUri(e);
}

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function base32(bytes) {
  let bits = 0, val = 0, out = '';
  for (const b of bytes) {
    val = (val << 8) | b; bits += 8;
    while (bits >= 5) { out += B32[(val >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += B32[(val << (5 - bits)) & 31];
  return out;
}
/** Setup keys are base32. Steam authenticator exports give a base64 "shared_secret": convert it. */
export function secretToBase32(raw, steam) {
  const t = raw.trim();
  const looksB32 = /^[A-Z2-7\s-]+=*$/i.test(t) && !/[+/]/.test(t) && !(steam && /[a-z]/.test(t) && /[A-Z]/.test(t));
  if (steam && !looksB32 || steam && /[+/=]|[0189]/.test(t)) {
    try {
      const bin = atob(t.replace(/\s/g, ''));
      if (bin.length >= 10) return base32(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
    } catch {}
  }
  return t.replace(/[\s=-]/g, '').toUpperCase();
}

export const OTP_DEFAULTS = { kind: 'standard', digits: 6, period: 30, algorithm: 'SHA1' };

/** Read the code settings out of an otpauth:// link (or defaults for a bare setup key). */
export function otpOptions(v) {
  const o = { ...OTP_DEFAULTS };
  if (!v || !/^otpauth:\/\//i.test(v.trim())) return o;
  try {
    const q = new URL(v.trim()).searchParams;
    if ((q.get('encoder') || '').toLowerCase() === 'steam' || /^steam$/i.test(q.get('issuer') || '') && q.get('digits') === '5') return { ...o, kind: 'steam', digits: 5 };
    o.digits = +q.get('digits') || 6;
    o.period = +q.get('period') || 30;
    const a = (q.get('algorithm') || 'SHA1').toUpperCase();
    o.algorithm = a.includes('512') ? 'SHA512' : a.includes('256') ? 'SHA256' : 'SHA1';
  } catch {}
  return o;
}

/** Turn a pasted setup key or link into a standard otpauth:// link with the chosen settings. */
export function normalizeOtp(v, title, opts) {
  v = (v || '').trim();
  if (!v) return v;
  let u;
  if (/^otpauth:\/\//i.test(v)) {
    try { u = new URL(v); } catch { return v; }
    if (!opts) return v;
  } else {
    const label = encodeURIComponent(title || 'Lockbox');
    u = new URL(`otpauth://totp/${label}`);
    u.searchParams.set('secret', secretToBase32(v, opts?.kind === 'steam'));
    if (title) u.searchParams.set('issuer', title);
  }
  const o = { ...OTP_DEFAULTS, ...(opts || {}) };
  const q = u.searchParams;
  for (const k of ['period', 'digits', 'algorithm', 'encoder']) q.delete(k);
  if (o.kind === 'steam') {
    q.set('period', '30');
    q.set('digits', '5');
    q.set('encoder', 'steam');
    if (!q.get('issuer')) q.set('issuer', 'Steam');
  } else {
    q.set('period', String(o.period));
    q.set('digits', String(o.digits));
    if (o.algorithm !== 'SHA1') q.set('algorithm', o.algorithm);
  }
  return u.href;
}

// ---------- groups ----------
export function recycleBin(db) {
  return db.meta.recycleBinUuid ? db.getGroup(db.meta.recycleBinUuid) : undefined;
}
export function findGroup(db, id) {
  for (const g of db.getDefaultGroup().allGroups()) if (g.uuid.id === id) return g;
  return undefined;
}
export function inTrash(db, item) {
  const bin = recycleBin(db);
  for (let g = item.parentGroup; g; g = g.parentGroup) if (bin && g === bin) return true;
  return false;
}
export function folders(db) {
  const root = db.getDefaultGroup();
  const bin = recycleBin(db);
  const out = [];
  const walk = (g, path) => {
    for (const c of g.groups) {
      if (c === bin) continue;
      const p = path ? `${path} / ${c.name}` : c.name;
      out.push({ id: c.uuid.id, name: p, group: c });
      walk(c, p);
    }
  };
  walk(root, '');
  return out;
}
export function liveEntries(db) {
  return [...db.getDefaultGroup().allEntries()].filter((e) => !inTrash(db, e));
}
export function trashEntries(db) {
  const bin = recycleBin(db);
  return bin ? [...bin.allEntries()] : [];
}
export function findEntry(db, id) {
  for (const e of db.getDefaultGroup().allEntries()) if (e.uuid.id === id) return e;
  return undefined;
}
export function createEntry(db, groupId) {
  const g = (groupId && findGroup(db, groupId)) || db.getDefaultGroup();
  return db.createEntry(g);
}
export function trash(db, e) { db.remove(e); }
export function deleteForever(db, e) { db.move(e, null); }
export function restore(db, e) {
  const prev = e.previousParentGroup && db.getGroup(e.previousParentGroup);
  db.move(e, prev && !inTrash(db, prev) ? prev : db.getDefaultGroup());
  e.times.update();
}
export function createFolder(db, name, parentId) {
  const parent = (parentId && findGroup(db, parentId)) || db.getDefaultGroup();
  return db.createGroup(parent, name);
}

/** When a password was last set: walk history back while the password stays the same. */
export function passwordSetAt(e) {
  const cur = get(e, 'Password');
  let t = e.times.creationTime || e.times.lastModTime;
  for (let i = e.history.length - 1; i >= 0; i--) {
    const h = e.history[i];
    if (get(h, 'Password') !== cur) { t = e.history[i + 1]?.times.lastModTime || e.times.lastModTime; return t; }
  }
  return t;
}

export function passwordHistory(e) {
  const out = [];
  let last = get(e, 'Password');
  for (let i = e.history.length - 1; i >= 0; i--) {
    const p = get(e.history[i], 'Password');
    if (p && p !== last) { out.push({ password: p, until: (e.history[i + 1] || e).times.lastModTime }); }
    last = p;
  }
  return out;
}

export function attachments(e) {
  const out = [];
  for (const [name, b] of e.binaries) {
    let v = b && b.value !== undefined ? b.value : b;
    out.push({ name, get: () => (v instanceof PV ? v.getBinary() : new Uint8Array(v)) });
  }
  return out;
}

// ---------- icons (stored in the vault as KeePass custom icons) ----------
export function iconOf(db, e) {
  if (!e.customIcon) return undefined;
  const ic = db.meta.customIcons.get(e.customIcon.id);
  return ic ? { id: e.customIcon.id, data: ic.data, name: ic.name || '' } : undefined;
}
const sameBytes = (a, b) => {
  if (a.byteLength !== b.byteLength) return false;
  const x = new Uint8Array(a), y = new Uint8Array(b);
  for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return false;
  return true;
};
/** Attach an icon (PNG bytes) to an entry, reusing an identical icon already in the vault. */
export function setIcon(db, e, data, name = '') {
  let id;
  for (const [k, ic] of db.meta.customIcons) if (sameBytes(ic.data, data)) { id = k; break; }
  if (!id) {
    const uuid = kdbxweb.KdbxUuid.random();
    db.meta.customIcons.set(uuid.id, { data, name, lastModified: new Date() });
    id = uuid.id;
  }
  e.customIcon = new kdbxweb.KdbxUuid(id);
  e.times.update();
}
export function clearIcon(db, e) {
  e.customIcon = undefined;
  e.times.update();
}
/** Entries (live) that share a site, so one download can serve all of them. */
export function domainOf(url) {
  if (!url) return '';
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(url) ? url : `https://${url}`);
    if (!/^https?:$/.test(u.protocol)) return '';
    return u.hostname.replace(/^www\./, '').toLowerCase();
  } catch { return ''; }
}

// ---------- open / create / save ----------
export async function makeCredentials(password, keyFileData) {
  const c = new kdbxweb.Credentials(password ? PV.fromString(password) : null, keyFileData || null);
  await c.ready;
  return c;
}

export async function open(data, password, keyFileData) {
  const creds = await makeCredentials(password, keyFileData);
  try {
    return await kdbxweb.Kdbx.load(data, creds);
  } catch (err) {
    if (err?.code === kdbxweb.Consts.ErrorCodes.InvalidKey) throw new Error('Wrong master password or key file.');
    if (err?.code === kdbxweb.Consts.ErrorCodes.BadSignature) throw new Error('That file is not a KeePass vault (.kdbx).');
    throw err;
  }
}

export function setStrongKdf(db) {
  const { VarDictionary, Int64 } = kdbxweb;
  db.setKdf(kdbxweb.Consts.KdfId.Argon2id);
  const p = db.header.kdfParameters;
  p.set('M', VarDictionary.ValueType.UInt64, new Int64(64 * 1024 * 1024)); // 64 MiB
  p.set('I', VarDictionary.ValueType.UInt64, new Int64(10));
  p.set('P', VarDictionary.ValueType.UInt32, 2);
}

export async function create(name, password, keyFileData) {
  const creds = await makeCredentials(password, keyFileData);
  const db = kdbxweb.Kdbx.create(creds, name);
  setStrongKdf(db);
  db.meta.historyMaxItems = 10;
  return db;
}

export async function changeMasterPassword(db, password) {
  await db.credentials.setPassword(PV.fromString(password));
}

export async function save(db) {
  db.cleanup({ customIcons: true });
  return db.save();
}

/** Merge changes someone else made to the file (e.g. KeePassium via sync) into db. */
export async function mergeFrom(db, data) {
  const remote = await kdbxweb.Kdbx.load(data, db.credentials);
  db.merge(remote);
}

export function kdfInfo(db) {
  const p = db.header.kdfParameters;
  if (!p) return 'AES-KDF';
  const uuid = kdbxweb.ByteUtils.bytesToBase64(p.get('$UUID'));
  const name = uuid === kdbxweb.Consts.KdfId.Argon2id ? 'Argon2id' : uuid === kdbxweb.Consts.KdfId.Argon2d ? 'Argon2d' : 'AES-KDF';
  if (name === 'AES-KDF') return name;
  const num = (v) => (typeof v === 'number' ? v : v?.value ?? 0);
  return `${name}, ${Math.round(num(p.get('M')) / 1048576)} MiB, ${num(p.get('I'))} iterations`;
}

export { kdbxweb };

// ---------- more item & folder actions ----------
/** A copy of an item, with its own id and no password history. */
export function duplicate(db, e) {
  const c = db.createEntry(e.parentGroup || db.getDefaultGroup());
  const id = c.uuid;
  c.copyFrom(e);
  c.uuid = id;
  c.history = [];
  if (e.customData) c.customData = new Map([...e.customData].map(([k, v]) => [k, { ...v }]));
  setField(c, 'Title', `${get(e, 'Title') || 'Untitled'} copy`);
  const now = new Date();
  c.times.creationTime = now;
  c.times.update();
  return c;
}

export async function addAttachment(db, e, name, data) {
  let n = name, i = 2;
  while (e.binaries.has(n)) { const dot = name.lastIndexOf('.'); n = dot > 0 ? `${name.slice(0, dot)} (${i})${name.slice(dot)}` : `${name} (${i})`; i++; }
  e.pushHistory();
  const bin = await db.createBinary(PV.fromBinary(new Uint8Array(data)));
  e.binaries.set(n, bin);
  e.times.update();
  return n;
}
export function removeAttachment(e, name) {
  e.pushHistory();
  e.binaries.delete(name);
  e.times.update();
}

export function renameFolder(db, id, name) {
  const g = findGroup(db, id);
  if (!g) return;
  g.name = name;
  g.times.update();
}
/** Moves the folder (and everything in it) to Trash, like KeePassXC does. */
export function trashFolder(db, id) {
  const g = findGroup(db, id);
  if (g) db.remove(g);
}

/** Is this the vault's current master password? (Compares hashes; never stores the text.) */
export async function checkMasterPassword(db, password) {
  const c = new kdbxweb.Credentials(PV.fromString(password));
  await c.ready;
  const a = c.passwordHash?.getBinary(), b = db.credentials.passwordHash?.getBinary();
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

/** Card network from the number's first digits, for display only. */
export function cardBrand(num) {
  const n = (num || '').replace(/\D/g, '');
  if (/^4/.test(n)) return 'VISA';
  if (/^(5[1-5]|2[2-7])/.test(n)) return 'MASTERCARD';
  if (/^3[47]/.test(n)) return 'AMEX';
  if (/^6(011|5|4[4-9])/.test(n)) return 'DISCOVER';
  return '';
}
