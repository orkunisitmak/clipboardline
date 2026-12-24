'use strict';
const {app,BrowserWindow,ipcMain,clipboard,ClipboardItem,nativeImage,protocol,net,Tray,Menu,Notification,powerMonitor,globalShortcut,screen,desktopCapturer,dialog,shell} = require('electron');
// Electron's protocol.handle and net.fetch construct these globals lazily.
// Finish Node/Undici initialization before renderer/protocol callbacks can
// re-enter it during the first managed image request in an installed build.
const {Request:WebRequest,Response:WebResponse,Headers:WebHeaders}=globalThis;
for(const [name,constructor]of Object.entries({Request:WebRequest,Response:WebResponse,Headers:WebHeaders})){
  if(typeof constructor!=='function')throw new Error('Web API initialization failed: '+name);
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,name);
  Object.defineProperty(globalThis,name,{value:constructor,writable:true,configurable:true,enumerable:descriptor?.enumerable??false});
}
new WebRequest('https://example.invalid/');new WebResponse(null,{headers:new WebHeaders()});
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {pathToFileURL} = require('node:url');
const {spawn} = require('node:child_process');
const {Store,plainURL,ids} = require('./lib/model.cjs');
const {privateClipboard,readClipboardContent,repeatedGeneration}=require('./lib/clipboard-policy.cjs');
const {mediaOrigin}=require('./lib/media-policy.cjs');
const {mediaResponse,mediaGenerationMatches}=require('./lib/media-response.cjs');
const {MediaJobs,MAXIMUM_VIDEO_BYTES}=require('./lib/media.cjs');
const {copyFiles,cancelFileCopies}=require('./lib/native-files.cjs');
const {exportCopies}=require('./lib/export-copies.cjs');
const {decodeTextFile}=require('./lib/text-file.cjs');
const {captureOrder,clipboardChangedSince,copiesNewCapture,copyNewCapture,ownCopySequence,recopyEditedCapture,PASTE_SETTLE_MS}=require('./lib/capture-copy.cjs');
const {FolderWatchers}=require('./lib/folder-watchers.cjs');
const native = require('./lib/native.cjs');
const {PasteTargetTracker}=require('./lib/paste-target.cjs');
const {DragFiles}=require('./lib/drag-files.cjs');
const {thumbnailFetch,linkMetadata} = require('./lib/network.cjs');
const {imageDimensions,withinPixelLimit} = require('./lib/image-dimensions.cjs');
const {Updates,AutomaticUpdateScheduler} = require('./lib/updates.cjs');
const {GlobalShortcuts}=require('./lib/global-shortcuts.cjs');
const {ImageSearch,modelPaths}=require('./lib/image-search.cjs');
const {createOcrQueue}=require('./lib/ocr-queue.cjs');
const {StatusTray,trayIcon,translated,translatedKnown,languageCode}=require('./lib/status-summary.cjs');
const {WindowBounds}=require('./lib/window-bounds.cjs');
const {MotionBridge}=require('./lib/shelf-motion.cjs');
const {PeekController,PEEK_DURATION_MS}=require('./lib/peek-controller.cjs');
const {shouldStartHidden,shouldShowOnSecondInstance,applyLoginItemSetting,migrateLoginItemSetting}=require('./lib/login-launch.cjs');
const {watchedFolders,shelfRevealPatch}=require('./lib/watch-folders.cjs');
const {screenshotFolderQueryCommand}=require('./lib/windows-environment.cjs');
const BUILD_NUMBER=Number(require('./package.json').clipboardLineBuild)||63;
const testMode = process.argv.includes('--test-mode');
const testFolder = process.argv.find(value=>value.startsWith('--test-data='))?.slice('--test-data='.length);
const testTray=testMode&&!!testFolder&&process.argv.includes('--test-tray');
let startHidden=shouldStartHidden({argv:process.argv,testMode}),windowReady=false;
if(testMode && testFolder) app.setPath('userData',path.resolve(testFolder));
const development=!app.isPackaged&&!testMode;
if(development){const directory=path.join(app.getPath('appData'),'ClipBoardLine Dev');fs.mkdirSync(directory,{recursive:true,mode:0o700});app.setPath('userData',directory);}
app.setName(development?'ClipBoardLine Dev':'ClipBoardLine');
protocol.registerSchemesAsPrivileged([{scheme:'appmedia',privileges:{standard:true,secure:true,supportFetchAPI:true,corsEnabled:true,stream:true}}]);
let window,store,tray,trayPresentation,updates,updateScheduler,monitor,clipboardTimer,retentionTimer,updateTimer,updateLaunchTimer,previous=null,view='shelves',message='',viewEvent=null;
let lastGeneration={sequence:0},ownFingerprint='',capturing=false,pendingClipboard=false,showing=0,closing=false,folderWatchers=null,normalBounds=null,normalMaximized=false,applyingBounds=false;
let pastePromise=null,hidePromise=null,pasteGeneration=0,pasteSettlesAt=0;
let lastBroadcastLibraryRevision=-1,windowSurface=null;
let visibilityGeneration=0,desiredVisible=false,pendingPeekGeneration=0,pendingPeekEvent=null;
const shelfMotion=new MotionBridge(value=>{if(window&&!window.isDestroyed())window.webContents.send('clipboardline:shelf-motion',value);});
const peek=new PeekController({onExpire:generation=>{if(closing||generation!==visibilityGeneration||!desiredVisible||window?.isFocused?.())return;void hide(false,{autoRetract:true});}});
function cancelPeekState(){const wasActive=peek.cancel();pendingPeekGeneration=0;pendingPeekEvent=null;return wasActive;}
const windowBounds=new WindowBounds();
const pasteTargets=new PasteTargetTracker(process.pid);
const entry = pathToFileURL(path.join(__dirname,'index.html')).href;
const copyMarker = crypto.randomBytes(16);
const pending = new Map();
const ocrJobs=new Map();
const verifiedOcrModels=new Set();
const {queue:ocrQueue,queueOCR}=createOcrQueue({
 enabled:()=>!testMode&&!!store?.data.settings.indexImages,
 closing:()=>closing,
 process:async next=>{
  const item=store.data.items.find(i=>i.id===next);if(!item||item.trashedAt||item.ocrText)return;
  const fingerprint=item.renderedFile||item.imageFile;try{await ocr(next,true);}catch(err){console.warn('Background OCR queue error:',err?.message||err);}
  if(store.data.items.includes(item)&&(item.renderedFile||item.imageFile)!==fingerprint)queueOCR(next);
 }
});
const mediaDiagnostics=[];
let imageSearch,imageSearchTimer,dragFiles,mediaJobs;
const recordingTrims=new Map();
function cancelRecordingTrims(){for(const controller of recordingTrims.values())controller.abort();}
function cancelNativePaste(){native.cancelPaste();cancelFileCopies();}
function refreshImageSearch(){if(!imageSearch||closing)return;clearTimeout(imageSearchTimer);imageSearchTimer=setTimeout(()=>imageSearch.refresh(),400);imageSearchTimer.unref?.();}
async function readSemanticImage(id){
 const file=store.posterPath(id),header=Buffer.alloc(24);let descriptor;
 try{descriptor=fs.openSync(file,'r');if(fs.readSync(descriptor,header,0,24,0)!==24)return null;}finally{if(descriptor!==undefined)fs.closeSync(descriptor);}
 const width=header.readUInt32BE(16),height=header.readUInt32BE(20),scale=Math.min(1,1024/Math.max(width,height));
 if(!width||!height||width*height>80_000_000||Math.min(width,height)*scale<120||Math.max(width,height)/Math.min(width,height)>4)return null;
 // Electron delegates thumbnail decoding to the OS asynchronously. Inference
 // and pixel conversion stay in the worker, keeping large PNGs off the UI loop.
 let image=await nativeImage.createThumbnailFromPath(file,{width:Math.max(1,Math.round(width*scale)),height:Math.max(1,Math.round(height*scale))});if(image.isEmpty())return null;
 const size=image.getSize(),fit=Math.min(1,1024/Math.max(size.width,size.height));if(fit<1)image=image.resize({width:Math.max(1,Math.round(size.width*fit)),height:Math.max(1,Math.round(size.height*fit)),quality:'best'});
 const resized=image.getSize();return{bitmap:image.toBitmap(),width:resized.width,height:resized.height};
}

function state(result,{surfaceOnly=false}={}) { const light=surfaceOnly&&lastBroadcastLibraryRevision===store.revision;return {...(light?{surfaceOnly:true}:store.publicState()),libraryRevision:store.revision,version:app.getVersion(),build:BUILD_NUMBER,platform:process.platform,development,view,windowMode:view==='shelves'?'overlay':'normal',windowMaximized:window?.isMaximized()||false,windowVisible:desiredVisible&&(window?.isVisible()||false),peeking:peek.active,shortcutRecordingToken:shortcutRecording?.token||null,message:message||store.privacyWarning||'',viewEvent,imageSearch:{...(imageSearch?.state||{available:false,indexing:false,pending:0,revision:0})},update:{...updates.state},...(result===undefined?{}:{result})}; }
function broadcast({surfaceOnly=false}={}) {
  // Visibility and native bounds do not change library content. Retain the
  // renderer's existing rows instead of cloning and sending the full history
  // for every hide/show/resize packet. A committed store change forces a full
  // snapshot before subsequent surface packets can reuse it.
  const packet=state(undefined,{surfaceOnly});if(!packet.surfaceOnly)refreshTray();
  if(window&&!window.isDestroyed()){window.webContents.send('clipboardline:changed',packet);if(!packet.surfaceOnly)lastBroadcastLibraryRevision=store.revision;}
  return packet;
}
function mainText(key,...values){return translatedKnown(languageCode(store?.data.settings.language,app.getLocale()),key,...values);}
function notify(text) { message=text;broadcast(); }
function openUpdates(){return show('settings',{settingsTab:'updates'});}
function refreshTray(){
  if(closing||!tray||tray.isDestroyed()||!trayPresentation||!store)return;
  trayPresentation.refresh({items:store.data.items,settings:store.data.settings,updateVersion:updates?.manifest?.version,systemLocale:app.getLocale()});
}
function createTray(){
  if(tray)return;
  tray=new Tray(appIcon());
  trayPresentation=new StatusTray({tray,createIcon:summary=>trayIcon(nativeImage,appIcon(),summary),createMenu:summary=>{
    const t=(key,...values)=>translated(summary.language,key,...values);
    return Menu.buildFromTemplate([{id:'tray-show',label:t('Show line'),click:()=>show('shelves')},{id:'tray-library',label:t('Library'),click:()=>show('library')},{id:'tray-capture',label:t('Screenshots'),click:()=>capture()},{id:'tray-settings',label:t('Settings'),click:()=>show('settings')},
      ...(summary.updateVersion?[{id:'tray-update',label:t('Update available')+': '+summary.updateVersion+'…',click:openUpdates}]:[]),{id:'tray-check',label:t('Check for updates…'),click:async()=>{await openUpdates();await updates.check();}},{type:'separator'},{id:'tray-quit',label:t('Quit %@','ClipBoardLine'),click:()=>app.quit()}]);
  }});
  refreshTray();tray.on('click',()=>desiredVisible?hide():show('shelves'));
}

function updateAvailable(manifest){
  refreshTray();if(testMode||!store.data.settings.autoCheckUpdates||!Notification.isSupported())return;
  const notice=new Notification({title:mainText('ClipBoardLine update available'),body:mainText('ClipBoardLine %@ is ready. Click to review and install.',manifest.version),silent:true});notice.on('click',()=>void openUpdates());notice.show();
}
async function launchInstaller(file,args){const child=spawn(file,args,{detached:true,stdio:'ignore',windowsHide:true});await new Promise((resolve,reject)=>{child.once('spawn',resolve);child.once('error',reject);});child.unref();}
function trusted(event) {
  if(!window || event.sender !== window.webContents || !event.senderFrame || event.senderFrame !== window.webContents.mainFrame || event.senderFrame.url !== entry) throw new Error('Untrusted application frame');
}
function rememberNormalBounds(){if(window&&view!=='shelves'&&!applyingBounds&&!window.isMinimized()){normalBounds=window.getNormalBounds();normalMaximized=window.isMaximized();}}
function fitNormalBounds(area){const width=Math.min(area.width,normalBounds?.width||1180),height=Math.min(area.height,normalBounds?.height||800);return{width,height,x:Math.min(area.x+area.width-width,Math.max(area.x,normalBounds?.x??Math.round(area.x+(area.width-width)/2))),y:Math.min(area.y+area.height-height,Math.max(area.y,normalBounds?.y??Math.round(area.y+(area.height-height)/2)))};}
function setOverlayDragPassThrough(active){
  if(!window||window.isDestroyed())return;
  try{window.setIgnoreMouseEvents(active);}catch{}
  if(typeof window.setOpacity==='function'){try{window.setOpacity(active?0:1);}catch{}}
}
async function show(next='shelves',event=null,{focus=true,peekMs=0}={}) {
  cancelRecordingTrims();cancelPeekState();
  const reveal=shelfRevealPatch(store.data.settings,next,event);if(reveal)store.modify('setSettings',{patch:reveal});
  if(pastePromise){pasteGeneration++;cancelNativePaste();}
  const generation=++visibilityGeneration,wasClosing=!desiredVisible&&window.isVisible(),peeking=next==='shelves'&&!focus&&peekMs>0;desiredVisible=true;pendingPeekGeneration=peeking?generation:0;pendingPeekEvent=peeking?event:null;if(peeking)peek.beginPending(generation);shelfMotion.cancel();showing++;
  try {
    // A hidden window can still be restoring its previous native field.
    // Complete that operation before a rapid reopen captures and takes focus.
    if(hidePromise)await hidePromise;
    if(generation!==visibilityGeneration)return;
    if(!window.isVisible() || !window.isFocused()) {
      const target=await native.capture().catch(()=>null);
      if(generation!==visibilityGeneration)return;
      previous=pasteTargets.capture(target);
    }
    const initialEvent=peeking&&pendingPeekEvent?pendingPeekEvent:event;
    rememberNormalBounds();view=next;viewEvent=initialEvent?{...initialEvent,serial:crypto.randomUUID()}:null;message='';
    const display=screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
    applyingBounds=true;
    try{
      const surface=next==='shelves'?'overlay':'normal';
      if(windowSurface!==surface){window.setMinimumSize(next==='shelves'?1:640,next==='shelves'?1:360);window.setResizable(next!=='shelves');window.setMaximizable(next!=='shelves');window.setSkipTaskbar(next==='shelves');window.setBackgroundColor(next==='shelves'?'#00000000':'#18191d');window.setHasShadow(next!=='shelves');window.setAlwaysOnTop(next==='shelves');windowSurface=surface;}
      const bounds=next==='shelves'?display.workArea:fitNormalBounds(display.workArea);windowBounds.apply(window,bounds,{overlay:next==='shelves'});if(next!=='shelves'&&normalMaximized)window.maximize();
    }finally{applyingBounds=false;}
    const animate=next==='shelves'&&(!window.isVisible()||wasClosing);
    if(animate)await shelfMotion.request('prepare',{hidden:!window.isVisible()});else await shelfMotion.request('reset');
    if(generation!==visibilityGeneration)return;
    setOverlayDragPassThrough(false);
    const shouldPeek=peeking&&pendingPeekGeneration===generation&&peek.pending&&!window.isFocused?.();
    if(!focus&&shouldPeek&&typeof window.showInactive==='function')window.showInactive();
    // focus:false never takes keyboard focus, also when a pending peek was canceled.
    else if(!focus&&typeof window.showInactive==='function')window.showInactive();
    else{window.show();if(focus)window.focus();}
    if(shouldPeek&&!window.isFocused?.())peek.commitPending(generation,peekMs);
    else peek.clearPending(generation);
    pendingPeekGeneration=0;pendingPeekEvent=null;
    windowBounds.shown(window);broadcast({surfaceOnly:true});
    // Commands can await the settled pixels, but the window and keyboard are
    // available immediately. A concurrent toggle can cancel this animation.
    if(animate)await shelfMotion.request('open');
  }finally{if(pendingPeekGeneration===generation){pendingPeekGeneration=0;pendingPeekEvent=null;peek.clearPending(generation);}showing--;}
}
async function hide(restore=true,{autoRetract=false}={}) {
  cancelRecordingTrims();cancelPeekState();
  if(restore&&pastePromise){pasteGeneration++;cancelNativePaste();}
  // A reopen can cancel an older close while its promise is still unwinding.
  // A subsequent close must supersede that reopen rather than reuse the
  // canceled operation and lose the user's newest toggle.
  if(hidePromise&&!desiredVisible){if(!autoRetract)peek.clearRetract();return hidePromise;}
  const pendingHide=hidePromise;
  const generation=++visibilityGeneration;desiredVisible=false;if(autoRetract)peek.beginRetract(generation);shelfMotion.cancel();
  const operation=(async()=>{
    if(pendingHide)await pendingHide;
    if(generation!==visibilityGeneration)return;
    rememberNormalBounds();const target=previous;viewEvent=null;broadcast({surfaceOnly:true});
    if(view==='shelves'&&window.isVisible())await shelfMotion.request('close');
    if(generation!==visibilityGeneration)return;
    previous=null;setOverlayDragPassThrough(false);window.hide();
    if(restore&&target)await native.restore(target).catch(()=>{});
  })();
  hidePromise=operation;
  try{await operation;}finally{peek.clearRetract(generation);if(hidePromise===operation)hidePromise=null;}
}
async function clipboardContent() {
  return readClipboardContent({clipboard,sequence:()=>native.clipboardSequence(),marker:copyMarker,plainURL,captureLinks:store?.data.settings.captureLinks!==false});
}
async function revealCapturedImage(item) {
  if(!item||!store.data.settings.openAfterScreenshot)return;
  const event={selectId:item.id,kind:'image'};
  if(!desiredVisible){await show('shelves',event,{focus:false,peekMs:PEEK_DURATION_MS});return;}
  if(peek.pending&&pendingPeekGeneration===visibilityGeneration){pendingPeekEvent=event;viewEvent={...event,serial:crypto.randomUUID()};return;}
  if(view==='shelves'&&peek.active){viewEvent={...event,serial:crypto.randomUUID()};peek.start(visibilityGeneration,PEEK_DURATION_MS);broadcast({surfaceOnly:true});}
}
async function readClipboard() {
  if(capturing){pendingClipboard=true;return;}if(!store||closing||!['captureText','captureImages','captureLinks'].some(key=>store.data.settings[key]))return;capturing=true;
  try{
    const content=await clipboardContent();if(!content)return;
    if(content.raced){pendingClipboard=true;return;}
    if(repeatedGeneration(lastGeneration,content))return;
    if(content.fingerprint===ownFingerprint){ownFingerprint='';return;}
    if(content.owned)return;
    const key={image:'captureImages',text:'captureText',link:'captureLinks'}[content.kind];if(!store.data.settings[key])return;
    const item=store.insert(content.kind,content.value);broadcast();
    if(item.kind==='link')void enrich(item.id);
    if(item.kind==='image'){queueOCR(item.id);refreshImageSearch();}
    if(item.kind==='image')await revealCapturedImage(item);
  }catch(error){notify('Clipboard capture: '+error.message);}finally{capturing=false;if(pendingClipboard){pendingClipboard=false;queueMicrotask(()=>void readClipboard());}}
}
async function enrich(id,{refresh=false}={}) {
  if(!store.data.settings.fetchLinkMetadata||(!refresh&&pending.has(id)))return;
  const generation=Symbol(id);pending.set(id,generation);
  const current=()=>pending.get(id)===generation&&store.data.settings.fetchLinkMetadata;
  try {
    const item=store.item(id),url=item.url;if(item.kind!=='link')return;
    if(refresh){delete item.thumbnailFile;delete item.author;item.title=new URL(url).hostname;store.persist();broadcast();}
    const metadata=await linkMetadata(url);
    if(!current()||!store.data.items.includes(item)||item.trashedAt||item.url!==url)return;
    let thumbnail=null;
    if(metadata.thumbnail){try{const response=await thumbnailFetch(metadata.thumbnail);if(withinPixelLimit(response.bytes,16_000_000)){const image=nativeImage.createFromBuffer(response.bytes);if(!image.isEmpty()){const size=image.getSize();if(size.width*size.height<=16_000_000)thumbnail=image.resize({width:Math.min(size.width,640)}).toPNG();}}}catch{}}
    if(!current()||!store.data.items.includes(item)||item.trashedAt||item.url!==url)return;
    if(store.setLinkMetadata(item,url,{title:metadata.title,author:metadata.author,thumbnail}))broadcast();
  }catch(error){if(refresh&&current())throw new Error('Link preview could not be refreshed: '+error.message);}
  finally{if(pending.get(id)===generation)pending.delete(id);}
}
// Every clipboard write by the app is counted as it starts, so a card copied right
// after a capture is never recorded as that capture's copy, and a write that
// succeeds forgets the last capture copy. A write that fails leaves the record.
// Copies the user starts are also counted on their own: one that starts after a
// capture arrived wins over it, even if it then fails, which its own error reports.
let appClipboardWrites=0,userClipboardWrites=0;
async function writeClipboard(selected,{capture=false}={}){
  appClipboardWrites++;if(!capture)userClipboardWrites++;
  const trashed=new Map(selected.map(item=>[item,item.trashedAt??null]));
  await writeClipboardItems(selected);
  // The items are on the clipboard now, so a failed read-back does not fail the copy.
  try{ownFingerprint=(await clipboardContent())?.fingerprint||'';}catch(error){ownFingerprint='';console.warn('Clipboard read-back error:',error?.message||error);}
  // An item moved to Trash meanwhile keeps its record, so that move can still be undone.
  markCopied(selected.filter(item=>(item.trashedAt??null)===trashed.get(item)));lastCaptureCopy=null;
}
// The clipboard already holds the items when the copy history is saved, so a failed
// save is logged instead of turning a done copy into a failed one.
function markCopied(selected){try{store.markCopied(selected.filter(item=>store.data.items.includes(item)).map(item=>item.id));}catch(error){console.warn('Copy history could not be saved:',error?.message||error);}}
async function writeClipboardItems(selected) {
  if(!selected.length)throw new Error('Select an item first');
  const images=selected.filter(item=>item.kind==='image');
  const values=selected.filter(item=>item.kind!=='image').map(item=>item.kind==='link'?item.url:item.text);
  if(images.some(item=>item.recording)){
    await copyFiles({files:images.map(item=>store.mediaPath(item.id)),marker:copyMarker.toString('base64'),text:values.join('\n\n')});return;
  }
  if(images.length>1){
    await native.copyImages({files:images.map(item=>store.mediaPath(item.id)),marker:copyMarker.toString('base64'),text:values.join('\n\n')});return;
  }
  const data={'web application/x.clipboardline':new Blob([copyMarker])};if(values.length)data['text/plain']=new Blob([values.join('\n\n')],{type:'text/plain'});
  if(images.length){const image=nativeImage.createFromPath(store.mediaPath(images[0].id));if(image.isEmpty())throw new Error('Image unavailable');data['image/png']=new Blob([image.toPNG()],{type:'image/png'});}
  await clipboard.write([new ClipboardItem(data)]);
}
// A failed copy must not go unseen: hidden shelves open without taking focus, and a
// peek stops counting down, so the shelves stay until the user dismisses them.
async function captureNotCopied(text){if(!desiredVisible)await show('shelves',null,{focus:false});else if(peek.active||peek.pending)cancelPeekState();notify(text);}
// A capture that arrived during a direct paste or its settle time stays off the
// clipboard even when its shelves take longer than that to open.
// The settle time runs on a monotonic clock, so moving the system clock cannot stretch it.
function pastingNow(){return pastePromise!==null||performance.now()<pasteSettlesAt;}
const captureTurns=captureOrder();let ownCaptureSequence=null,lastCaptureCopy=null;
const clipboardSequenceNow=()=>Promise.resolve().then(()=>native.clipboardSequence()).catch(()=>null);
// Taken when a capture arrives: whether a paste is in progress, its turn, the
// user's copies so far and the clipboard sequence, so a copy the user makes while
// its shelves open is kept.
function captureArrival(item){return{pasting:pastingNow(),turn:captureTurns.arrive(),userWrites:userClipboardWrites,sequence:copiesNewCapture(store.data.settings,item,store.data.items)?clipboardSequenceNow():Promise.resolve(null)};}
async function writeCaptureCopy(items){
  const writes=appClipboardWrites;await writeClipboard(items,{capture:true});
  const sequence=await ownCopySequence({clipboard,sequence:clipboardSequenceNow,marker:copyMarker});
  if(sequence===false||appClipboardWrites!==writes+1)return;
  // A null sequence records a copy that could not be checked, so an edit to it is reported.
  ownCaptureSequence=sequence;lastCaptureCopy={id:items[0].id,sequence};
}
function copyCapture(item,arrival){return copyNewCapture({settings:()=>store.data.settings,item,items:store.data.items,
  write:writeCaptureCopy,
  pasting:()=>arrival.pasting||pastingNow(),order:captureTurns,turn:arrival.turn,failed:captureNotCopied,
  clipboardChanged:async()=>{const [then,now]=await Promise.all([arrival.sequence,clipboardSequenceNow()]);
    // Read after the wait and right before the write: a card copied meanwhile wins.
    if(arrival.userWrites!==userClipboardWrites)return true;
    return clipboardChangedSince({then,now,own:ownCaptureSequence,unverified:lastCaptureCopy?.sequence===null});}})
  .catch(error=>{console.warn('New capture copy error:',error?.message||error);return false;});}
// Saving a crop or markup on the capture that was just copied copies the edited image.
async function recopyEdited(id){
  // Checked when its turn comes, behind the capture's own copy if that is still
  // writing, and after any earlier re-copy that moved the record on.
  await captureTurns.serialize(async()=>{
    const item=store.data.items.find(entry=>entry.id===id),last=lastCaptureCopy;if(!item||last?.id!==id)return false;
    // A copy or direct paste that starts while the sequence is read wins.
    const writes=appClipboardWrites,current=await clipboardSequenceNow();
    if(lastCaptureCopy!==last||appClipboardWrites!==writes||pastingNow())return false;
    return recopyEditedCapture({settings:store.data.settings,item,items:store.data.items,last,current,write:writeCaptureCopy,failed:text=>{void captureNotCopied(text);}});
  });
}
async function copy(payload,paste=false) {
  if(pastePromise)return pastePromise;
  const selected=store.selected(ids(payload.ids));
  if(!selected.length)throw new Error('Select an item first');
  const target=paste?pasteTargets.resolve(previous):previous;
  if(paste)previous=target;
  if(paste&&(!target||!target.editable||target.secure))throw new Error('Select an editable field in another application, then reopen the shelves.');
  if(paste){
    const generation=++pasteGeneration;
    const current=()=>{if(generation!==pasteGeneration)throw new Error('Paste canceled by another browsing action.');};
    const operation=(async()=>{try{
      await native.preparePaste(target);current();await hide(false);current();
      // The helper may have restored the field before hiding our source UI.
      // Validate the exact destination again after dismissal and before any
      // clipboard mutation, just as the native Mac coordinator does.
      await native.validatePaste(target);current();await writeClipboard(selected);current();
      await native.paste({...target,prepared:true});current();if(store.data.settings.sounds)shell.beep();
    }catch(error){if(generation===pasteGeneration)await show(view);throw error;}})();
    pastePromise=operation;try{return await operation;}finally{pasteSettlesAt=performance.now()+PASTE_SETTLE_MS;if(pastePromise===operation)pastePromise=null;}
  }
  await writeClipboard(selected);
  if(store.data.settings.sounds)shell.beep();
  if(payload.keepOpen&&!paste){if(selected.length<=1)notify('Copied');return;}
  await hide();
}
async function importFile(file) {
  const stat=fs.lstatSync(file);if(!stat.isFile()||stat.isSymbolicLink())throw new Error('Select a regular file.');
  const extension=path.extname(file).toLowerCase();
  if(['.mov','.mp4'].includes(extension)){
    if(stat.size>MAXIMUM_VIDEO_BYTES)throw new Error('Recording exceeds the 2 GB import limit.');
    const inspected=await mediaJobs.probe(file);
    try{
      const after=fs.lstatSync(file);if(after.isSymbolicLink()||after.size!==stat.size||after.mtimeMs!==stat.mtimeMs||after.ino!==stat.ino)throw new Error('The recording changed while importing.');
      const item=await store.insertRecording(inspected);refreshImageSearch();return item;
    }finally{mediaJobs.release(inspected);}
  }
  if(stat.size>64*1024*1024)throw new Error('File exceeds import limit');
  if(['.txt','.md'].includes(extension)) {if(stat.size>1024*1024)throw new Error('Text file exceeds import limit');const value=decodeTextFile(fs.readFileSync(file));return store.insert(plainURL(value)?'link':'text',value);}
  const rawBytes=fs.readFileSync(file);
  if(rawBytes.length>64*1024*1024)throw new Error('File exceeds import limit');
  const dims=imageDimensions(rawBytes);if(!dims)throw new Error('Unsupported image file');if(dims.width*dims.height>80_000_000)throw new Error('File exceeds import limit');
  const image=nativeImage.createFromBuffer(rawBytes);if(image.isEmpty())throw new Error('Unsupported image file');const size=image.getSize();if(!size.width||!size.height||size.width*size.height>80_000_000)throw new Error('File exceeds import limit');const item=store.insert('image',image.toPNG(),{fullSize:true});queueOCR(item.id);refreshImageSearch();return item;
}
async function capture() {
  const wasVisible=window.isVisible();peek.cancel();pendingPeekGeneration=0;pendingPeekEvent=null;visibilityGeneration++;desiredVisible=false;shelfMotion.cancel();if(wasVisible)window.hide();viewEvent=null;broadcast({surfaceOnly:true});await shelfMotion.request('reset');
  try{
    // Capture only after the shelf window has left the compositor.
    await new Promise(resolve=>setTimeout(resolve,150));
    const display=screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
    const sources=await desktopCapturer.getSources({types:['screen'],thumbnailSize:{width:Math.round(display.size.width*display.scaleFactor),height:Math.round(display.size.height*display.scaleFactor)}});
    const source=sources.find(s=>s.display_id===String(display.id))||sources[0];if(!source||source.thumbnail.isEmpty())throw new Error('Screen capture is unavailable');
    const item=store.insert('image',source.thumbnail.toPNG(),{fullSize:true}),arrival=captureArrival(item);queueOCR(item.id);refreshImageSearch();await show('shelves',{selectId:item.id,kind:'image',preview:true,crop:true});await copyCapture(item,arrival);return{id:item.id};
  }catch(error){if(wasVisible)await show(view);throw error;}
}
async function ocr(id,quiet=false){if(ocrJobs.has(id))return ocrJobs.get(id);const promise=recognize(id,quiet);ocrJobs.set(id,promise);try{return await promise;}finally{ocrJobs.delete(id);}}
async function recognize(id,quiet=false) {
  const item=store.item(id);if(item.kind!=='image'||item.recording)throw new Error('OCR requires a still image');
  const file=store.mediaPath(id);const fingerprint=item.renderedFile||item.imageFile;
  if(item.ocrText)return{text:item.ocrText,id};
  if(!quiet)notify('Recognizing image text locally…');
  const {createWorker}=require('tesseract.js');
  const languageDirectory=path.join(store.directory,'ocr-models');fs.mkdirSync(languageDirectory,{recursive:true});
  const OCR_HASHES={eng:'45b4cb346724ac1774f1c36f42f182b887bcdb28ebe63e6fff90ac41f3fcff91',tur:'384ba0dc28040451b7818d7d60e0a88df0d3003fa5a01d713a468779bc3d8c04'};
  const validFile=(f,hash)=>{try{return fs.existsSync(f)&&crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex')===hash;}catch{return false;}};
  for(const language of ['eng','tur']) {
    const staleDecompressed=path.join(languageDirectory,language+'.traineddata');
    try{if(fs.existsSync(staleDecompressed))fs.unlinkSync(staleDecompressed);}catch(err){console.warn('Could not remove stale OCR cache:',err?.message||err);}
    const expected=OCR_HASHES[language];
    const source=app.isPackaged?path.join(process.resourcesPath,'ocr-data',language,'4.0.0_best_int',language+'.traineddata.gz'):path.join(__dirname,'node_modules','@tesseract.js-data',language,'4.0.0_best_int',language+'.traineddata.gz');
    const destination=path.join(languageDirectory,language+'.traineddata.gz');
    if(!verifiedOcrModels.has(destination)){if(!validFile(destination,expected)){if(!validFile(source,expected))throw new Error(`OCR source model invalid for ${language}`);fs.copyFileSync(source,destination);if(!validFile(destination,expected))throw new Error(`OCR model integrity verification failed for ${language}`);}verifiedOcrModels.add(destination);}
  }
  const worker=await createWorker(['eng','tur'],1,{langPath:languageDirectory,cachePath:languageDirectory,cacheMethod:'none',gzip:true});
  try{let image=nativeImage.createFromPath(file);const size=image.getSize(),scale=Math.min(1,2400/Math.max(size.width,size.height));if(scale<1)image=image.resize({width:Math.round(size.width*scale),height:Math.round(size.height*scale)});const result=await worker.recognize(image.toPNG());if(!store.data.items.includes(item)||(item.renderedFile||item.imageFile)!==fingerprint)throw new Error('Image changed during recognition');item.ocrText=String(result.data.text||'').slice(0,1024*1024);store.persist();if(!quiet)notify(item.ocrText?'Image text ready':'No text found in this image.');else broadcast();return{text:item.ocrText,id};}
  finally{await worker.terminate();}
}
// Win+Shift+S, PrtSc and Win+PrtSc save into the Screenshots known folder,
// which follows Pictures (often redirected to OneDrive) unless relocated.
// The relocated path is read through PowerShell as Base64 UTF-8 so non-ASCII
// folder names survive any console code page. Each reconfigure re-resolves it
// off the main path; watchers are rebuilt only when the folder changes, and a
// failed lookup retries after a minute.
let systemScreenshots=null,resolvingScreenshots=false,screenshotRetry=null;
function resolveSystemScreenshotFolder() {
  if(resolvingScreenshots)return;resolvingScreenshots=true;clearTimeout(screenshotRetry);
  const ready=folder=>{try{if(folder&&path.isAbsolute(folder)){fs.mkdirSync(folder,{recursive:true});if(fs.statSync(folder).isDirectory())return folder;}}catch{}return null;};
  const {executable:powershell,args,options}=screenshotFolderQueryCommand();
  require('node:child_process').execFile(powershell,args,options,(error,stdout)=>{
    resolvingScreenshots=false;
    const relocated=error?'':Buffer.from(String(stdout).trim(),'base64').toString('utf8');
    const folder=ready(relocated)||ready(path.join(app.getPath('pictures'),'Screenshots'));
    if(!folder)screenshotRetry=setTimeout(()=>{if(store.data.settings.watchSystemScreenshots)resolveSystemScreenshotFolder();},60000);
    if(folder!==systemScreenshots){systemScreenshots=folder;configureWatchers(false);}
  });
}
function systemScreenshotFolder(resolve) {
  if(testMode||process.platform!=='win32'||!store.data.settings.watchSystemScreenshots)return null;
  if(resolve)resolveSystemScreenshotFolder();
  return systemScreenshots;
}
function configureWatchers(resolve=true) {
  folderWatchers??=new FolderWatchers({importFile,notify,closing:()=>closing,imported:record=>{broadcast();const arrival=captureArrival(record);void (async()=>{await revealCapturedImage(record);await copyCapture(record,arrival);})().catch(err=>{console.warn('Watch folder import error:',err?.message||err);});}});
  folderWatchers.configure(watchedFolders(store.data.settings,systemScreenshotFolder(resolve)));
}
let shortcutRegistry,shortcutRecording=null;
function finishShortcutRecording(token=null){
  if(!shortcutRecording||(token!==null&&shortcutRecording.token!==token))return;
  const current=shortcutRecording;shortcutRecording=null;current.resume();
}
function startShortcutRecording(token){
  if(typeof token!=='string'||!/^[A-Za-z0-9:-]{1,100}$/.test(token))throw new Error('Invalid shortcut recorder.');
  if(shortcutRecording?.token===token)return;
  if(!window?.isVisible()||!window.isFocused())throw new Error('Focus the shortcut recorder before recording.');
  if(!shortcutRegistry)configureShortcuts();
  const resume=shortcutRegistry.suspend(),previous=shortcutRecording;shortcutRecording={token,resume};previous?.resume();
}

function configureShortcuts(previousPreferences=null) {
  shortcutRegistry??=new GlobalShortcuts(globalShortcut,{
    toggle:()=>desiredVisible?hide():show('shelves'),
    search:()=>show('shelves',{search:true}),library:()=>show('library'),
    copyLatest:async()=>{const image=store.data.items.filter(item=>item.kind==='image'&&!item.trashedAt&&!item.hiddenFromShelf).sort((a,b)=>b.createdAt-a.createdAt)[0];if(image){await writeClipboard([image]);notify('Copied');if(store.data.settings.sounds)shell.beep();}},
    screenshot:capture
  },{failed:error=>notify(error.message)});
  const rejected=shortcutRegistry.update(store.data.settings.shortcuts);
  if(rejected.length){
    if(previousPreferences)store.modify('setSettings',{patch:{shortcuts:Object.fromEntries(rejected.map(value=>[value.action,previousPreferences[value.action]||'']))}});
    const unrestored=rejected.filter(value=>value.restorationFailed).map(value=>value.action);
    message=(rejected.length===1?`Shortcut ${rejected[0].shortcut} is unavailable. `:`Shortcuts ${rejected.map(value=>value.shortcut).join(', ')} are unavailable. `)+(unrestored.length?'Could not restore: '+unrestored.join(', ')+'.':rejected.some(value=>value.previous)?'Working previous shortcuts are kept.':'Choose another combination in Settings.');
  }
  return rejected;
}

const modelActions=new Set(['pin','name','details','retain','note','unassign','removeTag','renameTag','deleteTag','folder','createFolder','renameFolder','removeFolder','tag','remove','undo','trash','trashUndoably','undoTrash','restore','delete','emptyTrash','editText','saveImage','cleanup','clearUnsavedHistory']);
async function command(action,payload={}) {
  if(typeof action!=='string'||!payload||typeof payload!=='object'||Array.isArray(payload)||JSON.stringify(payload).length>92_000_000)throw new Error('Invalid command');
  if(action==='peekHold')return{ok:peek.hold(),peeking:peek.active||peek.pending};
  if(action==='peekRelease')return{ok:peek.release(),peeking:peek.active||peek.pending};
  if(action==='cancelPeek'){
    const wasPending=peek.pending,canceled=cancelPeekState()||wasPending;
    if(canceled&&window&&!window.isDestroyed()&&desiredVisible&&!window.isFocused())window.focus();
    const packet=canceled?broadcast({surfaceOnly:true}):state(undefined,{surfaceOnly:true});
    return{...packet,result:{canceled}};
  }
  cancelPeekState();
  message='';let result;
  if(action==='beginShortcutRecording')startShortcutRecording(payload.token);
  else if(action==='endShortcutRecording'){if(typeof payload.token==='string')finishShortcutRecording(payload.token);}
  else if(modelActions.has(action)){if(action==='saveImage'){if(typeof payload.dataUrl!=='string'||payload.dataUrl.length>90_000_000||!/^data:image\/png;base64,/i.test(payload.dataUrl))throw new Error('Invalid edited image');const comma=payload.dataUrl.indexOf(',');if(!withinPixelLimit(Buffer.from(payload.dataUrl.slice(comma+1,comma+1+65536),'base64'),80_000_000))throw new Error('Invalid edited image');const decoded=nativeImage.createFromDataURL(payload.dataUrl);if(decoded.isEmpty()||decoded.getSize().width*decoded.getSize().height>80_000_000)throw new Error('Invalid edited image');}result=store.modify(action,payload);if(action==='saveImage'){queueOCR(payload.id);await recopyEdited(payload.id).catch(error=>console.warn('Edited capture copy error:',error?.message||error));}if(['saveImage','remove','delete','emptyTrash','trash','trashUndoably','undoTrash','restore','undo','cleanup','clearUnsavedHistory'].includes(action))refreshImageSearch();if(action==='remove'||action==='trash'||action==='trashUndoably'||action==='delete'||action==='emptyTrash'||action==='clearUnsavedHistory')viewEvent={removedIds:['clearUnsavedHistory','emptyTrash','trash','trashUndoably'].includes(action)||action==='delete'&&Array.isArray(result?.ids)?result.ids:payload.ids||[payload.id],serial:crypto.randomUUID()};}
  else if(action==='show'||action==='search')await show('shelves',action==='search'?{search:true}:null);
  else if(action==='hide'){if(pastePromise){pasteGeneration++;cancelNativePaste();}await hide();}
  else if(action==='library'||action==='settings')await show(action);
  else if(action==='windowClose'){if(pastePromise){pasteGeneration++;cancelNativePaste();}await hide();}
  else if(action==='windowMinimize'){if(view!=='shelves'){rememberNormalBounds();window.minimize();}}
  else if(action==='windowMaximize'){if(view!=='shelves'){if(window.isMaximized())window.unmaximize();else window.maximize();rememberNormalBounds();}}
  else if(action==='copy'||action==='paste')await copy(payload,action==='paste');
  else if(action==='cancelTrim'){recordingTrims.get(payload.id)?.abort();result={canceled:true};}
  else if(action==='trimRecording'){
    const item=store.item(payload.id);
    if(!item.recording||item.trashedAt||recordingTrims.has(item.id))throw new Error('Select an available recording.');
    const fingerprint=(item.renderedVideoFile||item.videoFile).slice(0,64);
    if(payload.sourceFingerprint!==fingerprint)throw new Error('The recording changed. Reopen its preview before trimming.');
    if(!Number.isFinite(payload.startMs)||!Number.isFinite(payload.endMs)||payload.startMs<0||payload.endMs>item.durationMs||payload.endMs-payload.startMs<50)throw new Error('Choose a nonempty interval within this recording.');
    const controller=new AbortController();recordingTrims.set(item.id,controller);let trimmed;
    try{
      trimmed=await mediaJobs.trim(store.mediaPath(item.id),{startMs:payload.startMs,endMs:payload.endMs,signal:controller.signal});
      if(controller.signal.aborted)throw new Error('Video operation canceled.');
      await store.commitRecordingTrim({id:item.id,sourceFingerprint:fingerprint,...trimmed,signal:controller.signal});
      result={id:item.id};refreshImageSearch();
    }finally{recordingTrims.delete(item.id);if(trimmed)mediaJobs.release(trimmed);}
  }
  else if(action==='openLink'){const item=store.item(payload.id);const url=plainURL(item.url);if(item.kind!=='link'||!url)throw new Error('Link unavailable');await shell.openExternal(url);}
  else if(action==='openFile'||action==='revealFile'){
    const item=store.item(payload.id);if(item.kind!=='image')throw new Error('Select an image first.');
    const file=store.mediaPath(item.id);if(action==='revealFile')shell.showItemInFolder(file);else {const failure=await shell.openPath(file);if(failure)throw new Error('The image could not be opened.');}
  }
  else if(action==='refreshLink'){
    const item=store.item(payload.id);if(item.kind!=='link')throw new Error('Select a link first.');
    if(!store.data.settings.fetchLinkMetadata)throw new Error('Enable link metadata in Sources before refreshing link previews.');
    // Invalidate the in-flight job by identity; its completion must not replace
    // the new request's title or thumbnail after the user explicitly refreshes.
    await enrich(item.id,{refresh:true});result={id:item.id};
  }
  else if(action==='capture')result=await capture();
  else if(action==='newNote'){result={id:store.createNote(payload).id};}
  else if(action==='import'){const response=await dialog.showOpenDialog(window,{properties:['openFile','multiSelections'],filters:[{name:mainText('Images, recordings and text'),extensions:['png','jpg','jpeg','webp','bmp','mov','mp4','txt','md']}]});const imported=[],failures=[];for(const file of response.filePaths){try{const item=await importFile(file);imported.push(item.id);if(item.kind==='link')void enrich(item.id);}catch(error){failures.push({filename:path.basename(file),error:error.message});}}result={ids:imported,failed:failures.length};if(failures.length){const [first,...others]=failures;const localizedError=mainText(first.error);const summary=imported.length?mainText('Imported %d · failed %d. %@: %@',imported.length,failures.length,first.filename,localizedError):`${first.filename}: ${localizedError}`;message=[summary,...others.map(failure=>`${failure.filename}: ${mainText(failure.error)}`)].join('; ');}}
  else if(action==='searchImages'){if(!imageSearch)throw new Error('Offline image search is unavailable.');result=await imageSearch.search(payload.query,payload.eligibleIds);}
  else if(action==='ocr')result=await ocr(payload.id);
  else if(action==='copyOCR'){const recognized=await ocr(payload.id);if(!recognized.text.trim())throw new Error('No text found in this image.');await writeClipboard([{kind:'text',text:recognized.text}]);result=recognized;notify('Recognized text copied');}
  else if(action==='export'){
    const selected=store.selected(ids(payload.ids));if(!selected.length)throw new Error('Select an item first');
    const response=await dialog.showOpenDialog(window,{properties:['openDirectory','createDirectory']});if(response.filePaths[0]){
      const exported=await exportCopies(selected,response.filePaths[0],{mediaPath:id=>store.mediaPath(id)});
      result={count:exported.count,failed:exported.failed};message=exported.message;
    }
  }
  else if(action==='startDrag'){
    const selected=store.selected(ids(payload.ids));if(!selected.length||selected.length>1000)throw new Error('Select up to 1000 items to drag.');
    dragFiles??=new DragFiles(store.directory);const batch=dragFiles.prepare(selected,id=>store.mediaPath(id));
    let icon;try{
      const image=selected.find(item=>item.kind==='image');
      if(image){
        const raw=nativeImage.createFromPath(store.posterPath(image.id));
        const sz=raw.getSize(),maxD=64,scale=Math.min(1,maxD/Math.max(sz.width||1,sz.height||1));
        icon=raw.resize({width:Math.max(16,Math.round((sz.width||maxD)*scale)),height:Math.max(16,Math.round((sz.height||maxD)*scale))});
      }else{
        icon=appIcon().resize({width:48,height:48});
      }
      if(!icon||icon.isEmpty())icon=appIcon().resize({width:48,height:48});
    }catch{
      try{icon=appIcon().resize({width:48,height:48});}catch{}
    }
    try{
      if(window&&view==='shelves'){
        setOverlayDragPassThrough(true);
      }
      window.webContents.startDrag({files:batch.files,icon});
    }catch(error){
      if(batch.batch)dragFiles.remove(batch.batch);
      throw error;
    }finally{
      setOverlayDragPassThrough(false);
    }
  }
  else if(action==='dragStartOverlay'){
    if(window&&view==='shelves'){
      setOverlayDragPassThrough(true);
    }
    result=true;
  }
  else if(action==='dragEndOverlay'){
    setOverlayDragPassThrough(false);
    if(payload.completed&&view==='shelves')void hide(false);
    result=true;
  }
  else if(action==='setSettings'){
    if(payload.recordingToken!==undefined){if(typeof payload.recordingToken!=='string')throw new Error('Invalid shortcut recorder.');finishShortcutRecording(payload.recordingToken);}
    const patch={...payload.patch};
    if(Object.hasOwn(patch,'watchFolders'))throw new Error('Choose watched folders with the folder picker.');
    const wasIndexingImages=!!store.data.settings.indexImages;
    const previousShortcuts={...store.data.settings.shortcuts};
    store.modify('setSettings',{patch});if(wasIndexingImages&&!store.data.settings.indexImages)ocrQueue.discardPending();if(Object.hasOwn(patch,'retentionDays'))refreshImageSearch();if(Object.hasOwn(patch,'shortcuts')&&configureShortcuts(previousShortcuts).length)result={error:message};
    if(['captureText','captureImages','captureLinks'].some(key=>Object.hasOwn(patch,key)))lastGeneration.sequence=0;
    if(Object.hasOwn(patch,'watchSystemScreenshots'))configureWatchers();
    if(Object.hasOwn(patch,'launchAtLogin'))applyLoginItemSetting(app,patch.launchAtLogin,{testMode});
    if(Object.hasOwn(patch,'autoCheckUpdates')&&patch.autoCheckUpdates&&!development)void updateScheduler.tick({force:true});
  }else if(action==='watchFolder'||action==='chooseWatchFolder'){const response=await dialog.showOpenDialog(window,{properties:['openDirectory']});if(response.filePaths[0]){store.modify('setSettings',{patch:{watchFolders:[...store.data.settings.watchFolders,response.filePaths[0]]}});configureWatchers();}}
  else if(action==='unwatchFolder'){const index=payload.index;if(!Number.isInteger(index)||index<0||index>=store.data.settings.watchFolders.length)throw new Error('Invalid watched folder');store.modify('setSettings',{patch:{watchFolders:store.data.settings.watchFolders.filter((_v,i)=>i!==index)}});configureWatchers();}
  else if(action==='checkUpdates'||action==='refreshUpdates'){if(development)updates.set({status:'development',message:'Development builds use a separate library. Install an official release to use its signed update channel.'});else await updates.check({force:action==='checkUpdates'});}
  else if(action==='installUpdate'){
    if(development)throw new Error('Development builds cannot install official updates.');
    if(process.platform!=='win32')throw new Error('Windows installer can run only on Windows.');
    await updates.install(launchInstaller);app.quit();
  }else if(action==='quit')app.quit();
  else throw new Error('Unknown command');
  const packet=broadcast({surfaceOnly:['show','search','hide','library','settings','windowClose','windowMinimize','windowMaximize','dragStartOverlay','dragEndOverlay'].includes(action)});return result===undefined?packet:{...packet,result};
}

let applicationIcon;
function appIcon(){
  if(!applicationIcon){
    applicationIcon=nativeImage.createFromPath(path.join(__dirname,'assets','clipboardline.png'));
    if(applicationIcon.isEmpty())throw new Error('The ClipBoardLine application icon is missing.');
  }
  return applicationIcon;
}
if(!app.requestSingleInstanceLock())app.quit();
else app.whenReady().then(async()=>{
  store=new Store(app.getPath('userData'));mediaJobs=new MediaJobs({directory:path.join(store.directory,'media-jobs')});try{dragFiles=new DragFiles(store.directory);}catch{}updates=new Updates(path.join(store.directory,'updates'),{build:BUILD_NUMBER,version:app.getVersion(),changed:()=>broadcast(),available:updateAvailable});
  updateScheduler=new AutomaticUpdateScheduler(updates,{enabled:()=>!development&&!testMode&&store.data.settings.autoCheckUpdates});
  const searchPaths=modelPaths({packaged:app.isPackaged,resourcesPath:process.resourcesPath,sourceDirectory:__dirname});
  let ortModule=null,runtimeDirectory=null;try{ortModule=require.resolve('onnxruntime-web/wasm').replace(/app[.]asar([\\/])/,'app.asar.unpacked$1');runtimeDirectory=path.dirname(ortModule);}catch{}
  imageSearch=new ImageSearch({...searchPaths,ortModule,runtimeDirectory,cacheDirectory:path.join(store.directory,'image-search'),items:()=>store.data.items,readImage:readSemanticImage,changed:()=>broadcast({surfaceOnly:true})});refreshImageSearch();
  protocol.handle('appmedia',async request=>{
    try{
      if(testMode&&mediaDiagnostics.length<100)mediaDiagnostics.push({method:request.method,origin:request.headers.get('Origin'),initiator:request.initiatorOrigin??null});
      // CORS permits the local editor to export its canvas.
      // Sender/frame controls remain the application authorization boundary;
      // origin checks here also reject remote-site media reads.
      const corsOrigin=mediaOrigin({method:request.method,origin:request.headers.get('Origin'),initiator:request.initiatorOrigin});
      if(!corsOrigin)return new WebResponse('Not found',{status:404});
      const url=new URL(request.url);const match=/^\/([0-9a-f-]{36})(\/original|\/thumbnail|\/video(?:\/original)?)?$/.exec(url.pathname);
      if(url.hostname!=='media'||!match||url.hash)return new WebResponse('Not found',{status:404});
      let file,mime='image/png';
      if(match[2]==='/thumbnail'){const item=store.item(match[1]);if(!/^[a-f0-9]{64}\.png$/.test(item.thumbnailFile||''))return new WebResponse('Not found',{status:404});file=path.join(store.mediaDirectory,item.thumbnailFile);if(fs.lstatSync(file).isSymbolicLink())return new WebResponse('Not found',{status:404});}
      else if(match[2]?.startsWith('/video')){const item=store.item(match[1]);if(!item.recording)return new WebResponse('Not found',{status:404});file=store.mediaPath(item.id,match[2]==='/video/original');mime=path.extname(file)==='.mov'?'video/quicktime':'video/mp4';}
      else file=store.posterPath(match[1],match[2]==='/original');
      if(!mediaGenerationMatches(url.search,match[2],file))return new WebResponse('Not found',{status:404});
      return mediaResponse(file,{mime,origin:corsOrigin,range:request.headers.get('Range'),Response:WebResponse});
    }catch{return new WebResponse('Not found',{status:404});}
  });
  window=new BrowserWindow({width:1200,height:760,minWidth:1,minHeight:1,show:false,frame:false,transparent:true,backgroundColor:'#00000000',hasShadow:false,skipTaskbar:true,alwaysOnTop:true,icon:appIcon(),
    webPreferences:{preload:path.join(__dirname,'preload.cjs'),nodeIntegration:false,contextIsolation:true,sandbox:true,webSecurity:true,devTools:testMode}});
  window.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  window.webContents.on('will-navigate',(event,url)=>{if(url!==entry)event.preventDefault();});
  window.webContents.on('will-frame-navigate',event=>{if(!event.isMainFrame||event.url!==entry)event.preventDefault();});
  window.webContents.on('will-attach-webview',event=>event.preventDefault());
  window.webContents.session.setPermissionRequestHandler((_contents,_permission,callback)=>callback(false));
  window.on('focus',()=>{
    const cancelingAutoRetract=peek.cancelRetractOnFocus(visibilityGeneration,desiredVisible);
    if(!showing&&!pastePromise&&!cancelingAutoRetract)previous=pasteTargets.reenter();
    if(cancelingAutoRetract){void show(view||'shelves');return;}
    if(cancelPeekState())broadcast({surfaceOnly:true});
  });
  window.on('close',event=>{finishShortcutRecording();if(!closing){event.preventDefault();void hide();}});
  window.on('resize',()=>{if(applyingBounds)return;rememberNormalBounds();broadcast({surfaceOnly:true});});window.on('move',rememberNormalBounds);window.on('maximize',()=>{if(applyingBounds)return;rememberNormalBounds();broadcast({surfaceOnly:true});});window.on('unmaximize',()=>{if(applyingBounds)return;rememberNormalBounds();broadcast({surfaceOnly:true});});
  window.webContents.on('did-finish-load',()=>{lastBroadcastLibraryRevision=-1;setOverlayDragPassThrough(false);});
  ipcMain.handle('clipboardline:state',event=>{trusted(event);return state();});
  ipcMain.on('clipboardline:shelf-motion-finished',(event,value)=>{trusted(event);shelfMotion.acknowledge(value);});
  ipcMain.handle('clipboardline:command',async(event,action,payload)=>{trusted(event);try{return await command(action,payload);}catch(error){notify(error.message);return state({error:error.message});}});
  window.on('blur',()=>{if(shortcutRecording){finishShortcutRecording();broadcast({surfaceOnly:true});}});
  window.on('hide',()=>finishShortcutRecording());
  window.webContents.on('render-process-gone',()=>{finishShortcutRecording();setOverlayDragPassThrough(false);});
  window.webContents.on('did-start-navigation',()=>finishShortcutRecording());
  await window.loadURL(entry);
  monitor=native.monitor(()=>{if(!testMode)void readClipboard();},error=>{monitor?.kill();monitor=null;pasteTargets.clear();if(!closing)notify(error.message+' Falling back to bounded clipboard polling.');},focus=>pasteTargets.observe(focus));
  if(!testMode||testTray){
    if(process.platform==='win32')app.setAppUserModelId('com.clipboardline.desktop.windows');
    createTray();
  }
  if(!testMode){
    migrateLoginItemSetting(app,store.data.settings.launchAtLogin,{testMode,development});
    updates.announce();
    configureShortcuts();configureWatchers();

    clipboardTimer=setInterval(()=>{if(!monitor)void readClipboard();},1000);
    retentionTimer=setInterval(()=>{store.expire();refreshImageSearch();broadcast();},3600000);
    updateTimer=setInterval(()=>void updateScheduler.tick(),60000);
    updateLaunchTimer=setTimeout(()=>void updateScheduler.tick(),10000);updateLaunchTimer.unref();
    powerMonitor.on('resume',()=>void updateScheduler.tick());
  }
  windowReady=true;if(!startHidden)await show('shelves');
  // Test hooks are main-process only and require an explicit isolated data path.
  if(testMode&&testFolder)global.__clipboardLineTest={store,command,state,readClipboard,writeClipboard,clipboardContent,privateClipboard,importFile,getMediaJobs:()=>mediaJobs,getWindow:()=>window,getTray:()=>({tray,presentation:trayPresentation}),getTarget:()=>previous,setTarget:value=>{previous=value;},getObservedTarget:()=>pasteTargets.reenter(),getCaptureAdmissionState:()=>({capturing,pendingClipboard}),getPeekState:()=>({active:peek.active,held:peek.held,pending:peek.pending,pendingHeld:peek.pendingHeld,retracting:peek.retracting,generation:peek.generation}),getShortcutRecordingState:()=>({token:shortcutRecording?.token||null,suspended:shortcutRegistry?.suspended||false}),getImageSearch:()=>imageSearch,getMediaDiagnostics:()=>mediaDiagnostics.map(value=>({...value})),enableShortcuts:configureShortcuts,getUpdates:()=>updates,setUpdates:value=>{updates=value;updates.changed=()=>broadcast();updates.available=updateAvailable;updateScheduler=new AutomaticUpdateScheduler(updates,{enabled:()=>store.data.settings.autoCheckUpdates});},getUpdateScheduler:()=>updateScheduler,capture,native};
}).catch(error=>{dialog.showErrorBox(mainText('ClipBoardLine could not start'),mainText(error.message));app.exit(1);});
app.on('second-instance',(_event,commandLine)=>{if(!shouldShowOnSecondInstance({commandLine}))return;startHidden=false;if(window&&windowReady)void show('shelves');});
app.on('activate',()=>{if(window)void show('shelves');});
app.on('before-quit',()=>{closing=true;cancelPeekState();visibilityGeneration++;shelfMotion.cancel();trayPresentation?.dispose();tray?.destroy();cancelRecordingTrims();mediaJobs?.dispose();dragFiles?.dispose();clearTimeout(imageSearchTimer);void imageSearch?.stop();clearInterval(clipboardTimer);clearInterval(retentionTimer);clearInterval(updateTimer);clearTimeout(updateLaunchTimer);monitor?.kill();folderWatchers?.close();shortcutRegistry?.dispose();globalShortcut.unregisterAll();});
