import * as esbuild from 'esbuild';
import fs from 'fs';
const test = process.argv.includes('--test');
const desktop = process.argv.includes('--desktop');
const r = await esbuild.build({
  entryPoints: ['src/app.js'], bundle: true, format: 'iife', platform: 'browser', target: ['chrome110', 'safari16', 'firefox115'],
  minify: true, write: false, legalComments: 'none',
  alias: { crypto: './stubs/empty.js', '@xmldom/xmldom': './stubs/empty.js' },
  define: { global: 'globalThis' },
  loader: { '.json': 'json' },
});
let js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
const font = (file, family, range, weight = '100 900') => `@font-face{font-family:'${family}';font-style:normal;font-weight:${weight};font-display:block;src:url(data:font/woff2;base64,${fs.readFileSync(file).toString('base64')}) format('woff2');unicode-range:${range}}`;
const LATIN = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD';
const LATIN_EXT = 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF';
const fonts = [
  font('node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2', 'Inter', LATIN),
  font('node_modules/@fontsource-variable/inter/files/inter-latin-ext-wght-normal.woff2', 'Inter', LATIN_EXT),
  font('node_modules/@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2', 'JetBrains Mono', LATIN),
  ...['600', '700', '800'].map((w) => font(`node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-${w}-normal.woff2`, 'Barlow Condensed', LATIN, w)),
].join('');
const css = fonts + (await esbuild.transform(fs.readFileSync('src/style.css', 'utf8'), { loader: 'css', minify: true })).code;
let html = fs.readFileSync('src/index.html', 'utf8');
if (test) html = html.replace('<script>/*JS*/', '<script>globalThis.__LOCKBOX_TEST__=1</script><script>/*JS*/');
// the desktop app talks to its Rust side over Tauri's IPC channel
if (desktop) html = html.replace('connect-src ', 'connect-src ipc: http://ipc.localhost ');
html = html.replace('/*CSS*/', () => css).replace('/*JS*/', () => js);
fs.mkdirSync('dist', { recursive: true });
const out = test ? 'dist/Lockbox.test.html' : desktop ? 'dist-app/index.html' : 'dist/Lockbox.html';
fs.mkdirSync('dist-app', { recursive: true });
fs.writeFileSync(out, html);
console.log(out, (html.length / 1024).toFixed(0) + ' KB');
