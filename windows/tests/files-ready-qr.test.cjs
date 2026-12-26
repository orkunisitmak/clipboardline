'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {Store,plainURL,linkIdentity}=require('../lib/model.cjs');
const {readClipboardContent}=require('../lib/clipboard-policy.cjs');
const {filePaths,fileDetails}=require('../lib/file-cards.cjs');
const {DragFiles}=require('../lib/drag-files.cjs');
const {exportCopies}=require('../lib/export-copies.cjs');
const {statusSummary}=require('../lib/status-summary.cjs');
const {decodeQR}=require('../lib/qr.cjs');
const {qrLinks,readQR}=require('../lib/qr-links.cjs');
// Synthetic codes made by an independent encoder (Core Image); each row is one base-36 number.
const codes=require('./fixtures/qr-codes.json').map(code=>({...code,rows:code.rows.map(row=>[...row].reduce((sum,digit)=>sum*36n+BigInt(parseInt(digit,36)),0n).toString(2).slice(1))}));

async function fixture(run){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'clipboardline-files-'));let now=1000;
 try{const store=new Store(path.join(root,'store'),{clock:()=>now});return await run({root,store,time:value=>{now=value;},file:(name,body='Synthetic')=>{const file=path.join(root,name);fs.writeFileSync(file,body);return file;}});}
 finally{fs.rmSync(root,{recursive:true,force:true});}
}
const live=(store,kind)=>store.data.items.filter(item=>item.kind===kind&&!item.trashedAt&&!item.hiddenFromShelf).sort((a,b)=>b.createdAt-a.createdAt);

test('copied files keep their location, order and organization and never touch the originals',()=>fixture(({store,time,file})=>{
 const a=file('Report.pdf'),b=file('Notes.txt'),c=file('Photo.raw');
 const [first]=store.insertFiles([a,b]);assert.deepEqual(live(store,'file').map(item=>item.path),[a,b],'the first copied file is first');
 store.modify('name',{id:first.id,name:'Budget'});time(2000);store.insertFiles([c]);time(3000);
 const [again]=store.insertFiles([a]);assert.equal(again.id,first.id);assert.equal(again.name,'Budget');assert.equal(again.pinned,true);
 assert.deepEqual(live(store,'file').map(item=>item.path),[a,c,b]);assert.equal(store.data.items.length,3);
 const other=live(store,'file').find(item=>item.path===b);store.modify('trash',{ids:[other.id]});store.modify('delete',{ids:[other.id],confirmed:{[other.id]:String(other.trashedAt)+':'+(other.trashRevision||'')}});
 assert.equal(store.data.items.some(item=>item.path===b),false);assert.equal(fs.readFileSync(b,'utf8'),'Synthetic');
}));
test('a file copy accepts only absolute locations, once each and at most one hundred',()=>{
 const here=path.join(os.tmpdir(),'synthetic.pdf');assert.deepEqual(filePaths([here,here,'relative.pdf','',null,here+'\0']),[here]);
 assert.equal(filePaths(Array.from({length:140},(_,index)=>path.join(os.tmpdir(),index+'.pdf'))).length,100);assert.deepEqual(filePaths('x'),[]);
});
test('ready texts stay on the shelf through copies, unpin, take down and expiry until they are released',()=>fixture(({store,time})=>{
 const ready=store.insert('text','Synthetic thanks');store.modify('ready',{ids:[ready.id],value:true});
 assert.ok(Number.isFinite(store.item(ready.id).readyAt));assert.equal(store.item(ready.id).pinned,true);
 time(2000);const again=store.insert('text','\nSynthetic thanks\n');assert.equal(again.text,'Synthetic thanks','the wording is fixed');assert.ok(again.readyAt!=null);
 store.modify('pin',{ids:[again.id],value:false});assert.equal(store.item(again.id).pinned,true);
 assert.throws(()=>store.modify('remove',{ids:[again.id]}),/Ready texts stay on the shelf/);
 const plain=store.insert('text','Synthetic plain');store.modify('remove',{ids:[again.id,plain.id]});assert.ok(store.item(plain.id).trashedAt);assert.equal(store.item(again.id).trashedAt,null);
 time(2000+400*86400000);store.expire(false);assert.equal(store.item(again.id).trashedAt,null);
 store.modify('ready',{ids:[again.id],value:false});assert.equal(store.item(again.id).readyAt,undefined);assert.equal(store.item(again.id).pinned,true);
 store.modify('remove',{ids:[again.id]});assert.equal(store.item(again.id).hiddenFromShelf,true);
 const link=store.insert('link','https://example.com/');assert.throws(()=>store.modify('ready',{ids:[link.id]}),/Select a text item first/);
}));
test('files and ready texts survive a restart, and file capture is off by default',()=>fixture(({root,store,file})=>{
 assert.equal(store.data.settings.captureFiles,false);assert.equal(store.data.settings.qrLinks,true);assert.deepEqual(store.data.settings.visibleKinds,['image','text','link']);
 const location=file('Plan.pdf');store.insertFiles([location]);const text=store.insert('text','Synthetic ready');store.modify('ready',{ids:[text.id],value:true});
 const next=new Store(path.join(root,'store'),{clock:()=>5000});assert.equal(live(next,'file')[0].path,location);assert.ok(next.item(text.id).readyAt!=null);
}));

const marker=Buffer.from('synthetic-own-marker');
function board(values,{files=[],change=false}={}){
 let sequence=10,asked=0;const entries=values.map(value=>({types:Object.keys(value),getType:async type=>new Blob([value[type]])}));
 return{get asked(){return asked;},read:()=>readClipboardContent({clipboard:{read:async()=>entries},sequence:async()=>sequence,marker,plainURL,readFiles:async()=>{asked++;if(change)sequence++;return files;}})};
}
test('a file copy is admitted as files, and private, plain or raced copies are not',async()=>{
 const files=[path.join(os.tmpdir(),'a.pdf'),path.join(os.tmpdir(),'b.pdf')];
 for(const values of [[{'text/uri-list':'file:///a.pdf\r\nfile:///b.pdf'}],[{}]]){const result=await board(values,{files}).read();assert.equal(result.kind,'file');assert.deepEqual(result.value,files);}
 const text=board([{'text/plain':'Synthetic text'}],{files});assert.equal((await text.read()).kind,'text');assert.equal(text.asked,0);
 const hidden=board([{'text/uri-list':'file:///a.pdf','org.nspasteboard.ConcealedType':''}],{files});assert.equal(await hidden.read(),null);assert.equal(hidden.asked,0);
 assert.equal((await board([{'text/uri-list':'file:///a.pdf'}],{files,change:true}).read()).raced,true);
 assert.equal((await board([{'text/uri-list':'https://example.com/a','text/plain':'https://example.com/a'}]).read()).kind,'link','a copied address without files is still a link');
});
test('file cards report size, folders and missing files, and a failed picture is not an error',()=>fixture(async({root,file})=>{
 const location=file('Five.txt','12345');assert.deepEqual(await fileDetails(location,{picture:async()=>'data:image/png;base64,AAAA'}),{missing:false,folder:false,bytes:5,image:'data:image/png;base64,AAAA'});
 assert.deepEqual(await fileDetails(location,{picture:async()=>{throw new Error('Synthetic');}}),{missing:false,folder:false,bytes:5});
 assert.deepEqual(await fileDetails(root),{missing:false,folder:true});assert.deepEqual(await fileDetails(path.join(root,'gone')),{missing:true});
}));
test('dragging or exporting a file card hands over the file itself',()=>fixture(async({root,file})=>{
 const location=file('Synthetic report.pdf','body'),item={id:'00000000-0000-4000-8000-000000000001',kind:'file',path:location,name:'',title:''};
 const drag=new DragFiles(path.join(root,'drag'));assert.deepEqual(drag.prepare([item],()=>'').files,[location]);drag.dispose();assert.ok(fs.existsSync(location));
 assert.throws(()=>drag.prepare([{...item,path:path.join(root,'gone.pdf')}],()=>''),/moved or deleted/);
 const target=path.join(root,'out');fs.mkdirSync(target);await exportCopies([item],target,{mediaPath:()=>''});assert.deepEqual(fs.readdirSync(target),['Synthetic report.pdf']);assert.equal(fs.readFileSync(path.join(target,'Synthetic report.pdf'),'utf8'),'body');
}));
test('the tray names files only while files hang',()=>{
 const settings={language:'tr',visibleKinds:['image','text','link','file']};
 const summary=statusSummary({items:[{kind:'image'},{kind:'file'},{kind:'file'}],settings});assert.equal(summary.count,3);assert.equal(summary.files,2);assert.equal(summary.description,'İpte 1 görsel · 0 metin · 0 link · 2 dosya');
 assert.equal(statusSummary({items:[{kind:'image'}],settings}).description,'Askılarda 1 görsel · 0 metin · 0 link');
});

let seed=7;const random=()=>(seed=(seed*1103515245+12345)&0x7fffffff)/0x7fffffff;
function draw(rows,{scale=5,angle=0,invert=false,noise=0,shade=0,pad=40}={}){
 const n=rows.length,side=Math.ceil(n*scale*(angle?1.45:1.1))+pad*2,data=new Uint8Array(side*side),c=Math.cos(angle),s=Math.sin(angle);
 for(let y=0;y<side;y++)for(let x=0;x<side;x++){let sum=0;
  for(const [ox,oy]of[[.25,.25],[.75,.25],[.25,.75],[.75,.75]]){const u=x+ox-side/2,v=y+oy-side/2,mx=Math.floor((u*c+v*s)/scale+n/2),my=Math.floor((-u*s+v*c)/scale+n/2);sum+=(rows[my]?.[mx]==='1')!==invert?20:235;}
  data[y*side+x]=Math.max(0,Math.min(255,sum/4*(1-shade*x/side)+(random()-.5)*noise));}
 return{data,width:side,height:side};
}
test('QR codes are read across versions, sizes, angles, inversion, noise and uneven light',()=>{
 assert.equal(codes.length,7);
 for(const code of codes)assert.deepEqual(decodeQR(draw(code.rows,{scale:4})),[code.text],code.version+code.level);
 const code=codes.find(value=>value.version===7);
 for(const [name,options]of Object.entries({small:{scale:2},turned:{angle:.5},upsideDown:{angle:Math.PI},inverted:{invert:true},noisy:{noise:70},shaded:{shade:.6}}))assert.deepEqual(decodeQR(draw(code.rows,options)),[code.text],name);
});
test('damage within the error correction is repaired, and pictures without a code give nothing',()=>{
 const code=codes.find(value=>value.version===8),rows=code.rows.map((row,y)=>y>=22&&y<28?row.slice(0,22)+'1'.repeat(6)+row.slice(28):row);
 assert.deepEqual(decodeQR(draw(rows)),[code.text]);
 const data=new Uint8Array(300*300);for(let i=0;i<data.length;i++)data[i]=random()*255;
 assert.deepEqual(decodeQR({data,width:300,height:300}),[]);assert.deepEqual(decodeQR({data:new Uint8Array(100).fill(255),width:10,height:10}),[]);
});
test('the worker reads a transparent bitmap and only web addresses become links',async()=>{
 const code=codes[0],image=draw(code.rows),bitmap=Buffer.alloc(image.data.length*4);
 // Dark modules on a transparent background, as many exported codes are.
 for(let i=0;i<image.data.length;i++)bitmap[i*4+3]=image.data[i]<128?255:0;
 assert.deepEqual(await readQR({bitmap,width:image.width,height:image.height}),[code.text]);
 const links=qrLinks(['WIFI:T:WPA;S:Synthetic;P:secret;;','https://example.com/a?utm_source=x','https://example.com/a','mailto:a@example.com','GB82WEST12345698765432','otpauth://totp/x?secret=ABC',...Array.from({length:9},(_,index)=>'https://example.com/'+index)],{plainURL,identity:linkIdentity});
 assert.deepEqual(links,['https://example.com/a?utm_source=x','https://example.com/0','https://example.com/1','https://example.com/2','https://example.com/3']);
});
