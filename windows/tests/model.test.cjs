'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const os=require('node:os');const path=require('node:path');
const {execFileSync}=require('node:child_process');
const {Store,plainURL,protectDirectory,protectionFailureDetail}=require('../lib/model.cjs');
const {windowsEnvironment}=require('../lib/windows-environment.cjs');
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==','base64');
function fixture(fn){const dir=fs.mkdtempSync(path.join(os.tmpdir(),'clipboardline-model-'));let now=1000;try{const store=new Store(dir,{clock:()=>now});return fn(store,value=>{now=value;},dir);}finally{fs.rmSync(dir,{recursive:true,force:true});}}
test('Undo take down does not bring back a text or link that was copied again meanwhile',()=>fixture((s,time)=>{for(const [kind,value] of [['text','Hang once'],['link','https://a.example.com/']]){const old=s.insert(kind,value);s.modify('remove',{ids:[old.id]});time(s.clock()+1000);const fresh=s.insert(kind,value);assert.notEqual(fresh.id,old.id);s.modify('undo',{});assert.equal(s.data.items.filter(i=>i.kind===kind&&!i.trashedAt).length,1);assert.equal(s.item(old.id).trashedAt!=null,true);}}));
test('Undo take down leaves a link in Trash when the copy differs only by tracking parameters',()=>fixture((s,time)=>{const old=s.insert('link','https://a.example.com/a?utm_source=old');s.modify('remove',{ids:[old.id]});time(2000);const fresh=s.insert('link','https://a.example.com/a?utm_source=new');assert.notEqual(fresh.id,old.id);s.modify('undo',{});assert.ok(s.item(old.id).trashedAt);const other=s.insert('link','https://a.example.com/a?page=1');s.modify('remove',{ids:[other.id]});time(3000);s.insert('link','https://a.example.com/a?page=2');s.modify('undo',{});assert.equal(s.item(other.id).trashedAt,null);}));
test('every address of one YouTube video is one link like macOS LinkIdentity',()=>fixture((s,time)=>{
 const first=s.insert('link','https://youtu.be/jNQXAC9IVRw?si=share');time(2000);
 for(const copy of ['https://www.youtube.com/watch?v=jNQXAC9IVRw','http://m.youtube.com/watch?si=x&v=jNQXAC9IVRw','https://youtube.com/shorts/jNQXAC9IVRw','https://www.youtube.com/embed/jNQXAC9IVRw','https://music.youtube.com/watch?v=jNQXAC9IVRw&utm_source=x','https://youtube.com:8443/live/jNQXAC9IVRw','https://YOUTU.BE/jNQXAC9IVRw'])assert.equal(s.insert('link',copy).id,first.id,copy);
 for(const other of ['https://youtu.be/jNQXAC9IVRw?t=30','https://youtu.be/jNQXAC9IVRw#x','https://www.youtube.com/watch?v=jNQXAC9IVRw&list=PL1','https://www.youtube.com/watch?v=jNQXAC9IVRx','https://www.youtube.com/watch?v=short','https://www.youtube.com/channel/jNQXAC9IVRw','https://youtube.com.example.com/watch?v=jNQXAC9IVRw'])assert.notEqual(s.insert('link',other).id,first.id,other);
 assert.equal(s.insert('link','https://www.youtube.com/watch?t=30&v=jNQXAC9IVRw&si=y').id,s.insert('link','https://youtu.be/jNQXAC9IVRw?t=30').id);
 assert.equal(s.item(first.id).url,'https://youtu.be/jNQXAC9IVRw?si=share');
}));
test('Undo take down brings back both items of one take down that share their content',()=>fixture(s=>{const first=s.insert('link','https://a.example.com/a?utm_source=one'),second=s.insert('link','https://a.example.com/a?utm_source=two',{fresh:true});s.modify('remove',{ids:[first.id,second.id]});assert.ok(s.item(first.id).trashedAt&&s.item(second.id).trashedAt);s.modify('undo',{});assert.equal(s.item(first.id).trashedAt,null);assert.equal(s.item(second.id).trashedAt,null);}));
test('Undo take down still brings back a text or link whose copy is hidden from the shelf',()=>fixture((s,time)=>{for(const [kind,value] of [['text','Hang once'],['link','https://a.example.com/']]){const old=s.insert(kind,value);s.modify('remove',{ids:[old.id]});time(s.clock()+1000);const fresh=s.insert(kind,value);assert.notEqual(fresh.id,old.id);s.item(fresh.id).hiddenFromShelf=true;s.modify('undo',{});assert.equal(s.item(old.id).trashedAt,null);}}));
test('copying a stored text or image again records the copy, so it leads Last copied',()=>fixture((s,time)=>{const other=Buffer.concat([png,Buffer.from([0])]);const text=s.insert('text','Again');const image=s.insert('image',png);time(2000);s.markCopied([text.id,image.id]);time(3000);s.insert('text','Newer');s.insert('image',other);time(4000);const t=s.insert('text','Again'),i=s.insert('image',png);assert.equal(t.id,text.id);assert.equal(i.id,image.id);assert.equal(t.lastCopiedAt,4000);assert.equal(i.lastCopiedAt,4000);assert.equal(t.createdAt,4000);assert.equal(i.createdAt,4000);}));
test('exact image recopy moves the image in front of another image and preserves saved organization',()=>fixture((s,time)=>{const other=Buffer.concat([png,Buffer.from([0])]);const first=s.insert('image',png);s.modify('name',{id:first.id,name:'Logo'});const folder=s.modify('createFolder',{name:'Work'});s.modify('folder',{ids:[first.id],folderId:folder.id});s.modify('tag',{ids:[first.id],tags:['brand']});time(1500);const second=s.insert('image',other);assert.notEqual(second.id,first.id);time(2000);const latest=s.insert('image',png);assert.equal(s.data.items.filter(i=>i.kind==='image').length,2);assert.equal(latest.id,first.id);assert.equal(latest.name,'Logo');assert.equal(latest.pinned,true);assert.deepEqual(latest.folderIds,[folder.id]);assert.deepEqual(latest.tags,['brand']);assert.equal(latest.createdAt,2000);assert.deepEqual(s.data.items.filter(i=>i.kind==='image').map(i=>i.id),[first.id,second.id]);}));
test('exact recopy moves a text to front and preserves saved organization',()=>fixture((s,time)=>{const first=s.insert('text','API key exact value');s.modify('name',{id:first.id,name:'Service key'});const folder=s.modify('createFolder',{name:'Work'});s.modify('folder',{ids:[first.id],folderId:folder.id});s.modify('tag',{ids:[first.id],tags:['api']});time(2000);s.insert('text','something else');time(3000);const latest=s.insert('text','API key exact value');assert.equal(s.data.items.length,2);assert.equal(latest.id,first.id);assert.equal(latest.name,'Service key');assert.deepEqual(latest.folderIds,[folder.id]);assert.deepEqual(latest.tags,['api']);assert.equal(latest.createdAt,3000);assert.equal(s.data.items[0].id,first.id);}));
test('copying a stored link again keeps its date added and records the copy, so it leads the Link shelf but not Newest first',()=>fixture((s,time)=>{const first=s.insert('link','https://a.example.com/');time(2000);s.insert('link','https://b.example.com/');time(3000);const again=s.insert('link','https://a.example.com/');assert.equal(again.id,first.id);assert.equal(s.data.items.length,2);assert.equal(again.createdAt,1000);assert.equal(again.lastCopiedAt,3000);assert.equal(again.updatedAt,3000);assert.deepEqual(s.data.items.filter(i=>i.kind==='link').sort((a,b)=>b.createdAt-a.createdAt).map(i=>i.url),['https://b.example.com/','https://a.example.com/']);}));
test('a link copied again after the retention window stays, like macOS, while an untouched one expires',()=>fixture((s,time)=>{s.insert('link','https://a.example.com/');s.insert('link','https://b.example.com/');time(1000+31*86400000);const again=s.insert('link','https://a.example.com/');assert.equal(again.createdAt,1000);assert.equal(again.trashedAt,null);s.expire(false);const live=s.data.items.filter(i=>!i.trashedAt).map(i=>i.url);assert.deepEqual(live,['https://a.example.com/']);}));
test('dedup normalizes selection newlines while preserving spaces and case',()=>fixture(s=>{for(const value of ['foo','foo ','Foo','foo\n'])s.insert('text',value);assert.equal(s.data.items.length,3);assert.equal(s.data.items[0].text,'foo\n');}));
test('URLs must be a sole public-protocol URL, normal prose stays text',()=>{assert.equal(plainURL('hello https://example.com'),null);assert.equal(plainURL('javascript:alert(1)'),null);assert.equal(plainURL('https://secret@example.com'),null);assert.equal(plainURL('https://example.com'), 'https://example.com/');});
test('Hostless scheme-only copies stay text like the Mac',()=>{for(const value of ['https:/example.com/a','https:example.com','https:///example.com','http:\\\\example.com'])assert.equal(plainURL(value),null);});
test('a URL copied with surrounding whitespace keeps its link identity like macOS',()=>{
 assert.equal(plainURL('https://example.com/path\n'),'https://example.com/path');assert.equal(plainURL('  https://example.com \r\n'),'https://example.com/');
 assert.equal(plainURL('https://example.com/a b'),null);assert.equal(plainURL(' \n '),null);
 fixture(s=>{const link=s.insert('link','https://example.com/\n');assert.equal(link.url,'https://example.com/');assert.equal(s.insert('link','https://example.com/').id,link.id);});
});
test('sibling folder names are unique ignoring case and diacritics like macOS',()=>fixture(s=>{
 const work=s.modify('createFolder',{name:'Work'});assert.throws(()=>s.modify('createFolder',{name:' wörk '}),/already exists/);
 const child=s.modify('createFolder',{name:'Work',parentId:work.id});assert.equal(child.parentId,work.id);
 const other=s.modify('createFolder',{name:'Personal'});assert.throws(()=>s.modify('renameFolder',{id:other.id,name:'WORK'}),/already exists/);assert.equal(s.data.folders.find(folder=>folder.id===other.id).name,'Personal');
 s.modify('renameFolder',{id:work.id,name:'work'});assert.equal(s.data.folders.find(folder=>folder.id===work.id).name,'work');
}));
test('a failed PNG write never leaves a truncated file under the content hash',()=>fixture(s=>{
 const original=fs.writeFileSync;let failed=false;
 fs.writeFileSync=function(target,data,...rest){if(!failed&&typeof target==='string'&&target.startsWith(s.mediaDirectory)){failed=true;original.call(fs,target,data.subarray(0,10),...rest);throw Object.assign(new Error('synthetic disk full'),{code:'ENOSPC'});}return original.call(fs,target,data,...rest);};
 try{assert.throws(()=>s.insert('image',png),/disk full/);}finally{fs.writeFileSync=original;}
 const item=s.insert('image',png);assert.deepEqual(fs.readFileSync(s.mediaPath(item.id)),png);assert.deepEqual(fs.readdirSync(s.mediaDirectory),[item.imageFile]);
}));
test('folder names share the macOS 64-grapheme and control-character rule',()=>fixture(s=>{
 const limit='f'.repeat(64),flags='\u{1F1F9}\u{1F1F7}'.repeat(64),folder=s.modify('createFolder',{name:limit});assert.equal(folder.name,limit);
 assert.equal(s.modify('createFolder',{name:flags}).name,flags);
 for(const name of ['f'.repeat(65),'bad\u0007name','zero\u200Bwidth','a\u0000b'])assert.throws(()=>s.modify('createFolder',{name}),/Invalid (folder name|text)/);
 const other=s.modify('createFolder',{name:'Other'});
 for(const name of ['f'.repeat(65),'bad\u0007name','zero\u200Bwidth'])assert.throws(()=>s.modify('renameFolder',{id:other.id,name}),/Invalid folder name/);
 assert.equal(s.data.folders.find(entry=>entry.id===other.id).name,'Other');assert.equal(s.data.folders.length,3);
}));
test('folder and tag names trim U+0085 like macOS cleanedName',()=>fixture(s=>{
 const folder=s.modify('createFolder',{name:'\u0085Work\u0085'});assert.equal(folder.name,'Work');
 s.modify('renameFolder',{id:folder.id,name:'Home\u0085'});assert.equal(s.data.folders.find(entry=>entry.id===folder.id).name,'Home');
 const item=s.insert('text','Synthetic text');s.modify('tag',{ids:[item.id],tags:['\u0085urgent','#later\u0085']});assert.deepEqual(s.item(item.id).tags,['urgent','later']);
}));
test('retention is per-kind; pinned/folder/tag records remain permanent',()=>fixture((s,time)=>{const text=s.insert('text','expiring text'),link=s.insert('link','https://example.com'),saved=s.insert('text','tagged');s.modify('tag',{ids:[saved.id],tags:['keep']});s.modify('setSettings',{patch:{retentionDays:{text:1,link:3,image:0}}});time(2*86400000);s.expire();assert.ok(text.trashedAt);assert.equal(link.trashedAt,null);assert.equal(saved.trashedAt,null);}));
test('remove hides saved items, trashes temporary ones; undo preserves later edits',()=>fixture(s=>{const saved=s.insert('text','saved'),temp=s.insert('text','temporary');s.modify('pin',{ids:[saved.id]});s.modify('remove',{ids:[saved.id,temp.id]});assert.equal(saved.hiddenFromShelf,true);assert.ok(temp.trashedAt);s.modify('name',{id:saved.id,name:'Later name'});s.modify('undo');assert.equal(saved.hiddenFromShelf,false);assert.equal(temp.trashedAt,null);assert.equal(saved.name,'Later name');}));
test('New note always creates a new retained record, even with the default or an existing text',()=>fixture(s=>{
 const copied=s.insert('text','Meeting agenda');
 const a=s.createNote(),b=s.createNote({}),c=s.createNote({text:'Meeting agenda',title:'Agenda'});
 assert.equal(new Set([copied.id,a.id,b.id,c.id]).size,4);assert.equal(s.data.items.length,4);
 assert.deepEqual([a.text,b.text,c.text],['New note','New note','Meeting agenda']);
 for(const note of [a,b,c])assert.equal(s.data.items.find(i=>i.id===note.id),note);
 assert.equal(c.name,'Agenda');assert.ok([a,b,c].every(note=>Number.isFinite(note.retainedAt)));assert.equal(copied.retainedAt,null);
}));
test('a capture or import of a note\'s text never merges or removes notes, also after reopening',()=>fixture((s,time,dir)=>{
 const copied=s.insert('text','Meeting agenda');
 time(2000);const a=s.createNote(),b=s.createNote({title:'Second'}),c=s.createNote({text:'Meeting agenda',title:'Agenda'});
 s.modify('details',{id:a.id,note:'Keep this note'});
 const before=JSON.stringify([a,b,c].map(note=>s.data.items.find(i=>i.id===note.id)));
 time(3000);const captured=s.insert('text','New note');const recopied=s.insert('text','Meeting agenda');
 assert.ok(![a.id,b.id,c.id].includes(captured.id));assert.equal(recopied.id,copied.id);
 assert.equal(JSON.stringify([a,b,c].map(note=>s.data.items.find(i=>i.id===note.id))),before);
 assert.ok([a,b,c].every(note=>!s.data.items.find(i=>i.id===note.id).trashedAt));
 const reopened=new Store(dir,{clock:()=>4000});assert.ok([a,b,c].every(note=>reopened.data.items.find(i=>i.id===note.id)?.createdAsNote===true));
 reopened.insert('text','New note');assert.equal(reopened.data.items.filter(i=>i.createdAsNote&&!i.trashedAt).length,3);
}));
test('a note keeps its marker on disk even when creation stops after the first write',()=>fixture((s,_time,dir)=>{
 s.modify=()=>{throw new Error('stopped');};assert.throws(()=>s.createNote({title:'Agenda'}),/stopped/);
 const note=new Store(dir).data.items.find(i=>i.text==='New note');assert.equal(note?.createdAsNote,true);
}));
test('recopying a text that has live duplicates merges them and keeps the extras in Trash like macOS',()=>fixture((s,time)=>{
 const first=s.insert('text','duplicate body');s.modify('remove',{ids:[first.id]});
 // Undo take down no longer brings back a recopied text; restoring from Trash by hand still makes two live copies.
 time(2000);const second=s.insert('text','duplicate body');assert.notEqual(second.id,first.id);s.modify('restore',{ids:[first.id]});
 assert.equal(s.data.items.filter(i=>!i.trashedAt&&i.text==='duplicate body').length,2);s.modify('tag',{id:first.id,tags:['kept']});
 time(3000);const merged=s.insert('text','duplicate body');
 const live=s.data.items.filter(i=>!i.trashedAt),trashed=s.data.items.filter(i=>i.trashedAt);
 assert.deepEqual(live.map(i=>i.id),[merged.id]);assert.equal(trashed.length,1);assert.equal(s.data.items.length,2);
 assert.ok(merged.tags.includes('kept'));assert.equal(trashed[0].hiddenFromShelf,true);assert.ok(trashed[0].trashRevision);
 s.modify('restore',{ids:[trashed[0].id]});assert.equal(s.data.items.filter(i=>!i.trashedAt).length,2);
}));
test('undo of an earlier removal cannot revive a duplicate that a recopy merged into Trash',()=>fixture((s,time)=>{
 const saved=s.insert('text','first body');s.modify('pin',{ids:[saved.id]});s.modify('remove',{ids:[saved.id]});assert.equal(saved.hiddenFromShelf,true);
 time(2000);const other=s.insert('text','second body');s.modify('editText',{id:other.id,text:'first body'});
 time(3000);const merged=s.insert('text','first body');
 assert.equal(s.data.items.filter(i=>!i.trashedAt).length,1);
 s.modify('undo');
 assert.deepEqual(s.data.items.filter(i=>!i.trashedAt).map(i=>i.id),[merged.id]);
}));
test('explicit Trash invalidates removal undo and deletion requires Trash',()=>fixture(s=>{const item=s.insert('text','text');assert.throws(()=>s.modify('delete',{ids:[item.id]}));s.modify('remove',{ids:[item.id]});s.modify('restore',{ids:[item.id]});assert.equal(s.undoStack.length,0);s.modify('trash',{ids:[item.id]});s.modify('delete',{ids:[item.id]});assert.equal(s.data.items.length,0);}));
test('batch operations are atomic when one content kind is invalid',()=>fixture(s=>{const text=s.insert('text','before'),image=s.insert('image',png);assert.throws(()=>s.modify('editText',{ids:[text.id,image.id],text:'after'}));assert.equal(s.item(text.id).text,'before');}));
test('a failed command rolls back in place so background jobs keep the item objects they hold',()=>fixture(s=>{
 // OCR and link previews hold an item across awaits and discard their result unless store.data.items still includes it.
 const text=s.insert('text','before'),image=s.insert('image',png),other=s.insert('text','other');
 assert.throws(()=>s.modify('editText',{ids:[text.id,image.id],text:'after'}));
 assert.throws(()=>s.modify('createFolder',{name:''}));
 for(const held of [text,image,other])assert.ok(s.data.items.includes(held));
 assert.equal(text.text,'before');assert.deepEqual(s.data.items.map(item=>item.id),[other.id,image.id,text.id]);
 // A corrupt library can repeat an id; rolling back must keep both entries' own content.
 const twin={...structuredClone(text),text:'twin'};s.data.items.push(twin);
 assert.throws(()=>s.modify('createFolder',{name:''}));
 assert.deepEqual(s.data.items.filter(item=>item.id===text.id).map(item=>item.text),['before','twin']);assert.ok(s.data.items.includes(text)&&s.data.items.includes(twin));
}));
test('safe JSON persistence reloads content and stores rollback copy',()=>fixture((s,_time,dir)=>{const item=s.insert('text','private locally saved');s.modify('pin',{ids:[item.id]});assert.equal(new Store(dir).item(item.id).pinned,true);assert.ok(fs.existsSync(path.join(dir,'library.json.backup')));if(process.platform!=='win32')assert.equal(fs.statSync(path.join(dir,'library.json')).mode&0o777,0o600);else{const powershell=path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe');const raw=require('node:child_process').execFileSync(powershell,['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',path.join(__dirname,'..','native','protect-directory.ps1'),'-Directory',dir,'-Check'],{windowsHide:true,encoding:'utf8',env:require('../lib/windows-environment.cjs').windowsEnvironment()});const acl=JSON.parse(raw);assert.equal(acl.protected,true);assert.ok(acl.principals.includes(acl.currentUser));assert.deepEqual([...new Set(acl.principals)].sort(),[acl.currentUser,'S-1-5-18','S-1-5-32-544'].sort());}}));
test('added and renamed tags share the macOS 64-grapheme and control-character rule',()=>fixture(s=>{
 const value=s.insert('text','tagged'),limit='t'.repeat(64),long='t'.repeat(65);
 s.modify('tag',{ids:[value.id],tags:[limit]});assert.deepEqual(value.tags,[limit]);
 assert.throws(()=>s.modify('tag',{ids:[value.id],tags:[limit,long]}),/Invalid tag name/);assert.deepEqual(s.item(value.id).tags,[limit]);
 assert.throws(()=>s.modify('tag',{ids:[value.id],tags:[limit,'bad\u0007tag']}),/Invalid tag name/);
 assert.throws(()=>s.modify('renameTag',{tag:limit,name:long}),/Invalid tag name/);
 s.item(value.id).tags=[long];s.modify('tag',{ids:[value.id],tags:[long,'new']});assert.deepEqual(s.item(value.id).tags,[long,'new']);
 const accented='e\u0301'.repeat(64),flags='\u{1F1F9}\u{1F1F7}'.repeat(64);s.modify('tag',{ids:[value.id],tags:[accented,flags]});assert.deepEqual(s.item(value.id).tags,[accented,flags]);
 assert.throws(()=>s.modify('tag',{ids:[value.id],tags:[accented,flags,'e\u0301'.repeat(65)]}),/Invalid tag name/);
 s.modify('renameTag',{tag:accented,name:'a\u0301'.repeat(64)});assert.deepEqual(s.item(value.id).tags,['a\u0301'.repeat(64),flags]);
 for(const name of ['zero\u200Bwidth','soft\u00ADhyphen','family\u{1F468}\u200D\u{1F469}'])assert.throws(()=>s.modify('tag',{ids:[value.id],tags:[name]}),/Invalid tag name/);
}));
test('corrupt library is preserved rather than replaced',()=>fixture((s,_time,dir)=>{s.insert('text','important');fs.writeFileSync(s.file,'broken JSON');assert.throws(()=>new Store(dir),/Original data was preserved/);assert.equal(fs.readFileSync(s.file,'utf8'),'broken JSON');}));
test('managed PNG storage is hashed, immutable, private and protocol-only in public state',()=>fixture(s=>{const item=s.insert('image',png);assert.equal(fs.readFileSync(s.mediaPath(item.id)).toString('hex'),png.toString('hex'));const before=item.imageFile;s.modify('saveImage',{id:item.id,dataUrl:'data:image/png;base64,'+png.toString('base64'),crop:{x:0,y:0,width:1,height:1},annotations:[{type:'marker',x:0,y:0}]});assert.equal(item.imageFile,before);const state=s.publicState().items[0];assert.equal(state.imageFile,undefined);assert.equal(state.mediaUrl,'appmedia://media/'+item.id+'?v='+state.mediaRevision);assert.throws(()=>s.mediaPath('../library.json'));}));
test('oversize or invalid image and path traversal data are rejected',()=>fixture(s=>{assert.throws(()=>s.insert('image',Buffer.from('not png')));const item=s.insert('image',png);item.imageFile='../../library.json';assert.throws(()=>s.mediaPath(item.id));}));
test('folder rename/removal retains items while removing nested folders and memberships',()=>fixture(s=>{const parent=s.modify('createFolder',{name:'Parent'}),child=s.modify('createFolder',{name:'Child',parentId:parent.id});const item=s.insert('text','kept');s.modify('folder',{ids:[item.id],folderId:parent.id});s.modify('renameFolder',{id:parent.id,name:'New'});assert.equal(parent.name,'New');s.modify('removeFolder',{id:parent.id});assert.ok(!s.data.folders.some(folder=>folder.id===parent.id||folder.id===child.id));assert.equal(item.pinned,true);assert.deepEqual(item.folderIds,[]);}));
test('additive Library folder assignment preserves each pin and old memberships while the pin-to-folder command still pins',()=>fixture(s=>{const a=s.modify('createFolder',{name:'Existing'}),b=s.modify('createFolder',{name:'Additional'}),first=s.insert('text','first unpinned'),second=s.insert('text','second pinned');s.modify('folder',{id:first.id,folderId:a.id,pinning:false});s.modify('pin',{id:second.id,value:true});s.modify('folder',{ids:[first.id,second.id],folderId:b.id,pinning:false});assert.deepEqual(first.folderIds,[a.id,b.id]);assert.deepEqual(second.folderIds,[b.id]);assert.equal(first.pinned,false);assert.equal(second.pinned,true);assert.ok(first.retainedAt);s.modify('folder',{id:first.id,folderId:b.id});assert.equal(first.pinned,true);assert.deepEqual(first.folderIds,[a.id,b.id]);}));
test('pin-picker recents are bounded, success-only, atomic and pruned after removal without resetting old preferences',()=>fixture((s,_clock,directory)=>{const item=s.insert('text','MRU fixture'),folders=Array.from({length:10},(_,index)=>s.modify('createFolder',{name:'Folder '+index}));s.modify('setSettings',{patch:{language:'tr',autoCheckUpdates:false}});for(const folder of folders)s.modify('folder',{id:item.id,folderId:folder.id,rememberRecent:true});const expected=folders.slice(2).reverse().map(folder=>folder.id);assert.deepEqual(s.data.settings.recentPinFolderIds,expected);s.modify('folder',{id:item.id,folderId:folders[5].id,rememberRecent:true});assert.deepEqual(s.data.settings.recentPinFolderIds,[folders[5].id,...expected.filter(id=>id!==folders[5].id)]);const before=structuredClone(s.data);assert.throws(()=>s.modify('folder',{id:item.id,folderId:'00000000-0000-4000-8000-000000000099',rememberRecent:true}),/Folder unavailable/);assert.deepEqual(s.data,before);assert.throws(()=>s.modify('folder',{id:item.id,folderId:folders[0].id,rememberRecent:1}),/recent folder/);assert.deepEqual(s.data,before);const persist=s.persist;s.persist=()=>{throw new Error('Synthetic MRU persistence failure');};assert.throws(()=>s.modify('folder',{id:item.id,folderId:folders[0].id,rememberRecent:true}),/MRU persistence/);assert.deepEqual(s.data,before);s.persist=persist;s.modify('folder',{id:item.id,folderId:folders[0].id,pinning:false});assert.deepEqual(s.data.settings.recentPinFolderIds,before.settings.recentPinFolderIds);s.modify('removeFolder',{id:folders[5].id});assert.ok(!s.data.settings.recentPinFolderIds.includes(folders[5].id));const reopened=new Store(directory);assert.deepEqual(reopened.data.settings.recentPinFolderIds,s.data.settings.recentPinFolderIds);assert.equal(reopened.data.settings.language,'tr');assert.equal(reopened.data.settings.autoCheckUpdates,false);}));
test('recent folder preference validation rejects invalid or oversized IDs and sanitizes stale IDs on restore and load',()=>fixture((s,_clock,directory)=>{const existing=s.modify('createFolder',{name:'Kept'}),missing='00000000-0000-4000-8000-000000000099';s.modify('setSettings',{patch:{recentPinFolderIds:[missing,existing.id,existing.id]}});assert.deepEqual(s.data.settings.recentPinFolderIds,[existing.id]);for(const value of [[existing.id,...Array(8).fill(missing)],['../private'],null])assert.throws(()=>s.modify('setSettings',{patch:{recentPinFolderIds:value}}));s.data.settings.recentPinFolderIds=[missing,existing.id];s.persist();assert.deepEqual(new Store(directory).data.settings.recentPinFolderIds,[existing.id]);}));
test('settings merge nested retention and shortcut maps, rejecting prototype and filesystem injection',()=>fixture(s=>{s.modify('setSettings',{patch:{retentionDays:{text:7},localShortcuts:{pin:'O'}}});assert.equal(s.data.settings.retentionDays.image,30);assert.equal(s.data.settings.localShortcuts.pin,'O');assert.throws(()=>s.modify('setSettings',{patch:JSON.parse('{"localShortcuts":{"__proto__":"oops"}}')}));assert.throws(()=>s.modify('setSettings',{patch:{watchFolders:['../private']}}));}));

test('a watched folder that is unavailable stays saved when another folder is added or removed like macOS',()=>fixture((s,_clock,dir)=>{const unmounted=path.join(dir,'unmounted'),present=path.join(dir,'present');s.modify('setSettings',{patch:{watchFolders:[unmounted]}});s.modify('setSettings',{patch:{watchFolders:[...s.data.settings.watchFolders,present]}});assert.deepEqual(s.data.settings.watchFolders,[unmounted,present]);s.modify('setSettings',{patch:{watchFolders:s.data.settings.watchFolders.filter(folder=>folder!==present)}});assert.deepEqual(s.data.settings.watchFolders,[unmounted]);}));

test('permanent deletion purges orphan managed rasters and refreshes both JSON snapshots',()=>fixture((s,_time,dir)=>{
  const item=s.insert('image',png),original=item.imageFile;
  const edited=Buffer.from(png);edited[edited.length-1]^=1;
  s.modify('saveImage',{id:item.id,dataUrl:'data:image/png;base64,'+edited.toString('base64')});const derivative=item.renderedFile;
  const superseded=Buffer.from(png);superseded[superseded.length-2]^=1;const orphan=s.putPNG(superseded);
  const external=path.join(dir,'original-image.png'),unmanaged=path.join(s.mediaDirectory,'original-image.png');fs.writeFileSync(external,png);fs.writeFileSync(unmanaged,png);
  const secret=s.insert('text','synthetic deleted private note');s.modify('trash',{ids:[item.id,secret.id]});s.modify('delete',{ids:[item.id,secret.id]});
  for(const filename of [original,derivative,orphan])assert.equal(fs.existsSync(path.join(s.mediaDirectory,filename)),false);
  assert.ok(fs.existsSync(external));assert.ok(fs.existsSync(unmanaged));
  for(const file of [s.file,s.file+'.backup']){const snapshot=JSON.parse(fs.readFileSync(file,'utf8'));assert.equal(snapshot.items.length,0);assert.ok(!fs.readFileSync(file,'utf8').includes(secret.text));}
  assert.equal(s.publicState().needsDeletionCleanup,false);
}));
test('Empty Trash erases exactly the Trash items the confirmation listed, like macOS',()=>fixture((s,time)=>{
  const generation=item=>String(item.trashedAt)+':'+(item.trashRevision||'');
  const gone=s.insert('text','synthetic emptied note'),image=s.insert('image',png),file=image.imageFile,restored=s.insert('text','restored meanwhile'),again=s.insert('text','trashed again meanwhile'),late=s.insert('text','trashed after the confirmation'),live=s.insert('text','never trashed');
  s.modify('trash',{ids:[gone.id,image.id,restored.id]});s.modify('remove',{ids:[again.id]});
  const confirmed=Object.fromEntries(s.publicState().items.filter(item=>item.trashedAt!=null).map(item=>[item.id,generation(item)]));
  assert.equal(Object.keys(confirmed).length,4);
  // While the confirmation is open: one item is restored, one is restored and trashed again, one arrives in Trash.
  time(2000);s.modify('restore',{ids:[restored.id,again.id]});time(3000);s.modify('remove',{ids:[again.id]});s.modify('trash',{ids:[late.id]});
  assert.deepEqual(new Set(s.modify('emptyTrash',{confirmed}).ids),new Set([gone.id,image.id]));
  assert.deepEqual(new Set(s.data.items.map(item=>item.id)),new Set([restored.id,again.id,late.id,live.id]));
  assert.equal(s.item(restored.id).trashedAt,null);assert.ok(s.item(again.id).trashedAt);assert.ok(s.item(late.id).trashedAt);
  assert.equal(fs.existsSync(path.join(s.mediaDirectory,file)),false);
  for(const snapshot of [s.file,s.file+'.backup'])assert.ok(!fs.readFileSync(snapshot,'utf8').includes('synthetic emptied note'));
  // Nothing left of that confirmation: a second run erases nothing, and a malformed one is refused.
  assert.deepEqual(s.modify('emptyTrash',{confirmed}).ids,[]);assert.equal(s.data.items.length,4);
  assert.throws(()=>s.modify('emptyTrash',{confirmed:[late.id]}),/Invalid Trash confirmation/);assert.throws(()=>s.modify('emptyTrash',{}),/Invalid Trash confirmation/);
  assert.deepEqual(new Set(s.modify('emptyTrash',{confirmed:Object.fromEntries(s.data.items.filter(item=>item.trashedAt!=null).map(item=>[item.id,generation(item)]))}).ids),new Set([again.id,late.id]));
  assert.deepEqual(s.data.items.map(item=>item.id).sort(),[restored.id,live.id].sort());
}));
test('Delete permanently erases only the Trash generations the confirmation listed, like macOS',()=>fixture((s,time)=>{
  const generation=item=>String(item.trashedAt)+':'+(item.trashRevision||'');
  const gone=s.insert('text','synthetic erased note'),again=s.insert('text','trashed again meanwhile'),restored=s.insert('text','restored meanwhile'),left=s.insert('text','erased meanwhile'),late=s.insert('text','trashed after the confirmation');
  s.modify('trash',{ids:[gone.id,again.id,restored.id,left.id]});
  const confirmed=Object.fromEntries([gone,again,restored,left].map(value=>[value.id,generation(s.item(value.id))]));
  // While the confirmation is open: one item is restored, one is restored and trashed again, one is already erased elsewhere, one arrives in Trash.
  time(2000);s.modify('restore',{ids:[again.id,restored.id]});time(3000);s.modify('trash',{ids:[again.id]});s.modify('delete',{ids:[left.id]});s.modify('trash',{ids:[late.id]});
  assert.deepEqual(s.modify('delete',{confirmed}).ids,[gone.id],'An item that left Trash does not stop the others');
  assert.deepEqual(new Set(s.data.items.map(item=>item.id)),new Set([again.id,restored.id,late.id]));assert.ok(s.item(again.id).trashedAt);
  for(const snapshot of [s.file,s.file+'.backup'])assert.ok(!fs.readFileSync(snapshot,'utf8').includes('synthetic erased note'));
  assert.deepEqual(s.modify('delete',{confirmed}).ids,[]);assert.throws(()=>s.modify('delete',{confirmed:[late.id]}),/Invalid Trash confirmation/);
}));
test('Delete permanently and Empty Trash erase a Trash larger than one selection of 10,000 ids',()=>fixture(s=>{
  const generation=item=>String(item.trashedAt)+':'+(item.trashRevision||''),{randomUUID}=require('node:crypto');
  const live=s.insert('text','synthetic live note');
  for(const [action,count] of [['emptyTrash',10000],['emptyTrash',10001],['delete',10001]]){
    for(let index=0;index<count;index++)s.data.items.push({...structuredClone(live),id:randomUUID(),text:'synthetic trashed '+index,trashedAt:1000,trashRevision:randomUUID()});
    const confirmed=Object.fromEntries(s.data.items.filter(item=>item.trashedAt!=null).map(item=>[item.id,generation(item)]));
    assert.equal(s.modify(action,{confirmed}).ids.length,count,action+' erases all '+count);assert.deepEqual(s.data.items.map(item=>item.id),[live.id]);
  }
}));
test('permanent deletion keeps rasters referenced by live items or recoverable Trash',()=>fixture(s=>{
  const first=s.insert('image',png),file=path.join(s.mediaDirectory,first.imageFile);s.modify('trash',{ids:[first.id]});
  const second=s.insert('image',png);s.modify('delete',{ids:[first.id]});assert.ok(fs.existsSync(file));
  s.modify('trash',{ids:[second.id]});const third=s.insert('image',png);s.modify('trash',{ids:[third.id]});
  s.modify('delete',{ids:[second.id]});assert.ok(fs.existsSync(file));s.modify('restore',{ids:[third.id]});assert.deepEqual(fs.readFileSync(s.mediaPath(third.id)),png);
}));
test('a restored item gets a full retention period before it expires again',()=>fixture((s,time)=>{
  const item=s.insert('text','old text');time(32*86400000);s.expire();assert.ok(item.trashedAt);
  s.modify('restore',{ids:[item.id]});s.expire();assert.equal(item.trashedAt,null);
  time(64*86400000);s.expire();assert.ok(item.trashedAt);
}));
test('copying a restored item again renews its retention like macOS',()=>fixture((s,time)=>{
  const day=86400000;
  for(const [kind,value] of [['text','old text'],['image',png],['link','https://example.com/old']]){
    time(1000);const item=s.insert(kind,value);time(32*day);s.expire();assert.ok(item.trashedAt,kind);
    s.modify('restore',{ids:[item.id]});time(61*day);assert.equal(s.insert(kind,value).id,item.id,kind);
    time(63*day);s.expire();assert.equal(item.trashedAt,null,kind);
    time(92*day);s.expire();assert.ok(item.trashedAt,kind);s.modify('delete',{ids:[item.id]});
  }
}));
test('opening the library removes temporary copies a killed process left behind',()=>fixture((_s,_time,dir)=>{
  const id='12345678-1234-4234-8234-123456789abc',left=['library.json.tmp-'+id,'library.json.backup.tmp-'+id],other='library.json.tmp-notes';
  for(const name of [...left,other])fs.writeFileSync(path.join(dir,name),'deleted text');
  new Store(dir,{clock:()=>1000});
  for(const name of left)assert.equal(fs.existsSync(path.join(dir,name)),false);assert.ok(fs.existsSync(path.join(dir,other)));
}));
test('a temporary library copy that cannot be removed is reported',()=>fixture((_s,_time,dir)=>{
  const file=path.join(dir,'library.json.tmp-12345678-1234-4234-8234-123456789abc'),unlink=fs.unlinkSync;fs.writeFileSync(file,'deleted text');
  fs.unlinkSync=target=>{if(target===file)throw Object.assign(new Error('Synthetic lock'),{code:'EPERM'});return unlink(target);};
  try{assert.match(new Store(dir,{clock:()=>1000}).privacyWarning,/temporary copy of the library/);}finally{fs.unlinkSync=unlink;}
  assert.ok(fs.existsSync(file));
}));
test('copying text that is not a stored item, like text from an image, raises no error',()=>fixture(s=>{
  assert.doesNotThrow(()=>s.markCopied([]));
}));
test('restoring one item of a Take down batch leaves Undo take down for the rest',()=>fixture(s=>{
  const first=s.insert('text','First'),second=s.insert('text','Second');s.modify('remove',{ids:[first.id,second.id]});
  s.modify('restore',{ids:[first.id]});assert.equal(s.publicState().canUndo,true);s.modify('undo');assert.equal(s.item(second.id).trashedAt,null);assert.equal(s.publicState().canUndo,false);
}));
test('deleting one item of a Take down batch leaves Undo take down for the rest',()=>fixture(s=>{
  const first=s.insert('text','First'),second=s.insert('text','Second');s.modify('remove',{ids:[first.id,second.id]});
  s.modify('delete',{ids:[first.id]});assert.equal(s.publicState().canUndo,true);s.modify('undo');assert.equal(s.item(second.id).trashedAt,null);
}));
test('ordinary removal and retention preserve managed images for undo and Trash recovery',()=>fixture((s,time)=>{
  const item=s.insert('image',png),file=s.mediaPath(item.id);s.modify('remove',{ids:[item.id]});assert.ok(fs.existsSync(file));s.modify('undo');assert.equal(item.trashedAt,null);
  time(32*86400000);s.expire();assert.ok(item.trashedAt);assert.ok(fs.existsSync(file));s.modify('restore',{ids:[item.id]});assert.ok(fs.existsSync(s.mediaPath(item.id)));
}));
test('a failed deletion commit preserves records and managed images',()=>fixture(s=>{
  const item=s.insert('image',png),file=s.mediaPath(item.id);s.modify('trash',{ids:[item.id]});const rename=fs.renameSync;
  try{fs.renameSync=(source,destination)=>{if(destination===s.file)throw Object.assign(new Error('synthetic unavailable volume'),{code:'EIO'});return rename(source,destination);};assert.throws(()=>s.modify('delete',{ids:[item.id]}),/synthetic unavailable volume/);}finally{fs.renameSync=rename;}
  assert.ok(s.item(item.id).trashedAt);assert.ok(fs.existsSync(file));assert.ok(JSON.parse(fs.readFileSync(s.file,'utf8')).items.some(record=>record.id===item.id));assert.equal(s.publicState().needsDeletionCleanup,false);
}));
test('backup cleanup failure is explicit and recoverable after the deletion commits',()=>fixture(s=>{
  const item=s.insert('image',png),file=s.mediaPath(item.id);s.modify('trash',{ids:[item.id]});const rename=fs.renameSync;
  try{fs.renameSync=(source,destination)=>{if(destination===s.file+'.backup'&&source.includes('.backup.tmp-'))throw Object.assign(new Error('synthetic backup denial'),{code:'EACCES'});return rename(source,destination);};assert.throws(()=>s.modify('delete',{ids:[item.id]}),error=>error.committed&&/incomplete/.test(error.message));}finally{fs.renameSync=rename;}
  assert.equal(s.data.items.length,0);assert.ok(fs.existsSync(file));assert.equal(s.publicState().needsDeletionCleanup,true);assert.match(s.privacyWarning,/Retry cleanup/);
  assert.equal(JSON.parse(fs.readFileSync(s.file,'utf8')).pendingBackupRefresh,true);
  s.modify('cleanup');assert.equal(s.publicState().needsDeletionCleanup,false);assert.equal(s.privacyWarning,'');assert.equal(fs.existsSync(file),false);assert.equal(JSON.parse(fs.readFileSync(s.file+'.backup','utf8')).items.length,0);
}));
test('application data protection retries only a timed-out PowerShell start once',()=>{
 const timeout=()=>Object.assign(new Error('spawnSync powershell.exe ETIMEDOUT'),{code:'ETIMEDOUT'}),options={powershell:'powershell.exe',script:'protect-directory.ps1'};
 let calls=[];assert.equal(protectDirectory('C:\\data',{...options,run:(_file,args,settings)=>{calls.push(settings.timeout);if(calls.length===1)throw timeout();assert.deepEqual(args.slice(-2),['-Directory','C:\\data']);return 'ok';}}),'ok');assert.deepEqual(calls,[15000,45000]);
 calls=[];assert.throws(()=>protectDirectory('C:\\data',{...options,run:(_file,_args,settings)=>{calls.push(settings.timeout);throw Object.assign(new Error('Access denied'),{status:1});}}),/Access denied/);assert.deepEqual(calls,[15000]);
 calls=[];assert.throws(()=>protectDirectory('C:\\data',{...options,run:(_file,_args,settings)=>{calls.push(settings.timeout);throw timeout();}}),/ETIMEDOUT/);assert.deepEqual(calls,[15000,45000]);
});
test('application data protection failure text is redacted, one line and bounded',()=>{
 const directory='C:\\Users\\Şeyma\\ClipBoardLine';
 assert.equal(protectionFailureDetail({stderr:Buffer.from(`İşlem için ayrıcalık gerekli:\r\n'${directory}'\n`)},directory),"İşlem için ayrıcalık gerekli: '[application data]' ");
 assert.equal(protectionFailureDetail({stderr:Buffer.from('ğ'.repeat(1000))},directory).length,900);
 assert.equal(protectionFailureDetail(new Error('spawn failed'),directory),'spawn failed');
});
test('a real protection script failure stays readable in Turkish under any console code page',{skip:process.platform!=='win32'},t=>{
 const parent=fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(),'clipboardline-protect-'))),directory=path.join(parent,'ğüşİıöç-missing');
 const powershell=path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe'),script=path.join(__dirname,'..','native','protect-directory.ps1');
 const turkishConsole=(file,args,settings)=>execFileSync(process.env.ComSpec,['/d','/s','/c',`"chcp 857>nul && "${file}" ${args.map(arg=>`"${arg}"`).join(' ')}"`],{...settings,windowsVerbatimArguments:true});
 const runs={default:(file,args,settings)=>execFileSync(file,[...args,'-Check'],settings),'OEM 857':(file,args,settings)=>turkishConsole(file,[...args,'-Check'],settings)};
 try{
  for(const [name,run] of Object.entries(runs)){
   let failure;try{protectDirectory(directory,{powershell,script,run});}catch(error){failure=error;}
   assert.equal(failure?.status,1,name);const stderr=String(failure.stderr);
   assert.ok(stderr.includes(directory),`${name}: ${stderr}`);assert.ok(!stderr.includes('\uFFFD'),`${name}: ${stderr}`);
   const detail=protectionFailureDetail(failure,directory);assert.ok(detail.includes('[application data]'),`${name}: ${detail}`);assert.ok(!detail.includes(directory),`${name}: ${detail}`);assert.ok(!/[\r\n]/.test(detail),name);
  }
  // Records the reported cause in the CI log: PowerShell's own error stream on a Turkish OEM console.
  try{turkishConsole(powershell,['-NoProfile','-NonInteractive','-Command',"throw 'ğüşİ'"],{windowsHide:true,stdio:['ignore','pipe','pipe'],env:windowsEnvironment()});}
  catch(error){t.diagnostic(`PowerShell's own stderr on OEM 857 decoded as UTF-8 has replacement characters: ${String(error.stderr).includes('\uFFFD')}`);}
 }finally{fs.rmSync(parent,{recursive:true,force:true});}
});
test('image unlink failure remains pending and retries safely on next startup',()=>fixture((s,_time,dir)=>{
  const item=s.insert('image',png),file=s.mediaPath(item.id);s.modify('trash',{ids:[item.id]});const unlink=fs.unlinkSync;
  try{fs.unlinkSync=destination=>{if(destination===file)throw Object.assign(new Error('synthetic file in use'),{code:'EACCES'});return unlink(destination);};assert.throws(()=>s.modify('delete',{ids:[item.id]}),error=>error.committed&&/incomplete/.test(error.message));}finally{fs.unlinkSync=unlink;}
  assert.equal(s.data.items.length,0);assert.equal(s.publicState().needsDeletionCleanup,true);assert.ok(fs.existsSync(file));assert.equal(JSON.parse(fs.readFileSync(s.file+'.backup','utf8')).items.length,0);
  const reloaded=new Store(dir);assert.equal(reloaded.data.items.length,0);assert.equal(reloaded.publicState().needsDeletionCleanup,false);assert.equal(fs.existsSync(file),false);
}));
test('final cleanup-state write failure cannot resurrect records or removed rasters',()=>fixture(s=>{
  const item=s.insert('image',png),file=s.mediaPath(item.id);s.modify('trash',{ids:[item.id]});const rename=fs.renameSync;let commits=0;
  try{fs.renameSync=(source,destination)=>{if(destination===s.file&&++commits===2)throw Object.assign(new Error('synthetic final commit failure'),{code:'EIO'});return rename(source,destination);};assert.throws(()=>s.modify('delete',{ids:[item.id]}),error=>error.committed&&/incomplete/.test(error.message));}finally{fs.renameSync=rename;}
  assert.equal(s.data.items.length,0);assert.equal(fs.existsSync(file),false);assert.equal(s.publicState().needsDeletionCleanup,true);assert.equal(JSON.parse(fs.readFileSync(s.file,'utf8')).items.length,0);
  s.modify('cleanup');assert.equal(s.publicState().needsDeletionCleanup,false);assert.equal(JSON.parse(fs.readFileSync(s.file+'.backup','utf8')).items.length,0);
}));
test('unpinning or removing organization never expires a previously saved item',()=>fixture((s,time,dir)=>{
 const item=s.insert('text','Saved once');time(2000);s.modify('pin',{id:item.id,value:true});const retained=item.retainedAt;
 s.modify('pin',{id:item.id,value:false});s.modify('tag',{id:item.id,tags:['keep']});s.modify('removeTag',{id:item.id,tag:'keep'});
 const folder=s.modify('createFolder',{name:'Temporary folder'});s.modify('folder',{id:item.id,folderId:folder.id});s.modify('unassign',{id:item.id,folderId:folder.id});s.modify('pin',{id:item.id,value:false});
 time(4000*86400000);s.expire();assert.equal(item.trashedAt,null);assert.equal(item.retainedAt,retained);
 const restored=new Store(dir);assert.equal(restored.item(item.id).retainedAt,retained);assert.equal(restored.item(item.id).pinned,false);
 s.modify('remove',{id:item.id});assert.equal(item.hiddenFromShelf,true);assert.equal(item.trashedAt,null);
}));
test('retaining and inspector details save without pinning and preserve content and organization on recopy',()=>fixture((s,time)=>{
 const item=s.insert('text','Exact value');s.modify('retain',{id:item.id});time(2000);s.modify('details',{id:item.id,name:'Friendly name',note:'Searchable note',text:'Exact value'});
 assert.equal(item.pinned,false);assert.equal(item.retainedAt,1000);assert.equal(item.name,'Friendly name');assert.equal(item.note,'Searchable note');
 time(3000);assert.equal(s.insert('text','Exact value').id,item.id);assert.equal(item.note,'Searchable note');assert.equal(item.name,'Friendly name');assert.equal(item.retainedAt,1000);
 const image=s.insert('image',png);assert.throws(()=>s.modify('details',{ids:[item.id,image.id],name:'Must roll back',text:'Invalid mixed edit'}));assert.equal(s.item(item.id).name,'Friendly name');
}));
test('a blank or padded item name is trimmed so a blank one falls back to the content',()=>fixture(s=>{
 const item=s.insert('text','Quarterly plan\nsecond line');s.modify('details',{id:item.id,name:'   '});assert.equal(item.name,'');
 s.modify('details',{id:item.id,name:'  Padded name \t'});assert.equal(item.name,'Padded name');
}));
test('old pinned and organized records migrate to sticky Saved without changing original dates',()=>fixture((s,time,dir)=>{
 const item=s.insert('text','Legacy saved');s.modify('pin',{id:item.id});delete item.retainedAt;s.persist();time(9000);
 const restored=new Store(dir,{clock:()=>9000}),value=restored.item(item.id);assert.equal(value.retainedAt,1000);assert.equal(value.createdAt,1000);assert.equal(value.updatedAt,1000);
 restored.modify('pin',{id:item.id,value:false});assert.equal(restored.item(item.id).retainedAt,1000);
}));
test('successful copy timestamps do not alter edited or captured dates and failed persistence rolls back',()=>fixture((s,time)=>{
 const item=s.insert('text','Copy metadata');time(5000);s.markCopied([item.id]);assert.equal(item.lastCopiedAt,5000);assert.equal(item.createdAt,1000);assert.equal(item.updatedAt,1000);
 time(6000);const persist=s.persist;s.persist=()=>{throw new Error('Synthetic disk failure');};try{assert.throws(()=>s.markCopied([item.id]),/Synthetic disk failure/);}finally{s.persist=persist;}
 assert.equal(s.item(item.id).lastCopiedAt,5000);
}));
test('shortcut reset removes override while Off remains an explicit disabled binding',()=>fixture(s=>{
 s.modify('setSettings',{patch:{localShortcuts:{down:'X'}}});s.modify('setSettings',{patch:{localShortcuts:{down:''}}});assert.equal(s.data.settings.localShortcuts.down,'');
 s.modify('setSettings',{patch:{localShortcuts:{down:null}}});assert.equal(Object.hasOwn(s.data.settings.localShortcuts,'down'),false);
}));
test('fresh defaults match Mac link capture and system language while existing opt-outs remain respected',()=>fixture((s,_time,dir)=>{
 assert.equal(s.data.settings.captureLinks,true);assert.equal(s.data.settings.fetchLinkMetadata,true);assert.equal(s.data.settings.language,'system');
 s.modify('setSettings',{patch:{captureLinks:false,fetchLinkMetadata:false,language:'ja',libraryListMode:true,librarySidebarVisible:false,libraryInspectorVisible:false,librarySidebarWidth:310,libraryInspectorWidth:390}});
 const restored=new Store(dir);for(const key of ['captureLinks','fetchLinkMetadata','librarySidebarVisible','libraryInspectorVisible'])assert.equal(restored.data.settings[key],false);assert.equal(restored.data.settings.language,'ja');assert.equal(restored.data.settings.librarySidebarWidth,310);
 assert.throws(()=>s.modify('setSettings',{patch:{librarySidebarWidth:2000}}));assert.throws(()=>s.modify('setSettings',{patch:{language:'unsupported'}}));
}));
test('Library column preferences persist partial updates and reject unknown or unsafe sizes atomically',()=>fixture((s,_time,dir)=>{
 s.modify('setSettings',{patch:{libraryListColumns:{title:500}}});assert.equal(s.data.settings.libraryListColumns.title,500);assert.equal(s.data.settings.libraryListColumns.tags,150);
 assert.throws(()=>s.modify('setSettings',{patch:{libraryListColumns:{title:600,tags:1}}}));assert.equal(s.data.settings.libraryListColumns.title,500);
 assert.throws(()=>s.modify('setSettings',{patch:{libraryListColumns:{unknown:150}}}));assert.throws(()=>s.modify('setSettings',{patch:{libraryListColumns:[]}}));assert.equal(new Store(dir).data.settings.libraryListColumns.title,500);
}));

test('fresh global defaults match Mac while old toggle choices and optional-off preferences survive reload',()=>fixture((s,_time,dir)=>{
 assert.equal(s.data.settings.shortcuts.toggle,'Control+Alt+T');assert.equal(s.data.settings.shortcuts.search,'Control+Alt+S');assert.equal(s.data.settings.shortcuts.library,'');assert.equal(s.data.settings.shortcuts.copyLatest,'');
 s.modify('setSettings',{patch:{shortcuts:{toggle:'Control+Alt+Space',library:'Control+Alt+L',copyLatest:'Control+Alt+C'}}});
 const old=JSON.parse(fs.readFileSync(s.file,'utf8'));delete old.settings.shortcuts.library;delete old.settings.shortcuts.copyLatest;fs.writeFileSync(s.file,JSON.stringify(old));
 const restored=new Store(dir);assert.equal(restored.data.settings.shortcuts.toggle,'Control+Alt+Space');assert.equal(restored.data.settings.shortcuts.library,'');assert.equal(restored.data.settings.shortcuts.copyLatest,'');
 restored.modify('setSettings',{patch:{shortcuts:{library:'Control+Alt+L',copyLatest:'Control+Alt+C'}}});assert.equal(new Store(dir).data.settings.shortcuts.library,'Control+Alt+L');restored.modify('setSettings',{patch:{shortcuts:{library:'',copyLatest:''}}});assert.equal(new Store(dir).data.settings.shortcuts.copyLatest,'');assert.throws(()=>restored.modify('setSettings',{patch:{shortcuts:{unknown:'Control+Alt+U'}}}),/Invalid shortcut/);
}));
test('selection lookups keep request order and reject missing items',()=>fixture(s=>{
 const first=s.insert('text','first'),second=s.insert('text','second');assert.deepEqual(s.selected([first.id,second.id]).map(item=>item.id),[first.id,second.id]);
 assert.throws(()=>s.selected([first.id,'00000000-0000-4000-8000-000000000000']),/no longer exists/);
 s.modify('trash',{ids:[first.id]});s.modify('delete',{ids:[first.id]});assert.deepEqual(s.data.items.map(item=>item.id),[second.id]);
}));
test('links differing only by tracking parameters share one item like macOS LinkIdentity.normalized',()=>fixture((s,time)=>{
 const first=s.insert('link','https://example.com/a?id=7&utm_source=news&UTM_Medium=mail');s.modify('pin',{ids:[first.id]});time(2000);
 for(const copy of ['https://example.com/a?id=7','https://example.com/a?fbclid=x&id=7&gclid=y','https://EXAMPLE.com:443/a?utm_campaign=z&id=7']){const again=s.insert('link',copy);assert.equal(again.id,first.id);}
 assert.equal(s.data.items.length,1);assert.equal(s.data.items[0].url,'https://example.com/a?id=7&utm_source=news&UTM_Medium=mail');assert.equal(s.data.items[0].pinned,true);
 assert.notEqual(s.insert('link','https://example.com/a?id=8').id,first.id);assert.notEqual(s.insert('link','https://example.com/a?id=7&ref=x').id,first.id);assert.notEqual(s.insert('link','https://example.com/a?id=7#top').id,first.id);
 assert.equal(s.insert('link','https://example.com/?utm_source=x').id,s.insert('link','https://example.com/').id);assert.equal(s.data.items.length,5);
}));
test('old duplicate links that differ only by tracking parameters merge on the next copy and keep the first stored address, names and notes',()=>fixture((s,time)=>{
 const old=(url,createdAt,fields)=>Object.assign(s.insert('link','https://example.com/seed-'+s.data.items.length),{url,createdAt,updatedAt:createdAt,...fields});
 const first=old('https://example.com/a?utm_source=x',1000,{name:'Reading list',pinned:true,title:'Example',author:'Ann',thumbnailFile:'a'.repeat(64)+'.png'}),second=old('https://example.com/a',2000,{note:'from a friend',tags:['later'],lastCopiedAt:4000}),newest=old('https://example.com/a?fbclid=z',3000,{});
 time(5000);const copy=s.insert('link','https://example.com/a?gclid=q');
 assert.equal(copy.id,newest.id);assert.deepEqual(s.data.items.filter(i=>i.kind==='link'&&!i.trashedAt).map(i=>i.id),[newest.id]);
 // The merged copies stay recoverable in Trash with what they held.
 assert.deepEqual(s.data.items.filter(i=>i.kind==='link'&&i.trashedAt).map(i=>i.id).sort(),[first.id,second.id].sort());
 assert.deepEqual([first.name,first.pinned,second.note,second.tags,first.hiddenFromShelf,second.hiddenFromShelf],['Reading list',true,'from a friend',['later'],true,true]);
 assert.equal(copy.url,first.url);assert.equal(copy.name,'Reading list');assert.equal(copy.note,'from a friend');assert.deepEqual(copy.tags,['later']);assert.equal(copy.pinned,true);assert.equal(copy.lastCopiedAt,5000);
 assert.equal(copy.title,'Example');assert.equal(copy.author,'Ann');assert.equal(copy.thumbnailFile,'a'.repeat(64)+'.png');
}));
test('old duplicate links whose names or notes differ are not merged, so none of them is lost',()=>fixture((s,time)=>{
 const old=(url,createdAt,fields)=>Object.assign(s.insert('link','https://example.com/seed-'+s.data.items.length),{url,createdAt,updatedAt:createdAt,...fields});
 const work=old('https://example.com/a?id=7&utm_source=x',1000,{name:'Work',note:'shared note'}),home=old('https://example.com/a?id=7',2000,{name:'Home',note:'other note'}),newest=old('https://example.com/a?id=7&utm_campaign=y',3000,{note:'shared note'});
 for(const at of [5000,6000]){time(at);const copy=s.insert('link','https://example.com/a?id=7&gclid=q');
  assert.equal(copy.id,newest.id);assert.deepEqual([copy.name,copy.note,copy.url],['Work','shared note',work.url]);
  assert.deepEqual(s.data.items.filter(i=>i.kind==='link'&&!i.trashedAt).map(i=>i.id).sort(),[newest.id,home.id].sort());
  assert.deepEqual(s.data.items.filter(i=>i.kind==='link'&&i.trashedAt).map(i=>i.id),[work.id]);assert.equal(work.trashedAt,5000);
  assert.deepEqual([home.name,home.note,home.url],['Home','other note','https://example.com/a?id=7']);}
}));
test('Name and pin follows macOS nameAndPin: 1-160 characters, 1024 bytes, no control or line separators',()=>fixture(s=>{
 const id=s.insert('text','Synthetic text').id,family='\u{1F468}‍\u{1F469}‍\u{1F467}‍\u{1F466}';
 for(const name of ['',' \n ','x'.repeat(161),'a\nb','a\u0007b','a b','a b','\u{1F600}'.repeat(161),family.repeat(41),'x'.repeat(4097),'a\0b',undefined,42])assert.throws(()=>s.modify('name',{id,name}),{message:'Enter a name (1–160 characters)'});
 assert.equal(s.item(id).pinned,false);assert.equal(s.item(id).name,'');
 s.modify('name',{id,name:'  '+'é'.repeat(80)+'  '});assert.equal(s.item(id).name,'é'.repeat(80));assert.equal(s.item(id).pinned,true);
 s.modify('name',{id,name:'x'.repeat(160)});s.modify('name',{id,name:'\u{1F600}'.repeat(160)});assert.equal(s.item(id).name.length,320);
 s.modify('name',{id,name:' '.repeat(4096)+'Padded'+' '.repeat(8)});assert.equal(s.item(id).name,'Padded');
 s.modify('name',{id,name:'\u0085Ada\u0085'});assert.equal(s.item(id).name,'Ada');
}));
test('opening the Store removes stale .png-/.video- temporaries from a killed process and leaves everything else',()=>fixture((s,_time,dir)=>{
 const id='0f8fad5b-d9cb-469f-a165-70867728950e',media=s.mediaDirectory,stale=['.png-'+id,'.video-'+id],keep=['.png-'+id+'.x','.png-nope','x.png-'+id,'.video-'+id.slice(1)];
 for(const name of [...stale,...keep])fs.writeFileSync(path.join(media,name),'x');
 const dirLike='.png-'+id.replace(/^0/,'1');fs.mkdirSync(path.join(media,dirLike));fs.writeFileSync(path.join(media,dirLike,'inner'),'x');
 let link='';try{fs.symlinkSync(path.join(dir,'library.json'),path.join(media,link='.video-'+id.replace(/^0/,'2')));}catch{link='';}
 const item=s.insert('image',png),reopened=new Store(dir);
 assert.deepEqual(fs.readdirSync(media).sort(),[...keep,dirLike,...(link?[link]:[]),item.imageFile].sort());
 assert.ok(fs.existsSync(path.join(media,dirLike,'inner')));assert.deepEqual(fs.readFileSync(reopened.mediaPath(item.id)),png);
}));
test('link preview metadata stores its thumbnail only while the link still exists',()=>fixture((s,time,dir)=>{
 const files=()=>fs.readdirSync(path.join(dir,'media')),url='https://example.com/a';
 const gone=s.insert('link',url);s.modify('trash',{ids:[gone.id]});assert.equal(s.setLinkMetadata(gone,url,{title:'T',thumbnail:png}),false);assert.deepEqual(files(),[]);assert.equal(gone.title,'');
 const deleted=s.insert('link','https://example.com/b');s.modify('trash',{ids:[deleted.id]});s.modify('delete',{ids:[deleted.id]});assert.equal(s.setLinkMetadata(deleted,deleted.url,{title:'T',thumbnail:png}),false);assert.deepEqual(files(),[]);
 const live=s.insert('link','https://example.com/c');assert.equal(s.setLinkMetadata(live,live.url,{title:'Title',author:'Writer',thumbnail:png}),true);
 assert.equal(live.title,'Title');assert.equal(live.author,'Writer');assert.deepEqual(files(),[live.thumbnailFile]);
 assert.equal(s.setLinkMetadata(live,'https://example.com/other',{title:'X'}),false);assert.equal(live.title,'Title');
}));
test('pin on a mixed selection pins every item and only a fully pinned selection unpins like macOS',()=>fixture(s=>{
 const a=s.insert('text','first pin'),b=s.insert('text','second pin'),pinned=()=>[a,b].map(value=>s.item(value.id).pinned);
 s.modify('pin',{ids:[a.id]});s.modify('pin',{ids:[a.id,b.id]});assert.deepEqual(pinned(),[true,true]);
 s.modify('pin',{ids:[a.id,b.id]});assert.deepEqual(pinned(),[false,false]);
}));
test('a note or edited text over 1 MiB of UTF-8 bytes is refused like on macOS',()=>fixture(s=>{const item=s.insert('text','x');const big='ş'.repeat(600000);assert.throws(()=>s.modify('note',{ids:[item.id],note:big}),/Invalid text/);assert.throws(()=>s.modify('editText',{ids:[item.id],text:big}),/Invalid text/);assert.throws(()=>s.insert('text',big),/Invalid text/);s.modify('note',{ids:[item.id],note:'ş'.repeat(500000)});assert.equal(s.data.items[0].note.length,500000);}));
test('an item can get a 51st tag, like on the Mac',()=>fixture(s=>{const item=s.insert('text','hello');for(let i=1;i<=51;i++)s.modify('tag',{ids:[item.id],tags:[...s.item(item.id).tags,'tag'+i]});assert.equal(s.item(item.id).tags.length,51);}));
test('captured images stop at the macOS 40 MP limit while imported ones keep the larger limit',()=>fixture(s=>{
 const header=(width,height)=>{const bytes=Buffer.from(png);bytes.writeUInt32BE(width,16);bytes.writeUInt32BE(height,20);return bytes;};
 assert.equal(s.insert('image',header(8000,5000)).kind,'image');
 assert.throws(()=>s.insert('image',header(8000,6000)),/Image is too large/);
 assert.equal(s.insert('image',header(8000,6000),{fullSize:true}).kind,'image');
 assert.throws(()=>s.insert('image',header(10000,8001),{fullSize:true}),/Image is too large/);
 const padded=Buffer.concat([header(100,100),Buffer.alloc(33*1024*1024)]);
 assert.throws(()=>s.insert('image',padded),/Invalid PNG image/);
 assert.equal(s.insert('image',padded,{fullSize:true}).kind,'image');
}));
test('a Library inspector title over 200 characters is saved like on the Mac',()=>fixture(s=>{const item=s.insert('text','hello'),title='Quarterly planning notes '.repeat(10).trim();assert.equal(title.length,249);s.modify('details',{ids:[item.id],id:item.id,name:title});assert.equal(s.item(item.id).name,title);assert.throws(()=>s.modify('details',{ids:[item.id],id:item.id,name:'ş'.repeat(600000)}),/Invalid text/);assert.equal(s.item(item.id).name,title);}));

test('renaming a tag to the name it already has changes nothing and keeps Trash undo',()=>fixture(s=>{
 const item=s.insert('text','tagged');s.modify('tag',{ids:[item.id],tags:['urgent']});s.modify('trashUndoably',{ids:[item.id]});
 let persisted=0;const persist=s.persist.bind(s);s.persist=()=>{persisted++;return persist();};
 s.modify('renameTag',{tag:'urgent',name:'#urgent'});s.modify('renameTag',{tag:'urgent',name:'urgent'});
 assert.equal(persisted,0);assert.deepEqual(s.item(item.id).tags,['urgent']);
 s.modify('undoTrash');assert.equal(s.item(item.id).trashedAt,null);persisted=0;
 s.modify('renameTag',{tag:'urgent',name:'Urgent'});assert.equal(persisted,1);assert.deepEqual(s.item(item.id).tags,['Urgent']);
}));
test('system screenshot watching is on by default, takes only booleans and survives other settings changes and a reload',()=>fixture((s,_clock,dir)=>{assert.equal(s.data.settings.watchSystemScreenshots,true);for(const value of ['false',0,null,[],{}])assert.throws(()=>s.modify('setSettings',{patch:{watchSystemScreenshots:value}}),/Invalid preference/);assert.equal(s.data.settings.watchSystemScreenshots,true);s.modify('setSettings',{patch:{watchSystemScreenshots:false}});s.modify('setSettings',{patch:{sounds:true,watchFolders:[path.join(dir,'shots')]}});assert.equal(s.data.settings.watchSystemScreenshots,false);assert.equal(new Store(dir).data.settings.watchSystemScreenshots,false);const saved=JSON.parse(fs.readFileSync(s.file,'utf8'));delete saved.settings.watchSystemScreenshots;fs.writeFileSync(s.file,JSON.stringify(saved));assert.equal(new Store(dir).data.settings.watchSystemScreenshots,true,'a library saved before the setting existed starts with it on');}));
