'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {privateClipboard,readClipboardContent,repeatedGeneration}=require('../lib/clipboard-policy.cjs');
const {ClipboardSequenceQueries}=require('../lib/clipboard-sequence.cjs');
const contract=JSON.parse(fs.readFileSync(path.join(__dirname,'../../contracts/clipboard-admission.json'),'utf8'));
const marker=Buffer.from('synthetic-own-marker');
const {plainURL}=require('../lib/model.cjs');
function board(values,options={}){
 let reads=0,formatReads=0,sequence=10;const requests=[];
 const entries=values.map(value=>({types:Object.keys(value),getType:async type=>{reads++;requests.push(type);if(options.duringRead)await options.duringRead(type,api);const payload=value[type];return type==='electron application/bookmark'?payload:new Blob([payload]);}}));
 const api={get reads(){return reads;},get formatReads(){return formatReads;},requests,advance(){sequence++;},sequence:async()=>sequence,
 clipboard:{read:async()=>{formatReads++;options.duringFormats?.(api);return entries;},readText:async()=>{throw new Error('A second live text read is forbidden.');}}};return api;
}
const read=api=>readClipboardContent({...api,marker,plainURL});
test('shared external private-marker contract rejects any item before requesting payload',async()=>{
 for(const marker of contract.privateMarkers){
  for(const format of [marker,'electron application/osclipboard;format="'+marker+'"']){
   assert.equal(privateClipboard(['text/plain',format]),true,format);
   for(const same of [false,true]){
    for(const content of [{'text/plain':'synthetic private'},{'image/png':Buffer.from([1,2,3])}]){
     const api=board(same?[{...content,[format]:''}]:[content,{[format]:''}]);
     assert.equal(await read(api),null,format);assert.equal(api.reads,0,format);
    }
   }
  }
 }
});
test('shared clipboard text contract rejects only whitespace and preserves accepted bytes',async()=>{
 for(const row of contract.textCases){const api=board([{'text/plain':row.value}]),result=await read(api);assert.equal(!!result,row.capture,row.name);if(row.capture)assert.deepEqual(Buffer.from(result.value),Buffer.from(row.value),row.name);}
});
test('a payment identifier with a linked HTML, bookmark, or URI-list copy is still excluded',async()=>{
 for(const row of contract.textCases.filter(row=>!row.capture&&/\d/.test(row.value))){
  assert.equal(await read(board([{'text/plain':row.value,'text/html':`<a href="https://example.com/pay">${row.value}</a>`}])),null,row.name+' html+plain');
  assert.equal(await read(board([{'text/html':`<a href="https://example.com/pay">${row.value}</a>`}])),null,row.name+' html-only');
  assert.equal(await read(board([{'text/plain':row.value,'electron application/bookmark':{title:'Pay',url:'https://example.com/pay'}}])),null,row.name+' bookmark+plain');
  assert.equal(await read(board([{'electron application/bookmark':{title:row.value,url:'https://example.com/pay'}}])),null,row.name+' bookmark-title');
  assert.equal(await read(board([{'text/plain':row.value,'text/uri-list':'https://example.com/pay\r\n'}])),null,row.name+' uri-list+plain');
 }
 assert.equal(await read(board([{'text/html':'<a href="https://example.com/pay">4111&nbsp;1111\n1111 1111</a>'}])),null,'html-only nbsp+newline');
});
test('changed generation before payload never reads content and requests a fresh attempt',async()=>{
 const api=board([{'text/plain':'stale public'}],{duringFormats:value=>value.advance()});
 assert.deepEqual(await read(api),{raced:true});assert.equal(api.reads,0);
});
test('replacement during text or image payload cannot be admitted',async()=>{
 for(const type of ['text/plain','image/png']){
  const api=board([{[type]:'stale public'}],{duringRead:(_type,value)=>value.advance()});
  assert.deepEqual(await read(api),{raced:true});assert.equal(api.reads,1);
 }
});
test('fresh read after a race rejects private replacement and later accepts exact public content',async()=>{
 const raced=board([{'text/plain':'stale public'}],{duringRead:(_type,value)=>value.advance()});assert.deepEqual(await read(raced),{raced:true});
 const secret=board([{'text/plain':'synthetic secret'},{'com.agilebits.onepassword':''}]);assert.equal(await read(secret),null);assert.equal(secret.reads,0);
 assert.equal((await read(board([{'text/plain':' latest public\n'}]))).value,' latest public\n');
});
test('missing or failed native generation query safely admits nothing',async()=>{
 for(const value of [null,undefined,0,-1,NaN,2**32]){const api=board([{'text/plain':'unverified'}]);api.sequence=async()=>value;assert.equal(await read(api),null);assert.equal(api.formatReads,0);}
 const api=board([{'text/plain':'unverified'}]);api.sequence=async()=>{throw new Error('monitor unavailable');};assert.equal(await read(api),null);assert.equal(api.reads,0);
});
test('native history opt-out and own copies never request text or image payload',async()=>{
 for(const bytes of [Buffer.alloc(0),Buffer.from([0,0,0,0])]){
  const api=board([{'text/plain':'private','electron application/osclipboard;format="CanIncludeInClipboardHistory"':bytes}]);assert.equal(await read(api),null);assert.equal(api.requests.includes('text/plain'),false);
 }
 const api=board([{'image/png':'unused','web application/x.clipboardline':marker}]);assert.equal(await read(api),null);assert.deepEqual(api.requests,['web application/x.clipboardline']);
});
test('bounded UTF8 byte payload and invalid UTF8 cannot enter history',async()=>{
 for(const value of [Buffer.alloc(1024*1024+1,65),Buffer.from([0xff])])assert.equal(await read(board([{'text/plain':value}])),null);
});
test('native sequence replies are nonce-bound and cannot masquerade as change notifications',async()=>{
 const sent=[],queries=new ClipboardSequenceQueries(value=>sent.push(value));
 const first=queries.read(),second=queries.read();assert.deepEqual(sent,['clipboard-sequence:1\n','clipboard-sequence:2\n']);
 assert.equal(queries.receive({sequence:5}),false);assert.equal(queries.receive({clipboardQuery:1,sequence:-1}),false);assert.equal(queries.receive({clipboardQuery:1,sequence:0}),false);
 assert.equal(queries.receive({clipboardQuery:2,sequence:21}),true);assert.equal(await second,21);
 assert.equal(queries.receive({clipboardQuery:99,sequence:9}),false);queries.receive({clipboardQuery:1,sequence:20});assert.equal(await first,20);queries.close();
});
test('native sequence channel timeout, send failure and shutdown reject bounded outstanding queries',async()=>{
 const timed=new ClipboardSequenceQueries(()=>{},{timeout:1});await assert.rejects(timed.read(),/timed out/);assert.equal(timed.pending.size,0);timed.close();
 const failed=new ClipboardSequenceQueries(()=>{throw new Error('pipe closed');});await assert.rejects(failed.read(),/pipe closed/);assert.equal(failed.pending.size,0);failed.close();
 const stopped=new ClipboardSequenceQueries(()=>{});const pending=stopped.read();stopped.close();await assert.rejects(pending,/stopped/);await assert.rejects(stopped.read(),/unavailable/);
});

test('oversized native metadata is rejected before allocating its buffer',async()=>{
 for(const format of ['web application/x.clipboardline','electron application/osclipboard;format="CanIncludeInClipboardHistory"']){
  let buffers=0;const clipboard={read:async()=>[{types:[format,'text/plain'],getType:async()=>({size:64*1024*1024,arrayBuffer:async()=>{buffers++;throw new Error('Oversized metadata buffer must not be allocated.');}})}]};
  assert.equal(await readClipboardContent({clipboard,sequence:async()=>1,marker,plainURL}),null);assert.equal(buffers,0);
 }
});
test('rich linked copies prefer the Electron bookmark URL when link capture is enabled',async()=>{
 const api=board([{'text/plain':'OpenAI docs','electron application/bookmark':{title:'OpenAI docs',url:'https://platform.openai.com/docs'}}]);
 const result=await read(api);
 assert.deepEqual([result.kind,result.value],['link','https://platform.openai.com/docs']);
 assert.deepEqual(api.requests,['text/plain','electron application/bookmark']);
});
test('bookmark copies are not read when link capture is disabled',async()=>{
 const api=board([{'text/plain':'OpenAI docs','electron application/bookmark':{title:'OpenAI docs',url:'https://platform.openai.com/docs'}}]);
 const result=await readClipboardContent({...api,marker,plainURL,captureLinks:false});
 assert.deepEqual([result.kind,result.value],['text','OpenAI docs']);
 assert.deepEqual(api.requests,['text/plain']);
});
test('invalid bookmark URLs fall back to the text label',async()=>{
 const api=board([{'text/plain':'OpenAI docs','electron application/bookmark':{title:'OpenAI docs',url:'file:///private/report.pdf'}}]);
 const result=await read(api);
 assert.deepEqual([result.kind,result.value],['text','OpenAI docs']);
 assert.deepEqual(api.requests,['text/plain','electron application/bookmark']);
});
test('shared linked representation rows save the single-link destination or keep the exact text',async()=>{
 for(const row of contract.linkedRepresentationCases){
  const api=board([row.formats]);
  const result=await read(api);
  if(row.url===undefined){assert.deepEqual([result?.kind,result?.value],['text',row.text],row.name);continue;}
  assert.deepEqual([result?.kind,result?.value],['link',row.url],row.name);
  assert.equal(result.fingerprint,'link:'+require('node:crypto').createHash('sha256').update(row.url).digest('hex'),row.name);
 }
});
test('HTML and URI representations never override disabled links or private items',async()=>{
 for(const row of contract.linkedRepresentationCases.filter(item=>item.formats['text/plain'])){
  const off=board([row.formats]),disabled=await readClipboardContent({...off,marker,plainURL,captureLinks:false});
  assert.deepEqual([disabled?.kind,disabled?.value],['text',row.formats['text/plain']],row.name);
  assert.deepEqual(off.requests,['text/plain'],row.name);
  const privateBoard=board([row.formats,{'com.agilebits.onepassword':''}]);
  assert.equal(await read(privateBoard),null);
  assert.equal(privateBoard.reads,0);
 }
});
test('an HTML anchor is the link only when its text is the whole copied label',async()=>{
 const html='<a href="https://example.com/docs">docs</a>';
 for(const [plain,expected] of [['docs','link'],[' docs\r\n','link'],['the docs','text'],['docs.','text']]){
  const result=await read(board([{'text/plain':plain,'text/html':html}]));
  assert.deepEqual([result.kind,result.value],[expected,expected==='link'?'https://example.com/docs':plain],JSON.stringify(plain));
 }
 // A label that is itself an address keeps the anchor's destination, like NSPasteboard.URL beside a string.
 const shown=await read(board([{'text/plain':'https://example.com/shown','text/html':'<a href="https://example.com/target">https://example.com/shown</a>'}]));
 assert.deepEqual([shown.kind,shown.value],['link','https://example.com/target']);
 const fallback=await read(board([{'text/plain':'https://example.com/shown','text/html':'<p>See <a href="https://example.com/target">this</a></p>'}]));
 assert.deepEqual([fallback.kind,fallback.value],['link','https://example.com/shown']);
});
test('only a real href attribute of a terminated anchor tag is a destination',async()=>{
 for(const [html,url] of [
  ['<a\thref = https://example.com/unquoted >Read docs</a>','https://example.com/unquoted'],
  ['<a href="https://example.com/first" href="https://example.com/second">Read docs</a>','https://example.com/first'],
  ['<a name="top"></a><a href="https://example.com/named">Read docs</a>','https://example.com/named'],
  ['<span data-x="<a href=https://example.com/in-value>">Read docs</span>',null],
  ['<abbr href="https://example.com/abbr">Read docs</abbr>',null],
  ['<a xhref="https://example.com/x" data-href="https://example.com/data">Read docs</a>',null],
  ['<a href="https://example.com/open>Read docs</a>',null],
  ['<a href="https://example.com/cut">Read docs','https://example.com/cut'],
  ['<a href="https://example.com/a b">Read docs</a>',null],
  ['<a href="https://user'+':secret@example.com/">Read docs</a>',null]
 ]){
  const result=await read(board([{'text/plain':'Read docs','text/html':html}]));
  assert.deepEqual([result.kind,result.value],url?['link',url]:['text','Read docs'],html);
 }
 const started=Date.now();
 const hostile=await read(board([{'text/plain':'Read docs','text/html':'<a "'.repeat(250000)}]));
 assert.deepEqual([hostile.kind,hostile.value],['text','Read docs']);assert.ok(Date.now()-started<2000);
});
test('malformed, unsafe or ambiguous linked representations fall back to the original text',async()=>{
 for(const formats of [
  {'text/plain':'Read docs','text/html':'<a href="javascript:alert(1)">Read docs</a>'},
  {'text/plain':'Read docs','text/uri-list':'file:///private/document.txt'},
  {'text/plain':'Read docs','text/html':'<a href="https://example.com/a">A</a><a href="https://example.com/b">B</a>'},
  {'text/plain':'Read docs','text/uri-list':'https://example.com/a\nhttps://example.com/b'}
 ]){
  const result=await read(board([formats]));
  assert.deepEqual([result?.kind,result?.value],['text','Read docs']);
 }
});
test('replaced clipboard generations never admit a linked URL',async()=>{
 const api=board([{'text/plain':'Read docs','text/uri-list':'https://example.com/late'}],{duringRead:(type,value)=>{if(type==='text/uri-list')value.advance();}});
 assert.deepEqual(await read(api),{raced:true});
});

test('a standalone URL is ordinary exact text while link capture is off, as on macOS',async()=>{
 const url=' https://example.com/a?b=1\r\n';
 const on=await read(board([{'text/plain':url}]));assert.deepEqual([on.kind,on.value],['link','https://example.com/a?b=1']);
 const off=await readClipboardContent({...board([{'text/plain':url}]),marker,plainURL,captureLinks:false});assert.deepEqual([off.kind,off.value],['text',url]);
});
test('the native monitor never reports the clipboard already present at launch, so the first real copy is captured',{skip:process.platform!=='win32',timeout:60000},async()=>{
 // Read-only: the monitor only polls GetClipboardSequenceNumber. Whatever the launch sequence is (0 included), no report may arrive until it changes.
 // The monitor signals readiness after it has read the launch sequence, so the wait does not depend on PowerShell start-up time.
 const native=require('../lib/native.cjs'),reports=[];let ready,failed,failure;const started=new Promise((resolve,reject)=>{ready=resolve;failed=reject;});
 // A failure before ready rejects the wait; one after ready is kept and checked, so a monitor that dies during the wait cannot pass.
 const child=native.monitor(sequence=>reports.push(sequence),error=>{failure=error;failed(error);},()=>{},ready);
 try{await started;await new Promise(r=>setTimeout(r,1500));assert.equal(failure,undefined);assert.deepEqual(reports,[]);}finally{child.kill();}
});
test('an identical later copy is a new generation, so a deleted or hidden item is captured again',async()=>{
 const state={sequence:0},first=board([{'text/plain':'same synthetic text'}]),second=board([{'text/plain':'same synthetic text'}]);second.advance();
 const a=await read(first),b=await read(second);assert.equal(a.fingerprint,b.fingerprint);assert.notEqual(a.sequence,b.sequence);
 assert.equal(repeatedGeneration(state,a),false);assert.equal(repeatedGeneration(state,a),true);assert.equal(repeatedGeneration(state,b),false);
});
function headerPNG(width,height,size=64){const bytes=Buffer.alloc(size);Buffer.from('89504e470d0a1a0a','hex').copy(bytes);bytes.writeUInt32BE(width,16);bytes.writeUInt32BE(height,20);return bytes;}
test('a clipboard image over the macOS 40 MP or 32 MB limit is skipped without a notice',async()=>{
 const accepted=await read(board([{'image/png':headerPNG(8000,5000)}]));assert.equal(accepted.kind,'image');
 assert.equal(await read(board([{'image/png':headerPNG(8000,6000)}])),null);
 assert.equal(await read(board([{'image/png':headerPNG(100,100,32*1024*1024+1)}])),null);
});
