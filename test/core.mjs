import os from 'os';
import * as V from '../src/vault.js';
import fs from 'fs';
const t0=Date.now();
const db = await V.create('Test Vault', 'correct horse battery', null);
const f = V.createFolder(db, 'Banking');
const e = V.createEntry(db);
const d = V.blankDraft('login', null);
d.title='Chase'; d.fields.UserName='jose@example.com'; d.fields.Password='hunter2!'; d.fields.URL='https://chase.com';
d.fields.otp='JBSWY3DPEHPK3PXP';
d.questions=[{q:"What was the name of your first pet?", a:'velvet harbor cactus'}];
d.custom=[{name:'Account #', value:'12345', secret:true}];
d.tags='bank, money'; d.favorite=true; d.notes='hello';
V.applyDraft(db, e, d, {isNew:true});
// edit password -> history
const d2 = V.draftFrom(e); d2.fields.Password='newPass#99'; d2.group=f.uuid.id;
V.applyDraft(db, e, d2, {isNew:false});
const c = V.createEntry(db); const dc=V.blankDraft('card'); dc.title='Visa'; dc.fields['Card Number']='4111111111111111'; dc.fields.CVV='123'; V.applyDraft(db,c,dc,{isNew:true});
const n = V.createEntry(db); const dn=V.blankDraft('note'); dn.title='Wifi'; dn.notes='pw: abc'; V.applyDraft(db,n,dn,{isNew:true});
V.trash(db, n);
const buf = await V.save(db);
fs.writeFileSync(os.tmpdir() + '/lb_test.kdbx', Buffer.from(buf));
console.log('saved', buf.byteLength, 'bytes in', Date.now()-t0, 'ms;', V.kdfInfo(db));
const db2 = await V.open(buf, 'correct horse battery');
const e2 = V.liveEntries(db2).find(x=>V.get(x,'Title')==='Chase');
console.log(V.typeOf(e2), V.get(e2,'Password'), V.questionsOf(e2), V.customFieldsOf(e2), V.isFavorite(e2), e2.tags, e2.parentGroup.name, V.passwordHistory(e2).map(h=>h.password), V.otpOf(e2));
console.log('trash', V.trashEntries(db2).map(x=>V.get(x,'Title')), 'live', V.liveEntries(db2).map(x=>V.get(x,'Title')+':'+V.typeOf(x)));
try { await V.open(buf, 'wrong'); } catch(err) { console.log('wrong pw ->', err.message); }
