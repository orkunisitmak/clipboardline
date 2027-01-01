'use strict';
// Drives the shipped watched-folder path with real file-system events. Imports
// use the actual Store, so an unreadable image fails exactly where it would.
const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const os=require('node:os');const path=require('node:path');const vm=require('node:vm');
const {Store}=require('../lib/model.cjs');const {FolderWatchers,IMPORT_FAILED}=require('../lib/folder-watchers.cjs');
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==','base64');
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(check,timeout=5000){const end=Date.now()+timeout;while(Date.now()<end){if(check())return;await sleep(20);}assert.fail('Timed out waiting for the watched folder');}
async function fixture(run,{closing=()=>false,failImport=null}={}){
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'clipboardline-watch-')),folder=path.join(directory,'Watched'),store=new Store(path.join(directory,'data'));fs.mkdirSync(folder);
 const notices=[],imported=[],watchers=new FolderWatchers({delay:150,closing,notify:message=>notices.push(message),imported:record=>imported.push(record.id),
  importFile:file=>{if(failImport)throw failImport;const stat=fs.lstatSync(file);if(!stat.isFile())throw new Error('Select a regular file.');return store.insert('image',fs.readFileSync(file));}});
 try{return await run({directory,folder,store,notices,imported,watchers});}finally{watchers.close();fs.rmSync(directory,{recursive:true,force:true});}
}

test('an unreadable image dropped into a watched folder shows the shared failure notice once',()=>fixture(async({folder,store,notices,imported,watchers})=>{
 watchers.configure([folder]);fs.writeFileSync(path.join(folder,'broken.png'),'not a png');fs.appendFileSync(path.join(folder,'broken.png'),' still writing');
 await until(()=>notices.length);await sleep(300);
 assert.deepEqual(notices,[IMPORT_FAILED]);assert.deepEqual(imported,[]);assert.equal(store.data.items.length,0);
 // Reading the file reports a change on Windows; content that cannot import is not tried again.
 watchers.changed(folder,'broken.png');await sleep(400);assert.deepEqual(notices,[IMPORT_FAILED]);
 const context={window:{}};vm.createContext(context);vm.runInContext(fs.readFileSync(path.join(__dirname,'../locales.js'),'utf8'),context);
 assert.equal(context.window.clipboardLineTranslations.tr[IMPORT_FAILED],'Dosya okunamadı veya güvenli biçimde kaydedilemedi');
}));

test('a valid image is imported and an unrelated file is ignored without a notice',()=>fixture(async({folder,store,notices,imported,watchers})=>{
 watchers.configure([folder]);fs.writeFileSync(path.join(folder,'notes.txt'),'not watched');fs.writeFileSync(path.join(folder,'shot.png'),png);
 await until(()=>imported.length);await sleep(300);
 assert.deepEqual(notices,[]);assert.deepEqual(imported,[store.data.items[0].id]);assert.equal(store.data.items.length,1);
}));

test('a file removed before its debounced import produces no notice and no item',()=>fixture(async({folder,store,notices,imported,watchers})=>{
 watchers.configure([folder]);const file=path.join(folder,'temporary.png');fs.writeFileSync(file,png);fs.unlinkSync(file);
 await sleep(700);assert.deepEqual(notices,[]);assert.deepEqual(imported,[]);assert.equal(store.data.items.length,0);
}));

test('ENOENT from the library while the source still exists is still reported',()=>fixture(async({folder,notices,imported,watchers})=>{
 watchers.configure([folder]);fs.writeFileSync(path.join(folder,'shot.png'),png);
 await until(()=>notices.length);await sleep(300);assert.deepEqual(notices,[IMPORT_FAILED]);assert.deepEqual(imported,[]);
},{failImport:Object.assign(new Error('ENOENT: managed media directory is missing'),{code:'ENOENT'})}));

test('folders that cannot be watched are skipped like macOS and the rest keep working',()=>fixture(async({directory,folder,notices,imported,watchers})=>{
 const file=path.join(directory,'plain-file');fs.writeFileSync(file,'x');
 watchers.configure([path.join(directory,'Missing'),file,folder]);assert.deepEqual(notices,[]);
 fs.writeFileSync(path.join(folder,'shot.png'),png);await until(()=>imported.length);assert.deepEqual(notices,[]);
}));

test('reconfiguring cancels pending imports and quitting suppresses notices',async()=>{
 await fixture(async({folder,notices,imported,watchers})=>{watchers.configure([folder]);fs.writeFileSync(path.join(folder,'late.png'),png);await sleep(50);watchers.configure([]);await sleep(500);assert.deepEqual(imported,[]);assert.deepEqual(notices,[]);});
 let quitting=false;
 await fixture(async({folder,notices,watchers})=>{watchers.configure([folder]);fs.writeFileSync(path.join(folder,'broken.png'),'bad');quitting=true;await sleep(600);assert.deepEqual(notices,[]);},{closing:()=>quitting});
});

test('a pending import survives a reconfigure while its folder stays watched and an event after close arms nothing',()=>fixture(async({directory,folder,notices,imported,watchers})=>{
 const other=path.join(directory,'Other');fs.mkdirSync(other);
 watchers.configure([folder,other]);fs.writeFileSync(path.join(folder,'kept.png'),png);fs.writeFileSync(path.join(other,'dropped.png'),png);await until(()=>watchers.timers.has(path.join(folder,'kept.png')));
 watchers.configure([folder]);await until(()=>imported.length);await sleep(400);
 assert.equal(imported.length,1);assert.deepEqual(notices,[]);
 watchers.close();watchers.changed(folder,'late.png');await sleep(400);assert.equal(imported.length,1);assert.equal(watchers.timers.size,0);
}));

// Windows reports a read (last-access update) or an attribute change as a change event. Replay that event
// directly so the check does not depend on whether this machine updates last-access times.
test('an event that leaves an imported file unchanged does not import it again, and a rewrite does',()=>fixture(async({folder,store,notices,imported,watchers})=>{
 const file=path.join(folder,'shot.png');watchers.configure([folder]);fs.writeFileSync(file,png);
 await until(()=>imported.length);await sleep(300);assert.equal(imported.length,1);
 fs.readFileSync(file);watchers.changed(folder,'shot.png');await sleep(400);
 assert.equal(imported.length,1);assert.deepEqual(notices,[]);
 fs.writeFileSync(file,Buffer.concat([png,Buffer.from('rewritten')]));
 await until(()=>imported.length===2);assert.deepEqual(notices,[]);
 fs.unlinkSync(file);await sleep(400);fs.writeFileSync(file,png);
 await until(()=>imported.length===3);assert.deepEqual(notices,[]);assert.equal(store.data.items.length,2);
}));

test('an import that could not open the file is tried again on the next event even when the file is unchanged',()=>fixture(async({folder,notices,imported,watchers})=>{
 const importFile=watchers.importFile;let busy=true;
 watchers.importFile=file=>{if(busy){busy=false;throw Object.assign(new Error('EBUSY: resource busy or locked'),{code:'EBUSY',path:file});}return importFile(file);};
 watchers.configure([folder]);fs.writeFileSync(path.join(folder,'shot.png'),png);
 await until(()=>notices.length);await sleep(300);assert.deepEqual(notices,[IMPORT_FAILED]);assert.deepEqual(imported,[]);
 watchers.changed(folder,'shot.png');await until(()=>imported.length);assert.equal(imported.length,1);assert.deepEqual(notices,[IMPORT_FAILED]);
}));

test('the same file removed and copied back within the debounce is imported again',()=>fixture(async({directory,folder,notices,imported,watchers})=>{
 // A copy keeps the source's size and write time, and NTFS gives it the old creation time back.
 const source=path.join(directory,'source.png'),file=path.join(folder,'shot.png');fs.writeFileSync(source,png);
 watchers.configure([folder]);fs.copyFileSync(source,file);await until(()=>imported.length);await sleep(300);const before=fs.statSync(file);
 fs.unlinkSync(file);fs.copyFileSync(source,file);const after=fs.statSync(file);assert.equal(after.size+':'+after.mtimeMs,before.size+':'+before.mtimeMs);
 await until(()=>imported.length===2);await sleep(300);assert.equal(imported.length,2);assert.deepEqual(notices,[]);
}));

test('FolderWatchers skips symlinked directories and cancels pending timers if replaced by a symlink',async()=>{
 const watched=[];let symlinked=false,imports=0;
 const watchers=new FolderWatchers({
  delay:100,
  importFile:async()=>{imports++;},imported:()=>{},notify:()=>{},
  watch:(folder)=>{watched.push(folder);return{on(){},close(){}};},
  stat:folder=>({isDirectory:()=>true,isSymbolicLink:()=>folder.endsWith('symlink-dir')||(symlinked&&folder.endsWith('real-dir'))})
 });
 assert.equal(new FolderWatchers({importFile:()=>{},imported:()=>{},notify:()=>{}}).stat,fs.lstatSync);
 const warnings=[];const originalWarn=console.warn;console.warn=(...args)=>warnings.push(args.join(' '));
 try{
  watchers.configure(['C:\\watch\\symlink-dir','C:\\watch\\real-dir']);
  assert.deepEqual(watched,['C:\\watch\\real-dir']);
  assert.ok(warnings.some(line=>line.includes('symlink-dir')&&line.includes('symbolic link')),'skipped symlink folder must be logged');
  watchers.changed('C:\\watch\\real-dir','pending.png');
  assert.equal(watchers.timers.size,1);
  symlinked=true;
  watchers.configure(['C:\\watch\\real-dir']);
  assert.equal(watchers.timers.size,0);
  await sleep(200);
  assert.equal(imports,0);
  watchers.close();
 }finally{console.warn=originalWarn;}
});

test('FolderWatchers keeps pending timers across transient watch/stat errors while still dropping removed folders',async()=>{
 let failWatch=false,failStat=false;const imports=[];
 const watchers=new FolderWatchers({
  delay:80,
  importFile:async file=>{imports.push(file);},imported:()=>{},notify:()=>{},
  watch:()=>{if(failWatch)throw new Error('EBUSY transient');return{on(){},close(){}};},
  stat:()=>{if(failStat)throw new Error('EACCES transient');return{isDirectory:()=>true,isSymbolicLink:()=>false};}
 });
 const originalWarn=console.warn;console.warn=()=>{};
 try{
  watchers.configure(['C:\\watch\\flaky']);
  watchers.changed('C:\\watch\\flaky','one.png');
  failWatch=true;
  watchers.configure(['C:\\watch\\flaky']);
  assert.equal(watchers.timers.size,1,'pending timer must survive transient watch error');
  await until(()=>imports.length===1);

  failWatch=false;
  watchers.configure(['C:\\watch\\flaky']);
  watchers.changed('C:\\watch\\flaky','two.png');
  failStat=true;
  watchers.configure(['C:\\watch\\flaky']);
  assert.equal(watchers.timers.size,1,'pending timer must survive transient stat error');
  await until(()=>imports.length===2);

  watchers.changed('C:\\watch\\flaky','three.png');
  watchers.configure([]);
  assert.equal(watchers.timers.size,0,'pending timer must be canceled when folder is removed');
 }finally{watchers.close();console.warn=originalWarn;}
});

test('FolderWatchers caches symlinked file metadata so repeated change events report once',async()=>{
 const notices=[];let attempts=0,isLink=true;
 const watchers=new FolderWatchers({
  delay:60,
  importFile:async()=>{attempts++;if(isLink)throw new Error('Select a regular file.');},
  imported:()=>{},notify:message=>notices.push(message),
  watch:()=>({on(){},close(){}}),
  stat:target=>target.endsWith('watched')
   ?{isDirectory:()=>true,isSymbolicLink:()=>false}
   :{isFile:()=>!isLink,isSymbolicLink:()=>isLink,size:12,mtimeMs:100}
 });
 const originalWarn=console.warn;console.warn=()=>{};
 try{
  watchers.configure(['C:\\watch\\watched']);
  watchers.changed('C:\\watch\\watched','shot.png');
  await until(()=>notices.length===1);
  watchers.changed('C:\\watch\\watched','shot.png');
  await sleep(160);
  assert.equal(attempts,1,'unchanged symlink must not re-alert on repeated change events');
  assert.deepEqual(notices,[IMPORT_FAILED]);
  isLink=false;
  watchers.changed('C:\\watch\\watched','shot.png');
  await until(()=>attempts===2);
  assert.deepEqual(notices,[IMPORT_FAILED],'replacing symlink with a regular file of same size/mtime must import');
 }finally{watchers.close();console.warn=originalWarn;}
});
