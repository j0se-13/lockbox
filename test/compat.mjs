import * as V from '../src/vault.js';
import fs from 'fs';
const data = fs.readFileSync('/tmp/kx.kdbx');
const db = await V.open(new Uint8Array(data).buffer, 'kxpass');
console.log('kdf', V.kdfInfo(db), 'folders', V.folders(db).map(f=>f.name), V.liveEntries(db).map(e=>[V.get(e,'Title'),V.typeOf(e),V.get(e,'UserName'),V.get(e,'Password').length]));
const e = V.liveEntries(db).find(e=>V.get(e,'Title')==='Email');
const d = V.draftFrom(e); d.questions.push({q:'First car?', a:'maple orbit lantern'}); d.fields.Password='Changed$2026';
V.applyDraft(db, e, d, {isNew:false});
fs.writeFileSync('/tmp/kx2.kdbx', Buffer.from(await V.save(db)));
// merge test: two copies diverge
const a = await V.open(new Uint8Array(fs.readFileSync('/tmp/kx2.kdbx')).buffer,'kxpass');
const b = await V.open(new Uint8Array(fs.readFileSync('/tmp/kx2.kdbx')).buffer,'kxpass');
const nb = V.createEntry(b); const dn = V.blankDraft('note'); dn.title='From phone'; dn.notes='x'; V.applyDraft(b,nb,dn,{isNew:true});
await new Promise(r=>setTimeout(r,1100));
const ea = V.liveEntries(a).find(e=>V.get(e,'Title')==='Email'); const da=V.draftFrom(ea); da.fields.UserName='bob2'; V.applyDraft(a,ea,da,{isNew:false});
await V.mergeFrom(a, await V.save(b));
console.log('merged', V.liveEntries(a).map(e=>V.get(e,'Title')+':'+V.get(e,'UserName')));
