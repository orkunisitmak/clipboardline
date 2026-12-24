'use strict';

const assert=require('node:assert/strict');
const {test}=require('node:test');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {Store}=require('../lib/model.cjs');
const {captureOrder,clipboardChangedSince,copyNewCapture,ownCopySequence,recopyEditedCapture,PASTE_SETTLE_MS}=require('../lib/capture-copy.cjs');

const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==','base64');
function fixture(fn){const dir=fs.mkdtempSync(path.join(os.tmpdir(),'clipboardline-capture-copy-'));return Promise.resolve().then(()=>fn(new Store(dir,{clock:()=>1000}),dir)).finally(()=>fs.rmSync(dir,{recursive:true,force:true}));}
function arrive(store,item,written,pasting=false,write=async selected=>{written.push(selected.map(entry=>entry.id));}){return copyNewCapture({settings:store.data.settings,item,items:store.data.items,write,pasting,warn:()=>{}});}

test('copy new screenshots is off by default, validated and kept across restart like macOS',()=>fixture((s,dir)=>{
  assert.equal(s.data.settings.copyNewCaptures,false);
  assert.throws(()=>s.modify('setSettings',{patch:{copyNewCaptures:'yes'}}),/Invalid preference/);
  s.modify('setSettings',{patch:{copyNewCaptures:true}});
  assert.equal(new Store(dir).data.settings.copyNewCaptures,true);
}));

test('a new screenshot is copied only while the setting is on',()=>fixture(async s=>{
  const written=[];
  const first=s.insert('image',png);
  assert.equal(await arrive(s,first,written),false);
  assert.deepEqual(written,[]);
  s.modify('setSettings',{patch:{copyNewCaptures:true}});
  const second=s.insert('image',Buffer.concat([png,Buffer.from([1])]));
  assert.equal(await arrive(s,second,written),true);
  assert.deepEqual(written,[[second.id]]);
}));

test('recordings, text files and items removed before the copy leave the clipboard alone',()=>fixture(async s=>{
  s.modify('setSettings',{patch:{copyNewCaptures:true}});
  const written=[];
  const text=s.insert('text','notes.txt contents');
  const image=s.insert('image',png);
  s.modify('trash',{ids:[image.id]});
  assert.equal(await arrive(s,text,written),false);
  assert.equal(await arrive(s,image,written),false);
  const recording=s.insert('image',Buffer.concat([png,Buffer.from([2])]));recording.recording=true;
  assert.ok(s.data.items.includes(recording));
  assert.equal(await arrive(s,recording,written),false);
  assert.deepEqual(written,[]);
}));

test('a failed copy is reported to the user and does not stop the capture from hanging',()=>fixture(async s=>{
  s.modify('setSettings',{patch:{copyNewCaptures:true}});
  const image=s.insert('image',png),warnings=[];
  const notices=[];
  const copied=await copyNewCapture({settings:s.data.settings,item:image,items:s.data.items,write:async()=>{throw new Error('Clipboard busy');},warn:(...args)=>warnings.push(args.join(' ')),failed:async text=>{await Promise.resolve();notices.push(text);}});
  assert.equal(copied,false);
  assert.deepEqual(warnings,['New capture copy error: Clipboard busy']);
  assert.deepEqual(notices,['The new screenshot was not copied'],'The user hears that the capture did not reach the clipboard');
  assert.ok(s.data.items.includes(image));
}));

test('a capture during a direct paste, or just after it, hangs without replacing what is being pasted',()=>fixture(async s=>{
  s.modify('setSettings',{patch:{copyNewCaptures:true}});
  const written=[];
  const during=s.insert('image',png);
  assert.equal(await arrive(s,during,written,true),false);
  assert.deepEqual(written,[]);
  assert.ok(s.data.items.includes(during));
  const later=s.insert('image',Buffer.concat([png,Buffer.from([3])]));
  assert.equal(await arrive(s,later,written,false),true);
  assert.deepEqual(written,[[later.id]]);
  assert.equal(PASTE_SETTLE_MS,1000,'Matches the macOS settle time after a direct paste');
}));

test('an earlier capture whose shelves open last does not replace a later copied one',()=>fixture(async s=>{
  s.modify('setSettings',{patch:{copyNewCaptures:true}});
  const order=captureOrder(),written=[],write=async selected=>{written.push(selected.map(entry=>entry.id));};
  const copy=(item,turn)=>copyNewCapture({settings:s.data.settings,item,items:s.data.items,write,order,turn,warn:()=>{}});
  const first=s.insert('image',png),firstTurn=order.arrive();
  const second=s.insert('image',Buffer.concat([png,Buffer.from([1])])),secondTurn=order.arrive();
  assert.equal(await copy(second,secondTurn),true);
  assert.equal(await copy(first,firstTurn),false);
  assert.deepEqual(written,[[second.id]]);
  const recording=s.insert('image',Buffer.concat([png,Buffer.from([2])]));recording.recording=true;
  const third=s.insert('image',Buffer.concat([png,Buffer.from([3])])),thirdTurn=order.arrive(),recordingTurn=order.arrive();
  assert.equal(await copy(recording,recordingTurn),false);
  assert.equal(await copy(third,thirdTurn),true,'a later capture that was not copied does not hold back an earlier one');
  assert.deepEqual(written,[[second.id],[third.id]]);
}));

test('an earlier capture waits for a later copy that is still reading the clipboard back, then stays off it',()=>fixture(async s=>{
  s.modify('setSettings',{patch:{copyNewCaptures:true}});
  const order=captureOrder(),clipboard=[];let readBack;
  const held=new Promise(resolve=>{readBack=resolve;});
  // Like writeClipboard: the clipboard changes first, the call resolves after the read-back.
  const write=async selected=>{clipboard.push(selected[0].id);if(clipboard.length===1)await held;};
  const copy=(item,turn)=>copyNewCapture({settings:s.data.settings,item,items:s.data.items,write,order,turn,warn:()=>{}});
  const first=s.insert('image',png),firstTurn=order.arrive();
  const second=s.insert('image',Buffer.concat([png,Buffer.from([1])])),secondTurn=order.arrive();
  const later=copy(second,secondTurn);
  await new Promise(setImmediate);
  assert.deepEqual(clipboard,[second.id]);
  const earlier=copy(first,firstTurn);
  await new Promise(setImmediate);
  assert.deepEqual(clipboard,[second.id],'the earlier capture must not write while the later one reads back');
  readBack();
  assert.equal(await later,true);
  assert.equal(await earlier,false);
  assert.deepEqual(clipboard,[second.id]);
}));

test('a later copy that fails does not hold back an earlier capture queued behind it',()=>fixture(async s=>{
  s.modify('setSettings',{patch:{copyNewCaptures:true}});
  const order=captureOrder(),clipboard=[],notices=[];
  const write=async selected=>{if(clipboard.length===0&&selected[0].id===second.id){clipboard.push('failed');throw new Error('busy');}clipboard.push(selected[0].id);};
  const first=s.insert('image',png),firstTurn=order.arrive();
  const second=s.insert('image',Buffer.concat([png,Buffer.from([1])])),secondTurn=order.arrive();
  const copy=(item,turn)=>copyNewCapture({settings:s.data.settings,item,items:s.data.items,write,order,turn,warn:()=>{},failed:text=>notices.push(text)});
  const [later,earlier]=await Promise.all([copy(second,secondTurn),copy(first,firstTurn)]);
  assert.equal(later,false);
  assert.equal(earlier,true);
  assert.deepEqual(clipboard,['failed',first.id]);
  assert.deepEqual(notices,['The new screenshot was not copied']);
}));

test('a paste that starts while a capture copy waits its turn keeps the clipboard',()=>fixture(async s=>{
  s.modify('setSettings',{patch:{copyNewCaptures:true}});
  const order=captureOrder(),clipboard=[];let pasting=false,readBack;
  const held=new Promise(resolve=>{readBack=resolve;});
  const write=async selected=>{clipboard.push(selected[0].id);if(clipboard.length===1)await held;};
  const copy=(item,turn)=>copyNewCapture({settings:s.data.settings,item,items:s.data.items,write,order,turn,pasting:()=>pasting,warn:()=>{}});
  const first=s.insert('image',png),firstTurn=order.arrive();
  const second=s.insert('image',Buffer.concat([png,Buffer.from([1])])),secondTurn=order.arrive();
  const earlier=copy(first,firstTurn);
  await new Promise(setImmediate);
  const later=copy(second,secondTurn);
  pasting=true;readBack();
  assert.equal(await earlier,true);
  assert.equal(await later,false,'the paste started before this copy got its turn');
  assert.deepEqual(clipboard,[first.id]);
}));

test('a copy the user makes after a capture arrives is not replaced by that capture',()=>fixture(async s=>{
  s.modify('setSettings',{patch:{copyNewCaptures:true}});
  const order=captureOrder(),written=[],notices=[];let changed=true;
  const write=async selected=>{written.push(selected[0].id);};
  const copy=item=>copyNewCapture({settings:s.data.settings,item,items:s.data.items,write,order,turn:order.arrive(),clipboardChanged:async()=>changed,warn:()=>{},failed:text=>notices.push(text)});
  const first=s.insert('image',png);
  assert.equal(await copy(first),false);
  assert.deepEqual(written,[]);
  assert.deepEqual(notices,[],'keeping the user\'s own copy is not a failure');
  changed=false;
  const second=s.insert('image',Buffer.concat([png,Buffer.from([1])]));
  assert.equal(await copy(second),true);
  const third=s.insert('image',Buffer.concat([png,Buffer.from([2])]));
  const unknown=await copyNewCapture({settings:s.data.settings,item:third,items:s.data.items,write,order,turn:order.arrive(),clipboardChanged:async()=>{throw new Error('monitor unavailable');},warn:()=>{},failed:text=>notices.push(text)});
  assert.equal(unknown,false,'an unknown clipboard state skips the copy');
  assert.deepEqual(notices,['The new screenshot was not copied'],'and says so, so the old clipboard is not pasted unaware');
  const unknownNull=await copyNewCapture({settings:s.data.settings,item:third,items:s.data.items,write,order,turn:order.arrive(),clipboardChanged:async()=>null,warn:()=>{},failed:text=>notices.push(text)});
  assert.equal(unknownNull,false);
  assert.deepEqual(written,[second.id]);
}));

test('cropping the capture that was just copied copies the cropped image while that copy is still on the clipboard',()=>fixture(async s=>{
  s.modify('setSettings',{patch:{copyNewCaptures:true}});
  const written=[],notices=[],write=async selected=>{written.push(selected[0].id);};
  const capture=s.insert('image',png),other=s.insert('image',Buffer.concat([png,Buffer.from([1])]));
  const recopy=(item,last,current,extra={})=>recopyEditedCapture({settings:s.data.settings,item,items:s.data.items,last,current,write,warn:()=>{},failed:text=>notices.push(text),...extra});
  const last={id:capture.id,sequence:7};
  assert.equal(await recopy(capture,last,7),true);
  assert.deepEqual(written,[capture.id]);
  assert.equal(await recopy(capture,last,8),false,'something else was copied after the capture');
  assert.equal(await recopy(other,last,7),false,'only the capture that was copied');
  assert.equal(await recopy(capture,null,7),false,'nothing was copied automatically');
  assert.deepEqual(notices,[]);
  assert.equal(await recopy(capture,{id:capture.id,sequence:null},7),false,'a copy that could not be checked is left alone');
  assert.equal(await recopy(capture,last,null),false,'an unknown clipboard state leaves it alone');
  assert.deepEqual(notices.splice(0),['The edited screenshot was not copied','The edited screenshot was not copied'],'and the user hears that the edit is not on the clipboard');
  s.modify('setSettings',{patch:{copyNewCaptures:false}});
  assert.equal(await recopy(capture,last,7),false,'the setting was turned off');
  s.modify('setSettings',{patch:{copyNewCaptures:true}});
  assert.equal(await recopy(capture,last,7,{write:async()=>{throw new Error('busy');}}),false);
  assert.deepEqual(notices,['The edited screenshot was not copied'],'the unedited copy is still on the clipboard');
  assert.deepEqual(written,[capture.id]);
  s.modify('trash',{ids:[capture.id]});
  assert.equal(await recopy(capture,last,7),false,'a capture moved to Trash is left alone');
}));

test('a copy waiting its turn sees the setting turned off, and a capture taken off the shelf is not copied again',()=>fixture(async s=>{
  s.modify('setSettings',{patch:{copyNewCaptures:true}});
  const order=captureOrder(),written=[];let readBack;
  const held=new Promise(resolve=>{readBack=resolve;});
  const write=async selected=>{written.push(selected[0].id);if(written.length===1)await held;};
  const first=s.insert('image',png),second=s.insert('image',Buffer.concat([png,Buffer.from([1])]));
  const copy=(item,turn)=>copyNewCapture({settings:()=>s.data.settings,item,items:s.data.items,write,order,turn,warn:()=>{}});
  const firstTurn=order.arrive(),secondTurn=order.arrive();
  const earlier=copy(first,firstTurn);
  await new Promise(setImmediate);
  const later=copy(second,secondTurn);
  s.modify('setSettings',{patch:{copyNewCaptures:false}});readBack();
  assert.equal(await earlier,true);
  assert.equal(await later,false,'turned off while it waited');
  assert.deepEqual(written,[first.id]);
  s.modify('setSettings',{patch:{copyNewCaptures:true}});
  first.hiddenFromShelf=true;
  assert.equal(await recopyEditedCapture({settings:s.data.settings,item:first,items:s.data.items,last:{id:first.id,sequence:3},current:3,write,warn:()=>{}}),false);
  assert.deepEqual(written,[first.id]);
}));

test('a paste that starts while the clipboard state is read wins quietly even when that state is unknown',()=>fixture(async s=>{
  s.modify('setSettings',{patch:{copyNewCaptures:true}});
  const written=[],notices=[];let pasting=false;
  const item=s.insert('image',png);
  const copied=await copyNewCapture({settings:s.data.settings,item,items:s.data.items,write:async selected=>{written.push(selected[0].id);},pasting:()=>pasting,
    clipboardChanged:async()=>{pasting=true;return null;},warn:()=>{},failed:text=>notices.push(text)});
  assert.equal(copied,false);
  assert.deepEqual(written,[]);
  assert.deepEqual(notices,[],'no notice that would open the shelves and cancel the paste');
}));

test('the app\'s own copy is told apart from a later copy and from a clipboard that cannot be checked',async()=>{
  const marker=Buffer.from('marker'),type='web application/x.clipboardline';
  const holding=bytes=>({read:async()=>[{types:[type],getType:async()=>new Blob([bytes])}]});
  const sequences=(...values)=>async()=>values.shift();
  assert.equal(await ownCopySequence({clipboard:holding(marker),sequence:sequences(7,7),marker}),7);
  assert.equal(await ownCopySequence({clipboard:holding(marker),sequence:sequences(7,8),marker}),false,'something was copied during the read');
  assert.equal(await ownCopySequence({clipboard:{read:async()=>[]},sequence:sequences(7,7),marker}),false,'another app\'s copy');
  assert.equal(await ownCopySequence({clipboard:holding(marker),sequence:sequences(null),marker}),null);
  assert.equal(await ownCopySequence({clipboard:holding(marker),sequence:sequences(7,null),marker}),null);
  assert.equal(await ownCopySequence({clipboard:{read:async()=>{throw new Error('busy');}},sequence:sequences(7,7),marker}),null);
});

test('a changed clipboard after an unchecked capture copy is unknown, not the user\'s own copy',()=>{
  assert.equal(clipboardChangedSince({then:7,now:7}),false);
  assert.equal(clipboardChangedSince({then:7,now:8,own:8}),false,'an earlier capture\'s copy');
  assert.equal(clipboardChangedSince({then:7,now:9,own:8}),true);
  assert.equal(clipboardChangedSince({then:7,now:8,unverified:true}),null);
  assert.equal(clipboardChangedSince({then:null,now:8}),null);
  assert.equal(clipboardChangedSince({then:7,now:null}),null);
});
