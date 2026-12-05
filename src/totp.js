// TOTP (RFC 6238) from an otpauth:// URI, using WebCrypto.
function base32(s) {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  s = s.replace(/[\s=-]/g, '').toUpperCase();
  let bits = 0, val = 0;
  const out = [];
  for (const c of s) {
    const i = A.indexOf(c);
    if (i < 0) throw new Error('bad base32');
    val = (val << 5) | i; bits += 5;
    if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; }
  }
  return new Uint8Array(out);
}

export function parseOtp(uri) {
  if (!uri) return null;
  try {
    let secret, period = 30, digits = 6, algorithm = 'SHA-1', steam = false;
    if (/^otpauth:\/\//i.test(uri)) {
      const u = new URL(uri);
      if (u.host.toLowerCase() !== 'totp') return null;
      secret = u.searchParams.get('secret');
      period = +u.searchParams.get('period') || 30;
      digits = +u.searchParams.get('digits') || 6;
      const a = (u.searchParams.get('algorithm') || 'SHA1').toUpperCase();
      algorithm = a.includes('512') ? 'SHA-512' : a.includes('256') ? 'SHA-256' : 'SHA-1';
      steam = (u.searchParams.get('encoder') || '').toLowerCase() === 'steam';
      if (steam) { digits = 5; period = 30; algorithm = 'SHA-1'; }
    } else {
      secret = uri;
    }
    const key = base32(secret || '');
    if (!key.length) return null;
    return { key, period, digits, algorithm, steam };
  } catch {
    return null;
  }
}

export async function totp(p, now = Date.now()) {
  const counter = Math.floor(now / 1000 / p.period);
  const msg = new ArrayBuffer(8);
  const view = new DataView(msg);
  view.setUint32(0, Math.floor(counter / 0x100000000));
  view.setUint32(4, counter >>> 0);
  const k = await crypto.subtle.importKey('raw', p.key, { name: 'HMAC', hash: p.algorithm }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', k, msg));
  const off = mac[mac.length - 1] & 15;
  const bin = ((mac[off] & 127) << 24) | (mac[off + 1] << 16) | (mac[off + 2] << 8) | mac[off + 3];
  let code;
  if (p.steam) {
    // Steam Guard: 5 characters from Steam's own alphabet instead of digits
    const A = '23456789BCDFGHJKMNPQRTVWXY';
    let n = bin;
    code = '';
    for (let i = 0; i < 5; i++) { code += A[n % A.length]; n = Math.floor(n / A.length); }
  } else code = String(bin % 10 ** p.digits).padStart(p.digits, '0');
  const remaining = p.period - (Math.floor(now / 1000) % p.period);
  return { code, remaining };
}
