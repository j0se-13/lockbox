import * as V from '../src/vault.js'; import fs from 'fs';
const db = await V.open(new Uint8Array(fs.readFileSync('/tmp/ui_after.kdbx')).buffer, 'correct horse battery');
const e = V.createEntry(db); const d = V.blankDraft('login'); d.title='Added on iPhone'; d.fields.UserName='phone'; V.applyDraft(db,e,d,{isNew:true});
fs.writeFileSync('/tmp/phone.kdbx', Buffer.from(await V.save(db)));
