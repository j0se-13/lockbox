// Desktop bridge (Tauri). In the installed app there is no browser file picker, so this gives
// Lockbox the same "file handle" shape it uses in Chrome/Edge, backed by native dialogs and
// small Rust commands that read and write the vault. In a browser, it does nothing.
const T = window.__TAURI__;
export const DESKTOP = !!T;

const b64ToBytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
function bytesToB64(u8) {
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(s);
}
const toBytes = async (d) => (d instanceof ArrayBuffer ? new Uint8Array(d)
  : ArrayBuffer.isView(d) ? new Uint8Array(d.buffer, d.byteOffset, d.byteLength)
    : new Uint8Array(await new Blob([d]).arrayBuffer()));

export function tauriHandle(path) {
  const name = path.split(/[\\/]/).pop();
  let backedUp = false;
  return {
    kind: 'file',
    name,
    __path: path,
    async getFile() {
      const r = await T.core.invoke('read_file', { path });
      return new File([b64ToBytes(r.data)], name, { lastModified: r.mtime });
    },
    async createWritable() {
      const chunks = [];
      return {
        async write(d) { chunks.push(await toBytes(d)); },
        async close() {
          const all = new Uint8Array(chunks.reduce((a, c) => a + c.length, 0));
          let o = 0;
          for (const c of chunks) { all.set(c, o); o += c.length; }
          // the first save of a session keeps "<vault>.kdbx.bak" with the version you opened
          await T.core.invoke('write_file', { path, data: bytesToB64(all), backup: !backedUp });
          backedUp = true;
        },
      };
    },
    async queryPermission() { return 'granted'; },
    async requestPermission() { return 'granted'; },
  };
}

export async function saveAs(buf, name) {
  const path = await T.dialog.save({ defaultPath: name });
  if (!path) return false;
  await T.core.invoke('write_file', { path, data: bytesToB64(await toBytes(buf)), backup: false });
  return true;
}

if (T) {
  const filters = (types) => (types?.length
    ? types.map((t) => ({ name: t.description || 'Files', extensions: Object.values(t.accept || {}).flat().map((e) => e.replace(/^\./, '')) }))
    : undefined);
  window.showOpenFilePicker = async (opts = {}) => {
    const path = await T.dialog.open({ multiple: false, directory: false, filters: filters(opts.types) });
    if (!path) throw new DOMException('Cancelled', 'AbortError');
    return [tauriHandle(typeof path === 'string' ? path : path.path)];
  };
  window.showSaveFilePicker = async (opts = {}) => {
    const path = await T.dialog.save({ defaultPath: opts.suggestedName, filters: filters(opts.types) });
    if (!path) throw new DOMException('Cancelled', 'AbortError');
    return tauriHandle(path);
  };
  // links open in your normal browser, not inside Lockbox
  document.addEventListener('click', (ev) => {
    const a = ev.target.closest?.('a[target="_blank"]');
    if (a && /^https?:/i.test(a.href)) { ev.preventDefault(); T.opener.openUrl(a.href); }
  }, true);
  document.documentElement.classList.add('desktop');
}
