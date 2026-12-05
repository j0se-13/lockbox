import os from 'os';
import * as V from '../src/vault.js'; import { parseOtp, totp } from '../src/totp.js'; import fs from 'fs';
const db = await V.create('OTP', 'pw123456', null);
const mk = async (title, otp, opts) => { const e = V.createEntry(db); const d = V.blankDraft('login'); d.title = title; d.fields.otp = otp; d.otpOpts = opts; V.applyDraft(db, e, d, { isNew: true }); return e; };
const steam = await mk('Steam', 'AbCdEfGhIjKlMnOpQrStUvWxYz0=', { kind: 'steam', digits: 5, period: 30, algorithm: 'SHA1' });
const adv = await mk('Advanced', 'JBSWY3DPEHPK3PXP', { kind: 'standard', digits: 8, period: 60, algorithm: 'SHA256' });
const std = await mk('Standard', 'jbsw y3dp ehpk 3pxp', { kind: 'standard', digits: 6, period: 30, algorithm: 'SHA1' });
const pasted = await mk('Pasted', 'otpauth://totp/X?secret=JBSWY3DPEHPK3PXP&digits=7&period=30', V.otpOptions('otpauth://totp/X?secret=JBSWY3DPEHPK3PXP&digits=7&period=30'));
fs.writeFileSync(os.tmpdir() + '/otp.kdbx', Buffer.from(await V.save(db)));
const out = {};
for (const e of [steam, adv, std, pasted]) { out[V.get(e,'Title')] = { uri: V.get(e,'otp'), code: (await totp(parseOtp(V.get(e,'otp')))).code, opts: V.otpOptions(V.get(e,'otp')) }; }
console.log(JSON.stringify(out, null, 1));
// legacy KeePassXC steam settings
const L = V.createEntry(db); L.fields.set('TOTP Seed','JBSWY3DPEHPK3PXP'); L.fields.set('TOTP Settings','30;S'); console.log('legacy steam:', V.otpOf(L), (await totp(parseOtp(V.otpOf(L)))).code);
