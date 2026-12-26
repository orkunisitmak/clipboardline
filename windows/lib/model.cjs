'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {execFileSync}=require('node:child_process');
const {windowsEnvironment}=require('./windows-environment.cjs');
const {CAPTURED_IMAGE_BYTES,CAPTURED_IMAGE_PIXELS}=require('./clipboard-policy.cjs');
const {textIdentity}=require('./text-identity.cjs');
const {metadata:recordingMetadata,MAXIMUM_VIDEO_BYTES}=require('./media.cjs');
const MANAGED_MEDIA=/^[a-f0-9]{64}\.(png|mp4|mov)$/;

const KINDS = ['image', 'text', 'link', 'file'];
const DEFAULT_KINDS = KINDS.slice(0, 3); // Files join when their capture is turned on.
const {filePaths}=require('./file-cards.cjs');
const DEFAULTS = Object.freeze({
  visibleKinds: DEFAULT_KINDS, stackShelves: false, captureText: false, captureFiles: false, qrLinks: true, captureImages: false, captureLinks: true,fetchLinkMetadata:true,
  retentionDays: {image: 30, text: 30, link: 30, file: 30},
  shortcuts: {toggle: 'Control+Alt+T', search: 'Control+Alt+S', library:'', copyLatest:'', screenshot: 'Control+Alt+A'},
  localShortcuts: {},
  autoCheckUpdates: true, watchFolders: [], watchSystemScreenshots: true, openAfterScreenshot: true,
  theme:'soft', cardSize:'medium', sounds:false, launchAtLogin:false, language:'system',indexImages:true,
  libraryListMode:false,libraryInspectorVisible:true,librarySidebarVisible:true,librarySidebarWidth:220,libraryInspectorWidth:300,
  libraryListColumns:{title:300,kind:80,tags:150,created:130},recentPinFolderIds:[]
});
const clone = value => structuredClone(value);
const fail = message => { throw new Error(message); };
function incompleteDeletion(message){const error=new Error('Permanent deletion is incomplete. '+message+' Retry cleanup in Settings.');error.committed=true;return error;}
function text(value, maximum = 1024 * 1024, empty = false) {
  if (typeof value !== 'string' || value.length > maximum || (!empty && !value.length) || value.includes('\0')) fail('Invalid text');
  return value;
}
function sizedText(value, empty = false) {
  if (typeof value === 'string' && Buffer.byteLength(value, 'utf8') > 1024 * 1024) fail('Invalid text');
  return text(value, 1024 * 1024, empty);
}
function ids(value) {
  if (!Array.isArray(value) || value.length > 10000 || value.some(id => typeof id !== 'string' || !/^[0-9a-f-]{36}$/.test(id))) fail('Invalid item selection');
  return [...new Set(value)];
}
function settings(patch, previous = DEFAULTS) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) fail('Invalid settings');
  const out = clone(previous);
  for (const [key, value] of Object.entries(patch)) {
    if (['captureText', 'captureFiles', 'qrLinks', 'captureImages', 'captureLinks', 'fetchLinkMetadata','autoCheckUpdates', 'watchSystemScreenshots', 'openAfterScreenshot','sounds','launchAtLogin','indexImages','stackShelves','libraryListMode','libraryInspectorVisible','librarySidebarVisible'].includes(key)) {
      if (typeof value !== 'boolean') fail('Invalid preference');
      out[key] = value;
    } else if (key === 'visibleKinds') {
      if (!Array.isArray(value) || value.some(k => !KINDS.includes(k))) fail('Invalid visible shelves');
      out[key] = [...new Set(value)];
    } else if (key === 'retentionDays') {
      for (const [kind, days] of Object.entries(value || {})) {
        if (!KINDS.includes(kind) || !Number.isInteger(days) || days < 0 || days > 3650) fail('Invalid history duration');
        out.retentionDays[kind] = days;
      }
    } else if (key === 'shortcuts') {
      for (const [action, shortcut] of Object.entries(value || {})) {
        if (!['toggle', 'search', 'library', 'copyLatest', 'screenshot'].includes(action) || typeof shortcut !== 'string' || shortcut.length > 80 || /[\r\n\0]/.test(shortcut)) fail('Invalid shortcut');
        out.shortcuts[action] = shortcut;
      }
    } else if (key === 'localShortcuts') {
      for (const [action, shortcut] of Object.entries(value || {})) {
        if (!/^[a-zA-Z][a-zA-Z0-9_-]{0,60}$/.test(action) || ['constructor','prototype','__proto__'].includes(action)) fail('Invalid local shortcut');
        if(shortcut===null){delete out.localShortcuts[action];continue;}
        if(typeof shortcut !== 'string' || shortcut.length > 80 || /[\r\n\0]/.test(shortcut)) fail('Invalid local shortcut');
        out.localShortcuts[action] = shortcut;
      }
    } else if(key==='recentPinFolderIds') {
      if(!Array.isArray(value)||value.length>8)fail('Invalid recent folders');out.recentPinFolderIds=ids(value);
    } else if(key==='libraryListColumns') {
      if(!value||typeof value!=='object'||Array.isArray(value))fail('Invalid library columns');
      for(const [column,width] of Object.entries(value)){
        const limits=new Map([['title',[180,1200]],['kind',[70,400]],['tags',[80,800]],['created',[100,500]]]).get(column);
        if(!limits||!Number.isInteger(width)||width<limits[0]||width>limits[1])fail('Invalid library column width');out.libraryListColumns[column]=width;
      }
    } else if(['librarySidebarWidth','libraryInspectorWidth'].includes(key)) {
      const [low,high]=key==='librarySidebarWidth'?[180,320]:[270,400];
      if(!Number.isInteger(value)||value<low||value>high)fail('Invalid library panel width');out[key]=value;
    } else if (['theme','cardSize','language'].includes(key)) {
      const values={theme:['soft','neutral'],cardSize:['small','medium','large'],language:['system','en','tr','es','fr','pt-BR','az','zh-Hans','ja','ko']};
      if(!values[key].includes(value))fail('Invalid appearance preference');out[key]=value;
    } else if (key === 'watchFolders') {
      if (!Array.isArray(value) || value.length > 20 || value.some(v => typeof v !== 'string' || !path.isAbsolute(v) || v.length > 4096)) fail('Invalid watched folder');
      out.watchFolders = [...new Set(value)];
    } else fail('Unknown preference');
  }
  return out;
}
// Match macOS libraryFolded: sibling folder and tag names ignore case, width and diacritics.
// Only the ideographic space, compatibility jamo and the Halfwidth and Fullwidth Forms
// block get compatibility mapping, so ＡＢＣ matches ABC while m² stays distinct from m2.
const foldedName=value=>value.replace(/[\u3000\u3131-\u318e\uff01-\uffee]/g,character=>character==='\uffe3'?'\u00af':character.normalize('NFKC')).normalize('NFD').replace(/[\u0300-\u036f]/g,'').normalize('NFC').toLowerCase();
function trashUndoFingerprint(item){return crypto.createHash('sha256').update(JSON.stringify(item)).digest('hex');}
function trashUndoMatches(item,entry){return !!item&&item.trashedAt!=null&&item.trashedAt===entry.afterTrashedAt&&item.updatedAt===entry.afterUpdatedAt&&(item.captureRevision??null)===entry.captureRevision&&trashUndoFingerprint(item)===entry.fingerprint;}
function availableTrashUndo(items,journal){if(!journal?.length)return false;const byID=new Map(items.map(item=>[item.id,item]));for(let index=journal.length-1;index>=0;index--)if(journal[index].some(entry=>trashUndoMatches(byID.get(entry.id),entry)))return true;return false;}
// Match macOS cleanedName: at most 64 Characters (grapheme clusters, like
// Swift's String.count) and nothing from CharacterSet.controlCharacters (Cc and
// Cf), whether a tag or folder is added or renamed.
const graphemes=new Intl.Segmenter('en',{granularity:'grapheme'});
// 64 graphemes can span far more UTF-16 units; this only bounds raw input.
const TAG_INPUT_LIMIT=4096;
const validTagName=name=>!/[\p{Cc}\p{Cf}]/u.test(name)&&[...graphemes.segment(name)].length<=64;
// Match macOS nameAndPin: 1-160 Characters, at most 1024 UTF-8 bytes, and no
// control, line or paragraph separator characters.
// Swift's .whitespacesAndNewlines also trims U+0085, which String.trim() keeps.
const trimName=value=>value.replace(/^\p{White_Space}+|\p{White_Space}+$/gu,'');
function itemName(value){let name='';try{name=text(typeof value==='string'?trimName(value):value,TAG_INPUT_LIMIT,true);}catch{}if(!name||[...graphemes.segment(name)].length>160||Buffer.byteLength(name)>1024||/[\p{Cc}\p{Zl}\p{Zp}]/u.test(name))fail('Enter a name (1–160 characters)');return name;}
function saved(item) { return item.retainedAt != null || item.pinned || item.folderIds.length > 0 || item.tags.length > 0; }
// Match macOS LinkIdentity.standalone: a copied URL keeps its link identity
// when the source adds a trailing newline or surrounding spaces.
function plainURL(value) {
  if (typeof value !== 'string') return null;
  value = value.replace(/^\p{White_Space}+|\p{White_Space}+$/gu, '');
  if (!value || /\s/.test(value) || value.length > 8192 || !/^https?:\/\/[^/\\]/i.test(value)) return null;
  try { const u = new URL(value); return ['http:', 'https:'].includes(u.protocol) && !u.username && !u.password ? u.href : null; } catch { return null; }
}

// Match macOS LinkIdentity.youtubeID.
function youtubeID(u) {
  const pieces = u.pathname.split('/').filter(Boolean), host = u.hostname;
  const id = ['youtu.be', 'www.youtu.be'].includes(host) ? pieces[0] : ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com'].includes(host) ? (['shorts', 'embed', 'live'].includes(pieces[0]) && pieces.length > 1 ? pieces[1] : u.searchParams.get('v')) : null;
  return /^[A-Za-z0-9_-]{11}$/.test(id || '') ? id : null;
}

// Match macOS LinkIdentity.normalized: utm_*, fbclid and gclid (any case) do not make a different link.
function linkIdentity(href) {
  try {
    const u = new URL(href), drop = part => { const name = part.split('=')[0]; let decoded = name; try { decoded = decodeURIComponent(name); } catch {} return /^utm_/i.test(decoded) || /^(fbclid|gclid)$/i.test(decoded); };
    u.search = u.search.slice(1).split('&').filter(part => !drop(part)).join('&');
    // Like macOS, every address of one YouTube video is https://www.youtube.com/watch?v=ID; si is a share token.
    const video = youtubeID(u);
    if (video) return 'https://www.youtube.com/watch?' + ['v=' + video, ...u.search.slice(1).split('&').filter(part => part && !['v', 'si'].includes(part.split('=')[0]))].join('&') + u.hash;
    return u.href;
  } catch { return href; }
}

// A cold PowerShell start can exceed 15 seconds on a busy machine, for example
// while antivirus scans it. The script is idempotent, so retry only a timed-out
// attempt once with a longer limit before refusing to open the library.
const PROTECTION_TIMEOUTS=[15000,45000];
function protectDirectory(directory,{powershell,script,run=execFileSync}){
  for(const [attempt,timeout] of PROTECTION_TIMEOUTS.entries()){
    try{return run(powershell,['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',script,'-Directory',directory],{windowsHide:true,timeout,stdio:['ignore','pipe','pipe'],env:windowsEnvironment()});}
    catch(error){if(error?.code!=='ETIMEDOUT'||attempt===PROTECTION_TIMEOUTS.length-1)throw error;}
  }
}
function protectionFailureDetail(error,directory){return String(error.stderr||error.message||'').replaceAll(directory,'[application data]').replace(/[\r\n]+/g,' ').slice(0,900);}
class Store {
  constructor(directory, {clock = Date.now} = {}) {
    this.directory = path.resolve(directory); this.clock = clock; this.undoStack = []; this.trashUndoStack = []; this.textIdentities = new WeakMap();this.revision=0;this.inFlightMediaReferences=new Map();
    fs.mkdirSync(this.directory, {recursive: true, mode: 0o700});
    if(fs.lstatSync(this.directory).isSymbolicLink())fail('Application data must not be a symlink.');
    if(process.platform==='win32'){
      const script=__dirname.includes('app.asar')?path.join(process.resourcesPath,'native','protect-directory.ps1'):path.join(__dirname,'..','native','protect-directory.ps1');
      const powershell=path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe');
      try{protectDirectory(this.directory,{powershell,script});}
      catch(error){fail('The private application data permissions could not be secured. Existing files were preserved. '+protectionFailureDetail(error,this.directory));}
    }
    this.mediaDirectory = path.join(this.directory, 'media'); fs.mkdirSync(this.mediaDirectory, {recursive: true, mode: 0o700});
    if(fs.lstatSync(this.mediaDirectory).isSymbolicLink())fail('Managed media must not be a symlink.');
    // Remove staging files a killed process left behind (putPNG '.png-' and putVideo '.video-'); exact names, regular files only.
    for(const name of fs.readdirSync(this.mediaDirectory))if(/^\.(?:png|video)-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(name))try{const file=path.join(this.mediaDirectory,name);if(fs.lstatSync(file).isFile())fs.unlinkSync(file);}catch{}
    this.file = path.join(this.directory, 'library.json');
    this.data = {schema: 1, items: [], folders: [], settings: clone(DEFAULTS)};
    if (fs.existsSync(this.file)) {
      if(fs.lstatSync(this.file).isSymbolicLink())fail('Library must not be a symlink.');
      if (fs.statSync(this.file).size > 64 * 1024 * 1024) fail('Library exceeds safe load size');
      let parsed;
      try { parsed = JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch { fail('Library is unreadable. Original data was preserved; recover library.json.backup.'); }
      if (parsed.schema !== 1 || !Array.isArray(parsed.items) || parsed.items.length > 20000 || !Array.isArray(parsed.folders)) fail('Unsupported library format');
      this.data = {...parsed, settings: settings(parsed.settings)};
      for (const item of this.data.items) this.validateStored(item);
      if(this.data.pendingDeletionFiles&&(!Array.isArray(this.data.pendingDeletionFiles)||this.data.pendingDeletionFiles.length>200000||this.data.pendingDeletionFiles.some(name=>typeof name!=='string'||!MANAGED_MEDIA.test(name))))fail('Invalid pending deletion state.');
    }
    this.pruneRecentFolders();
    this.privacyWarning='';
    if(this.data.pendingBackupRefresh||this.data.pendingDeletionFiles?.length)try{this.finishPermanentDeletion();}catch(error){this.privacyWarning=error.message;}
    // A killed process can leave a full copy of the library here, with text deleted since; exact names, regular files only.
    for(const name of fs.readdirSync(this.directory))if(/^library\.json(?:\.backup)?\.tmp-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(name))try{const file=path.join(this.directory,name);if(fs.lstatSync(file).isFile())fs.unlinkSync(file);}catch(error){if(error.code!=='ENOENT')this.privacyWarning||='A temporary copy of the library could not be removed.';}
    this.expire();
  }
  pruneRecentFolders(){const known=new Set(this.data.folders.map(folder=>folder.id));this.data.settings.recentPinFolderIds=(this.data.settings.recentPinFolderIds||[]).filter(id=>known.has(id));}
  validateStored(item) {
    if(item.captureRevision!=null)ids([item.captureRevision]);if(item.trashRevision!=null)ids([item.trashRevision]);
    ids([item.id]); if (!KINDS.includes(item.kind) || !Array.isArray(item.folderIds) || !Array.isArray(item.tags)) fail('Invalid library record');
    if (item.text != null) text(item.text, 1024 * 1024, true);
    if(item.note!=null)text(item.note,1024*1024,true);
    if(item.kind==='file'&&(typeof item.path!=='string'||!path.isAbsolute(item.path)||item.path.length>32767||item.path.includes('\0')))fail('Invalid file location');
    if(item.readyAt!=null&&(item.kind!=='text'||!Number.isFinite(item.readyAt)||item.readyAt<0))fail('Invalid ready text');
    if(item.createdAsNote!=null&&typeof item.createdAsNote!=='boolean')fail('Invalid note marker');
    if(item.retainedAt!=null&&(!Number.isFinite(item.retainedAt)||item.retainedAt<0))fail('Invalid saved timestamp');
    if(item.lastCopiedAt!=null&&(!Number.isFinite(item.lastCopiedAt)||item.lastCopiedAt<0))fail('Invalid copy timestamp');
    if(item.lastCapturedAt!=null&&(!Number.isFinite(item.lastCapturedAt)||item.lastCapturedAt<0))fail('Invalid capture timestamp');
    if(item.retainedAt==null&&(item.pinned||item.folderIds.length||item.tags.length))item.retainedAt=item.updatedAt||item.createdAt||this.clock();
    for (const key of ['imageFile', 'renderedFile','thumbnailFile']) if (item[key] && !/^[a-f0-9]{64}\.png$/.test(item[key])) fail('Unsafe managed media path');
    if(item.recording!==undefined&&typeof item.recording!=='boolean')fail('Invalid recording record');
    if(item.recording){if(item.kind!=='image'||!item.videoFile||!item.imageFile)fail('Invalid recording record');recordingMetadata(item);}
    for(const key of ['videoFile','renderedVideoFile'])if(item[key]&&(!item.recording||!/^[a-f0-9]{64}\.(mov|mp4)$/.test(item[key])))fail('Unsafe recording path');
  }
  persist() {
    for(const destination of [this.file,this.file+'.backup'])if(fs.existsSync(destination)&&fs.lstatSync(destination).isSymbolicLink())fail('Library files must not be symlinks.');
    const temporary = this.file + '.tmp-' + crypto.randomUUID();
    let descriptor;
    try {
      descriptor = fs.openSync(temporary, 'wx', 0o600); fs.writeFileSync(descriptor, JSON.stringify(this.data)); fs.fsyncSync(descriptor); fs.closeSync(descriptor); descriptor = null;
      if (fs.existsSync(this.file)) fs.copyFileSync(this.file, this.file + '.backup');
      fs.renameSync(temporary, this.file);this.revision++;
    } finally { if (descriptor != null) fs.closeSync(descriptor); if (fs.existsSync(temporary)) fs.unlinkSync(temporary); }
  }
  mediaReferences(){return new Set(this.data.items.flatMap(item=>[item.imageFile,item.renderedFile,item.thumbnailFile,item.videoFile,item.renderedVideoFile]).filter(Boolean));}
  retainInFlightMedia(filename){this.inFlightMediaReferences.set(filename,(this.inFlightMediaReferences.get(filename)||0)+1);}
  releaseInFlightMedia(files){for(const filename of files){const count=this.inFlightMediaReferences.get(filename)||0;if(count<=1)this.inFlightMediaReferences.delete(filename);else this.inFlightMediaReferences.set(filename,count-1);}}
  mediaReferencesForCapacityCleanup(){
    const referenced=this.mediaReferences(),backup=this.file+'.backup';let backupStat;
    try{backupStat=fs.lstatSync(backup);}catch(error){if(error.code!=='ENOENT')return null;}
    if(backupStat){
      if(!backupStat.isFile()||backupStat.size>64*1024*1024)return null;
      let previous;try{previous=JSON.parse(fs.readFileSync(backup,'utf8'));}catch{return null;}
      if(previous?.schema!==1||!Array.isArray(previous.items)||previous.items.length>20000)return null;
      for(const item of previous.items){
        if(!item||typeof item!=='object'||Array.isArray(item))return null;
        for(const filename of [item.imageFile,item.renderedFile,item.thumbnailFile,item.videoFile,item.renderedVideoFile]){
          if(filename==null||filename==='')continue;
          if(typeof filename!=='string'||!MANAGED_MEDIA.test(filename))return null;
          referenced.add(filename);
        }
      }
    }
    for(const filename of this.inFlightMediaReferences.keys())referenced.add(filename);
    return referenced;
  }
  preparePermanentDeletion(){
    if(fs.lstatSync(this.mediaDirectory).isSymbolicLink())fail('Managed media must not be a symlink.');
    const referenced=this.mediaReferences();for(const filename of this.inFlightMediaReferences.keys())referenced.add(filename);const files=fs.readdirSync(this.mediaDirectory).filter(name=>MANAGED_MEDIA.test(name)&&!referenced.has(name));
    this.data.pendingDeletionFiles=[...new Set([...(this.data.pendingDeletionFiles||[]),...files])];
    this.data.pendingBackupRefresh=true;
  }
  refreshPrivateBackup(){
    const destination=this.file+'.backup',temporary=destination+'.tmp-'+crypto.randomUUID();let descriptor;
    if(fs.existsSync(destination)&&fs.lstatSync(destination).isSymbolicLink())fail('Library backup must not be a symlink.');
    try{descriptor=fs.openSync(temporary,'wx',0o600);fs.writeFileSync(descriptor,JSON.stringify(this.data));fs.fsyncSync(descriptor);fs.closeSync(descriptor);descriptor=null;fs.renameSync(temporary,destination);}
    finally{if(descriptor!=null)fs.closeSync(descriptor);if(fs.existsSync(temporary))fs.unlinkSync(temporary);}
  }
  finishPermanentDeletion(){
    const pending=[...(this.data.pendingDeletionFiles||[])];
    if(!pending.length&&!this.data.pendingBackupRefresh)return;
    try{
      // This method runs only after the deletion request itself was persisted.
      // Replace the rollback JSON before touching any image, so deleted text and
      // records cannot survive in that older snapshot or be resurrected from it.
      this.refreshPrivateBackup();
      if(fs.lstatSync(this.mediaDirectory).isSymbolicLink())throw new Error('Managed media directory changed.');
      const referenced=this.mediaReferences();for(const filename of this.inFlightMediaReferences.keys())referenced.add(filename);
      for(const name of pending){if(!MANAGED_MEDIA.test(name))throw new Error('Invalid managed filename.');if(referenced.has(name))continue;try{fs.unlinkSync(path.join(this.mediaDirectory,name));}catch(error){if(error.code!=='ENOENT')throw error;}}
      this.data.pendingDeletionFiles=[];this.data.pendingBackupRefresh=false;
      try{this.persist();}catch(error){this.data.pendingDeletionFiles=pending;this.data.pendingBackupRefresh=true;throw error;}
      this.privacyWarning='';
    }catch(error){const problem=incompleteDeletion('The local backup or unused managed images could not be removed.');this.privacyWarning=problem.message;throw problem;}
  }
  selected(value) { const selected = ids(value), byID = new Map(this.data.items.map(i => [i.id, i])); const result = selected.map(id => byID.get(id)); if (result.some(i => !i)) fail('An item no longer exists'); return result; }
  item(id) { return this.selected([id])[0]; }
  unsavedHistorySnapshot(kind='all') {
    if(kind!=='all'&&!KINDS.includes(kind))fail('Invalid history type');
    const items=this.data.items.filter(item=>!item.trashedAt&&!saved(item)&&(kind==='all'||item.kind===kind));
    return {kind,ids:items.map(item=>item.id).sort(),captures:Object.fromEntries(items.map(item=>[item.id,{revision:item.captureRevision??null,createdAt:item.createdAt,updatedAt:item.updatedAt,lastCopiedAt:item.lastCopiedAt??null}]))};
  }
  invalidateTrashUndo(value){const affected=new Set(value);this.trashUndoStack=this.trashUndoStack.map(batch=>batch.filter(entry=>!affected.has(entry.id))).filter(batch=>batch.length);}
  markCopied(value){if(value.length)this.modify('markCopied',{ids:value});}
  // Applies fetched preview metadata only while the link is still live, so a link removed during the fetch gets no stored thumbnail.
  setLinkMetadata(item,url,{title,author,thumbnail}){
    if(!this.data.items.includes(item)||item.trashedAt||item.url!==url)return false;
    let thumbnailFile='';if(thumbnail)try{thumbnailFile=this.putPNG(thumbnail);}catch{}
    item.title=title||new URL(url).hostname;item.author=author||'';if(thumbnailFile)item.thumbnailFile=thumbnailFile;this.persist();return true;
  }
  putPNG(buffer, maximumBytes = 64 * 1024 * 1024, maximumPixels = 80_000_000) {
    if (!Buffer.isBuffer(buffer) || buffer.length < 24 || buffer.length > maximumBytes || buffer.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') fail('Invalid PNG image');
    const width = buffer.readUInt32BE(16), height = buffer.readUInt32BE(20);
    if (!width || !height || width * height > maximumPixels) fail('Image is too large');
    const filename = crypto.createHash('sha256').update(buffer).digest('hex') + '.png';
    const destination = path.join(this.mediaDirectory, filename);
    // Write beside the target and rename, so a failed or interrupted write never leaves a truncated file under the content hash.
    if (!fs.existsSync(destination) || fs.statSync(destination).size !== buffer.length) {const temporary = path.join(this.mediaDirectory, '.png-' + crypto.randomUUID());try {fs.writeFileSync(temporary, buffer, {flag: 'wx', mode: 0o600});fs.renameSync(temporary, destination);} finally {fs.rmSync(temporary, {force: true});}}
    return filename;
  }
  mediaPath(id, original = false) {
    const item = this.item(id); const filename = item.recording?(original?item.videoFile:(item.renderedVideoFile||item.videoFile)):(original ? item.imageFile : (item.renderedFile || item.imageFile));
    if (item.kind !== 'image' || !filename || !(item.recording?/^[a-f0-9]{64}\.(mp4|mov)$/:/^[a-f0-9]{64}\.png$/).test(filename)) fail('Media unavailable');
    const result = path.join(this.mediaDirectory, filename);
    if (!fs.existsSync(result) || fs.lstatSync(result).isSymbolicLink()) fail('Image unavailable');
    return result;
  }
  posterPath(id,original=false){
    const item=this.item(id),filename=original?item.imageFile:(item.renderedFile||item.imageFile);
    if(item.kind!=='image'||!filename||!/^[a-f0-9]{64}\.png$/.test(filename))fail('Image poster unavailable');
    const file=path.join(this.mediaDirectory,filename);if(!fs.existsSync(file)||!fs.lstatSync(file).isFile()||fs.lstatSync(file).isSymbolicLink())fail('Image poster unavailable');return file;
  }
  async putVideo(source,{signal,onManagedFile}={}){
    if(typeof source!=='string'||!path.isAbsolute(source)||!['.mp4','.mov'].includes(path.extname(source).toLowerCase()))fail('Invalid recording file');
    if(fs.lstatSync(this.mediaDirectory).isSymbolicLink())fail('Unsafe managed media directory');
    const before=await fs.promises.lstat(source);if(!before.isFile()||before.isSymbolicLink()||before.size<12||before.size>MAXIMUM_VIDEO_BYTES)fail('Recording exceeds the 2 GB limit or is unavailable');
    const temporary=path.join(this.mediaDirectory,'.video-'+crypto.randomUUID());let input,output;
    try{
      input=await fs.promises.open(source,fs.constants.O_RDONLY|(fs.constants.O_NOFOLLOW||0));const opened=await input.stat();if(opened.ino!==before.ino||opened.size!==before.size||opened.mtimeMs!==before.mtimeMs)fail('Recording changed while importing');
      output=await fs.promises.open(temporary,'wx',0o600);const hash=crypto.createHash('sha256'),buffer=Buffer.allocUnsafe(1024*1024);let total=0;
      for(;;){if(signal?.aborted)fail('Video operation canceled');const {bytesRead}=await input.read(buffer,0,buffer.length,null);if(!bytesRead)break;total+=bytesRead;if(total>MAXIMUM_VIDEO_BYTES)fail('Recording exceeds the 2 GB limit');const bytes=buffer.subarray(0,bytesRead);hash.update(bytes);let written=0;while(written<bytesRead){const result=await output.write(bytes,written,bytesRead-written,null);if(!result.bytesWritten)fail('Recording could not be saved');written+=result.bytesWritten;}}
      const after=await input.stat(),pathAfter=await fs.promises.lstat(source);if(total!==before.size||after.size!==before.size||after.mtimeMs!==before.mtimeMs||pathAfter.isSymbolicLink()||pathAfter.ino!==before.ino||pathAfter.mtimeMs!==before.mtimeMs)fail('Recording changed while importing');
      await output.sync();await output.close();output=null;if(signal?.aborted)fail('Video operation canceled');const filename=hash.digest('hex')+path.extname(source).toLowerCase(),destination=path.join(this.mediaDirectory,filename);
      onManagedFile?.(filename);
      try{await fs.promises.link(temporary,destination);}catch(error){if(error.code!=='EEXIST')throw error;const existing=await fs.promises.lstat(destination);if(!existing.isFile()||existing.isSymbolicLink()||existing.size!==total)fail('Managed recording is unsafe');}
      if(signal?.aborted)fail('Video operation canceled');return filename;
    }finally{await input?.close();await output?.close();try{await fs.promises.unlink(temporary);}catch(error){if(error.code!=='ENOENT')throw error;}}
  }
  async recordingAssets(value){
    const inFlightMediaFiles=[],retain=filename=>{this.retainInFlightMedia(filename);inFlightMediaFiles.push(filename);};
    try{
      const details=recordingMetadata(value),videoFile=await this.putVideo(value.file,{signal:value.signal,onManagedFile:retain});
      let poster=value.posterPNG;
      if(!poster){if(typeof value.posterFile!=='string'||!path.isAbsolute(value.posterFile))fail('Recording poster unavailable');const stat=await fs.promises.lstat(value.posterFile);if(!stat.isFile()||stat.isSymbolicLink()||stat.size>4*1024*1024)fail('Recording poster unavailable');poster=await fs.promises.readFile(value.posterFile);}
      if(!Buffer.isBuffer(poster)||poster.length>4*1024*1024)fail('Invalid recording poster');
      if(value.signal?.aborted)fail('Video operation canceled');const posterFile=this.putPNG(poster);retain(posterFile);return{details,videoFile,posterFile,inFlightMediaFiles};
    }catch(error){this.releaseInFlightMedia(inFlightMediaFiles);throw error;}
  }
  async insertRecording(value){
    const assets=await this.recordingAssets(value);
    try{
      // Like macOS identicalImage, a trimmed recording no longer matches its original.
      const matching=this.data.items.filter(item=>item.recording&&!item.trashedAt&&!item.renderedVideoFile&&item.videoFile===assets.videoFile),prior=matching.sort((a,b)=>b.createdAt-a.createdAt)[0];
      if(value.signal?.aborted)fail('Video operation canceled');
      if(!prior&&this.data.items.length>=20000){
        this.releaseInFlightMedia(assets.inFlightMediaFiles);assets.inFlightMediaFiles=[];
        const error=new Error('Library item limit reached'),referenced=this.mediaReferencesForCapacityCleanup();
        if(referenced)for(const filename of [assets.videoFile,assets.posterFile])if(MANAGED_MEDIA.test(filename)&&!referenced.has(filename))try{fs.unlinkSync(path.join(this.mediaDirectory,filename));}catch{}
        throw error;
      }
      const before=clone(this.data),live=this.liveItems(),now=this.clock();
      try{
        const item=prior||{id:crypto.randomUUID(),kind:'image',recording:true,text:'',url:'',title:'',name:'',pinned:false,folderIds:[],tags:[],note:'',retainedAt:null,lastCopiedAt:null,createdAt:now,updatedAt:now,trashedAt:null,hiddenFromShelf:false,annotations:[],crop:null,ocrText:'',imageFile:assets.posterFile,renderedFile:'',videoFile:assets.videoFile,renderedVideoFile:'',...assets.details};
        item.createdAt=now;if(prior)item.lastCapturedAt=now;item.updatedAt=now;item.hiddenFromShelf=false;item.captureRevision=crypto.randomUUID();
        this.data.items=[item,...this.data.items.filter(entry=>entry.id!==item.id)];this.expire(false);this.persist();return item;
      }catch(error){this.rollback(before,live);throw error;}
    }finally{this.releaseInFlightMedia(assets.inFlightMediaFiles);}
  }
  async commitRecordingTrim(value){
    const expected=this.item(value.id);if(!expected.recording||expected.trashedAt||typeof value.sourceFingerprint!=='string'||(expected.renderedVideoFile||expected.videoFile).slice(0,64)!==value.sourceFingerprint)fail('The recording changed before trimming');
    const assets=await this.recordingAssets(value);
    try{
      const item=this.item(value.id);if(!item.recording||item.trashedAt||(item.renderedVideoFile||item.videoFile).slice(0,64)!==value.sourceFingerprint)fail('The recording changed while trimming');
      if(value.signal?.aborted)fail('Video operation canceled');
      const before=clone(this.data),live=this.liveItems();try{Object.assign(item,assets.details,{renderedVideoFile:assets.videoFile,renderedFile:assets.posterFile,updatedAt:this.clock()});this.persist();return item;}catch(error){this.rollback(before,live);throw error;}
    }finally{this.releaseInFlightMedia(assets.inFlightMediaFiles);}
  }
  insert(kind, value, extra = {}) {
    if (!KINDS.includes(kind) || kind === 'file') fail('Invalid content kind');
    let textValue = '', url = '', imageFile = '';
    if (kind === 'image') imageFile = extra.fullSize ? this.putPNG(value) : this.putPNG(value, CAPTURED_IMAGE_BYTES, CAPTURED_IMAGE_PIXELS);
    else if (kind === 'link') { url = plainURL(value) || fail('Invalid URL'); }
    else textValue = sizedText(value);
    const identity=kind==='text'?textIdentity(textValue):null;
    // A new note is always its own record, like macOS createNote; only captures deduplicate,
    // and they never match a note (createdAsNote), so a capture or import cannot merge or drop one.
    const matching = extra.fresh ? [] : this.data.items.filter(i => i.kind === kind && !i.trashedAt && !i.createdAsNote &&
      (kind === 'text' ? this.textIdentity(i) === identity : kind === 'link' ? linkIdentity(i.url) === linkIdentity(url) : !i.recording&&i.imageFile === imageFile));
    const prior = matching.sort((a, b) => b.updatedAt - a.updatedAt)[0];
    if (kind === 'link' && matching.length > 1) {
      // Libraries made before tracking parameters were ignored can hold several of these. Merge only the ones whose name and note do not clash with the kept
      // item's (macOS never deletes them); the others stay as they are. The merged item keeps the address of the oldest copy.
      let name = prior.name, note = prior.note;
      const merged = [prior];
      for (const other of matching.slice(1)) {
        if ((other.name && name && other.name !== name) || (other.note && note && other.note !== note)) continue;
        name ||= other.name; note ||= other.note; merged.push(other);
      }
      matching.splice(0, matching.length, ...merged);
      prior.url = merged.reduce((a, b) => b.createdAt < a.createdAt ? b : a).url;
    }
    if(!prior&&this.data.items.length>=20000){
      if(kind==='image'){
        const referenced=this.mediaReferencesForCapacityCleanup();
        if(referenced&&!referenced.has(imageFile)&&MANAGED_MEDIA.test(imageFile))try{fs.unlinkSync(path.join(this.mediaDirectory,imageFile));}catch{}
      }
      fail('Library item limit reached');
    }
    const now = this.clock();
    const item = prior || {id: crypto.randomUUID(), kind, text: textValue, url, title: '', name: '', pinned: false, folderIds: [], tags: [],
      imageFile, renderedFile: '', ocrText: '', annotations: [], crop: null, note:'', retainedAt:null, lastCopiedAt:null, createdAt: now, updatedAt: now, trashedAt: null, hiddenFromShelf: false};
    if(prior){item.lastCopiedAt=now;item.lastCapturedAt=now;}if(!(kind==='link'&&prior))item.createdAt=now;
    item.updatedAt = now; item.hiddenFromShelf = false;item.captureRevision=crypto.randomUUID();
    // A ready text keeps its own wording, whichever of the matching copies became the kept item.
    const ready=kind==='text'?matching.filter(i=>i.readyAt!=null).sort((a,b)=>a.readyAt-b.readyAt)[0]:null;
    if(kind==='text')item.text=ready?ready.text:textValue;
    if(ready)item.readyAt=ready.readyAt;
    if (extra.title) item.title = text(extra.title, 500, true);
    if (extra.createdAsNote) item.createdAsNote = true; // part of the first write, so a stop before retain cannot leave an unmarked note
    if (matching.length > 1) {
      item.pinned ||= matching.some(i => i.pinned);
      item.folderIds = [...new Set(matching.flatMap(i => i.folderIds))]; item.tags = [...new Set(matching.flatMap(i => i.tags))];
      item.name ||= matching.find(i => i.name)?.name || '';
      item.note ||= matching.find(i => i.note)?.note || '';
      for(const key of ['title','author','thumbnailFile'])if(!item[key]){const from=matching.find(i=>i[key]);if(from)item[key]=from[key];}
      const dates=matching.map(i=>i.retainedAt).filter(Number.isFinite);if(dates.length)item.retainedAt=Math.min(...dates);
      const copied=matching.map(i=>i.lastCopiedAt).filter(Number.isFinite);if(copied.length)item.lastCopiedAt=Math.max(...copied);
    }
    // Like macOS, merged duplicates stay recoverable in Trash instead of disappearing.
    for (const other of matching) if (other !== item) { other.trashedAt = now; other.trashRevision = crypto.randomUUID(); other.hiddenFromShelf = true; other.updatedAt = now; }
    // As with the trash action, older undo entries must not bring a trashed duplicate back.
    const trashed = new Set(matching.filter(other => other !== item).map(other => other.id));
    if (trashed.size) this.undoStack = this.undoStack.map(batch => batch.filter(entry => !trashed.has(entry.id))).filter(batch => batch.length);
    this.data.items = [item, ...this.data.items.filter(i => i.id !== item.id)];
    this.expire(false); this.persist(); return item;
  }
  /** Copied files keep their place on disk: a card stores only the location. Copying a file again moves its card to the front. */
  insertFiles(values) {
    const files = filePaths(values);
    if (!files.length) return [];
    const same = process.platform === 'win32' ? value => value.toLowerCase() : value => value;
    const known = new Map(this.data.items.filter(item => item.kind === 'file' && !item.trashedAt).map(item => [same(item.path), item]));
    if (this.data.items.length + files.filter(file => !known.has(same(file))).length > 20000) fail('Library item limit reached');
    const before = clone(this.data), live = this.liveItems(), now = this.clock();
    // The first copied file ends up first on the shelf.
    const top = Math.max(now, ...this.data.items.filter(item => item.kind === 'file').map(item => item.createdAt + 1));
    try {
      const inserted = files.map((file, index) => {
        const prior = known.get(same(file)), item = prior || {id: crypto.randomUUID(), kind: 'file', path: file, text: '', url: '', title: '', name: '', pinned: false, folderIds: [], tags: [],
          note: '', retainedAt: null, trashedAt: null};
        return Object.assign(item, {path: file, createdAt: top + files.length - 1 - index, updatedAt: now, lastCopiedAt: now, lastCapturedAt: now, hiddenFromShelf: false, captureRevision: crypto.randomUUID()});
      });
      const moved = new Set(inserted);
      this.data.items = [...inserted, ...this.data.items.filter(item => !moved.has(item))];
      this.expire(false); this.persist(); this.invalidateTrashUndo(inserted.map(item => item.id)); return inserted;
    } catch (error) { this.rollback(before, live); throw error; }
  }
  /** A new, retained note record, like macOS createNote. It never reuses a matching capture. */
  createNote({text: value = '', title = ''} = {}) {
    const item = this.insert('text', value || 'New note', {fresh: true, createdAsNote: true});
    if (title) this.modify('details', {id: item.id, name: title});
    this.modify('retain', {ids: [item.id]});
    return item;
  }
  textIdentity(item) {
    if(typeof item.text!=='string')return null;
    let cached=this.textIdentities.get(item);
    if(!cached||cached.text!==item.text){cached={text:item.text,key:textIdentity(item.text)};this.textIdentities.set(item,cached);}
    return cached.key;
  }
  expire(persist = true) {
    let changed = false;
    for (const item of this.data.items) {
      const days = this.data.settings.retentionDays[item.kind];
      if (!item.trashedAt && !saved(item) && days > 0 && (item.lastCapturedAt ?? item.createdAt) < this.clock() - days * 86400000) { item.trashedAt = this.clock(); item.trashRevision=crypto.randomUUID(); changed = true; }
    }
    if (persist && changed) this.persist();
  }
  liveItems(){return [...this.data.items];}
  // Restore in place: OCR and link-preview jobs hold item objects across awaits and drop their result once store.data.items no longer includes them.
  // The snapshot and the live list were taken together, so match by position: each live object is reused at most once, even if a corrupt library repeats an id.
  rollback(before,live){before.items=before.items.map((saved,index)=>{const item=live[index];if(!item||item.id!==saved.id)return saved;for(const key of Object.keys(item))delete item[key];return Object.assign(item,saved);});this.data=before;}
  modify(action, payload = {}) {
    const before=clone(this.data), live=this.liveItems(), undo=clone(this.undoStack), trashUndo=clone(this.trashUndoStack);
    try{return this.modifyTransaction(action,payload);}catch(error){if(!error.committed){this.rollback(before,live);this.undoStack=undo;this.trashUndoStack=trashUndo;}throw error;}
  }
  modifyTransaction(action, payload = {}, erasing = null) {
    const now = this.clock();
    if(action==='trash'||action==='trashUndoably'){
      const selected=ids(payload.ids||(payload.id?[payload.id]:[])),byID=new Map(this.data.items.map(item=>[item.id,item]));
      const items=selected.map(id=>byID.get(id)).filter(item=>item&&item.trashedAt==null);
      if(!items.length)return{ids:[]};
      const entries=items.map(item=>({id:item.id,beforeHiddenFromShelf:item.hiddenFromShelf,beforeTrashedAt:item.trashedAt}));
      for(const item of items){item.trashedAt=now;item.trashRevision=crypto.randomUUID();item.hiddenFromShelf=true;item.updatedAt=now;}
      const batch=entries.map(entry=>{const item=byID.get(entry.id);return{...entry,afterTrashedAt:item.trashedAt,afterUpdatedAt:item.updatedAt,captureRevision:item.captureRevision??null,fingerprint:trashUndoFingerprint(item)};});
      // Publish the ephemeral journal only after the all-or-nothing durable save.
      this.persist();const affected=new Set(items.map(item=>item.id));
      this.undoStack=this.undoStack.map(batch=>batch.filter(entry=>!affected.has(entry.id))).filter(batch=>batch.length);
      this.trashUndoStack=this.trashUndoStack.map(batch=>batch.filter(entry=>!affected.has(entry.id))).filter(batch=>batch.length);
      this.trashUndoStack.push(batch);if(this.trashUndoStack.length>80)this.trashUndoStack.shift();
      return{ids:items.map(item=>item.id)};
    }
    if(action==='undoTrash'){
      const byID=new Map(this.data.items.map(item=>[item.id,item]));let index=this.trashUndoStack.length-1,entries=[];
      for(;index>=0;index--){entries=this.trashUndoStack[index].filter(entry=>trashUndoMatches(byID.get(entry.id),entry));if(entries.length)break;}
      if(index<0){this.trashUndoStack=[];return{ids:[]};}
      for(const entry of entries){const item=byID.get(entry.id);item.trashedAt=entry.beforeTrashedAt;item.trashRevision=null;item.hiddenFromShelf=entry.beforeHiddenFromShelf;item.updatedAt=now;}
      this.persist();this.trashUndoStack=this.trashUndoStack.slice(0,index);return{ids:entries.map(entry=>entry.id)};
    }
    if(action==='clearUnsavedHistory') {
      // A confirmation is a bounded identity snapshot, never a command to
      // include newly copied records or items saved while the dialog is open.
      if(!Array.isArray(payload.ids)||payload.ids.length>20000)fail('Invalid history snapshot');
      const captured=new Set();
      for(let offset=0;offset<payload.ids.length;offset+=10000)for(const id of ids(payload.ids.slice(offset,offset+10000)))captured.add(id);
      if(!payload.captures||typeof payload.captures!=='object'||Array.isArray(payload.captures))fail('Invalid history capture versions');
      const current=this.unsavedHistorySnapshot(payload.kind);
      const eligible=new Set(current.ids);
      const affected=this.data.items.filter(item=>{const a=payload.captures[item.id],b=current.captures[item.id];return captured.has(item.id)&&eligible.has(item.id)&&a&&b&&a.revision===b.revision&&a.createdAt===b.createdAt&&a.updatedAt===b.updatedAt&&a.lastCopiedAt===b.lastCopiedAt;});
      if(!affected.length)return {ids:[]};
      for(const item of affected){item.trashedAt=now;item.trashRevision=crypto.randomUUID();item.hiddenFromShelf=true;item.updatedAt=now;}
      const removed=new Set(affected.map(item=>item.id));
      this.undoStack=this.undoStack.map(batch=>batch.filter(item=>!removed.has(item.id))).filter(batch=>batch.length);
      this.persist();this.invalidateTrashUndo(removed);return {ids:[...removed]};
    }
    if(action==='cleanup'){this.finishPermanentDeletion();return;}
    if (action === 'setSettings') { this.data.settings = settings(payload.patch, this.data.settings);this.pruneRecentFolders();this.expire(false); this.persist(); return; }
    if (action === 'createFolder') {
      const name = trimName(text(payload.name, TAG_INPUT_LIMIT)); if (!name) fail('Folder name is empty');if(!validTagName(name))fail('Invalid folder name');
      const parentId = payload.parentId || null;
      if(parentId){const parent=this.data.folders.find(f=>f.id===parentId);if(!parent)fail('Parent folder is unavailable');if(parent.parentId!=null)fail('Only top-level folders can contain subfolders');}
      if(this.data.folders.some(f=>(f.parentId??null)===parentId&&foldedName(f.name)===foldedName(name)))fail('A folder with this name already exists');
      const folder = {id: crypto.randomUUID(), name, parentId}; this.data.folders.push(folder); this.persist(); return folder;
    }
    if(action==='renameFolder'||action==='removeFolder') {
      const folder=this.data.folders.find(f=>f.id===payload.id);if(!folder)fail('Folder unavailable');const originalMemberships=new Map(this.data.items.map(item=>[item.id,JSON.stringify(item.folderIds)]));
      if(action==='renameFolder'){const name=trimName(text(payload.name,TAG_INPUT_LIMIT));if(!name)fail('Folder name is empty');if(!validTagName(name))fail('Invalid folder name');folder.name=name;if(this.data.folders.some(f=>f!==folder&&(f.parentId??null)===(folder.parentId??null)&&foldedName(f.name)===foldedName(folder.name)))fail('A folder with this name already exists');}
      else {const removed=new Set([folder.id]);let changed=true;while(changed){changed=false;for(const child of this.data.folders)if(removed.has(child.parentId)&&!removed.has(child.id)){removed.add(child.id);changed=true;}}this.data.folders=this.data.folders.filter(f=>!removed.has(f.id));for(const item of this.data.items)if(item.folderIds.some(id=>removed.has(id))){item.retainedAt??=now;item.folderIds=item.folderIds.filter(id=>!removed.has(id));}}
      this.pruneRecentFolders();this.persist();this.invalidateTrashUndo(this.data.items.filter(item=>originalMemberships.get(item.id)!==JSON.stringify(item.folderIds)).map(item=>item.id));return;
    }
    if(action==='renameTag'||action==='deleteTag') {
      const tag=text(payload.tag,TAG_INPUT_LIMIT).trim(),affected=this.data.items.filter(item=>item.tags.includes(tag));
      if(!tag||!affected.length)fail('Tag unavailable');
      let name;
      if(action==='renameTag'){
        name=text(payload.name,TAG_INPUT_LIMIT).trim().replace(/^#+|#+$/g,'').trim();
        if(!name||!validTagName(name))fail('Invalid tag name');
        if(this.data.items.some(item=>item.tags.some(value=>value!==tag&&foldedName(value)===foldedName(name))))fail('A tag with this name already exists');
        if(name===tag)return {name};
      }
      for(const item of affected){item.retainedAt??=now;item.tags=action==='renameTag'?[...new Set(item.tags.map(value=>value===tag?name:value))]:item.tags.filter(value=>value!==tag);}
      this.persist();this.invalidateTrashUndo(affected.map(item=>item.id));return action==='renameTag'?{name}:undefined;
    }
    if (action === 'undo') {
      const batch = this.undoStack.pop(); if (!batch) return;
      // Copying the same text or link again while it was off the shelf made a new card; Undo must not hang it twice.
      // Decide for the whole batch first, like macOS, so two items of one take down never block each other.
      const twin = item => item.trashedAt && item.kind !== 'image' && !item.createdAsNote && this.data.items.some(other => other !== item && !other.trashedAt && !other.hiddenFromShelf && !other.createdAsNote && other.kind === item.kind &&
        (item.kind === 'file' ? other.path === item.path : item.kind === 'text' ? this.textIdentity(other) === this.textIdentity(item) : linkIdentity(other.url) === linkIdentity(item.url)));
      const entries = batch.map(before => ({before, item: this.data.items.find(i => i.id === before.id)})).filter(entry => entry.item && !(entry.before.trashedAt == null && twin(entry.item)));
      for (const {before, item} of entries) { item.trashedAt = before.trashedAt; item.trashRevision=before.trashedAt==null?null:crypto.randomUUID(); item.hiddenFromShelf = before.hiddenFromShelf; }
      this.persist(); return;
    }
    if (action === 'emptyTrash' || (action === 'delete' && !erasing && payload.confirmed !== undefined)) {
      // Erases only the Trash items the confirmation listed: one restored, or restored and trashed again, since then stays.
      // The items go straight to the erase below, so a Trash larger than one selection (10,000 ids) is erased in the same write.
      const confirmed = payload.confirmed;
      if (!confirmed || typeof confirmed !== 'object' || Array.isArray(confirmed)) fail('Invalid Trash confirmation');
      const matching = this.data.items.filter(item => item.trashedAt != null && Object.hasOwn(confirmed, item.id) && confirmed[item.id] === String(item.trashedAt) + ':' + (item.trashRevision || ''));
      if (matching.length) this.modifyTransaction('delete', {}, matching);
      return {ids: matching.map(item => item.id)};
    }
    let items = erasing || this.selected(payload.ids || (payload.id ? [payload.id] : []));
    if (!items.length) fail('Select an item first');
    if (action === 'ready') {
      if (items.some(item => item.kind !== 'text' || item.trashedAt != null)) fail('Select a text item first');
      const ready = typeof payload.value === 'boolean' ? payload.value : items.some(item => item.readyAt == null);
      let next = Math.max(now, ...this.data.items.map(item => (item.readyAt ?? -1) + 1));
      for (const item of items) {
        if (!ready) { delete item.readyAt; continue; }
        item.readyAt ??= next++; item.pinned = true; item.hiddenFromShelf = false; item.retainedAt ??= now;
      }
      for (const item of items) item.updatedAt = now;
      this.persist(); this.invalidateTrashUndo(items.map(item => item.id)); return {ready};
    }
    if (action === 'remove') {
      // Ready texts stay on the shelf; the rest of a mixed selection is still taken down.
      items = items.filter(item => item.readyAt == null);
      if (!items.length) fail('Ready texts stay on the shelf. Remove them from ready texts first.');
    }
    if (action === 'remove') {
      this.undoStack.push(items.map(i => ({id: i.id, trashedAt: i.trashedAt, hiddenFromShelf: i.hiddenFromShelf})));
      if (this.undoStack.length > 32) this.undoStack.shift();
    }
    // Match macOS addTag: tags are unique ignoring case, width and diacritics, so a new spelling reuses the existing one.
    const knownTags=new Map();if(action==='tag')for(const other of this.data.items)for(const tag of other.tags){const key=foldedName(tag);if(!knownTags.has(key))knownTags.set(key,tag);}
    const targetPin = typeof payload.value === 'boolean' ? payload.value : items.some(i => !i.pinned);
    for (const item of items) {
      if (action === 'pin') {item.pinned = targetPin || item.readyAt != null;if(targetPin)item.retainedAt??=now;}
      else if(action==='retain')item.retainedAt??=now;
      else if(action==='note')item.note=sizedText(payload.note,true);
      else if(action==='details') {
        if(payload.name!==undefined)item.name=sizedText(payload.name,true).trim();
        if(payload.note!==undefined)item.note=sizedText(payload.note,true);
        if(payload.text!==undefined){if(item.kind!=='text')fail('Only text can be edited');item.text=sizedText(payload.text,true);}
      }
      else if(action==='markCopied'){item.lastCopiedAt=now;item.captureRevision=crypto.randomUUID();}
      else if (action === 'name') { item.name = itemName(payload.name); item.pinned = true; item.retainedAt??=now; }
      else if (action === 'folder') {
        if (!this.data.folders.some(f => f.id === payload.folderId)) fail('Folder unavailable');
        if(payload.pinning!==undefined&&typeof payload.pinning!=='boolean')fail('Invalid folder pin option');
        if(payload.rememberRecent!==undefined&&typeof payload.rememberRecent!=='boolean')fail('Invalid recent folder option');
        item.folderIds = [...new Set([...item.folderIds, payload.folderId])];if(payload.pinning!==false)item.pinned=true;item.retainedAt??=now;
      } else if(action==='unassign') {
        if(typeof payload.folderId!=='string'||!this.data.folders.some(f=>f.id===payload.folderId))fail('Folder unavailable');
        item.folderIds=item.folderIds.filter(id=>id!==payload.folderId);
      } else if(action==='removeTag') {
        const tag=text(payload.tag,TAG_INPUT_LIMIT).trim();item.tags=item.tags.filter(value=>value!==tag);
      } else if (action === 'tag') {
        if (!Array.isArray(payload.tags)) fail('Invalid tags');
        const tags = [...new Set(payload.tags.map(tag => { tag = trimName(text(tag, TAG_INPUT_LIMIT)); if (item.tags.includes(tag)) return tag; tag = trimName(tag.replace(/^#+|#+$/g, '')); const key = foldedName(tag), known = item.tags.find(own => foldedName(own) === key) ?? knownTags.get(key) ?? tag; if (tag) knownTags.set(key, known); return tag && known; }).filter(Boolean))];
        // Existing longer tags stay editable; only newly added names must fit.
        if (tags.some(tag => !item.tags.includes(tag) && !validTagName(tag))) fail('Invalid tag name');
        item.tags = tags;
        if(item.tags.length)item.retainedAt??=now;
      } else if (action === 'remove') { if (saved(item)) item.hiddenFromShelf = true; else{item.trashedAt = now;item.trashRevision=crypto.randomUUID();} }
      else if (action === 'trash') item.trashedAt = now;
      else if (action === 'restore') { item.trashedAt = null; item.trashRevision=null; item.hiddenFromShelf = false; item.lastCapturedAt=now; }
      else if (action === 'editText') { if (item.kind !== 'text') fail('Only text can be edited'); item.text = sizedText(payload.text, true); }
      else if (action === 'saveImage') {
        if (item.kind !== 'image' || item.recording || typeof payload.dataUrl !== 'string' || !/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(payload.dataUrl) || payload.dataUrl.length > 90_000_000) fail('Invalid image edit');
        const annotations = payload.annotations ?? []; const crop = payload.crop ?? null;
        if (!Array.isArray(annotations) || annotations.length > 2000 || JSON.stringify(annotations).length > 2_000_000 || (crop !== null && (typeof crop !== 'object' || ['x','y','width','height'].some(k => !Number.isFinite(crop[k])) || crop.x<0 || crop.y<0 || crop.width<=0 || crop.height<=0))) fail('Invalid image edit metadata');
        if(crop){const original=fs.readFileSync(this.mediaPath(item.id,true));if(crop.x+crop.width>original.readUInt32BE(16)||crop.y+crop.height>original.readUInt32BE(20))fail('Crop is outside the original image');}
        item.renderedFile = this.putPNG(Buffer.from(payload.dataUrl.split(',')[1], 'base64')); item.annotations = clone(annotations); item.crop = clone(crop); item.ocrText = '';
      } else if (action === 'delete') { if (!item.trashedAt) fail('Move items to Trash before permanent deletion'); }
      else fail('Unknown library action');
      if(action!=='markCopied')item.updatedAt = now;
    }
    if(action==='folder'&&payload.rememberRecent===true)this.data.settings.recentPinFolderIds=[payload.folderId,...this.data.settings.recentPinFolderIds.filter(id=>id!==payload.folderId)].slice(0,8);
    if (action === 'delete') { const removed = new Set(items); this.data.items = this.data.items.filter(i => !removed.has(i)); }
    if (['delete', 'trash', 'restore'].includes(action)) {const affected=new Set(items.map(i=>i.id));this.undoStack=this.undoStack.map(batch=>batch.filter(entry=>!affected.has(entry.id))).filter(batch=>batch.length);}
    if(action==='delete')this.preparePermanentDeletion();
    this.persist();
    {const affected=new Set(items.map(item=>item.id));this.trashUndoStack=this.trashUndoStack.map(batch=>batch.filter(entry=>!affected.has(entry.id))).filter(batch=>batch.length);}
    if(action==='delete')this.finishPermanentDeletion();
  }
  publicState() {
    return {
      items: this.data.items.map(({imageFile, renderedFile, thumbnailFile, videoFile, renderedVideoFile, ...item}) => ({...clone(item),
        // Only a content hash of the displayed managed PNG; no path or disk read.
        ...((thumbnailFile||renderedFile||imageFile)?{mediaRevision:(thumbnailFile||renderedFile||imageFile).slice(0,64)}:{}),
        ...(thumbnailFile ? {thumbnailUrl: `appmedia://media/${item.id}/thumbnail?v=${thumbnailFile.slice(0,64)}`} : {}),
        ...(item.kind === 'image' ? {mediaUrl: `appmedia://media/${item.id}?v=${(renderedFile||imageFile).slice(0,64)}`, originalMediaUrl: `appmedia://media/${item.id}/original`} : {}),
        ...(item.recording?{videoUrl:`appmedia://media/${item.id}/video?v=${(renderedVideoFile||videoFile).slice(0,64)}`,originalVideoUrl:`appmedia://media/${item.id}/video/original`,sourceFingerprint:(renderedVideoFile||videoFile).slice(0,64)}:{})})),
      folders: clone(this.data.folders), settings: clone(this.data.settings), canUndo: this.undoStack.length > 0, canUndoTrash:availableTrashUndo(this.data.items,this.trashUndoStack),
      needsDeletionCleanup:!!(this.data.pendingBackupRefresh||this.data.pendingDeletionFiles?.length)
    };
  }
}
module.exports = {Store, KINDS, DEFAULT_KINDS, linkIdentity, DEFAULTS, settings, saved, plainURL, text, ids, protectDirectory, protectionFailureDetail};
