// Lockbox — a 1Password-style app for KeePass (.kdbx) vaults.
import { DESKTOP, tauriHandle, saveAs } from './desktop.js';
import * as V from './vault.js';
import * as G from './gen.js';
import { parseOtp, totp } from './totp.js';

// ============================================================ DOM helpers
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === 'class') el.className = v;
      else if (k === 'value' || k === 'checked' || k === 'selected') el[k] = v;
      else if (k === 'ref') v(el);
      else el.setAttribute(k, v === true ? '' : v);
    }
  }
  add(el, kids);
  return el;
}
function add(el, kids) {
  for (const k of kids) {
    if (k == null || k === false) continue;
    if (Array.isArray(k)) add(el, k);
    else el.append(k instanceof Node ? k : document.createTextNode(String(k)));
  }
}
const $ = (s, r = document) => r.querySelector(s);

const ICONS = {
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  key: '<circle cx="7.5" cy="15.5" r="4.5"/><path d="M10.7 12.3 20 3m-3 3 3 3m-6 0 2 2"/>',
  card: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20M6 15h4"/>',
  user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  note: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M16 13H8m8 4H8"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  trash: '<path d="M3 6h18M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  star: '<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/>',
  folder: '<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>',
  tag: '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L2 12V2h10l8.6 8.6a2 2 0 0 1 0 2.8z"/><circle cx="7" cy="7" r="1"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M17.9 17.9A10 10 0 0 1 12 20c-7 0-11-8-11-8a18 18 0 0 1 5.1-5.9M9.9 4.2A9 9 0 0 1 12 4c7 0 11 8 11 8a18 18 0 0 1-2.2 3.2M14.1 14.1a3 3 0 1 1-4.2-4.2M1 1l22 22"/>',
  dice: '<rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="8.5" cy="8.5" r="1.2" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1.2" fill="currentColor"/><circle cx="15.5" cy="8.5" r="1.2" fill="currentColor"/><circle cx="8.5" cy="15.5" r="1.2" fill="currentColor"/>',
  refresh: '<path d="M23 4v6h-6M1 20v-6h6"/><path d="M3.5 9a9 9 0 0 1 14.9-3.4L23 10M1 14l4.6 4.4A9 9 0 0 0 20.5 15"/>',
  settings: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
  external: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14 21 3"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  back: '<path d="m15 18-6-6 6-6"/>',
  menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
  help: '<circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  restore: '<path d="M1 4v6h6"/><path d="M3.5 15a9 9 0 1 0 2.1-9.4L1 10"/>',
  alert: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  wand: '<path d="m15 4 5 5L9 20l-5-5zM13 6l5 5M5 3v4M3 5h4M19 15v4M17 17h4"/>',
  paperclip: '<path d="m21.4 11.1-9.2 9.2a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5"/>',
  more: '<circle cx="5" cy="12" r="1.4" fill="currentColor"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/><circle cx="19" cy="12" r="1.4" fill="currentColor"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
};
function icon(name, size = 18) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('width', size);
  s.setAttribute('height', size);
  s.setAttribute('fill', 'none');
  s.setAttribute('stroke', 'currentColor');
  s.setAttribute('stroke-width', '2');
  s.setAttribute('stroke-linecap', 'round');
  s.setAttribute('stroke-linejoin', 'round');
  s.setAttribute('aria-hidden', 'true');
  s.classList.add('ic');
  s.innerHTML = ICONS[name] || '';
  return s;
}
/** The Lockbox wordmark, Bankroll-style: a padlock mark and LOCK in white, BOX in the accent color. */
function logo(size = 22) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 32 32');
  s.setAttribute('width', size + 6);
  s.setAttribute('height', size + 6);
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML = '<path d="M10 14V10a6 6 0 0 1 12 0v4" fill="none" stroke="var(--accent)" stroke-width="3.4"/><rect x="5" y="14" width="22" height="16" fill="var(--accent)"/><rect x="14.4" y="19" width="3.2" height="6.5" fill="#000" fill-opacity=".35"/>';
  return h('span', { class: 'logo', style: `--lg:${size}px` }, s, h('b', null, 'Lock', h('span', null, 'box')));
}

const iconBtn = (name, title, onClick, cls = '') =>
  h('button', { type: 'button', class: `icon-btn ${cls}`, title, 'aria-label': title, onClick }, icon(name));

// ============================================================ settings & storage
const DEFAULTS = {
  autoLockMin: 10,
  clipSec: 30,
  theme: 'system',
  accent: 'orange',
  bg: 'warm', // dark background: 'warm' | 'graphite' | 'black'
  kpxcUnlock: 'on', // desktop: open KeePassXC unlocked when Lockbox unlocks
  kpxcOnLock: 'close', // 'close' | 'lock' | 'none'
  kpxcPath: '',
  answerStyle: 'words',
  sort: 'az',
  iconSource: 'ddg', // 'server' | 'ddg' | 'off'
  iconServer: '',
  gen: { mode: 'random', length: 20, digits: true, symbols: true, avoidAmbiguous: false, words: 4, separator: '-', capitalize: true, number: true },
};
let settings = structuredClone(DEFAULTS);
try {
  const s = JSON.parse(localStorage.getItem('lockbox.settings') || '{}');
  settings = { ...settings, ...s, gen: { ...settings.gen, ...(s.gen || {}) } };
} catch {}
function saveSettings() { try { localStorage.setItem('lockbox.settings', JSON.stringify(settings)); } catch {} }
// v1.2 switched to the Bankroll look: move existing installs to its orange + warm background once
if (!settings.look2) { settings.accent = 'orange'; settings.bg = 'warm'; settings.look2 = true; saveSettings(); }
const ACCENTS = {
  blue: ['Blue', '#5aa2ff', '#2f6fd8'],
  orange: ['Orange (Bankroll)', '#f28a35', '#d5661a'],
  teal: ['Teal', '#3ccfb4', '#0e8a77'],
  violet: ['Violet', '#b28cff', '#7552d6'],
};
function applyTheme() {
  document.documentElement.dataset.theme = settings.theme;
  document.documentElement.dataset.bg = settings.bg || 'warm';
  const [, dark, light] = ACCENTS[settings.accent] || ACCENTS.blue;
  let st = document.getElementById('accent-style');
  if (!st) { st = document.createElement('style'); st.id = 'accent-style'; document.head.append(st); }
  const soft = (hex, a) => `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${a})`;
  const darkRule = `--accent:${dark};--accent-soft:${soft(dark, 0.14)};--digit:${dark}`;
  const lightRule = `--accent:${light};--accent-soft:${soft(light, 0.11)};--digit:${light}`;
  st.textContent = `:root{${darkRule}}@media (prefers-color-scheme: light){:root:not([data-theme='dark']){${lightRule}}}:root[data-theme='light']{${lightRule}}`;
}

const idb = (() => {
  let p;
  const open = () => (p ||= new Promise((res, rej) => {
    const r = indexedDB.open('lockbox', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  }));
  const tx = async (mode, fn) => {
    const db = await open();
    return new Promise((res, rej) => {
      const t = db.transaction('kv', mode);
      const req = fn(t.objectStore('kv'));
      t.oncomplete = () => res(req?.result);
      t.onerror = () => rej(t.error);
    });
  };
  return {
    get: (k) => tx('readonly', (s) => s.get(k)).catch(() => undefined),
    set: (k, v) => tx('readwrite', (s) => s.put(v, k)).catch(() => {}),
    del: (k) => tx('readwrite', (s) => s.delete(k)).catch(() => {}),
  };
})();

// Inside another app's file preview (a sandboxed frame) Lockbox can't open or save files.
const EMBEDDED = (() => { try { return window.self !== window.top; } catch { return true; } })() ||
  (window.origin === 'null' && location.protocol !== 'file:');
const EMBED_MSG = 'You’re looking at a preview, and previews can’t open or save files. Download Lockbox.html, then double-click it so it opens in your browser (Vivaldi, Chrome or Edge).';
const FS = !EMBEDDED && typeof window.showOpenFilePicker === 'function';
const KDBX_TYPES = [{ description: 'KeePass vault', accept: { 'application/octet-stream': ['.kdbx'] } }];

// ============================================================ state
const S = {
  db: null,
  handle: null, // FileSystemFileHandle when the browser can save in place
  fileName: '',
  mtime: 0,
  dirty: false,
  saving: null,
  saveAgain: false,
  status: 'saved',
  statusMsg: '',
  view: { kind: 'all' },
  query: '',
  sel: null,
  edit: null, // { draft, orig, isNew, entryId }
  reveal: new Set(),
  hibp: null,
  hibpBusy: false,
  pane: 'list', // narrow screens: 'side' | 'list' | 'detail'
  // lock screen
  pending: null, // { handle?, file?, name }
  keyPending: null, // { handle?, file?, name }
  lockMode: 'unlock', // 'unlock' | 'create'
};

const app = () => $('#app');

// ============================================================ small UI pieces
let toastTimer;
function toast(msg, kind = '', action) {
  let t = $('#toast');
  if (!t) { t = h('div', { id: 'toast', role: 'status' }); document.body.append(t); }
  t.replaceChildren(h('span', null, msg));
  if (action) t.append(h('button', { type: 'button', class: 'toast-act', onClick: () => { t.className = ''; action.fn(); } }, action.label));
  t.className = `show ${kind} ${action ? 'has-act' : ''}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.className = ''), action ? 6000 : 2600);
}

let clipTimer;
async function copy(text, what = 'Copied') {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = h('textarea', { style: 'position:fixed;opacity:0' });
    ta.value = text;
    document.body.append(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
  clearTimeout(clipTimer);
  if (settings.clipSec > 0) {
    toast(`${what} · clipboard clears in ${settings.clipSec}s`);
    clipTimer = setTimeout(() => navigator.clipboard.writeText('').catch(() => {}), settings.clipSec * 1000);
  } else toast(what);
}

function modal(title, body, actions = []) {
  return new Promise((resolve) => {
    const close = (v) => { wrap.remove(); document.removeEventListener('keydown', onKey, true); resolve(v); };
    const onKey = (ev) => { if (ev.key === 'Escape') { ev.stopPropagation(); close(null); } };
    const wrap = h('div', { class: 'modal-wrap', onMousedown: (ev) => { if (ev.target === wrap) close(null); } },
      h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': title, tabindex: '-1' },
        h('div', { class: 'modal-head' }, h('h2', null, title), iconBtn('x', 'Close', () => close(null))),
        h('div', { class: 'modal-body' }, body),
        actions.length ? h('div', { class: 'modal-actions' },
          actions.map((a) => h('button', { type: 'button', class: `btn ${a.cls || ''}`, onClick: async () => {
            const v = a.onClick ? await a.onClick() : a.value;
            if (v !== false) close(v ?? a.value);
          } }, a.label))) : null));
    document.addEventListener('keydown', onKey, true);
    document.body.append(wrap);
    setTimeout(() => {
      // Put the cursor in a text box only when it's the first control (prompts); otherwise focus the dialog quietly.
      const first = wrap.querySelector('.modal-body :is(input,select,textarea,button)');
      const typing = first && first.matches('textarea, input:not([type=checkbox]):not([type=radio]):not([type=range]):not([readonly])');
      (typing ? first : wrap.querySelector('.modal')).focus({ preventScroll: true });
    }, 0);
  });
}
const confirmBox = (title, text, okLabel = 'OK', danger = false) =>
  modal(title, h('p', null, text), [
    { label: 'Cancel', value: false },
    { label: okLabel, value: true, cls: danger ? 'danger' : 'primary' },
  ]).then((v) => v === true);

const PALETTE = ['#4a6fa5', '#b0643f', '#3f8a72', '#7d5ea8', '#a8546a', '#a88a3e', '#3f8296', '#5f63a8', '#5f8a45', '#8c5a48'];
function avatar(e, size = 32) {
  const type = V.typeOf(e);
  const title = V.get(e, 'Title') || '?';
  let hsh = 0;
  for (const c of title) hsh = (hsh * 31 + c.charCodeAt(0)) >>> 0;
  const el = h('div', { class: `avatar t-${type}`, style: `width:${size}px;height:${size}px;font-size:${Math.round(size * 0.45)}px;--c:${PALETTE[hsh % PALETTE.length]}` });
  if (type === 'login') el.append(h('span', null, title.trim()[0]?.toUpperCase() || '?'));
  else el.append(icon(V.TYPES[type].icon, Math.round(size * 0.55)));
  let src = null;
  const stored = e.uuid && S.db ? V.iconOf(S.db, e) : null;
  if (stored) src = iconUrl(stored);
  else if (type === 'login' && settings.iconSource === 'ddg') {
    const d = V.domainOf(V.get(e, 'URL'));
    if (d) src = `https://icons.duckduckgo.com/ip3/${d}.ico`;
  }
  if (src) {
    const img = h('img', { alt: '', src, referrerpolicy: 'no-referrer', draggable: 'false' });
    const ready = () => {
      if (!img.naturalWidth) return;
      el.classList.add('has-img');
      // big square app icons fill the tile; small favicons sit centered on a white tile
      if (Math.max(img.naturalWidth, img.naturalHeight) < 96) el.classList.add('small-src');
    };
    img.addEventListener('load', ready);
    img.addEventListener('error', () => img.remove());
    el.append(img);
    if (img.complete) ready();
  }
  return el;
}

const iconUrls = new Map();
function iconUrl(ic) {
  if (!iconUrls.has(ic.id)) iconUrls.set(ic.id, URL.createObjectURL(new Blob([ic.data], { type: 'image/png' })));
  return iconUrls.get(ic.id);
}
function dropIconUrls() { for (const u of iconUrls.values()) URL.revokeObjectURL(u); iconUrls.clear(); }

// ---------- downloading site icons ----------
/** Decode any image (PNG, ICO, JPEG, WebP…) and store it as a square PNG, max 128px. */
async function normalizeIcon(blob) {
  const bmp = await createImageBitmap(blob);
  const src = Math.max(bmp.width, bmp.height);
  if (src < 8) return null;
  const size = Math.min(128, src);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  const k = size / src;
  const w = bmp.width * k, hh = bmp.height * k;
  ctx.drawImage(bmp, (size - w) / 2, (size - hh) / 2, w, hh);
  const px = ctx.getImageData(0, 0, size, size).data;
  let visible = false;
  for (let i = 3; i < px.length; i += 4) if (px[i] > 16) { visible = true; break; }
  if (!visible) return null;
  const out = await new Promise((res) => c.toBlob(res, 'image/png'));
  return out ? await out.arrayBuffer() : null;
}

async function fetchSiteIcon(domain) {
  const base = settings.iconServer.trim().replace(/\/+$/, '');
  if (!base) throw new Error('Set up your icon server in Settings first.');
  const one = async (d) => {
    const r = await fetch(`${base}/?domain=${encodeURIComponent(d)}`, { credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!r.ok) return null;
    try { return await normalizeIcon(await r.blob()); } catch { return null; }
  };
  let data = await one(domain);
  const parts = domain.split('.');
  if (!data && parts.length > 2) data = await one(parts.slice(-2).join('.'));
  return data;
}

const iconWanted = (db, e) => {
  if (V.typeOf(e) !== 'login') return '';
  const d = V.domainOf(V.get(e, 'URL'));
  if (!d) return '';
  const ic = V.iconOf(db, e);
  if (ic && (ic.name === 'custom' || ic.name === d)) return '';
  return d;
};

/** Download icons for the given entries (one request per site). Returns counts. */
async function getIcons(entries, onProgress) {
  const db = S.db;
  const byDomain = new Map();
  for (const e of entries) {
    const d = iconWanted(db, e);
    if (d) (byDomain.get(d) || byDomain.set(d, []).get(d)).push(e);
  }
  const domains = [...byDomain.keys()];
  let done = 0, found = 0;
  const worker = async () => {
    while (domains.length) {
      const d = domains.shift();
      let data = null;
      try { data = await fetchSiteIcon(d); } catch (err) { if (/Set up/.test(err.message)) throw err; }
      if (data && S.db === db) { for (const e of byDomain.get(d)) V.setIcon(db, e, data, d); found++; }
      done++;
      onProgress?.(done, byDomain.size);
    }
  };
  await Promise.all(Array.from({ length: 4 }, worker));
  return { found, total: byDomain.size };
}

async function autoIcon(e) {
  if (settings.iconSource !== 'server' || !settings.iconServer || !iconWanted(S.db, e)) return;
  const db = S.db;
  // also fill in other items for the same site that have no icon yet
  const d = iconWanted(db, e);
  const same = V.liveEntries(db).filter((x) => x !== e && iconWanted(db, x) === d && !V.iconOf(db, x));
  try {
    const { found } = await getIcons([e, ...same]);
    if (found && S.db === db) { markDirty(); renderList(); renderSidebar(); if (!S.edit) renderDetail(); }
  } catch {}
}

async function openIconMenu(e) {
  const ic = V.iconOf(S.db, e);
  const d = V.domainOf(V.get(e, 'URL'));
  const done = () => { markDirty(); renderAll(); };
  const actions = [];
  if (d && !settings.iconServer.trim()) actions.push({ label: 'Icon settings…', onClick: () => { setTimeout(() => openSettings(), 0); } });
  if (d && settings.iconServer.trim()) actions.push({ label: 'Get from website', cls: 'primary', onClick: async () => {
    try {
      const data = await fetchSiteIcon(d);
      if (!data) { toast(`No icon found for ${d}`, 'bad'); return false; }
      V.setIcon(S.db, e, data, d); done(); toast('Icon updated');
    } catch (err) { toast(err.message, 'bad'); return false; }
  } });
  actions.push({ label: 'Upload image…', onClick: async () => {
    const file = await pickWithInput('image/*');
    if (!file) return false;
    try {
      const data = await normalizeIcon(file);
      if (!data) throw new Error('empty');
      V.setIcon(S.db, e, data, 'custom'); done(); toast('Icon updated');
    } catch { toast('Couldn’t read that image', 'bad'); return false; }
  } });
  if (ic) actions.push({ label: 'Remove icon', cls: 'danger-ghost', onClick: () => { V.clearIcon(S.db, e); done(); } });
  await modal('Item icon', h('div', { class: 'icon-preview' }, avatar(e, 64),
    h('p', { class: 'small muted' }, d && settings.iconSource === 'server' && settings.iconServer
      ? `Lockbox downloads the logo for ${d} through your icon server and saves it inside your vault, so it also shows up in KeePassXC and KeePassium.`
      : d ? 'Logos shown now come from DuckDuckGo and aren’t saved. To save them in your vault so KeePassXC and KeePassium show them too, use Download favicon in KeePassXC or set up an icon server in Settings. You can also upload any image.'
        : 'Upload any image to use as this item’s icon.')), actions);
}

function hostOf(url) {
  try { return new URL(/^[a-z]+:\/\//i.test(url) ? url : `https://${url}`).hostname.replace(/^www\./, ''); } catch { return url; }
}
function subtitle(e) {
  const t = V.typeOf(e);
  if (t === 'login') return V.get(e, 'UserName') || hostOf(V.get(e, 'URL'));
  if (t === 'card') { const n = V.get(e, 'Card Number').replace(/\D/g, ''); return n ? `${V.cardBrand(n) || 'CARD'} •••• ${n.slice(-4)}` : V.get(e, 'Cardholder Name'); }
  if (t === 'identity') return [V.get(e, 'First Name'), V.get(e, 'Last Name')].filter(Boolean).join(' ') || V.get(e, 'Email');
  const n = V.get(e, 'Notes').trim();
  return n ? `${n.split(/\s+/).length} words` : 'Empty note';
}
const fmtDate = (d) => (d ? new Date(d).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—');
const fmtDay = (d) => (d ? new Date(d).toLocaleDateString(undefined, { dateStyle: 'medium' }) : '—');

function strengthMeter(pw, inputs) {
  const s = G.strength(pw, inputs);
  if (!s) return h('div', { class: 'meter empty' });
  return h('div', { class: `meter s${s.score}` },
    h('div', { class: 'bars' }, [0, 1, 2, 3, 4].map((i) => h('span', { class: i <= s.score ? 'on' : '' }))),
    h('span', { class: 'meter-label' }, s.label), h('span', { class: 'meter-crack' }, `· ${s.crack} to crack`));
}

function colorPassword(pw) {
  // 1Password-style: digits and symbols in color
  return h('span', { class: 'pw' }, [...pw].map((c) =>
    /[0-9]/.test(c) ? h('span', { class: 'pd' }, c) : /[^A-Za-z0-9]/.test(c) ? h('span', { class: 'ps' }, c) : c));
}

// ============================================================ lock screen
function lockScreen() {
  const create = S.lockMode === 'create';
  const p = S.pending;
  let pwInput, pw2Input, nameInput, meterBox, errBox;

  const keyRow = h('div', { class: 'keyfile-row' },
    S.keyPending
      ? [h('span', { class: 'chip' }, icon('key', 14), S.keyPending.name), h('button', { type: 'button', class: 'link', onClick: () => { S.keyPending = null; idb.del('keyfile'); renderLock(); } }, 'Remove')]
      : h('button', { type: 'button', class: 'link', onClick: chooseKeyFile }, create ? '+ Add a key file (optional)' : '+ Use a key file'));

  // Not a real <form> submit: sandboxed previews (e.g. a file preview inside another app) block
  // form submission silently, so the button and Enter key call this directly.
  let busy = false;
  const submit = async () => {
    if (busy) return;
    const btn = $('.lock-form button.big');
    errBox.textContent = '';
    if (EMBEDDED) { errBox.textContent = EMBED_MSG; return; }
    busy = true;
    btn.disabled = true;
    btn.textContent = create ? 'Creating…' : 'Unlocking…';
    await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
    try {
      if (create) await createVault(nameInput.value.trim() || 'Personal', pwInput.value, pw2Input.value);
      else await unlock(pwInput.value);
    } catch (err) {
      if (err?.name === 'NotFoundError') errBox.textContent = `Couldn’t find ${S.pending?.name || 'that file'}. It may have been moved or renamed: click Change and pick it again.`;
      else if (err?.name === 'NotAllowedError') errBox.textContent = 'Lockbox needs permission to open that file. Click Unlock again and choose Allow.';
      else if (err?.name !== 'AbortError') errBox.textContent = err?.message || String(err);
      btn.disabled = false;
      btn.textContent = create ? 'Create vault' : 'Unlock';
      pwInput.select();
    } finally { busy = false; }
  };
  const unlockForm = () => h('form', { class: 'lock-form', onSubmit: (ev) => ev.preventDefault(),
    onKeydown: (ev) => { if (ev.key === 'Enter' && ev.target.tagName === 'INPUT') { ev.preventDefault(); submit(); } } },
    create ? [
      h('label', { class: 'fl' }, 'Vault name', h('input', { type: 'text', value: 'Personal', ref: (el) => (nameInput = el), autocomplete: 'off' })),
      h('label', { class: 'fl' }, 'Master password',
        h('input', { type: 'password', ref: (el) => (pwInput = el), autocomplete: 'new-password', required: true,
          onInput: () => meterBox.replaceChildren(strengthMeter(pwInput.value, [nameInput.value])) })),
      h('div', { ref: (el) => (meterBox = el) }),
      h('label', { class: 'fl' }, 'Confirm master password', h('input', { type: 'password', ref: (el) => (pw2Input = el), autocomplete: 'new-password', required: true })),
      h('p', { class: 'hint' }, 'This is the one password you need to remember. Nobody can reset it, including you, so write it down and keep it somewhere safe. A memorable passphrase works well, like ', h('b', null, G.memorablePassword({ words: 4 })), '.'),
    ] : [
      h('div', { class: 'vault-pill' }, icon('lock', 16), h('span', null, p.name),
        h('button', { type: 'button', class: 'link', onClick: chooseVault }, 'Change')),
      h('div', { class: 'secret-input big' },
        h('input', { type: 'password', placeholder: 'Master password', 'aria-label': 'Master password', ref: (el) => (pwInput = el), autocomplete: 'current-password', autofocus: true,
          onKeyup: capsCheck, onKeydown: capsCheck }),
        iconBtn('eye', 'Show password', (ev) => { const show = pwInput.type === 'password'; pwInput.type = show ? 'text' : 'password'; ev.currentTarget.replaceChildren(icon(show ? 'eyeOff' : 'eye')); pwInput.focus(); }, 'in-input')),
      h('div', { class: 'caps', id: 'caps', hidden: true }, icon('alert', 13), 'Caps Lock is on'),
    ],
    keyRow,
    h('div', { class: 'err', role: 'alert', ref: (el) => (errBox = el) }),
    h('button', { type: 'button', class: 'btn primary big', onClick: submit }, create ? 'Create vault' : 'Unlock'),
  );

  const card = h('div', { class: 'lock-card' },
    h('div', { class: 'brand lock-brand' }, logo(34), h('p', null, 'Your passwords, in a KeePass file you own.')),
    create || p ? unlockForm() : h('div', { class: 'lock-choices' },
      h('button', { type: 'button', class: 'btn primary big', onClick: chooseVault }, 'Open a vault (.kdbx)'),
      h('button', { type: 'button', class: 'btn big', onClick: () => { S.lockMode = 'create'; renderLock(); } }, 'Create a new vault'),
      h('p', { class: 'hint' }, 'Works with the same file KeePassXC, KeePassium and Strongbox use. Everything stays on this computer: nothing is uploaded.')),
    create || p ? h('div', { class: 'lock-foot' },
      create ? h('button', { type: 'button', class: 'link', onClick: () => { S.lockMode = 'unlock'; renderLock(); } }, '← Back')
        : h('button', { type: 'button', class: 'link', onClick: () => { S.lockMode = 'create'; renderLock(); } }, 'Create a new vault instead')) : null,
    EMBEDDED ? h('div', { class: 'embed-warn', role: 'alert' }, icon('alert', 16), h('span', null, EMBED_MSG)) : null,
    !FS && !EMBEDDED ? h('p', { class: 'hint warn' }, 'This browser can’t save back to the file directly, so Lockbox will download the updated vault when you save. Chrome or Edge can save in place.') : null,
  );
  return h('div', { class: 'lock' }, card);
}

function capsCheck(ev) {
  const c = $('#caps');
  if (c && ev.getModifierState) c.hidden = !ev.getModifierState('CapsLock');
}

function renderLock() {
  app().replaceChildren(lockScreen());
  setTimeout(() => $('.lock input[type=password]')?.focus(), 0);
}

function pickWithInput(accept) {
  return new Promise((resolve) => {
    const inp = h('input', { type: 'file', accept, style: 'display:none' });
    inp.addEventListener('change', () => { resolve(inp.files[0] || null); inp.remove(); });
    document.body.append(inp);
    inp.click();
  });
}

async function chooseVault() {
  try {
    if (FS) {
      const [handle] = await window.showOpenFilePicker({ types: KDBX_TYPES, multiple: false });
      S.pending = { handle, name: handle.name };
    } else {
      const file = await pickWithInput('.kdbx');
      if (!file) return;
      S.pending = { file, name: file.name };
    }
    S.lockMode = 'unlock';
    renderLock();
  } catch (err) { if (err?.name !== 'AbortError') toast(err.message, 'bad'); }
}

async function chooseKeyFile() {
  try {
    if (FS) {
      const [handle] = await window.showOpenFilePicker({ multiple: false });
      S.keyPending = { handle, name: handle.name };
    } else {
      const file = await pickWithInput('');
      if (!file) return;
      S.keyPending = { file, name: file.name };
    }
    renderLock();
  } catch (err) { if (err?.name !== 'AbortError') toast(err.message, 'bad'); }
}

async function readPending(p, mode) {
  if (p.handle) {
    if ((await p.handle.queryPermission?.({ mode })) !== 'granted') {
      const r = await p.handle.requestPermission?.({ mode });
      if (r !== 'granted' && mode === 'read') throw new Error('Lockbox needs permission to read that file.');
    }
    return p.handle.getFile();
  }
  return p.file;
}

async function unlock(password) {
  const p = S.pending;
  const file = await readPending(p, 'readwrite');
  const keyData = S.keyPending ? await (await readPending(S.keyPending, 'read')).arrayBuffer() : null;
  const db = await V.open(await file.arrayBuffer(), password, keyData);
  enterVault(db, p.handle || null, p.name, file.lastModified);
  if (p.handle) idb.set('vault', storable(p.handle));
  if (S.keyPending?.handle) idb.set('keyfile', storable(S.keyPending.handle)); else idb.del('keyfile');
  if (DESKTOP && p.handle?.__path) kpxcOpenUnlocked(p.handle.__path, password, S.keyPending?.handle?.__path);
}

// ============================================================ KeePassXC (desktop app)
// Lockbox opens KeePassXC already unlocked (so its browser extension can fill passwords),
// and locks or closes it when Lockbox locks. The password goes to KeePassXC over a pipe.
let kpxcInfo;
async function kpxcFind(force) {
  if (!DESKTOP) return null;
  if (kpxcInfo === undefined || force) kpxcInfo = await window.__TAURI__.core.invoke('kpxc_find', { custom: settings.kpxcPath || null }).catch(() => null);
  return kpxcInfo;
}
async function kpxcOpenUnlocked(db, password, keyfile) {
  if (settings.kpxcUnlock !== 'on') return;
  const info = await kpxcFind();
  if (!info) return;
  try {
    const r = await window.__TAURI__.core.invoke('kpxc_open', { exe: info.path, db, password, keyfile: keyfile || null, minimized: info.minimized });
    if (r === 'busy') toast('KeePassXC is busy (maybe unsaved changes), so Lockbox left it alone. Unlock it there.');
  } catch (err) { toast(String(err), 'bad'); }
}
async function kpxcAfterLock() {
  if (!DESKTOP || settings.kpxcOnLock === 'none') return;
  const info = await kpxcFind();
  if (!info) return;
  const inv = window.__TAURI__.core.invoke;
  if (settings.kpxcOnLock === 'lock') await inv('kpxc_lock', { exe: info.path }).catch(() => {});
  else await inv('kpxc_close').catch(() => {});
}

async function createVault(name, pw, pw2) {
  if (pw.length < 8) throw new Error('Use at least 8 characters. A 4-word passphrase is ideal.');
  if (pw !== pw2) throw new Error('The two passwords don’t match.');
  let handle = null;
  const fileName = `${name.replace(/[\\/:*?"<>|]/g, '')}.kdbx`;
  if (FS && window.showSaveFilePicker) handle = await window.showSaveFilePicker({ suggestedName: fileName, types: KDBX_TYPES });
  const keyData = S.keyPending ? await (await readPending(S.keyPending, 'read')).arrayBuffer() : null;
  const db = await V.create(name, pw, keyData);
  const buf = await V.save(db);
  let mtime = Date.now();
  if (handle) {
    const w = await handle.createWritable();
    await w.write(buf);
    await w.close();
    mtime = (await handle.getFile()).lastModified;
    idb.set('vault', storable(handle));
  } else download(buf, fileName);
  enterVault(db, handle, handle?.name || fileName, mtime);
  toast('Vault created');
}

function enterVault(db, handle, name, mtime) {
  Object.assign(S, { db, handle, fileName: name, mtime, savedAt: mtime ? new Date(mtime) : null, dirty: false, status: 'saved', view: { kind: 'all' }, query: '', sel: null, edit: null, pane: 'list' });
  S.reveal.clear();
  S.hibp = null;
  lastActive = Date.now();
  renderShell();
}

async function lock(reason) {
  if (!S.db) return;
  kpxcAfterLock();
  // finish every pending save first (a second edit can queue another save)
  for (let i = 0; i < 3 && (S.saving || (S.dirty && S.handle)); i++) await (S.saving || saveNow());
  if (S.dirty) {
    // couldn't write the file (or this browser can't): keep a copy rather than lose changes
    download(await V.save(S.db), S.fileName);
    if (S.handle) reason = 'Couldn’t save to your vault file, so Lockbox downloaded a copy with your changes.';
  }
  S.db = null;
  S.edit = null;
  S.sel = null;
  S.reveal.clear();
  S.hibp = null;
  S.query = '';
  dropIconUrls();
  S.lockMode = 'unlock';
  S.pending = S.handle ? { handle: S.handle, name: S.handle.name } : null;
  renderLock();
  if (reason) toast(reason);
}

const storable = (hd) => (hd.__path ? { tauriPath: hd.__path } : hd);
const restore = (v) => (v?.tauriPath ? (DESKTOP ? tauriHandle(v.tauriPath) : null) : v);

function download(buf, name) {
  if (DESKTOP) { saveAs(buf, name).catch((err) => toast(err?.message || String(err), 'bad')); return; }
  const url = URL.createObjectURL(new Blob([buf], { type: 'application/octet-stream' }));
  const a = h('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

// ============================================================ saving & sync
function markDirty() {
  S.dirty = true;
  invalidate();
  if (S.handle) saveNow();
  else setStatus('unsaved');
}

async function saveNow() {
  if (!S.db) return;
  if (!S.handle) {
    if (!S.dirty) return;
    download(await V.save(S.db), S.fileName);
    S.dirty = false;
    setStatus('saved');
    toast('Downloaded the updated vault');
    return;
  }
  if (S.saving) { S.saveAgain = true; return S.saving; }
  if (!S.dirty) return;
  S.saving = (async () => {
    try {
      setStatus('saving');
      const merged = await mergeExternal();
      const buf = await V.save(S.db);
      const w = await S.handle.createWritable();
      await w.write(buf);
      await w.close();
      S.mtime = (await S.handle.getFile()).lastModified;
      S.dirty = false;
      S.savedAt = new Date();
      setStatus('saved');
      if (merged) { invalidate(); if (S.edit) { renderSidebar(); renderList(); } else renderAll(); }
    } catch (err) {
      console.error(err);
      setStatus('error', err?.message || String(err));
    } finally {
      S.saving = null;
      if (S.saveAgain) { S.saveAgain = false; saveNow(); }
    }
  })();
  return S.saving;
}

/** If another app (e.g. KeePassium via Syncthing) changed the file, merge its changes in. */
async function mergeExternal() {
  if (!S.handle || !S.db) return false;
  const f = await S.handle.getFile();
  if (f.lastModified === S.mtime) return false;
  await V.mergeFrom(S.db, await f.arrayBuffer());
  S.mtime = f.lastModified;
  return true;
}

async function checkExternalOnFocus() {
  if (!S.db || !S.handle || S.saving) return;
  try {
    if (await mergeExternal()) {
      invalidate();
      if (S.edit) { renderSidebar(); renderList(); } else renderAll();
      toast('Updated with changes from another device');
    }
  } catch (err) { console.warn('external check failed', err); }
}

function setStatus(status, msg = '') {
  S.status = status;
  S.statusMsg = msg;
  const el = $('#status');
  if (el) el.replaceChildren(statusContent());
}
function statusContent() {
  const ago = S.savedAt ? relTime(S.savedAt) : '';
  switch (S.status) {
    case 'saving': return h('div', { class: 'sync' }, h('i', { class: 'dot pend' }), 'Saving…');
    case 'unsaved': return h('div', { class: 'sync-col' }, h('div', { class: 'sync' }, h('i', { class: 'dot pend' }), 'Changes not saved to file'),
      h('button', { type: 'button', class: 'btn sm primary', onClick: saveNow, title: 'This browser can’t save in place, so Lockbox downloads the updated vault' }, icon('download', 14), 'Download changes'));
    case 'error': return h('button', { type: 'button', class: 'sync bad link-like', onClick: () => { S.dirty = true; saveNow(); }, title: S.statusMsg }, h('i', { class: 'dot bad' }), 'Save failed · retry');
    default: return h('div', { class: 'sync', title: S.handle ? `Saved to ${S.fileName}` : S.fileName }, h('i', { class: 'dot ok' }), ago ? `Saved · ${ago}` : 'Saved');
  }
}

function relTime(d) {
  const s = Math.round((Date.now() - new Date(d).getTime()) / 1000);
  if (s < 45) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  const days = Math.round(s / 86400);
  if (days < 31) return `${days} day${days > 1 ? 's' : ''} ago`;
  return fmtDay(d);
}
const IS_MAC = /Mac|iPhone|iPad/.test(navigator.platform);
const MOD = IS_MAC ? '⌘' : 'Ctrl ';
const keys = (k) => (IS_MAC ? k : k.replace(/⇧/g, 'Shift ').replace(/⌥/g, 'Alt '));

// ============================================================ main shell
function renderShell() {
  const shell = h('div', { class: 'shell', id: 'shell' },
    h('aside', { class: 'side', id: 'side' }),
    h('section', { class: 'list', id: 'list' },
      h('div', { class: 'list-top' },
        iconBtn('menu', 'Categories and folders', () => { S.pane = 'side'; syncPane(); }, 'only-sm'),
        h('label', { class: 'search' }, icon('search', 15),
          h('input', { id: 'search', type: 'search', placeholder: 'Search', 'aria-label': 'Search', autocomplete: 'off', spellcheck: 'false',
            onInput: (ev) => { S.query = ev.target.value; S.pane = 'list'; renderList(); syncPane(); },
            onKeydown: (ev) => {
              if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); moveSel(ev.key === 'ArrowDown' ? 1 : -1); }
              if (ev.key === 'Enter') { if (!S.sel || !document.querySelector(`#list .row[data-id="${S.sel}"]`)) { const first = currentItems()[0]; if (first) select(first.uuid.id); } ev.target.blur(); }
              if (ev.key === 'Escape') { ev.target.value = ''; S.query = ''; renderList(); ev.target.blur(); }
            } }),
          h('kbd', null, `${MOD}K`))),
      h('div', { class: 'list-inner', id: 'list-inner' })),
    h('main', { class: 'detail', id: 'detail' }),
    h('nav', { class: 'tabbar', id: 'tabbar', 'aria-label': 'Sections' }));
  app().replaceChildren(shell);
  renderAll();
}

function renderAll() {
  if (!S.db) return;
  renderSidebar();
  renderList();
  renderDetail();
  renderTabbar();
  syncPane();
}
function syncPane() { const s = $('#shell'); if (s) s.dataset.pane = S.pane; }

let auditCache = null;
function invalidate() { auditCache = null; }

function scoreClass(n) { return n >= 80 ? 'ok' : n >= 50 ? 'warn' : 'bad'; }

function renderSidebar() {
  const db = S.db;
  const live = V.liveEntries(db);
  const count = (f) => live.filter(f).length;
  const a = audit();
  const v = S.view;
  const item = (kind, extra, label, n, trail) => {
    const active = !S.query && v.kind === kind && Object.entries(extra).every(([k, val]) => v[k] === val);
    return h('button', { type: 'button', class: `nav ${active ? 'active' : ''}`, 'aria-current': active ? 'page' : null, onClick: () => setView({ kind, ...extra }) },
      h('span', { class: 'label' }, label), trail || (n != null ? h('b', null, n) : null));
  };
  const fs = V.folders(db);
  const trashN = V.trashEntries(db).length;
  const side = $('#side');
  side.replaceChildren();
  add(side, [
    h('div', { class: 'brand' }, logo(22)),
    h('div', { class: 'vault-card' },
      h('span', { class: 'vault-name' }, db.meta.name || S.fileName.replace(/\.kdbx$/i, '')),
      h('span', { class: 'mono vault-file' }, `${live.length} items · ${S.fileName}`)),
    h('nav', { class: 'navs', 'aria-label': 'Vault' },
      h('div', { class: 'lb nav-head' }, 'Items'),
      item('all', {}, 'All items', live.length),
      item('fav', {}, 'Favorites', count(V.isFavorite)),
      V.TYPE_KEYS.map((t) => item('type', { type: t }, V.TYPES[t].plural, count((e) => V.typeOf(e) === t))),
      item('otp', {}, '2FA codes', count((e) => !!V.otpOf(e))),
      h('div', { class: 'lb nav-head' }, 'Security'),
      item('watch', {}, 'Watchtower', null, a.byEntry.size ? h('span', { class: 'pill bad', title: `${a.byEntry.size} item${a.byEntry.size > 1 ? 's' : ''} need attention` }, a.byEntry.size) : null),
      h('button', { type: 'button', class: 'nav', onClick: () => openGenerator() }, h('span', { class: 'label' }, 'Password generator')),
      h('div', { class: 'lb nav-head' }, h('span', null, 'Folders'), iconBtn('plus', 'New folder', newFolder, 'tiny')),
      fs.length ? fs.map((f) => item('folder', { id: f.id }, f.name, live.filter((e) => inFolder(e, f.group)).length)) : h('div', { class: 'side-empty' }, 'No folders yet'),
      h('div', { class: 'nav-sep' }),
      item('trash', {}, 'Trash', trashN || null)),
    h('div', { class: 'side-card' },
      h('div', { id: 'status' }, statusContent()),
      h('div', { class: 'mono faint small', id: 'autolock' }, autoLockText()),
      h('div', { class: 'side-card-btns' },
        h('button', { type: 'button', class: 'btn sm grow', onClick: () => lock(), title: `Lock now (${keys(`${MOD}⇧L`)})` }, icon('lock', 14), 'Lock now'),
        iconBtn('help', 'Keyboard shortcuts (?)', openShortcuts, 'boxed'),
        iconBtn('settings', 'Settings', openSettings, 'boxed'))),
  ]);
}

function autoLockText() {
  if (!(settings.autoLockMin > 0)) return 'Auto-lock off';
  const left = Math.max(0, settings.autoLockMin * 60000 - (Date.now() - lastActive));
  const m = Math.floor(left / 60000), s = Math.floor((left % 60000) / 1000);
  return `Auto-lock in ${m}:${String(s).padStart(2, '0')}`;
}

function renderTabbar() {
  const t = $('#tabbar');
  if (!t) return;
  const tab = (label, ic, on, fn) => h('button', { type: 'button', class: `tab ${on ? 'on' : ''}`, onClick: fn }, icon(ic, 20), label);
  t.replaceChildren(
    tab('Vault', 'lock', S.view.kind !== 'watch', () => setView({ kind: 'all' })),
    tab('Watch', 'shield', S.view.kind === 'watch', () => setView({ kind: 'watch' })),
    tab('Generate', 'wand', false, () => openGenerator()),
    tab('Settings', 'settings', false, openSettings));
}

function inFolder(e, g) { for (let p = e.parentGroup; p; p = p.parentGroup) if (p === g) return true; return false; }

function setView(view) {
  if (S.edit) return toast('Save or cancel your changes first');
  S.view = view;
  S.query = '';
  const si = $('#search');
  if (si) si.value = '';
  S.sel = null;
  S.pane = view.kind === 'watch' && matchMedia('(max-width: 820px)').matches ? 'detail' : 'list';
  renderAll();
}

function matches(e, q) {
  const hay = [V.get(e, 'Title'), V.get(e, 'UserName'), V.get(e, 'URL'), V.get(e, 'Notes'), V.get(e, 'Email'),
    V.get(e, 'Cardholder Name'), V.get(e, 'First Name'), V.get(e, 'Last Name'), ...e.tags].join('\n').toLowerCase();
  return q.toLowerCase().split(/\s+/).filter(Boolean).every((w) => hay.includes(w));
}

const byTitle = (a, b) => (V.get(a, 'Title') || '').localeCompare(V.get(b, 'Title') || '', undefined, { sensitivity: 'base' });
const byRecent = (a, b) => (b.times.lastModTime?.getTime() || 0) - (a.times.lastModTime?.getTime() || 0);

function currentItems() {
  const db = S.db, v = S.view;
  if (S.query) return V.liveEntries(db).filter((e) => matches(e, S.query)).sort(byTitle);
  let items = v.kind === 'trash' ? V.trashEntries(db) : V.liveEntries(db);
  if (v.kind === 'fav') items = items.filter(V.isFavorite);
  if (v.kind === 'type') items = items.filter((e) => V.typeOf(e) === v.type);
  if (v.kind === 'otp') items = items.filter((e) => !!V.otpOf(e));
  if (v.kind === 'folder') { const g = V.findGroup(db, v.id); items = g ? items.filter((e) => inFolder(e, g)) : []; }
  if (v.kind === 'watch') { const a = audit(); items = [...a.byEntry.keys()]; }
  return items.sort(settings.sort === 'recent' ? byRecent : byTitle);
}

function viewTitle() {
  const v = S.view;
  if (S.query) return 'Search';
  if (v.kind === 'all') return 'All items';
  if (v.kind === 'fav') return 'Favorites';
  if (v.kind === 'type') return V.TYPES[v.type].plural;
  if (v.kind === 'otp') return '2FA codes';
  if (v.kind === 'folder') return V.folders(S.db).find((f) => f.id === v.id)?.name || 'Folder';
  if (v.kind === 'watch') return 'Watchtower';
  if (v.kind === 'trash') return 'Trash';
  return '';
}

const ISSUE = {
  leaked: { label: 'LEAKED', cls: 'bad' },
  weak: { label: 'WEAK', cls: 'bad' },
  reused: { label: 'REUSED', cls: 'bad' },
  http: { label: 'HTTP', cls: 'warn' },
  old: { label: 'OLD', cls: 'warn' },
  answers: { label: 'Q&A', cls: 'warn' },
  expired: { label: 'EXPIRED', cls: 'warn' },
};
function rowPill(e) {
  const iss = audit().byEntry.get(e);
  if (iss?.length) return h('span', { class: `pill ${ISSUE[iss[0]].cls}` }, ISSUE[iss[0]].label);
  if (V.otpOf(e)) return h('span', { class: 'pill ok' }, '2FA');
  return null;
}

function listRow(e, note) {
  const codes = S.view.kind === 'otp' && !S.query;
  let w;
  return h('div', { class: `row ${S.sel === e.uuid.id ? 'sel' : ''}`, 'data-id': e.uuid.id, role: 'button', tabindex: '0',
    onClick: () => select(e.uuid.id), onKeydown: (ev) => { if (ev.key === 'Enter' && ev.target === ev.currentTarget) select(e.uuid.id); } },
    avatar(e, 36),
    h('span', { class: 'row-text' },
      h('span', { class: 'row-title' }, V.get(e, 'Title') || 'Untitled', V.isFavorite(e) ? h('span', { class: 'fav-dot', title: 'Favorite' }, icon('star', 11)) : null),
      h('span', { class: 'row-sub mono' }, note || subtitle(e) || '\u00a0')),
    codes ? [w = otpWidget(V.otpOf(e)), h('button', { type: 'button', class: 'act', title: 'Copy code', onClick: (ev) => { ev.stopPropagation(); const c = w.dataset?.otpCode; if (c) copy(c, 'Code copied'); } }, 'COPY')]
      : V.inTrash(S.db, e) ? null : rowPill(e));
}

function sortSeg() {
  const b = (key, label) => h('button', { type: 'button', 'aria-pressed': String(settings.sort === key), onClick: () => { settings.sort = key; saveSettings(); renderList(); } }, label);
  return h('div', { class: 'seg', role: 'group', 'aria-label': 'Sort' }, b('az', 'A–Z'), b('recent', 'RECENT'), b('risk', 'RISK'));
}

function renderList() {
  const list = $('#list-inner');
  if (!list) return;
  const v = S.view;
  const si = $('#search');
  if (si) si.placeholder = `Search ${V.liveEntries(S.db).length} items`;
  const showSort = !S.query && v.kind !== 'watch' && v.kind !== 'trash';
  const head = h('div', { class: 'list-head' },
    h('h2', null, viewTitle()),
    S.query ? h('span', { class: 'mono faint small' }, `“${S.query}”`) : null,
    h('span', { class: 'grow' }),
    showSort ? sortSeg() : null,
    v.kind === 'trash' && !S.query && V.trashEntries(S.db).length ? h('button', { type: 'button', class: 'btn sm danger', onClick: emptyTrash }, 'Empty trash') : null,
    v.kind === 'folder' && !S.query ? moreMenu([['note', 'Rename folder…', () => renameFolder(v.id)], ['trash', 'Move folder to Trash', () => trashFolder(v.id), 'danger']]) : null);
  const sec = (label, rows, n) => rows.length ? [h('div', { class: 'lb list-section' }, label, n != null ? h('span', null, n) : null), rows] : null;
  let body;
  const items = currentItems();
  if (v.kind === 'watch' && !S.query) {
    const a = audit();
    const group = (key, label, note) => sec(label, a[key].slice().sort(byTitle).map((e) => listRow(e, note?.(e))), a[key].length);
    body = [
      group('compromised', 'Leaked', (e) => `In ${(S.hibp.get(V.get(e, 'Password')) || 0).toLocaleString()} breaches`),
      group('weak', 'Weak', (e) => strengthCached(V.get(e, 'Password')).crack + ' to crack'),
      group('reused', 'Reused', (e) => { const n = a.reuseCount.get(V.get(e, 'Password')) - 1; return `Shared with ${n} other item${n > 1 ? 's' : ''}`; }),
      group('answers', 'Guessable answers', () => 'Security answer looks real'),
      group('insecure', 'Unsecured sites', (e) => `${hostOf(V.get(e, 'URL'))} uses http://`),
      group('expired', 'Expired', (e) => `Expired ${fmtDay(V.expiryOf(e).at)}`),
      group('old', 'Older than a year', (e) => `Set ${fmtDay(V.passwordSetAt(e))}`),
    ].filter(Boolean);
    if (!body.length) body = h('div', { class: 'list-empty' }, icon('shield', 30), h('p', null, 'Nothing to fix. Nice.'));
  } else if (!items.length) {
    body = h('div', { class: 'list-empty' }, icon(v.kind === 'trash' ? 'trash' : 'search', 30),
      h('p', null, S.query ? `Nothing matches “${S.query}”.` : v.kind === 'trash' ? 'Trash is empty.' : v.kind === 'type' ? `No ${V.TYPES[v.type].plural.toLowerCase()} yet.` : v.kind === 'fav' ? 'Star an item to pin it here.' : v.kind === 'otp' ? 'Items with a one-time password show up here.' : 'Nothing here yet.'),
      S.query ? h('button', { type: 'button', class: 'btn', onClick: () => { const q = $('#search'); if (q) { q.value = ''; q.dispatchEvent(new Event('input')); q.focus(); } } }, 'Clear search')
        : v.kind === 'type' || v.kind === 'all' || v.kind === 'folder' ? h('button', { type: 'button', class: 'btn primary', onClick: () => startNew(v.kind === 'type' ? v.type : 'login') }, icon('plus', 15), v.kind === 'type' ? `New ${V.TYPES[v.type].label}` : 'New item') : null);
  } else if (S.query || v.kind === 'trash' || settings.sort === 'recent') {
    body = items.map((e) => listRow(e));
  } else if (settings.sort === 'risk') {
    const a = audit();
    const risky = items.filter((e) => a.byEntry.has(e));
    const rank = (e) => Object.keys(ISSUE).indexOf(a.byEntry.get(e)[0]);
    risky.sort((x, y) => rank(x) - rank(y) || byTitle(x, y));
    body = [sec('Needs attention', risky.map((e) => listRow(e)), risky.length), sec('Healthy', items.filter((e) => !a.byEntry.has(e)).map((e) => listRow(e)), null)].filter(Boolean);
  } else {
    const out = [];
    let rest = items;
    if (v.kind === 'all') {
      const favs = items.filter(V.isFavorite);
      if (favs.length && items.length > 8) { out.push(sec('Favorites', favs.map((e) => listRow(e)))); rest = items; }
    }
    let letter = null;
    for (const e of rest) {
      const t = (V.get(e, 'Title') || '#').trim();
      const L = /^[a-z]/i.test(t) ? t[0].toUpperCase() : '#';
      if (L !== letter && rest.length > 8) { out.push(h('div', { class: 'lb list-section' }, L)); letter = L; }
      out.push(listRow(e));
    }
    body = out;
  }
  list.replaceChildren(head, h('div', { class: 'list-body', id: 'list-body' }, body));
  $('#list-body .row.sel')?.scrollIntoView({ block: 'nearest' });
}

function select(id) {
  if (S.edit) return toast('Save or cancel your changes first');
  S.sel = id;
  S.pane = 'detail';
  for (const r of document.querySelectorAll('.row')) r.classList.toggle('sel', r.dataset.id === id);
  renderDetail();
  syncPane();
}

// ============================================================ detail view
function newMenu() {
  return h('div', { class: 'menu-wrap' },
    h('button', { type: 'button', class: 'btn primary', id: 'new-btn', 'aria-haspopup': 'true', onClick: (ev) => { ev.stopPropagation(); $('#new-menu').classList.toggle('open'); } }, icon('plus', 15), h('span', { class: 'hide-sm' }, 'New item')),
    h('div', { class: 'menu', id: 'new-menu' }, V.TYPE_KEYS.map((t) =>
      h('button', { type: 'button', onClick: () => { $('#new-menu').classList.remove('open'); startNew(t); } }, icon(V.TYPES[t].icon, 16), V.TYPES[t].label))));
}

function topbar(crumbs, actions) {
  return h('div', { class: 'topbar' },
    h('button', { type: 'button', class: 'back only-sm', onClick: () => { if (S.edit) return cancelEdit(); S.pane = 'list'; syncPane(); }, 'aria-label': 'Back' }, icon('back', 18)),
    h('div', { class: 'crumbs mono' }, crumbs.filter(Boolean).map((c, i) => [i ? h('span', { class: 'faint' }, ' / ') : null, c])),
    h('div', { class: 'top-actions' }, actions));
}

function renderDetail() {
  const d = $('#detail');
  if (!d) return;
  let content;
  if (S.edit) {
    const { isNew, draft } = S.edit;
    content = [topbar([viewTitle(), isNew ? `New ${V.TYPES[draft.type].label}` : (S.edit.orig.title || 'Untitled'), isNew ? null : 'Editing'],
      [h('button', { type: 'button', class: 'btn', onClick: cancelEdit }, 'Cancel'),
        h('button', { type: 'button', class: 'btn primary', onClick: commitEdit, title: `Save (${MOD}S)` }, 'Save')]),
    editorView()];
  } else {
    const e = S.sel && V.findEntry(S.db, S.sel);
    if (e) content = itemView(e);
    else if (S.view.kind === 'watch') content = [topbar(['Watchtower'], [newMenu()]), watchtowerSummary()];
    else if (!V.liveEntries(S.db).length && S.view.kind === 'all') content = [topbar([viewTitle()], [newMenu()]),
      h('div', { class: 'detail-empty' }, h('span', { class: 'empty-mark' }, icon('lock', 26)),
        h('h2', null, 'Your vault is empty'),
        h('p', { class: 'muted' }, 'Add your first item, or open a vault you exported from 1Password into KeePassXC.'),
        h('div', { class: 'row-btns', style: 'justify-content:center;margin-top:8px' },
          V.TYPE_KEYS.map((t) => h('button', { type: 'button', class: t === 'login' ? 'btn primary' : 'btn', onClick: () => startNew(t) }, icon(V.TYPES[t].icon, 15), V.TYPES[t].label))))]
    else content = [topbar([viewTitle()], [newMenu()]),
      h('div', { class: 'detail-empty' }, h('span', { class: 'empty-mark' }, icon('lock', 26)), h('p', null, 'Pick an item to see it here.'),
        h('p', { class: 'faint small' }, 'Press ', h('kbd', null, `${MOD}K`), ' to search, ', h('kbd', null, '↑'), h('kbd', null, '↓'), ' to move.'))];
  }
  d.replaceChildren();
  add(d, [content]);
  d.scrollTop = 0;
}

/** Long links shown short: a lock (or http warning), the site in full, and a trimmed path. The full link is in the tooltip and is what COPY and OPEN use. */
function urlDisplay(value) {
  let u;
  try { u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : `https://${value}`); } catch { return h('span', { class: 'url' }, value); }
  if (!/^https?:$/.test(u.protocol)) return h('span', { class: 'url' }, value);
  const host = u.hostname.replace(/^www\./, '');
  const segs = u.pathname.split('/').filter(Boolean);
  let path = '';
  if (segs.length) {
    const first = decodeURIComponent(segs[0]);
    path = segs.length > 1 || u.search || u.hash ? `/${first.length > 18 ? first.slice(0, 16) + '…' : first}/…` : `/${first.length > 24 ? first.slice(0, 22) + '…' : first}`;
  } else if (u.search || u.hash) path = '/…';
  return h('span', { class: 'url-c', title: value },
    u.protocol === 'http:' ? h('span', { class: 'url-badge' }, 'HTTP') : h('span', { class: 'url-lock', 'aria-label': 'Secure (https)' }, icon('lock', 12)),
    h('span', { class: 'url-host' }, host),
    path ? h('span', { class: 'url-path mono' }, path) : null);
}

function revealKey(e, label) { return `${e.uuid.id}:${label}`; }

function fieldRow(e, { label, value, secret, kind, userInputs, plain }) {
  const rk = revealKey(e, label);
  const shown = !secret || S.reveal.has(rk);
  let display;
  if (kind === 'otp') display = otpWidget(value);
  else if (kind === 'cardnumber') {
    const digits = value.replace(/\s/g, '');
    display = shown ? h('span', { class: 'mono' }, digits.replace(/(.{4})/g, '$1 ').trim()) : h('span', { class: 'mono masked' }, `•••• •••• •••• ${digits.slice(-4)}`);
  } else if (kind === 'url') display = urlDisplay(value);
  else if (!shown) display = h('span', { class: 'mono masked' }, '••••••••••••');
  else if (kind === 'password' || kind === 'password-old') display = colorPassword(value);
  else display = h('span', { class: secret ? 'mono' : '' }, value);

  const copyValue = () => {
    if (kind === 'otp') { const code = $('[data-otp]', row)?.dataset.otpCode; if (code) { copy(code, 'Code copied'); flash(); } return; }
    copy(value, `${label[0].toUpperCase()}${label.slice(1)} copied`);
    flash();
  };
  const act = (text, fn, title) => h('button', { type: 'button', class: 'act', onClick: fn, title }, text);
  const flash = () => { const b = [...row.querySelectorAll('.act')].find((x) => x.textContent === 'COPY'); if (!b) return; b.textContent = 'COPIED'; b.classList.add('done'); setTimeout(() => { b.textContent = 'COPY'; b.classList.remove('done'); }, 1300); };
  const row = h('div', { class: 'field', onClick: (ev) => { if (!ev.target.closest('button,a') && !getSelection().toString()) copyValue(); } },
    h('div', { class: 'f-main' }, h('div', { class: plain ? 'q-label' : 'lb' }, label), h('div', { class: 'f-value' }, display),
      kind === 'password' ? strengthMeter(value, userInputs) : null),
    h('div', { class: 'f-actions' },
      kind === 'url' ? h('a', { class: 'act', href: /^[a-z]+:\/\//i.test(value) ? value : `https://${value}`, target: '_blank', rel: 'noopener noreferrer', title: 'Open the website and copy the password',
        onClick: () => { const pw = V.get(e, 'Password'); if (pw) copy(pw, `Password copied · opening ${hostOf(value)}`); } }, 'OPEN') : null,
      secret && kind !== 'otp' ? act(shown ? 'HIDE' : 'REVEAL', () => { shown ? S.reveal.delete(rk) : S.reveal.add(rk); renderDetail(); }) : null,
      act('COPY', copyValue)));
  return row;
}

function otpWidget(uri) {
  const p = parseOtp(uri);
  if (!p) return h('span', { class: 'muted' }, 'Invalid setup key');
  const el = h('span', { class: 'otp', 'data-otp': '1' }, h('span', { class: 'otp-code mono' }, '••• •••'), h('span', { class: 'otp-ring mono' }));
  otpParams.set(el, p);
  tickOtp(el);
  return el;
}
const otpParams = new WeakMap();
async function tickOtp(el) {
  const p = otpParams.get(el);
  if (!p) return;
  const { code, remaining } = await totp(p);
  el.dataset.otpCode = code;
  el.firstChild.textContent = code.length === 6 ? `${code.slice(0, 3)} ${code.slice(3)}` : code.length === 8 ? `${code.slice(0, 4)} ${code.slice(4)}` : code;
  const ring = el.lastChild;
  ring.textContent = remaining;
  ring.style.setProperty('--p', remaining / p.period);
  ring.classList.toggle('low', remaining <= 5);
}
setInterval(() => document.querySelectorAll('[data-otp]').forEach(tickOtp), 1000);

function card(title, kids, cls = '') {
  kids = [kids].flat(Infinity).filter(Boolean);
  if (!kids.length) return null;
  return h('div', { class: `card ${cls}` }, title ? h('div', { class: 'lb card-title' }, title) : null, kids);
}

const ISSUE_TEXT = {
  leaked: ['This password was found in a data breach.', 'Change it now, and anywhere else you used it.'],
  weak: ['This password is easy to crack.', 'Swap it for a generated one.'],
  reused: ['You use this password on other sites.', 'If one leaks, they all do. Give this one its own.'],
  http: ['This site is saved with http://.', 'Check whether it supports https://.'],
  old: ['This password is over a year old.', 'Banks and email are top targets: rotate it.'],
  answers: ['A security answer here looks real.', 'Real answers can be looked up. Generate a fake one.'],
  expired: ['This item has expired.', 'You (or KeePassXC) set an expiry date for it. Change the password, then clear or move the date.'],
};

function itemView(e) {
  const type = V.typeOf(e);
  const T = V.TYPES[type];
  const trashed = V.inTrash(S.db, e);
  const title = V.get(e, 'Title') || 'Untitled';
  const folder = e.parentGroup && e.parentGroup !== S.db.getDefaultGroup() && !trashed ? V.folders(S.db).find((f) => f.group === e.parentGroup)?.name : null;
  const userInputs = [title, V.get(e, 'UserName'), hostOf(V.get(e, 'URL'))];
  const issues = trashed ? [] : audit().byEntry.get(e) || [];

  const main = T.fields.map((f) => {
    const value = f.kind === 'otp' ? V.otpOf(e) : V.get(e, f.key);
    if (!value) return null;
    return fieldRow(e, { label: f.label, value, secret: f.secret, kind: f.kind, userInputs });
  });
  const urls = V.urlsOf(e);
  if (urls.length) {
    const at = main.findIndex((r) => r && r.querySelector('.url-c'));
    main.splice(at >= 0 ? at + 1 : main.length, 0, h('div', { class: 'field static' },
      h('div', { class: 'f-main' }, h('div', { class: 'lb' }, 'also fills on'),
        h('div', { class: 'url-list' }, urls.map((u) => h('a', { class: 'url-chip', href: /^[a-z]+:\/\//i.test(u) ? u : `https://${u}`, target: '_blank', rel: 'noopener noreferrer', title: u }, urlDisplay(u)))))));
  }
  const pk = V.passkeyOf(e);
  if (pk) main.push(h('div', { class: 'field static' },
    h('div', { class: 'f-main' }, h('div', { class: 'lb' }, 'passkey'),
      h('div', { class: 'f-value passkey' }, h('span', { class: 'pk-badge' }, icon('key', 13), 'Passkey'), h('span', null, [pk.site, pk.username].filter(Boolean).join(' · ') || 'Saved'))),
    h('div', { class: 'f-actions' }, h('span', { class: 'mono faint small', title: 'Passkeys are used by KeePassXC’s browser extension. They can’t be copied.' }, 'VIA KEEPASSXC'))));
  const exp = V.expiryOf(e);
  const qs = V.questionsOf(e).map((q, i) => fieldRow(e, { label: q.q || `Question ${i + 1}`, value: q.a, secret: true, plain: true }));
  const custom = V.customFieldsOf(e).map((c) => fieldRow(e, { label: c.name, value: c.value, secret: c.secret, plain: true }));
  const files = V.attachments(e);
  const history = type === 'login' ? V.passwordHistory(e) : [];

  const actions = trashed
    ? [h('button', { type: 'button', class: 'btn', onClick: () => { V.restore(S.db, e); invalidate(); markDirty(); renderAll(); toast('Restored'); } }, icon('restore', 15), 'Restore'),
      h('button', { type: 'button', class: 'btn danger', onClick: async () => {
        if (await confirmBox('Delete permanently?', `“${title}” will be deleted for good. This can’t be undone.`, 'Delete', true)) {
          V.deleteForever(S.db, e); S.sel = null; invalidate(); markDirty(); renderAll();
        } } }, 'Delete forever')]
    : [iconBtn('star', V.isFavorite(e) ? 'Remove from Favorites' : 'Add to Favorites', () => toggleFav(e), V.isFavorite(e) ? 'boxed fav on' : 'boxed fav'),
      moreMenu([
        ['copy', 'Duplicate', () => duplicateItem(e)],
        ['paperclip', 'Attach a file…', () => attachFile(e)],
        ['grid', 'Change icon…', () => openIconMenu(e)],
        ['trash', 'Move to Trash', () => trashItem(e), 'danger'],
      ]),
      h('button', { type: 'button', class: 'btn', onClick: () => startEdit(e), title: 'Edit (Enter)' }, 'Edit'),
      newMenu()];

  const histCard = history.length ? h('div', { class: 'card' }, h('div', { class: 'lb card-title' }, 'Password history'),
    h('div', { class: 'timeline' },
      h('div', { class: 'tl-row' }, h('i', { class: 'tl-dot ok' }), h('span', { class: 'mono' }, `${fmtMonth(V.passwordSetAt(e))} → now`), h('span', { class: 'mono faint' }, 'current')),
      history.slice(0, 5).map((p, i) => h('details', { class: 'tl-row tl-old' },
        h('summary', null, h('i', { class: 'tl-dot' }), h('span', { class: 'mono' }, `until ${fmtMonth(p.until)}`), h('span', { class: 'mono faint' }, 'show')),
        h('div', { class: 'tl-pw' }, colorPassword(p.password), h('button', { type: 'button', class: 'act', onClick: () => copy(p.password, 'Old password copied') }, 'COPY')))))) : null;

  return [
    topbar([viewTitle(), folder, title], actions),
    h('div', { class: 'item' },
      h('div', { class: 'item-head' },
        trashed ? avatar(e, 60) : h('button', { type: 'button', class: 'avatar-btn', title: 'Change icon', 'aria-label': 'Change icon', onClick: () => openIconMenu(e) }, avatar(e, 60)),
        h('div', { class: 'item-title' }, h('h1', null, title),
          h('div', { class: 'lb' }, [T.label, type === 'card' ? V.cardBrand(V.get(e, 'Card Number')) : null, folder, trashed ? 'In trash' : `Edited ${relTime(e.times.lastModTime)}`, exp && !exp.expired ? `Expires ${fmtDay(exp.at)}` : null].filter(Boolean).join(' · ')))),
      type === 'card' ? cardFace(e) : null,
      card(null, main, 'fields'),
      issues.length ? h('div', { class: 'banner' },
        h('p', null, h('b', null, ISSUE_TEXT[issues[0]][0]), ' ', h('span', { class: 'muted' }, ISSUE_TEXT[issues[0]][1])),
        issues[0] === 'http' ? null : h('button', { type: 'button', class: 'btn sm', onClick: () => startEdit(e, { fix: issues[0] }) }, issues[0] === 'answers' ? 'Fix answers' : 'Generate new')) : null,
      qs.length || histCard ? h('div', { class: `pair ${qs.length && histCard ? '' : 'single'}` },
        qs.length ? card(`Security questions · ${qs.length}`, h('div', { class: 'fields flat' }, qs)) : null, histCard) : null,
      custom.length ? card('More fields', h('div', { class: 'fields flat' }, custom)) : null,
      V.get(e, 'Notes') ? card('Notes', h('div', { class: 'notes' }, V.get(e, 'Notes'))) : null,
      files.length ? card(`Attachments · ${files.length}`, h('div', { class: 'fields flat' }, files.map((f) => h('div', { class: 'field' },
        h('div', { class: 'f-main' }, h('div', { class: 'f-value file' }, icon('paperclip', 14), h('span', null, f.name), h('span', { class: 'mono faint small' }, fmtSize(f.get().byteLength)))),
        h('div', { class: 'f-actions' }, h('button', { type: 'button', class: 'act', onClick: () => download(f.get(), f.name) }, 'SAVE'),
          trashed ? null : h('button', { type: 'button', class: 'act', onClick: async () => {
            if (await confirmBox('Remove attachment?', `“${f.name}” will be removed from this item. Its password history keeps an older copy.`, 'Remove', true)) { V.removeAttachment(e, f.name); markDirty(); renderDetail(); }
          } }, 'REMOVE')))))) : null,
      h('div', { class: 'meta mono' }, `Created ${fmtDate(e.times.creationTime)} · Edited ${fmtDate(e.times.lastModTime)}`)),
  ];
}
const fmtSize = (n) => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(n < 10240 ? 1 : 0)} KB` : `${(n / 1048576).toFixed(1)} MB`);

function cardFace(e) {
  const num = V.get(e, 'Card Number').replace(/\D/g, '');
  const brand = V.cardBrand(num);
  return h('div', { class: `cardface ${brand.toLowerCase() || 'generic'}`, 'aria-hidden': 'true' },
    h('div', { class: 'cf-top' }, h('span', { class: 'cf-chip' }), h('span', { class: 'cf-brand mono' }, brand || 'CARD')),
    h('div', { class: 'cf-num mono' }, num ? `•••• •••• •••• ${num.slice(-4)}` : '•••• •••• •••• ••••'),
    h('div', { class: 'cf-bottom' },
      h('span', null, h('span', { class: 'cf-lbl mono' }, 'CARDHOLDER'), V.get(e, 'Cardholder Name') || '—'),
      h('span', null, h('span', { class: 'cf-lbl mono' }, 'EXPIRES'), V.get(e, 'Expiry Date') || '—')));
}

function moreMenu(items) {
  let menu;
  return h('div', { class: 'menu-wrap' },
    h('button', { type: 'button', class: 'icon-btn boxed', title: 'More', 'aria-label': 'More actions', 'aria-haspopup': 'true', onClick: (ev) => { ev.stopPropagation(); document.querySelectorAll('.menu.open').forEach((m) => m !== menu && m.classList.remove('open')); menu.classList.toggle('open'); } }, icon('more')),
    h('div', { class: 'menu', ref: (el) => (menu = el) }, items.filter(Boolean).map(([ic, label, fn, cls]) =>
      h('button', { type: 'button', class: cls || '', onClick: () => { menu.classList.remove('open'); fn(); } }, icon(ic, 16), label))));
}

function trashItem(e) {
  const title = V.get(e, 'Title') || 'Untitled';
  V.trash(S.db, e);
  if (S.sel === e.uuid.id) S.sel = null;
  markDirty();
  renderAll();
  toast(`Moved “${title}” to Trash`, '', { label: 'Undo', fn: () => { V.restore(S.db, e); S.sel = e.uuid.id; markDirty(); renderAll(); } });
}

function duplicateItem(e) {
  const c = V.duplicate(S.db, e);
  markDirty();
  S.sel = c.uuid.id;
  renderAll();
  toast('Duplicated');
}

async function attachFile(e) {
  const file = await pickWithInput('');
  if (!file) return;
  if (file.size > 20 * 1048576) return toast('That file is over 20 MB. Big attachments make the vault slow to sync.', 'bad');
  const name = await V.addAttachment(S.db, e, file.name, await file.arrayBuffer());
  markDirty();
  renderDetail();
  toast(`Attached ${name}`);
}

const fmtMonth = (d) => (d ? new Date(d).toLocaleDateString(undefined, { month: 'short', year: 'numeric' }) : '—');

function toggleFav(e) {
  V.setFavorite(e, !V.isFavorite(e));
  markDirty();
  renderAll();
}

// ============================================================ editor
function startNew(type) {
  const groupId = S.view.kind === 'folder' ? S.view.id : S.db.getDefaultGroup().uuid.id;
  const draft = V.blankDraft(type, groupId);
  if (type === 'login') draft.fields.Password = G.generate(settings.gen);
  if (S.view.kind === 'fav') draft.favorite = true;
  S.edit = { draft, orig: structuredClone(draft), isNew: true, changedAnswers: new Set() };
  S.sel = null;
  S.pane = 'detail';
  renderDetail();
  syncPane();
  $('#detail input')?.focus();
}

function startEdit(e, { fix } = {}) {
  if (S.edit) return toast('Save or cancel your changes first');
  const draft = V.draftFrom(e);
  S.edit = { draft, orig: structuredClone(draft), isNew: false, entryId: e.uuid.id, showPw: false, changedAnswers: new Set() };
  S.sel = e.uuid.id;
  if (fix === 'answers') {
    draft.questions.forEach((q, i) => {
      if (q.a && (q.a.length < 10 || strengthCached(q.a).score <= 2)) { q.a = G.answer({ style: settings.answerStyle }); S.edit.changedAnswers.add(i); }
    });
  } else if (fix && V.typeOf(e) === 'login') {
    draft.fields.Password = G.generate(settings.gen);
    S.edit.showPw = true;
  }
  S.pane = 'detail';
  renderDetail();
  syncPane();
  if (fix) toast(fix === 'answers' ? 'New answers generated. Change them on the website too, then Save.' : 'New password generated. Change it on the website too, then Save.');
  else $('#detail .title-input')?.focus();
}

async function cancelEdit() {
  if (V.draftChanged(S.edit.draft, S.edit.orig) && !(await confirmBox('Discard changes?', 'Your changes to this item will be lost.', 'Discard', true))) return;
  S.edit = null;
  S.pane = S.sel ? 'detail' : 'list';
  renderDetail();
  syncPane();
}

function defaultTitle(d) {
  if (d.type === 'login') return d.fields.URL ? hostOf(d.fields.URL) : d.fields.UserName || 'Login';
  if (d.type === 'card') { const n = (d.fields['Card Number'] || '').replace(/\D/g, ''); return n ? `Card ending ${n.slice(-4)}` : 'Credit Card'; }
  if (d.type === 'identity') return [d.fields['First Name'], d.fields['Last Name']].filter(Boolean).join(' ') || 'Identity';
  return 'Untitled note';
}

function commitEdit() {
  const { draft, isNew, entryId, orig } = S.edit;
  if (!draft.title.trim()) draft.title = defaultTitle(draft);
  if (!isNew && !V.draftChanged(draft, orig)) { S.edit = null; renderDetail(); return; }
  const e = isNew ? V.createEntry(S.db, draft.group) : V.findEntry(S.db, entryId);
  V.applyDraft(S.db, e, draft, { isNew });
  S.edit = null;
  S.sel = e.uuid.id;
  invalidate();
  markDirty();
  renderAll();
  toast(isNew ? 'Item saved' : 'Changes saved');
  autoIcon(e);
}

function input(attrs) { return h('input', { type: 'text', autocomplete: 'off', spellcheck: 'false', ...attrs }); }

function secretInput(value, onInput, attrs = {}) {
  let inp;
  const wrap = h('div', { class: 'secret-input' },
    inp = input({ type: 'password', value, class: 'mono', onInput: (ev) => onInput(ev.target.value), autocomplete: 'new-password', ...attrs }),
    iconBtn('eye', 'Show', (ev) => {
      const show = inp.type === 'password';
      inp.type = show ? 'text' : 'password';
      ev.currentTarget.replaceChildren(icon(show ? 'eyeOff' : 'eye'));
    }, 'in-input'));
  wrap.input = inp;
  return wrap;
}

function otpOptionsUI(d, redraw) {
  const o = (d.otpOpts ||= { ...V.OTP_DEFAULTS });
  const kindBtn = (kind, label) => h('button', { type: 'button', class: o.kind === kind ? 'on' : '', 'aria-pressed': String(o.kind === kind),
    onClick: () => { o.kind = kind; if (kind === 'steam') o.digits = 5; else if (o.digits === 5) o.digits = 6; redraw(); } }, label);
  const sel = (label, key, options) => h('label', { class: 'otp-sel' }, h('span', null, label),
    h('select', { 'aria-label': label, onChange: (ev) => { o[key] = isNaN(+ev.target.value) ? ev.target.value : +ev.target.value; } },
      options.map(([v, l]) => h('option', { value: v, selected: o[key] === v }, l))));
  const custom = o.digits !== 6 || o.period !== 30 || o.algorithm !== 'SHA1';
  return h('div', { class: 'otp-opts' },
    h('div', { class: 'otp-row' },
      h('div', { class: 'seg small' }, kindBtn('standard', 'Standard'), kindBtn('steam', 'Steam Guard')),
      o.kind === 'standard' ? h('details', { class: 'otp-adv', open: custom },
        h('summary', null, 'Advanced'),
        h('div', { class: 'otp-adv-grid' },
          sel('Digits', 'digits', [[6, '6'], [7, '7'], [8, '8']]),
          sel('New code every', 'period', [[30, '30 seconds'], [60, '60 seconds']]),
          sel('Algorithm', 'algorithm', [['SHA1', 'SHA-1 (most sites)'], ['SHA256', 'SHA-256'], ['SHA512', 'SHA-512']]))) : null),
    h('p', { class: 'hint' }, o.kind === 'steam'
      ? 'Steam Guard uses 5-character codes. Paste the shared_secret from your Steam authenticator export; Lockbox converts it. KeePassXC and KeePassium show the same codes.'
      : 'Paste the setup key or otpauth:// link a site shows when you turn on two-factor. Almost every site uses 6 digits every 30 seconds; only change Advanced if the site says so.'));
}

function editorView() {
  const { draft: d, isNew } = S.edit;
  const T = V.TYPES[d.type];
  const rerender = () => { const y = $('#detail').scrollTop; renderDetail(); $('#detail').scrollTop = y; };

  const fieldEditors = T.fields.map((f) => {
    const set = (v) => (d.fields[f.key] = v);
    if (f.kind === 'password') {
      let meter, gen;
      const sec = secretInput(d.fields[f.key], (v) => { set(v); meter.replaceChildren(strengthMeter(v, [d.title, d.fields.UserName])); }, { 'aria-label': 'password' });
      if ((isNew && d.fields[f.key]) || S.edit.showPw) { sec.input.type = 'text'; sec.querySelector('.icon-btn').replaceChildren(icon('eyeOff')); }
      return h('div', { class: 'ed-field' }, h('label', { class: 'f-label' }, f.label),
        h('div', { class: 'with-btn' }, sec,
          h('button', { type: 'button', class: 'btn gen-btn', onClick: () => gen.classList.toggle('open') }, icon('wand', 15), 'Generate')),
        h('div', { ref: (el) => (meter = el) }, strengthMeter(d.fields[f.key], [d.title])),
        h('div', { class: 'gen-pop', ref: (el) => (gen = el) }, generatorPanel({
          useLabel: 'Use this password',
          onUse: (pw) => { set(pw); sec.input.value = pw; sec.input.type = 'text'; meter.replaceChildren(strengthMeter(pw, [d.title])); gen.classList.remove('open'); },
        })));
    }
    if (f.kind === 'otp') {
      let opts;
      const redraw = () => opts.replaceChildren(otpOptionsUI(d, redraw));
      const ctl = secretInput(d.fields[f.key], (v) => { set(v); if (/^otpauth:\/\//i.test(v.trim())) { d.otpOpts = V.otpOptions(v); redraw(); } }, { placeholder: f.placeholder || '', 'aria-label': f.label });
      return h('div', { class: 'ed-field' }, h('label', { class: 'f-label' }, f.label), ctl, h('div', { ref: (el) => { opts = el; redraw(); } }));
    }
    const attrs = { value: d.fields[f.key], placeholder: f.placeholder || '', 'aria-label': f.label, inputmode: f.inputmode, type: f.kind === 'email' ? 'email' : f.kind === 'tel' ? 'tel' : 'text',
      onInput: (ev) => {
        if (f.key === 'Expiry Date' && ev.inputType !== 'deleteContentBackward') {
          const dg = ev.target.value.replace(/\D/g, '').slice(0, 4);
          ev.target.value = dg.length > 2 ? `${dg.slice(0, 2)}/${dg.slice(2)}` : dg.length === 2 ? `${dg}/` : dg;
        }
        set(ev.target.value);
      } };
    let control;
    if (f.multiline) control = h('textarea', { ...attrs, rows: 3 });
    else if (f.secret) control = secretInput(d.fields[f.key], set, { placeholder: f.placeholder || '', inputmode: f.inputmode, 'aria-label': f.label });
    else control = input(attrs);
    return h('div', { class: 'ed-field' }, h('label', { class: 'f-label' }, f.label), control,
      f.key === 'URL' && d.type === 'login' ? h('div', { class: 'more-urls' },
        (d.urls ||= []).map((u, i) => h('div', { class: 'q-row' },
          input({ value: u, placeholder: 'https://', 'aria-label': `Extra website ${i + 1}`, onInput: (ev) => (d.urls[i] = ev.target.value) }),
          iconBtn('x', 'Remove website', () => { d.urls.splice(i, 1); rerender(); }))),
        h('button', { type: 'button', class: 'link small-link', onClick: () => { d.urls.push(''); rerender(); [...document.querySelectorAll('.more-urls input')].pop()?.focus(); } },
          '+ Another website for this login'),
        d.urls.length ? h('p', { class: 'hint' }, 'KeePassXC’s browser extension fills this login on these sites too.') : null) : null);
  });

  const questions = T.questions ? h('div', { class: 'section' },
    h('div', { class: 'section-title' }, 'Security questions'),
    h('p', { class: 'hint' }, 'Don’t use real answers: anyone can look up your mother’s maiden name. Generate a random answer and Lockbox remembers it. You can read it out over the phone if a bank asks.'),
    h('datalist', { id: 'common-q' }, G.COMMON_QUESTIONS.map((q) => h('option', { value: q }))),
    d.questions.map((q, i) => {
      let ans;
      return h('div', { class: 'q-edit' },
        h('div', { class: 'q-row' },
          input({ value: q.q, placeholder: 'Question', list: 'common-q', 'aria-label': `Security question ${i + 1}`, onInput: (ev) => (q.q = ev.target.value) }),
          iconBtn('x', 'Remove question', () => { d.questions.splice(i, 1); rerender(); })),
        h('div', { class: 'with-btn' },
          ans = (() => { const si = secretInput(q.a, (v) => (q.a = v), { placeholder: 'Answer', 'aria-label': `Security answer ${i + 1}` }); if (S.edit.changedAnswers?.has(i)) si.input.type = 'text'; return si; })(),
          h('button', { type: 'button', class: 'btn gen-btn', title: 'Generate a random answer', onClick: () => {
            q.a = G.answer({ style: settings.answerStyle });
            ans.input.value = q.a;
            ans.input.type = 'text';
          } }, icon('dice', 15), 'Generate')));
    }),
    h('button', { type: 'button', class: 'btn small', onClick: () => { d.questions.push({ q: '', a: G.answer({ style: settings.answerStyle }) }); rerender(); [...document.querySelectorAll('.q-edit input[list]')].pop()?.focus(); } },
      icon('plus', 14), 'Add security question'),
    S.edit.changedAnswers?.size ? h('p', { class: 'hint warn' }, 'New answers are shown above. Change them on the website too before you save.') : null) : null;

  const custom = h('div', { class: 'section' },
    h('div', { class: 'section-title' }, 'More fields'),
    d.custom.map((c, i) => h('div', { class: 'cf-row' },
      input({ value: c.name, placeholder: 'Label', class: 'cf-name', 'aria-label': 'Field label', onInput: (ev) => (c.name = ev.target.value) }),
      c.secret ? secretInput(c.value, (v) => (c.value = v), { placeholder: 'Value', 'aria-label': 'Field value' }) : input({ value: c.value, placeholder: 'Value', 'aria-label': 'Field value', onInput: (ev) => (c.value = ev.target.value) }),
      h('label', { class: 'cf-hide', title: 'Hide this value' }, h('input', { type: 'checkbox', checked: c.secret, onChange: (ev) => { c.secret = ev.target.checked; rerender(); } }), 'Hidden'),
      iconBtn('x', 'Remove field', () => { d.custom.splice(i, 1); rerender(); }))),
    h('button', { type: 'button', class: 'btn small', onClick: () => { d.custom.push({ name: '', value: '', secret: false }); rerender(); } }, icon('plus', 14), 'Add field'));

  const folderOpts = [{ id: S.db.getDefaultGroup().uuid.id, name: '(No folder)' }, ...V.folders(S.db)];

  return h('form', { class: 'item editor', onSubmit: (ev) => { ev.preventDefault(); commitEdit(); },
    onKeydown: (ev) => {
      if ((ev.metaKey || ev.ctrlKey) && ev.key === 'Enter') { ev.preventDefault(); commitEdit(); }
      if (ev.key === 'Escape' && !ev.target.closest('.gen-pop')) { ev.preventDefault(); cancelEdit(); }
    } },
    h('div', { class: 'item-head' },
      avatar((!isNew && V.findEntry(S.db, S.edit.entryId)) || { customData: new Map([['Lockbox.Type', { value: d.type }]]), fields: new Map([['Title', d.title || V.TYPES[d.type].label]]), tags: [] }, 60),
      h('div', { class: 'item-title' },
        input({ value: d.title, class: 'title-input', placeholder: `${T.label} name`, 'aria-label': 'Title', onInput: (ev) => (d.title = ev.target.value) }),
        h('div', { class: 'lb' }, isNew ? `New ${T.label}` : `Editing ${T.label}`, h('span', { class: 'faint kb-hint' }, ` · ${MOD}S to save · Esc to cancel`)))),
    fieldEditors.length ? h('div', { class: 'section ed-main' }, fieldEditors) : null,
    questions,
    d.type === 'note' ? null : custom,
    h('div', { class: 'section' }, h('div', { class: 'section-title' }, d.type === 'note' ? 'Note' : 'Notes'),
      h('textarea', { rows: d.type === 'note' ? 12 : 4, value: d.notes, 'aria-label': 'Notes', placeholder: d.type === 'note' ? 'Write your note…' : 'Add a note', onInput: (ev) => (d.notes = ev.target.value) })),
    d.type === 'note' ? custom : null,
    h('div', { class: 'section ed-grid' },
      h('div', { class: 'ed-field' }, h('label', { class: 'f-label' }, 'folder'),
        h('select', { 'aria-label': 'Folder', onChange: (ev) => (d.group = ev.target.value) }, folderOpts.map((f) => h('option', { value: f.id, selected: f.id === d.group }, f.name)))),
      h('div', { class: 'ed-field' }, h('label', { class: 'f-label' }, 'expires'),
        h('div', { class: 'q-row' },
          h('input', { type: 'date', value: d.expires || '', 'aria-label': 'Expiry date', onInput: (ev) => (d.expires = ev.target.value) }),
          d.expires ? iconBtn('x', 'No expiry', () => { d.expires = ''; rerender(); }) : null)),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: d.favorite, onChange: (ev) => (d.favorite = ev.target.checked) }), icon('star', 15), 'Favorite')),
  );
}

// ============================================================ generator
function generatorPanel({ onUse, useLabel = 'Copy' }) {
  const o = settings.gen;
  let out, info;
  const regen = () => {
    const pw = G.generate(o);
    out.replaceChildren(colorPassword(pw));
    out.dataset.pw = pw;
    const s = G.strength(pw);
    info.textContent = `${G.generatorBits(o)} bits · ${s.label}`;
    saveSettings();
  };
  const tabs = h('div', { class: 'seg' }, [['random', 'Random'], ['memorable', 'Memorable'], ['pin', 'PIN']].map(([m, l]) =>
    h('button', { type: 'button', class: o.mode === m ? 'on' : '', onClick: () => { o.mode = m; if (m === 'pin' && o.length > 12) o.length = 6; if (m === 'random' && o.length < 8) o.length = 20; panel.replaceWith(generatorPanel({ onUse, useLabel })); } }, l)));
  const slider = (label, key, min, max) => {
    let val;
    return h('label', { class: 'gen-opt' }, h('span', null, label), h('input', { type: 'range', min, max, value: o[key], onInput: (ev) => { o[key] = +ev.target.value; val.textContent = o[key]; regen(); } }), h('b', { ref: (el) => (val = el) }, o[key]));
  };
  const toggle = (label, key) => h('label', { class: 'gen-opt chk' }, h('input', { type: 'checkbox', checked: o[key], onChange: (ev) => { o[key] = ev.target.checked; regen(); } }), label);
  let opts;
  if (o.mode === 'memorable') opts = [slider('Words', 'words', 3, 10),
    h('label', { class: 'gen-opt' }, h('span', null, 'Separator'), h('select', { onChange: (ev) => { o.separator = ev.target.value; regen(); } },
      [['-', 'Hyphens'], [' ', 'Spaces'], ['.', 'Periods'], ['_', 'Underscores'], [',', 'Commas']].map(([v, l]) => h('option', { value: v, selected: o.separator === v }, l)))),
    toggle('Capitalize', 'capitalize'), toggle('Add a number', 'number')];
  else if (o.mode === 'pin') opts = [slider('Digits', 'length', 4, 12)];
  else opts = [slider('Characters', 'length', 8, 64), toggle('Numbers', 'digits'), toggle('Symbols', 'symbols'), toggle('Avoid look-alikes (l, 1, O, 0)', 'avoidAmbiguous')];

  const panel = h('div', { class: 'generator' },
    tabs,
    h('div', { class: 'gen-out' }, h('div', { class: 'gen-pw mono', ref: (el) => (out = el) }),
      iconBtn('refresh', 'New password', regen), iconBtn('copy', 'Copy', () => copy(out.dataset.pw, 'Password copied'))),
    h('div', { class: 'gen-info muted small', ref: (el) => (info = el) }),
    h('div', { class: 'gen-opts' }, opts),
    onUse ? h('button', { type: 'button', class: 'btn primary', onClick: () => onUse(out.dataset.pw) }, useLabel) : null);
  regen();
  return panel;
}

function openGenerator() {
  modal('Password Generator', h('div', null, generatorPanel({ onUse: (pw) => copy(pw, 'Password copied'), useLabel: 'Copy password' }),
    h('div', { class: 'gen-answer' },
      h('div', { class: 'section-title' }, 'Security answer'),
      (() => {
        let el;
        const mk = () => { el.textContent = G.answer({ style: settings.answerStyle }); };
        const w = h('div', { class: 'gen-out' }, el = h('div', { class: 'gen-pw' }), iconBtn('refresh', 'New answer', mk), iconBtn('copy', 'Copy', () => copy(el.textContent, 'Answer copied')));
        mk();
        return w;
      })())));
}

// ============================================================ watchtower
function audit() {
  if (auditCache && auditCache.db === S.db && auditCache.hibp === S.hibp) return auditCache.res;
  const res = { weak: [], reused: [], compromised: [], answers: [], insecure: [], old: [], expired: [], total: 0, healthy: 0, score: 100,
    reuseCount: new Map(), groups: [], byEntry: new Map() };
  const byPw = new Map();
  const flag = (e, k) => { if (!res.byEntry.has(e)) res.byEntry.set(e, []); res.byEntry.get(e).push(k); };
  const live = V.liveEntries(S.db);
  for (const e of live) {
    const pw = V.get(e, 'Password');
    if (pw) {
      res.total++;
      if (!byPw.has(pw)) byPw.set(pw, []);
      byPw.get(pw).push(e);
    }
  }
  for (const e of live) {
    const pw = V.get(e, 'Password');
    if (pw) {
      if (S.hibp?.get(pw) > 0) { res.compromised.push(e); flag(e, 'leaked'); }
      if (strengthCached(pw).score <= 1) { res.weak.push(e); flag(e, 'weak'); }
      if (byPw.get(pw).length > 1) { res.reused.push(e); flag(e, 'reused'); }
    }
    if (/^http:\/\//i.test(V.get(e, 'URL'))) { res.insecure.push(e); flag(e, 'http'); }
    if (pw) {
      const set = V.passwordSetAt(e);
      if (set && Date.now() - new Date(set).getTime() > 365 * 864e5) { res.old.push(e); flag(e, 'old'); }
    }
    if (V.questionsOf(e).some((q) => q.a && (q.a.length < 10 || strengthCached(q.a).score <= 2))) { res.answers.push(e); flag(e, 'answers'); }
    if (V.expiryOf(e)?.expired) { res.expired.push(e); flag(e, 'expired'); }
  }
  for (const [pw, list] of byPw) if (list.length > 1) { res.reuseCount.set(pw, list.length); res.groups.push({ pw, list: list.slice().sort(byTitle) }); }
  res.groups.sort((a, b) => b.list.length - a.list.length);
  // the score counts passwords that are leaked, weak or reused as unhealthy
  const bad = new Set([...res.compromised, ...res.weak, ...res.reused]);
  res.healthy = res.total - bad.size;
  res.score = res.total ? Math.round((res.healthy / res.total) * 100) : 100;
  auditCache = { db: S.db, hibp: S.hibp, res };
  return res;
}
const strengthMemo = new Map();
function strengthCached(pw) {
  if (!strengthMemo.has(pw)) { if (strengthMemo.size > 5000) strengthMemo.clear(); strengthMemo.set(pw, G.strength(pw)); }
  return strengthMemo.get(pw);
}

const maskPw = (pw) => (pw.length <= 4 ? '••••' : `${pw.slice(0, 2)}${'•'.repeat(Math.min(10, pw.length - 4))}${pw.slice(-2)}`);

function watchtowerSummary() {
  const a = audit();
  const kpi = (label, n, sub, cls) => h('div', { class: 'kpi' }, h('span', { class: 'lb' }, label), h('span', { class: `kpi-v mono ${n === 0 ? 'ok' : n === '–' ? 'faint' : cls}` }, n), h('span', { class: 'mono faint small' }, sub));
  const order = ['leaked', 'weak', 'reused', 'expired', 'answers', 'http', 'old'];
  const ranked = [...a.byEntry.entries()]
    .map(([e, iss]) => ({ e, iss, r: Math.min(...iss.map((k) => order.indexOf(k))) }))
    .sort((x, y) => x.r - y.r || y.iss.length - x.iss.length || byTitle(x.e, y.e)).slice(0, 6);
  const why = (e, k) => ({
    leaked: `Found in ${(S.hibp?.get(V.get(e, 'Password')) || 0).toLocaleString()} breaches`,
    weak: `Weak: ${strengthCached(V.get(e, 'Password')).crack} to crack`,
    reused: (() => { const n = a.reuseCount.get(V.get(e, 'Password')) - 1; return `Same password as ${n} other item${n > 1 ? 's' : ''}`; })(),
    answers: 'A security answer looks real or short',
    http: `${hostOf(V.get(e, 'URL'))} is saved with http://`,
    old: `Unchanged since ${fmtMonth(V.passwordSetAt(e))}`,
    expired: `Expired ${fmtDay(V.expiryOf(e)?.at)}`,
  })[k];
  const seg = (n, cls) => (n ? h('i', { class: cls, style: `flex:${n}` }) : null);
  const leakedN = S.hibp ? a.compromised.length : null;
  return h('div', { class: 'item wide' },
    h('div', { class: 'pagehead' }, h('div', null, h('h1', null, 'Watchtower'),
      h('p', { class: 'muted' }, 'What to fix, in the order it matters. Everything is checked on this computer; only the breach check goes online.'))),
    h('div', { class: 'hero-grid' },
      h('div', { class: 'card' },
        h('div', { class: 'lb' }, 'Security score'),
        h('div', { class: 'hero-num mono' }, a.score, h('span', { class: `hero-tag ${scoreClass(a.score)}` }, a.score >= 80 ? 'GOOD' : a.score >= 50 ? 'FAIR' : 'AT RISK')),
        h('div', { class: 'mono muted small hero-sub' }, h('span', null, `${a.total} passwords`), h('span', null, `${a.healthy} healthy`), h('span', null, `${a.total - a.healthy} to fix`)),
        (() => {
          // each password counted once, by its worst problem
          const leakedSet = new Set(a.compromised), weakSet = new Set(a.weak);
          const nLeaked = leakedSet.size;
          const nWeak = a.weak.filter((e) => !leakedSet.has(e)).length;
          const nReused = a.reused.filter((e) => !leakedSet.has(e) && !weakSet.has(e)).length;
          return [h('div', { class: 'stack-bar', role: 'img', 'aria-label': `${a.healthy} healthy, ${nLeaked} leaked, ${nWeak} weak, ${nReused} reused` },
            seg(a.healthy, 'ok'), seg(nLeaked, 'bad'), seg(nWeak, 'bad'), seg(nReused, 'warn')),
          h('div', { class: 'legend mono faint small' }, h('span', null, h('i', { class: 'ok' }), `healthy ${a.healthy}`),
            nLeaked ? h('span', null, h('i', { class: 'bad' }), `leaked ${nLeaked}`) : null,
            h('span', null, h('i', { class: 'bad' }), `weak ${nWeak}`), h('span', null, h('i', { class: 'warn' }), `reused ${nReused}`))];
        })()),
      h('div', { class: 'card breach' },
        h('div', { class: 'lb' }, 'Breach check'),
        h('div', { class: 'breach-row' },
          h('span', { class: `ring ${leakedN == null ? '' : leakedN ? 'bad' : 'ok'}` }, h('span', { class: 'mono' }, leakedN == null ? '–' : leakedN)),
          h('span', null, h('b', null, leakedN == null ? 'Not checked yet' : leakedN ? `${leakedN} leaked password${leakedN > 1 ? 's' : ''}` : 'No leaked passwords'),
            h('span', { class: 'muted small' }, S.hibp ? `${S.hibp.size} checked against Have I Been Pwned.` : 'Compare your passwords with known data breaches.'))),
        h('button', { type: 'button', class: 'btn primary', disabled: S.hibpBusy, onClick: checkBreaches }, S.hibpBusy ? 'Checking…' : S.hibp ? 'Check again' : 'Run breach check'),
        h('p', { class: 'faint small' }, 'Only the first 5 characters of a SHA-1 hash of each password leave this computer. Your passwords never do.'))),
    h('div', { class: 'strip' },
      kpi('Leaked', leakedN ?? '–', S.hibp ? 'breach check' : 'not checked', 'bad'),
      kpi('Weak', a.weak.length, 'easy to crack', 'bad'),
      kpi('Reused', a.reused.length, `${a.groups.length} shared password${a.groups.length === 1 ? '' : 's'}`, 'bad'),
      kpi('Weak answers', a.answers.length, 'real-looking Q&A', 'warn'),
      kpi('Unsecured', a.insecure.length, 'http:// sites', 'warn'),
      kpi('Old', a.old.length, 'over a year', 'warn')),
    h('div', { class: 'pair' },
      h('div', { class: 'card' },
        h('div', { class: 'card-h' }, h('h3', null, 'Fix first'), h('span', { class: 'muted small' }, 'ranked by risk')),
        ranked.length ? ranked.map((x, i) => h('div', { class: 'fix' },
          h('span', { class: 'rank mono' }, i + 1), avatar(x.e, 32),
          h('button', { type: 'button', class: 'fix-main', onClick: () => select(x.e.uuid.id) }, h('b', null, V.get(x.e, 'Title') || 'Untitled'), h('span', { class: 'muted small' }, why(x.e, x.iss[0]))),
          x.iss[0] === 'http' ? null : h('button', { type: 'button', class: 'btn sm', onClick: () => { S.sel = x.e.uuid.id; startEdit(x.e, { fix: x.iss[0] }); } }, x.iss[0] === 'answers' ? 'Fix' : 'Change')))
          : h('p', { class: 'muted' }, 'Nothing to fix right now.')),
      h('div', { class: 'card' },
        h('div', { class: 'card-h' }, h('h3', null, 'Reused passwords'), h('span', { class: 'muted small' }, a.groups.length ? `${a.reused.length} items share ${a.groups.length}` : 'none')),
        a.groups.length ? a.groups.slice(0, 5).map((g) => h('div', { class: 'group' },
          h('div', { class: 'group-top' }, h('span', { class: 'mono muted' }, maskPw(g.pw)), h('span', { class: 'mono bad-t small' }, `${g.list.length} ITEMS`)),
          h('div', { class: 'small' }, g.list.map((e, i) => [i ? ' · ' : '', h('button', { type: 'button', class: 'inline-link', onClick: () => select(e.uuid.id) }, V.get(e, 'Title') || 'Untitled')]))))
          : h('p', { class: 'muted' }, 'Every password is unique.'))));
}

async function sha1Hex(s) {
  const d = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
}
async function checkBreaches() {
  S.hibpBusy = true;
  renderDetail();
  try {
    const pws = [...new Set(V.liveEntries(S.db).map((e) => V.get(e, 'Password')).filter(Boolean))];
    const result = new Map();
    const ranges = new Map();
    for (const pw of pws) {
      const hash = await sha1Hex(pw);
      const prefix = hash.slice(0, 5);
      if (!ranges.has(prefix)) {
        const r = await fetch(`https://api.pwnedpasswords.com/range/${prefix}`, { headers: { 'Add-Padding': 'true' }, referrerPolicy: 'no-referrer', credentials: 'omit' });
        if (!r.ok) throw new Error(`Breach service error (${r.status})`);
        const map = new Map();
        for (const line of (await r.text()).split('\n')) { const [suf, n] = line.trim().split(':'); if (+n > 0) map.set(suf, +n); }
        ranges.set(prefix, map);
      }
      result.set(pw, ranges.get(prefix).get(hash.slice(5)) || 0);
    }
    S.hibp = result;
    const n = [...result.values()].filter((v) => v > 0).length;
    toast(n ? `${n} password${n > 1 ? 's' : ''} found in breaches` : 'No breached passwords found', n ? 'bad' : '');
  } catch (err) {
    toast(`Couldn’t check breaches: ${err.message}`, 'bad');
  } finally {
    S.hibpBusy = false;
    invalidate();
    renderAll();
  }
}

// ============================================================ folders, trash, settings
async function newFolder() {
  let nameEl;
  const name = await modal('New folder', h('label', { class: 'fl' }, 'Folder name', h('input', { type: 'text', ref: (el) => (nameEl = el), onKeydown: (ev) => { if (ev.key === 'Enter') ev.target.closest('.modal').querySelector('.primary').click(); } })), [
    { label: 'Cancel', value: null },
    { label: 'Create', cls: 'primary', onClick: () => nameEl.value.trim() || false },
  ]);
  if (!name) return;
  const g = V.createFolder(S.db, name);
  markDirty();
  setView({ kind: 'folder', id: g.uuid.id });
}

async function renameFolder(id) {
  const f = V.folders(S.db).find((x) => x.id === id);
  let el;
  const name = await modal('Rename folder', h('label', { class: 'fl' }, 'Folder name', h('input', { type: 'text', value: f?.group.name || '', ref: (x) => (el = x), onKeydown: (ev) => { if (ev.key === 'Enter') ev.target.closest('.modal').querySelector('.primary').click(); } })), [
    { label: 'Cancel', value: null },
    { label: 'Rename', cls: 'primary', onClick: () => el.value.trim() || false },
  ]);
  if (!name) return;
  V.renameFolder(S.db, id, name);
  markDirty();
  renderAll();
}

async function trashFolder(id) {
  const f = V.folders(S.db).find((x) => x.id === id);
  if (!f) return;
  const n = V.liveEntries(S.db).filter((e) => inFolder(e, f.group)).length;
  if (!(await confirmBox('Move folder to Trash?', n ? `“${f.group.name}” and its ${n} item${n > 1 ? 's' : ''} will move to Trash. You can restore items from there.` : `“${f.group.name}” is empty and will be removed.`, 'Move to Trash', true))) return;
  V.trashFolder(S.db, id);
  markDirty();
  setView({ kind: 'all' });
}

async function emptyTrash() {
  const items = V.trashEntries(S.db);
  if (!(await confirmBox('Empty Trash?', `${items.length} item(s) will be deleted for good. This can’t be undone.`, 'Empty Trash', true))) return;
  for (const e of items) V.deleteForever(S.db, e);
  S.sel = null;
  markDirty();
  renderAll();
}

function kpxcSettings() {
  const sel = (label, key, options) => h('label', { class: 'set-row' }, h('span', null, label),
    h('select', { onChange: (ev) => { settings[key] = ev.target.value; saveSettings(); } },
      options.map(([v, l]) => h('option', { value: v, selected: settings[key] === v }, l))));
  const status = h('div', { class: 'kx-status small' }, 'Looking for KeePassXC…');
  const show = (info) => status.replaceChildren(info
    ? h('span', null, h('i', { class: 'dot ok' }), ` KeePassXC ${info.version || ''} found`, h('span', { class: 'faint mono' }, ` · ${info.path}`))
    : h('span', null, h('i', { class: 'dot pend' }), ' KeePassXC isn’t installed where Lockbox looks. ',
      h('button', { type: 'button', class: 'link', onClick: async () => {
        const path = await window.__TAURI__.dialog.open({ multiple: false, directory: false });
        if (!path) return;
        settings.kpxcPath = typeof path === 'string' ? path : path.path;
        saveSettings();
        show(await kpxcFind(true));
      } }, 'Choose KeePassXC…')));
  kpxcFind(true).then(show);
  return [
    h('div', { class: 'section-title' }, 'KeePassXC'),
    status,
    sel('When Lockbox unlocks', 'kpxcUnlock', [['on', 'Open KeePassXC unlocked'], ['off', 'Leave KeePassXC alone']]),
    sel('When Lockbox locks or quits', 'kpxcOnLock', [['close', 'Close KeePassXC too'], ['lock', 'Lock KeePassXC'], ['none', 'Leave KeePassXC alone']]),
    h('details', { class: 'kx-tips' }, h('summary', null, 'Recommended KeePassXC settings'),
      h('ol', null,
        h('li', null, h('b', null, 'General → File Management:'), ' turn on “Automatically save after every change” and “Automatically reload the database when modified externally”.'),
        h('li', null, h('b', null, 'General → Startup:'), ' turn on “Minimize window at application startup” so it opens quietly in the tray.'),
        h('li', null, h('b', null, 'Browser Integration:'), ' turn it on for your browser and install the KeePassXC-Browser extension. That is what fills passwords on websites.'),
        h('li', null, 'Edits from either app show up in the other: KeePassXC reloads the file, and Lockbox merges changes when you switch back to it.'))),
  ];
}

function openSettings() {
  const sel = (label, key, options, after) => h('label', { class: 'set-row' }, h('span', null, label),
    h('select', { onChange: (ev) => { settings[key] = isNaN(+ev.target.value) ? ev.target.value : +ev.target.value; saveSettings(); after?.(); } },
      options.map(([v, l]) => h('option', { value: v, selected: settings[key] === v }, l))));
  let p0, p1, p2, msg, iconMsg;
  const weakKdf = !/Argon2id, (6[4-9]|[7-9]\d|\d{3,}) MiB/.test(V.kdfInfo(S.db));
  modal('Settings', h('div', { class: 'settings' },
    h('div', { class: 'section-title' }, 'Security'),
    sel('Lock automatically after', 'autoLockMin', [[1, '1 minute'], [5, '5 minutes'], [10, '10 minutes'], [15, '15 minutes'], [30, '30 minutes'], [60, '1 hour'], [0, 'Never']]),
    sel('Clear copied passwords after', 'clipSec', [[15, '15 seconds'], [30, '30 seconds'], [60, '1 minute'], [90, '90 seconds'], [0, 'Never']]),
    sel('Generated security answers', 'answerStyle', [['words', 'Words (velvet harbor cactus)'], ['chars', 'Random characters']]),
    h('div', { class: 'section-title' }, 'Website icons'),
    sel('Show logos', 'iconSource', [['server', 'Save in vault (icon server)'], ['ddg', 'DuckDuckGo, not saved'], ['off', 'Off, letters only']], () => renderAll()),
    h('label', { class: 'set-row' }, h('span', null, 'Your icon server'),
      h('input', { type: 'url', class: 'set-input', placeholder: 'https://icons.j0se.win', value: settings.iconServer, spellcheck: 'false', 'aria-label': 'Icon server URL',
        onChange: (ev) => { settings.iconServer = ev.target.value.trim(); saveSettings(); } })),
    h('div', { class: 'set-row' },
      h('span', { class: 'small muted', ref: (el) => (iconMsg = el) }, 'Downloads each site’s logo once and stores it in your .kdbx, so it works offline and shows in KeePassXC and KeePassium too.'),
      h('div', { class: 'row-btns' },
        h('button', { type: 'button', class: 'btn small', onClick: async () => {
          iconMsg.textContent = 'Testing…';
          try { iconMsg.textContent = (await fetchSiteIcon('github.com')) ? 'Icon server works.' : 'The server answered but returned no icon.'; }
          catch (err) { iconMsg.textContent = `Couldn’t reach the icon server: ${err.message}`; }
        } }, 'Test'),
        h('button', { type: 'button', class: 'btn small primary', onClick: async (ev) => {
          const btn = ev.currentTarget;
          btn.disabled = true;
          try {
            const { found, total } = await getIcons(V.liveEntries(S.db), (n, t) => (iconMsg.textContent = `Getting icons… ${n} of ${t} sites`));
            iconMsg.textContent = total ? `Added icons for ${found} of ${total} sites.` : 'Every login with a website already has an icon.';
            if (found) { settings.iconSource = 'server'; saveSettings(); markDirty(); renderAll(); }
          } catch (err) { iconMsg.textContent = err.message; }
          btn.disabled = false;
        } }, 'Get all icons'))),
    DESKTOP ? kpxcSettings() : null,
    h('div', { class: 'section-title' }, 'Appearance'),
    sel('Theme', 'theme', [['system', 'Match system'], ['light', 'Light'], ['dark', 'Dark']], applyTheme),
    sel('Accent color', 'accent', Object.entries(ACCENTS).map(([k, v]) => [k, v[0]]), applyTheme),
    sel('Dark background', 'bg', [['warm', 'Warm (Bankroll)'], ['graphite', 'Graphite'], ['black', 'Black']], applyTheme),
    h('div', { class: 'section-title' }, 'This vault'),
    h('div', { class: 'set-info' },
      h('div', null, h('span', { class: 'muted' }, 'File '), S.fileName, S.handle ? '' : ' (downloads on save)'),
      h('div', null, h('span', { class: 'muted' }, 'Encryption '), `KDBX ${S.db.header.versionMajor}.${S.db.header.versionMinor} · ${V.kdfInfo(S.db)}`)),
    weakKdf ? h('div', { class: 'set-row' }, h('span', { class: 'small' }, 'Your vault’s key derivation is weaker than Lockbox’s default. Upgrading makes the master password much harder to brute-force. It still works in KeePassXC and KeePassium.'),
      h('button', { type: 'button', class: 'btn small primary', onClick: async (ev) => { V.setStrongKdf(S.db); markDirty(); ev.target.textContent = 'Upgraded'; ev.target.disabled = true; } }, 'Upgrade to Argon2id')) : null,
    h('div', { class: 'pw-change' },
      h('div', { class: 'f-label' }, 'Change master password'),
      h('input', { type: 'password', placeholder: 'Current master password', ref: (el) => (p0 = el), autocomplete: 'current-password', 'aria-label': 'Current master password' }),
      h('input', { type: 'password', placeholder: 'New master password', ref: (el) => (p1 = el), autocomplete: 'new-password', 'aria-label': 'New master password' }),
      h('input', { type: 'password', placeholder: 'Confirm new master password', ref: (el) => (p2 = el), autocomplete: 'new-password', 'aria-label': 'Confirm new master password' }),
      h('div', { class: 'row-btns' },
        h('button', { type: 'button', class: 'btn small', onClick: async () => {
          if (!(await V.checkMasterPassword(S.db, p0.value))) return (msg.textContent = 'Your current master password is wrong.');
          if (p1.value.length < 8) return (msg.textContent = 'Use at least 8 characters.');
          if (p1.value !== p2.value) return (msg.textContent = 'Passwords don’t match.');
          await V.changeMasterPassword(S.db, p1.value);
          p0.value = p1.value = p2.value = '';
          msg.textContent = 'Master password changed. Use the new one everywhere you open this vault.';
          markDirty();
        } }, 'Change password'),
        h('span', { class: 'small muted', ref: (el) => (msg = el) }))),
    S.handle ? h('button', { type: 'button', class: 'link danger', onClick: async () => { await idb.del('vault'); await idb.del('keyfile'); toast('Lockbox will no longer remember this vault on this computer'); } }, 'Forget this vault on this computer') : null,
    h('p', { class: 'small muted about' }, 'Lockbox works on standard KeePass files. Every change is saved straight to your .kdbx file, and edits made on another device get merged in when you come back to this window.'),
  ), [{ label: 'Done', cls: 'primary', value: true }]);
}

// ============================================================ global events
let lastActive = Date.now();
['mousemove', 'keydown', 'mousedown', 'touchstart', 'wheel'].forEach((t) => addEventListener(t, () => (lastActive = Date.now()), { passive: true }));
setInterval(() => {
  if (S.db && settings.autoLockMin > 0 && Date.now() - lastActive > settings.autoLockMin * 60000) lock(S.edit && V.draftChanged(S.edit.draft, S.edit.orig) ? 'Locked after inactivity. Unsaved edits were discarded.' : 'Locked after inactivity');
}, 10000);

setInterval(() => {
  const al = $('#autolock');
  if (al) al.textContent = autoLockText();
}, 1000);
setInterval(() => { if (S.db && S.status === 'saved') setStatus('saved'); }, 30000);

addEventListener('focus', checkExternalOnFocus);
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkExternalOnFocus(); });
addEventListener('beforeunload', (ev) => { if (S.dirty) { ev.preventDefault(); ev.returnValue = ''; } });
document.addEventListener('click', (ev) => { if (!ev.target.closest('.menu-wrap')) document.querySelectorAll('.menu.open').forEach((m) => m.classList.remove('open')); });

function moveSel(dir) {
  const rows = [...document.querySelectorAll('#list .row')];
  if (!rows.length) return;
  let i = rows.findIndex((r) => r.dataset.id === S.sel);
  i = i < 0 ? (dir > 0 ? 0 : rows.length - 1) : Math.max(0, Math.min(rows.length - 1, i + dir));
  select(rows[i].dataset.id);
  rows[i].scrollIntoView({ block: 'nearest' });
}

/** Quick copy from the selected item without opening anything. */
function quickCopy(what) {
  const e = S.sel && V.findEntry(S.db, S.sel);
  if (!e) return false;
  const type = V.typeOf(e);
  if (what === 'secret') {
    const key = type === 'card' ? 'Card Number' : 'Password';
    const v = V.get(e, key);
    if (!v) { toast(type === 'card' ? 'No card number on this item' : 'No password on this item'); return true; }
    copy(type === 'card' ? v.replace(/\s/g, '') : v, type === 'card' ? 'Card number copied' : 'Password copied');
  } else if (what === 'user') {
    const v = V.get(e, type === 'identity' ? 'Email' : type === 'card' ? 'Cardholder Name' : 'UserName');
    if (!v) { toast('Nothing to copy'); return true; }
    copy(v, `${type === 'identity' ? 'Email' : type === 'card' ? 'Name' : 'Username'} copied`);
  } else if (what === 'otp') {
    const p = parseOtp(V.otpOf(e));
    if (!p) { toast('No one-time code on this item'); return true; }
    totp(p).then(({ code }) => copy(code, 'Code copied'));
  }
  return true;
}

const SHORTCUTS = [
  [`${MOD}K`, 'Search'],
  ['↑ ↓', 'Move through the list (also while searching)'],
  ['Enter', 'Edit the selected item'],
  [`${MOD}C`, 'Copy password (card number for cards)'],
  [`${MOD}⇧C`, 'Copy username (or email / cardholder)'],
  [`${MOD}⌥C`, 'Copy one-time code'],
  [`${MOD}S`, 'Save while editing'],
  ['Esc', 'Cancel editing / close'],
  ['Delete', 'Move the selected item to Trash'],
  [`${MOD}⇧L`, 'Lock'],
  ['?', 'Show these shortcuts'],
];
function openShortcuts() {
  modal('Keyboard shortcuts', h('div', { class: 'shortcuts' }, SHORTCUTS.map(([k, d]) => h('div', { class: 'sc-row' }, h('span', null, d), h('kbd', null, keys(k))))), [{ label: 'Done', cls: 'primary', value: true }]);
}

document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape' && document.querySelector('.menu.open')) {
    document.querySelectorAll('.menu.open').forEach((m) => m.classList.remove('open'));
    ev.preventDefault();
    return;
  }
  if (!S.db) return;
  const mod = ev.metaKey || ev.ctrlKey;
  const key = ev.key.toLowerCase();
  const typing = ev.target.closest('input,textarea,select,[contenteditable]');
  const modalOpen = !!document.querySelector('.modal-wrap');
  if (mod && key === 'k') { ev.preventDefault(); $('#search')?.focus(); $('#search')?.select(); }
  else if (mod && key === 's') { ev.preventDefault(); if (S.edit) commitEdit(); else { S.dirty = S.dirty || !S.handle; saveNow(); } }
  else if (mod && ev.shiftKey && key === 'l') { ev.preventDefault(); lock(); }
  else if (modalOpen || S.edit) return;
  else if (mod && key === 'c' && (!typing || ev.target.id === 'search') && !getSelection().toString()) {
    if (quickCopy(ev.altKey ? 'otp' : ev.shiftKey ? 'user' : 'secret')) ev.preventDefault();
  }
  else if (typing) return;
  else if (ev.key === '/') { ev.preventDefault(); $('#search')?.focus(); }
  else if (ev.key === '?') { ev.preventDefault(); openShortcuts(); }
  else if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); moveSel(ev.key === 'ArrowDown' ? 1 : -1); }
  else if ((ev.key === 'Delete' || (ev.key === 'Backspace' && mod)) && S.sel) {
    const e = V.findEntry(S.db, S.sel);
    if (e && !V.inTrash(S.db, e)) { ev.preventDefault(); trashItem(e); }
  } else if (ev.key === 'Enter' && S.sel && (ev.target === document.body || ev.target.closest('.row'))) {
    const e = V.findEntry(S.db, S.sel);
    if (e && !V.inTrash(S.db, e)) { ev.preventDefault(); startEdit(e); }
  }
});

// ============================================================ boot
(async function boot() {
  applyTheme();
  const handle = FS ? restore(await idb.get('vault')) : null;
  if (handle) S.pending = { handle, name: handle.name };
  const kh = FS ? restore(await idb.get('keyfile')) : null;
  if (kh) S.keyPending = { handle: kh, name: kh.name };
  if (DESKTOP) {
    // started by double-clicking a .kdbx
    const lp = await window.__TAURI__.core.invoke('launch_path').catch(() => null);
    if (lp) S.pending = { handle: tauriHandle(lp), name: tauriHandle(lp).name };
    desktopEvents();
  }
  renderLock();
})();

function desktopEvents() {
  const ev = window.__TAURI__.event;
  ev.listen('lock', () => { if (S.db) lock(); });
  ev.listen('quit-requested', async () => {
    if (S.db) await lock();
    else await kpxcAfterLock();
    window.__TAURI__.core.invoke('quit_app');
  });
  ev.listen('quick-search', () => {
    if (S.db) { $('#search')?.focus(); $('#search')?.select(); } else $('.lock input[type=password]')?.focus();
  });
  ev.listen('open-file', async ({ payload }) => {
    if (S.db && S.handle?.__path === payload) return;
    if (S.db) await lock();
    const hd = tauriHandle(payload);
    S.pending = { handle: hd, name: hd.name };
    S.lockMode = 'unlock';
    renderLock();
  });
}

if (globalThis.__LOCKBOX_TEST__) window.__lockbox = { S, V };
