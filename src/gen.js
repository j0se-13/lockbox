// Generators (passwords, passphrases, PINs, security answers) and strength checks.
import WORDS from '../vendor/words.json';
import zxcvbn from 'zxcvbn';

export function randInt(n) {
  // uniform integer in [0, n) using rejection sampling
  const max = Math.floor(0x100000000 / n) * n;
  const buf = new Uint32Array(1);
  for (;;) {
    crypto.getRandomValues(buf);
    if (buf[0] < max) return buf[0] % n;
  }
}
const pick = (s) => s[randInt(s.length)];
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = randInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

const LOWER = 'abcdefghijklmnopqrstuvwxyz';
const UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const DIGITS = '0123456789';
const SYMBOLS = '!@#$%^&*-_=+?.:;~';
const AMBIGUOUS = /[Il1O0o]/g;

export function randomPassword({ length = 20, digits = true, symbols = true, avoidAmbiguous = false } = {}) {
  const strip = (s) => (avoidAmbiguous ? s.replace(AMBIGUOUS, '') : s);
  const sets = [strip(LOWER), strip(UPPER)];
  if (digits) sets.push(strip(DIGITS));
  if (symbols) sets.push(SYMBOLS);
  const all = sets.join('');
  for (;;) {
    const out = [];
    for (const s of sets) out.push(pick(s)); // at least one of each kind
    while (out.length < length) out.push(pick(all));
    const pw = shuffle(out).slice(0, length).join('');
    if (sets.every((s) => [...pw].some((c) => s.includes(c))) || length < sets.length) return pw;
  }
}

export function memorablePassword({ words = 4, separator = '-', capitalize = true, number = true } = {}) {
  const w = Array.from({ length: words }, () => pick(WORDS));
  if (capitalize) { const i = randInt(w.length); w[i] = w[i][0].toUpperCase() + w[i].slice(1); }
  if (number) { const i = randInt(w.length); w[i] = w[i] + randInt(10); }
  return w.join(separator);
}

export function pin({ length = 6 } = {}) {
  return Array.from({ length }, () => randInt(10)).join('');
}

export function generate(opts) {
  if (opts.mode === 'memorable') return memorablePassword(opts);
  if (opts.mode === 'pin') return pin(opts);
  return randomPassword(opts);
}

/** Security-question answer: readable words you can say over the phone, or random characters. */
export function answer({ style = 'words', words = 3 } = {}) {
  if (style === 'chars') return randomPassword({ length: 16, digits: true, symbols: false, avoidAmbiguous: true });
  return Array.from({ length: words }, () => pick(WORDS)).join(' ');
}

export const COMMON_QUESTIONS = [
  "What is your mother's maiden name?",
  'What was the name of your first pet?',
  'What city were you born in?',
  'What was the name of your elementary school?',
  'What was the make of your first car?',
  'What is the name of the street you grew up on?',
  "What is your father's middle name?",
  'What was your childhood nickname?',
  'Who was your favorite teacher?',
  'What was the name of your best friend growing up?',
  'In what city did your parents meet?',
  'What is your favorite movie?',
];

// ---------- strength ----------
const LABELS = ['Very weak', 'Weak', 'Fair', 'Good', 'Strong'];
export function strength(pw, userInputs = []) {
  if (!pw) return null;
  const r = zxcvbn(pw.slice(0, 100), userInputs.filter(Boolean));
  return { score: r.score, label: LABELS[r.score], crack: r.crack_times_display.offline_slow_hashing_1e4_per_second };
}

/** Rough entropy (bits) of what a generator setting produces, shown under the generator. */
export function generatorBits(o) {
  if (o.mode === 'memorable') return Math.round(o.words * Math.log2(WORDS.length) + (o.number ? Math.log2(10 * o.words) : 0) + (o.capitalize ? Math.log2(o.words) : 0));
  if (o.mode === 'pin') return Math.round(o.length * Math.log2(10));
  let pool = 52 - (o.avoidAmbiguous ? 4 : 0);
  if (o.digits) pool += o.avoidAmbiguous ? 8 : 10;
  if (o.symbols) pool += SYMBOLS.length;
  return Math.round(o.length * Math.log2(pool));
}

export const WORD_COUNT = WORDS.length;
