// Lockbox icon server — a Cloudflare Worker.
// GET https://icons.your-domain/?domain=chase.com  ->  the site's logo (PNG/ICO), with CORS headers
// so Lockbox can save it inside your vault. It only ever returns images, and caches each one for a week.

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, OPTIONS' };
const IMAGE_TYPES = /^image\/(png|x-icon|vnd\.microsoft\.icon|ico|jpeg|jpg|webp|gif)/i;
const MAX_BYTES = 600 * 1024;

export default {
  async fetch(request, env, ctx) {
    if (request.method === 'OPTIONS') return new Response(null, { headers: CORS });
    if (request.method !== 'GET') return new Response('Method not allowed', { status: 405, headers: CORS });

    const domain = (new URL(request.url).searchParams.get('domain') || '').trim().toLowerCase();
    if (!/^(?=.{3,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain)) {
      return new Response('Bad domain', { status: 400, headers: CORS });
    }

    const cache = caches.default;
    const cacheKey = new Request(`https://lockbox-icon-cache.invalid/v1/${domain}`);
    const hit = await cache.match(cacheKey);
    if (hit) return hit;

    for (const url of await candidates(domain)) {
      const img = await tryImage(url);
      if (!img) continue;
      const res = new Response(img.body, {
        headers: { ...CORS, 'Content-Type': img.type, 'Cache-Control': 'public, max-age=604800', 'X-Icon-Source': url },
      });
      ctx.waitUntil(cache.put(cacheKey, res.clone()));
      return res;
    }
    return new Response('No icon found', { status: 404, headers: { ...CORS, 'Cache-Control': 'public, max-age=86400' } });
  },
};

/** Best-first list of places the logo might be. */
async function candidates(domain) {
  const out = [];
  try {
    const r = await fetch(`https://${domain}/`, { headers: { 'User-Agent': UA, Accept: 'text/html' }, redirect: 'follow', cf: { cacheTtl: 86400 } });
    if (r.ok && /html/i.test(r.headers.get('content-type') || '')) {
      const html = (await r.text()).slice(0, 400_000);
      out.push(...iconLinks(html, r.url || `https://${domain}/`));
    }
  } catch {}
  out.push(
    `https://${domain}/apple-touch-icon.png`,
    `https://www.google.com/s2/favicons?domain=${domain}&sz=128`,
    `https://icons.duckduckgo.com/ip3/${domain}.ico`,
    `https://${domain}/favicon.ico`,
  );
  return [...new Set(out)];
}

/** Pull <link rel="icon" | "apple-touch-icon"> from the page, biggest first. SVGs are skipped. */
export function iconLinks(html, pageUrl) {
  const found = [];
  for (const tag of html.match(/<link\b[^>]*>/gi) || []) {
    const attr = (name) => (tag.match(new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i')) || []).slice(1).find((v) => v != null);
    const rel = (attr('rel') || '').toLowerCase();
    if (!/(^|\s)(icon|apple-touch-icon|apple-touch-icon-precomposed)(\s|$)/.test(rel)) continue;
    const href = attr('href');
    if (!href || /\.svg(\?|$)/i.test(href) || /svg/i.test(attr('type') || '')) continue;
    let size = 0;
    const sizes = attr('sizes');
    if (sizes) size = Math.max(...sizes.split(/\s+/).map((s) => parseInt(s, 10) || 0));
    if (!size) size = rel.includes('apple-touch-icon') ? 180 : 32;
    try {
      found.push({ url: new URL(href.replace(/&amp;/g, '&'), pageUrl).href, size: size > 256 ? 256 - size / 1000 : size });
    } catch {}
  }
  return found.sort((a, b) => b.size - a.size).map((f) => f.url).filter((u) => /^https?:/i.test(u));
}

async function tryImage(url) {
  try {
    const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'image/*' }, redirect: 'follow', cf: { cacheTtl: 86400 } });
    if (!r.ok) return null;
    let type = (r.headers.get('content-type') || '').split(';')[0].trim();
    if (!IMAGE_TYPES.test(type)) {
      if (/\.ico(\?|$)/i.test(url) && /octet-stream|^$/.test(type)) type = 'image/x-icon';
      else return null;
    }
    const body = await r.arrayBuffer();
    if (body.byteLength < 100 || body.byteLength > MAX_BYTES) return null;
    return { body, type };
  } catch {
    return null;
  }
}
