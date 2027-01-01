'use strict';
(() => {
const api = window.clipboardLine;
const root = document.getElementById('app');
const overlays = document.getElementById('overlay-root');
const KINDS = ['image','text','link','file'];
const DEFAULT_KINDS = KINDS.slice(0,3); // Files join once their capture is on or a file hangs.
const TITLES = {image:'Images',text:'Texts',link:'Links',file:'Files'};
const SYMBOLS = {image:'▧',text:'≡',link:'↗',file:'▤'};
const DEFAULT_KEYS = {
 library:'L',previous:'ArrowLeft',next:'ArrowRight',up:'ArrowUp',down:'ArrowDown',first:'Ctrl+ArrowLeft',last:'Ctrl+ArrowRight',
 previousPage:'Alt+ArrowLeft',nextPage:'Alt+ArrowRight',copy:'Ctrl+C',paste:'Ctrl+Enter',selectAll:'Ctrl+A',pin:'P',pinnedOnly:'F',
 preview:'Space',close:'Escape',switchShelf:'Tab',toggleShelves:'Ctrl+Shift+B',export:'Ctrl+Shift+E',trash:'Delete',remove:'S',undo:'Backspace',
 ready:'R',toggleFiles:'Shift+F',files:'Ctrl+4',toggleLinks:'Shift+L',toggleTexts:'Shift+T',toggleImages:'Shift+I',folder:'Shift+P',name:'Alt+P',tag:'Ctrl+Shift+T',search:'Shift+S',
 librarySearch:'Ctrl+F',allTypes:'Ctrl+0',images:'Ctrl+1',texts:'Ctrl+2',links:'Ctrl+3',open:'Ctrl+O',edit:'E',copyOCR:'Ctrl+Shift+C',actions:'Ctrl+K',markup:'M',crop:'C',
 select:'V',pen:'B',marker:'H',rectangle:'R',ellipse:'O',arrow:'A',line:'D',annotationText:'T',finishEditing:'Ctrl+Enter',
 focusNextPane:'F6',focusPreviousPane:'Shift+F6',undoTrash:'Ctrl+Z',newNote:'Ctrl+N',newFolder:'Ctrl+Shift+N',
 extendPrevious:'Shift+ArrowLeft',extendNext:'Shift+ArrowRight',extendUp:'Shift+ArrowUp',extendDown:'Shift+ArrowDown',
 select1:'1',select2:'2',select3:'3',select4:'4',select5:'5',select6:'6',select7:'7',select8:'8',select9:'9'
};
const ACTION_TITLES = {library:'Open Library',previous:'Previous item',next:'Next item',up:'Move up',down:'Move down',first:'First item',last:'Last item',previousPage:'Previous page',nextPage:'Next page',copy:'Copy',paste:'Paste into previous app',selectAll:'Select all',pin:'Pin',pinnedOnly:'Show pinned items',preview:'Preview',close:'Close',switchShelf:'Switch shelf',toggleShelves:'Toggle all shelves',export:'Export copies',trash:'Move to Trash',remove:'Take down',undo:'Undo take down',ready:'Ready text',toggleFiles:'Toggle Files',files:'Files',toggleLinks:'Toggle Links',toggleTexts:'Toggle Texts',toggleImages:'Toggle Images',folder:'Pin to folder',name:'Name and pin',tag:'Add tags',search:'Search shelves',librarySearch:'Search Library',allTypes:'All types',images:'Images',texts:'Texts',links:'Links',open:'Open in browser',edit:'Edit text',copyOCR:'Copy text from image',actions:'Actions',markup:'Image markup',crop:'Crop image',select:'Select annotation',pen:'Pen',marker:'Marker',rectangle:'Rectangle',ellipse:'Ellipse',arrow:'Arrow',line:'Line',annotationText:'Text annotation'};
Object.assign(ACTION_TITLES,{focusNextPane:'Focus next pane',focusPreviousPane:'Focus previous pane',undoTrash:'Undo Move to Trash',newNote:'New note',newFolder:'New folder',finishEditing:'Finish editing',extendPrevious:'Select previous item',extendNext:'Select next item',extendUp:'Extend selection up',extendDown:'Extend selection down',...Object.fromEntries(Array.from({length:9},(_,index)=>['select'+(index+1),'Select item '+(index+1)]))});
const DEFAULT_ALIASES={copy:['Enter'],pin:['Ctrl+P'],pinnedOnly:['Ctrl+Shift+F'],switchShelf:['Shift+Tab'],focusNextPane:['Ctrl+Tab'],focusPreviousPane:['Ctrl+Shift+Tab']};
const MARKUP_TOOLS={select:'select',pen:'pen',marker:'marker',rectangle:'rectangle',ellipse:'ellipse',arrow:'arrow',line:'line',annotationText:'text'};
const TR = {'They cannot be restored.':'Geri getirilemezler.','Import Windows screenshots':'Windows ekran görüntülerini içe aktar','Watch the Windows Screenshots folder used by PrtSc, Win+Shift+S and Win+PrtSc.':'PrtSc, Win+Shift+S ve Win+PrtSc ile kaydedilen Windows Ekran görüntüleri klasörünü izler.','Images':'Görseller','Texts':'Metinler','Links':'Linkler','Library':'Kütüphane','Open Library':'Kütüphaneyi aç','Settings':'Ayarlar','Actions':'Eylemler','Search':'Ara','Search shelves':'Askılarda ara','Search Library':'Kütüphanede ara','My library':'Kütüphanem','Recent copies':'Son kopyalar','Pinned':'Sabitlenenler','Unorganized':'Düzenlenmemiş','Trash':'Çöp Kutusu','Folders':'Klasörler','Tags':'Etiketler','New folder':'Yeni klasör','New note':'Yeni not','Import':'İçe aktar','Screenshot':'Ekran görüntüsü','Hide':'Gizle','Close':'Kapat','Copy':'Kopyala','Paste into previous app':'Önceki uygulamaya yapıştır','Preview':'Önizleme','Pin':'Sabitle','Unpin':'Sabitlemeyi kaldır','Name and pin':'Adlandır ve sabitle','Pin to folder':'Klasöre ekleyerek sabitle','Add tags':'Etiket ekle','Take down':'Askıdan kaldır','Undo take down':'Kaldırmayı geri al','Export copies':'Kopyaları dışa aktar','Move to Trash':'Çöp Kutusu’na taşı','Restore':'Geri getir','Delete permanently':'Kalıcı sil','Cancel':'İptal','Save':'Kaydet','Save and next':'Kaydet ve sıradaki','Done':'Bitti','No matching items':'Eşleşen öğe yok','No items yet':'Henüz öğe yok','Try another search or filter.':'Başka arama veya filtre dene.','Copy something or import a file to get started.':'Başlamak için bir şey kopyala veya dosya aktar.','General':'Genel','History':'Geçmiş','Sources':'Kaynaklar','Keyboard shortcuts':'Klavye kısayolları','Updates':'Güncellemeler','About':'Hakkında','All types':'Tüm türler','Newest first':'Önce en yeni','Oldest first':'Önce en eski','Title':'Başlık','Last copied':'Son kopyalanan','Type':'Tür','Name':'Ad','Content':'İçerik','Note':'Not','Apply':'Uygula','Clear filters':'Filtreleri temizle','Grid':'Izgara','List':'Liste','Show pinned items':'Sabitlenenleri göster','Open in browser':'Tarayıcıda aç','Image markup':'Görsel işaretleme','Crop image':'Görseli kırp','Copy text from image':'Görseldeki yazıyı kopyala','Copied':'Kopyalandı','Check for updates':'Güncellemeleri kontrol et','Install update':'Güncellemeyi kur','Language':'Dil','Colors':'Renkler','Soft colors':'Yumuşak renkler','Neutral glass':'Nötr cam','Card size':'Kart boyutu','Small':'Küçük','Medium':'Orta','Large':'Büyük','Record shortcut':'Kısayol kaydet','Reset':'Sıfırla','Off':'Kapalı','Keep forever':'Süresiz tut','Pin without folder':'Klasörsüz sabitle','Search folders…':'Klasör ara…','Search actions…':'Eylem ara…','Search visible shelves…':'Görünür askılarda ara…','Search library…':'Kütüphanede ara…','Edit text':'Metni düzenle','No matching actions':'Eşleşen eylem yok','Deletion cleanup':'Silme temizliği','Retry cleanup':'Temizliği yeniden dene'};
Object.assign(TR,{"items":"öğe","selected":"seçili","Sort":"Sırala","Title, Z–A":"Başlık, Z–A","Best match":"En iyi eşleşme","Added":"Eklenme","Any time":"Herhangi bir zaman","Last 7 days":"Son 7 gün","Last 30 days":"Son 30 gün","Domain":"Alan adı","Domain filter":"Alan adı filtresi","Domain, e.g. youtube.com":"Alan adı, ör. youtube.com","Tags (match all)":"Etiketler (tümü eşleşsin)","Library results":"Kütüphane sonuçları","Library items":"Kütüphane öğeleri","Nothing here yet":"Henüz burada bir şey yok","Pin an item, or add a folder or tag to keep it here.":"Burada kalıcı tutmak için öğeyi sabitle veya klasör ya da etiket ekle.","Try another filter or view your recent copies.":"Başka bir filtre dene veya son kopyaları görüntüle.","View recent copies":"Son kopyaları görüntüle","Pins, folders and tags keep items beyond the history limit.":"Sabitleme, klasörler ve etiketler öğeleri geçmiş sınırından sonra da saklar.","Item details":"Öğe ayrıntıları","Select an item to view its details":"Ayrıntılarını görmek için bir öğe seç","Name this item":"Bu öğeye ad ver","Refresh link preview":"Link önizlemesini yenile","Open file":"Dosyayı aç","Remove from folder":"Klasörden çıkar","Remove tag":"Etiketi kaldır","Save to library":"Kütüphaneye kaydet","Annotation color":"İşaretleme rengi","Stroke width":"Çizgi kalınlığı","Fill":"Dolgu","Fill shapes":"Şekilleri doldur","Text size":"Yazı boyutu","Undo":"Geri al","Redo":"Yinele","Reset crop":"Kırpmayı sıfırla","Clear annotations":"İşaretlemeleri temizle","Apply crop":"Kırpmayı uygula","Link thumbnail":"Link küçük resmi","Preview controls":"Önizleme kontrolleri","Previous item":"Önceki öğe","Next item":"Sonraki öğe","Drag to crop · Enter applies · Esc cancels":"Kırpmak için sürükle · Enter uygular · Esc iptal eder","Space + drag to pan · Ctrl+Z undo · Ctrl+S save":"Space + sürükle ile taşı · Ctrl+Z geri al · Ctrl+S kaydet"});
Object.assign(TR,{'Drag to export file copies':'Dosya kopyalarını aktarmak için sürükle','Drag to insert text · Alt+drag to export file copies':'Yazıyı eklemek için sürükle · Dosya kopyaları için Alt+sürükle','Use Copy or Export to transfer these items.':'Bu öğeleri aktarmak için Kopyala veya Dışa Aktar kullan.','Library columns':'Kütüphane sütunları','Resize':'Boyutlandır','Ascending':'Artan','Descending':'Azalan'});
Object.assign(TR,{'To drop on the Desktop or a folder as a file, start the drag again while holding Alt':'Masaüstüne veya klasöre dosya olarak bırakmak için sürüklemeyi Alt tuşu basılıyken yeniden başlat','Drag to add to a folder · Alt+drag to export file copies':'Klasöre eklemek için sürükle · Dosya kopyaları için Alt+sürükle'});
Object.assign(TR,{'Remove this folder and its subfolders? Item content remains in the library.':'Bu klasör ve alt klasörleri kaldırılsın mı? Öğelerin içeriği kütüphanede kalır.'});
Object.assign(TR,{'Tag actions':'Etiket işlemleri','Rename tag':'Etiketi yeniden adlandır','Remove this tag?':'Bu etiket kaldırılsın mı?','Its contents stay in your library.':'İçerikleri kütüphanende kalır.'});
Object.assign(TR,{'Add':'Ekle','No filters to clear':'Temizlenecek filtre yok'});
Object.assign(TR,{'Video':'Video','Trim video':'Videoyu kırp','Start time':'Başlangıç','End time':'Bitiş','Wait for the video to load.':'Videonun yüklenmesini bekle.','Saving trimmed video…':'Kırpılan video kaydediliyor…','Saving…':'Kaydediliyor…','Enter saves · Esc cancels':'Enter kaydeder · Esc iptal eder','The trim could not be canceled. Try again.':'Kırpma iptal edilemedi. Tekrar dene.','The video could not be saved. Keep this range and try again.':'Video kaydedilemedi. Bu aralığı koruyup tekrar dene.','Select a still image first.':'Önce bir fotoğraf seç.'});
Object.assign(TR,{"Copies to clear": "Temizlenecek kopyalar", "%d unsaved copies": "%d kaydedilmemiş kopya", "Clear unsaved copies…": "Kaydedilmemiş kopyaları temizle…", "Clear unsaved copies?": "Kaydedilmemiş kopyalar temizlensin mi?", "%d unsaved copies will move to recoverable Library Trash. Pinned items, saved items, folders, tags and original files are kept.": "%d kaydedilmemiş kopya, Kütüphane’deki geri alınabilir Çöp Kutusu’na taşınacak. Sabitlenen ve kaydedilen öğeler, klasörler, etiketler ve orijinal dosyalar korunur."});
const ui = {view:'shelves',active:'image',selected:new Set(),focus:null,anchor:null,pages:{image:0,text:0,link:0,file:0},tops:{image:null,text:null,link:null,file:null},pinned:{image:false,text:false,link:false,file:false},search:'',searchOpen:false,scope:'saved',favoritesOnly:false,type:'all',folder:null,tag:null,filterTags:[],searchMode:'all',days:0,domain:'',sort:'newest',list:false,preview:null,editingText:false,textDraft:'',editor:null,videoTrim:null,modal:null,settingsTab:'general',historyCleanupKind:'all',shortcutsQuery:'',sidebarVisible:true,inspectorVisible:true,sidebarWidth:220,inspectorWidth:300,listColumns:{title:300,kind:80,tags:150,created:130},filtersOpen:false,selecting:false,searchEditing:false,zoom:1,pan:{x:0,y:0},lastEvent:'',undoFocus:[],busy:false};
let state = {items:[],folders:[],settings:{visibleKinds:DEFAULT_KINDS,retentionDays:{image:30,text:30,link:30,file:30},shortcuts:{},localShortcuts:{}},view:'shelves',version:'',canUndo:false};
const imageHistories=new Map(),inspectorDrafts=new Map();
let inspectorTimer=null,inspectorSaving=null;
let textPreviewDraft=null,textPreviewTimer=null,textPreviewSaving=null;
let libraryImageSearch={key:'',ids:new Set(),scores:new Map(),available:false,indexing:false},imageSearchTimer=null,imageSearchGeneration=0;
let toastTimer, pointer=null, annotationSequence=0, lastVisibility=null;
// The Alt drag hint repeats at most three times per session; nothing is stored.
const ALT_DRAG_HINT_LIMIT=3;
let altDragHintsShown=0;
let pendingNativeState=null,nativeTransitionSaving=false,nativeTransitionBlocked=false;
let nativeStateRevision=0;
let librarySelection=null;
let receivedLibraryState=false,pendingInitialSurface=null,initialLibraryRefresh=false;
function languageCode(){const configured=state.settings.language||'system',code=configured==='system'?(typeof navigator!=='undefined'?navigator.language:'en'):configured;if(/^pt/i.test(code))return'pt-BR';if(/^zh/i.test(code))return'zh-Hans';return String(code).split('-')[0];}
// Dates use the language chosen in Settings; System keeps the Windows display format.
const dateLocale=()=>{const configured=state.settings.language||'system';return configured==='system'?undefined:configured;};
const t = text => window.clipboardLineTranslations?.[languageCode()]?.[text] || (languageCode()==='tr'?TR[text]:null) || text;
const esc = value => String(value ?? '').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const attr = esc;
// Match the Mac folding (.diacriticInsensitive, .widthInsensitive): only the
// ideographic space and the Halfwidth and Fullwidth Forms block get compatibility
// mapping, so ＡＢＣ and ﾃｽﾄ match while ligatures (ﬁ) and circled digits (①) stay
// distinct as on the Mac. NFKC goes one step past the Mac's width mapping for
// half-width Hangul (ﾡ → conjoining ᄀ, not ㄱ), so compatibility jamo get NFKC too,
// and ￣ maps to ¯ as on the Mac instead of NFKC's space + macron. Then strip
// diacritics and use a locale-independent lower case: a Turkish default locale must
// not turn a typed I into dotless ı.
const fold = value => String(value || '').replace(/[\u3000\u3131-\u318e\uff01-\uffee]/g,character=>character==='\uffe3'?'\u00af':character.normalize('NFKC')).normalize('NFD').replace(/[\u0300-\u036f]/g,'').normalize('NFC').toLowerCase();
// Search also treats ı as i, like the Mac's searchFolded. Sorting keeps using fold.
const searchFold = value => fold(value).replace(/\u0131/g,'i');
let indexedItems=null,itemIndex=new Map();
const item = id => {if(indexedItems!==state.items){indexedItems=state.items;itemIndex=new Map(state.items.map(value=>[value.id,value]));}return itemIndex.get(id);};
const saved = value => value.pinned || value.retainedAt!=null || value.folderIds?.length || value.tags?.length;
// Match macOS displayTitle: a text's first non-blank line, trimmed and capped at 120 characters; a link's host.
const titleSegments = new Intl.Segmenter('en',{granularity:'grapheme'});
function firstLine(text){const value=String(text||'');let line='';for(let start=0;start<=value.length&&!line;){let end=value.indexOf('\n',start);if(end<0)end=value.length;line=value.slice(start,end).replace(/\r$/,'').replace(/^[\p{Zs}\t]+|[\p{Zs}\t]+$/gu,'');start=end+1;}if(line.length<=120)return line;let out='',count=0;for(const {segment} of titleSegments.segment(line)){if(count++===120)break;out+=segment;}return out;}
const fileName = value => String(value?.path||'').split(/[\\/]/).filter(Boolean).pop()||'';
const title = value => value.name || value.title || (value.kind==='file' ? fileName(value) : value.kind==='text' ? firstLine(value.text)||t('Untitled note') : value.kind==='link' ? (()=>{try{return new URL(value.url).hostname;}catch{return '';}})()||t('Link') : value.recording ? 'Video' : 'Image') || 'Untitled';
const thumbnail = value => { const url=value?.thumbnailUrl || value?.mediaUrl || ''; return /^appmedia:\/\/media\/[a-f0-9-]+(?:\/original|\/thumbnail)?(?:\?[^\s]*)?$/.test(url) || /^data:image\/(png|jpeg|webp);base64,[a-z0-9+/=]+$/i.test(url) ? url : ''; };
const previewMedia = value => thumbnail(value?.kind==='image'?{...value,thumbnailUrl:''}:value);
const recording = value => value?.kind==='image'&&value.recording===true;
function recordingURL(value){const url=value?.videoUrl||'';return recording(value)&&url.split('?')[0]==='appmedia://media/'+value.id+'/video'?url:'';}
function mediaTime(ms){const centiseconds=Math.max(0,Math.round((Number(ms)||0)/10)),minutes=Math.floor(centiseconds/6000);return minutes+':'+((centiseconds%6000)/100).toFixed(2).padStart(5,'0');}

const hotkey = action => state.settings.localShortcuts?.[action] ?? DEFAULT_KEYS[action] ?? '';
function shortcutContext(){if(ui.editingText)return'textEditing';if(ui.editor)return'imageMarkup';if(ui.preview)return item(ui.preview)?.kind+'Preview';return ui.view;}
function shortcutAllowed(action,context=shortcutContext(),view=ui.view){
 if(action==='actions')return true;
 if(['focusNextPane','focusPreviousPane','newNote','newFolder'].includes(action))return context==='library';
 if(action==='undoTrash')return context==='library'||view==='library'&&context.endsWith('Preview');
 if(context==='settings')return action==='close';
 if(context==='textEditing')return ['finishEditing','pin','pinnedOnly'].includes(action);
 if(['copy','paste'].includes(action))return true;
 if(context==='imageMarkup')return ['markup','crop',...Object.keys(MARKUP_TOOLS)].includes(action);
 if(Object.hasOwn(MARKUP_TOOLS,action))return false;
 if(action==='finishEditing')return false;
 if(action==='switchShelf')return context==='shelves'||context.endsWith('Preview')&&view==='shelves';
 if(['library','toggleShelves','toggleFiles','toggleLinks','toggleTexts','toggleImages','search'].includes(action)||/^select[1-9]$/.test(action))return context==='shelves';
 if(['librarySearch','allTypes','images','texts','links','files'].includes(action))return context==='library';
 if(['extendPrevious','extendNext','extendUp','extendDown','selectAll','export'].includes(action))return context==='shelves'||context==='library';
 if(action==='ready')return context==='shelves'||context==='library';
 if(action==='trash')return context==='shelves'||context==='library'||view==='library'&&context.endsWith('Preview');
 if(['first','last','previousPage','nextPage'].includes(action))return context==='shelves'||context==='library'||context.endsWith('Preview');
 if(action==='remove')return context==='shelves'||context.endsWith('Preview')&&view==='shelves';
 if(action==='undo')return context==='shelves'||context.endsWith('Preview')&&view==='shelves';
 if(action==='open')return context==='library'||context==='linkPreview'||context==='filePreview';
 if(action==='edit')return context==='textPreview'||context==='library';
 if(action==='markup'&&context==='shelves')return true;
 if(['markup','crop'].includes(action))return context==='imagePreview'||context==='library';
 if(action==='copyOCR')return context==='shelves'||context==='library'||context==='imagePreview';
 return true;
}
// Physical Key*/Digit* codes remain authoritative. Synthetic/native input can
// omit them, so ASCII fallback letters and saved legacy letters share one form.
// Electron accelerators name arrows Up/Down/Left/Right and the plus key Plus; DOM names are rejected.
function globalAccelerator(key){return key.replace('Ctrl+','Control+').replace(/(^|\+)(Arrow(Up|Down|Left|Right)|\+)$/,(_match,prefix,name,arrow)=>prefix+(arrow||'Plus'));}
function canonicalShortcut(value){return value.replace(/(^|\+)([a-z])$/,(_match,prefix,key)=>prefix+key.toUpperCase());}
function shortcutCandidates(action,context=shortcutContext(),view=ui.view){
 if(!shortcutAllowed(action,context,view))return[];
 const stored=state.settings.localShortcuts||{};
 if(Object.hasOwn(stored,action)){const key=canonicalShortcut(stored[action]||'');return key&&!(action==='undoTrash'&&context==='imagePreview'&&key==='Ctrl+Z')?[key]:[];}
 const values=[DEFAULT_KEYS[action],...(DEFAULT_ALIASES[action]||[])].filter(Boolean);
 if(action==='trash'&&(context==='library'||view==='library'&&context.endsWith('Preview')))return ['S',...values,'Ctrl+Backspace'].map(canonicalShortcut);
 if(action==='undoTrash'&&(context==='library'||view==='library'&&context.endsWith('Preview')))return ['Backspace',...values].map(canonicalShortcut).filter(key=>context!=='imagePreview'||key!=='Ctrl+Z');
 return values.map(canonicalShortcut);
}
function resolveShortcut(shortcut,context=shortcutContext()){
 if(!shortcut)return null;shortcut=canonicalShortcut(shortcut);const stored=state.settings.localShortcuts||{},actions=Object.keys(DEFAULT_KEYS);
 return actions.find(action=>Object.hasOwn(stored,action)&&shortcutCandidates(action,context).includes(shortcut))||actions.find(action=>shortcutCandidates(action,context).includes(shortcut))||null;
}
function effectiveShortcut(action,context=shortcutContext()){return shortcutCandidates(action,context).filter(value=>resolveShortcut(value,context)===action).join(' / ');}
function shortcutSettingLabel(action){const stored=state.settings.localShortcuts||{};if(Object.hasOwn(stored,action))return stored[action]||t('Off');const contexts=['trash','undoTrash','focusNextPane','focusPreviousPane','newNote','newFolder'].includes(action)?['library']:['shelves','library','imagePreview','textPreview','linkPreview','filePreview','imageMarkup','textEditing'];return[...new Set(contexts.flatMap(context=>shortcutCandidates(action,context).filter(value=>resolveShortcut(value,context)===action)))].join(' / ');}
const keyHint = action => effectiveShortcut(action) ? `<kbd>${esc(effectiveShortcut(action).replaceAll('Arrow',''))}</kbd>` : '';
// Main-process notices are English catalog keys. Numeric templates shared with
// the Mac catalog are matched and refilled so they are localized as well.
const FORMATTED_MESSAGES=['Exported %d \u00b7 failed %d','Imported %d \u00b7 failed %d. %@: %@','Shortcuts %@ are unavailable. %@','Shortcut %@ is unavailable. %@','Could not restore: %@.','ClipBoardLine %@ is available.','Update check failed: %@','Update download failed: %@','Update installation failed: %@','Permanent deletion is incomplete. %@ Retry cleanup in Settings.','Clipboard capture: %@','Link preview could not be refreshed: %@','%@ Falling back to bounded clipboard polling.'];
function localizedMessage(message){const text=String(message??''),direct=t(text);if(direct!==text)return direct;for(const template of FORMATTED_MESSAGES){const parts=template.split(/(%(?:\d+\$)?[d@])/g),pattern='^'+parts.map(part=>/^%(?:\d+\$)?[d@]$/.test(part)?part.endsWith('d')?'(\\d+)':'(.+)':part.replace(/[$.*+?^(){}|[\\]\\]/g,'\\$&')).join('')+'$';const match=new RegExp(pattern).exec(text);if(match){let index=0;return t(template).replace(/%(?:(\d+)\$)?([d@])/g,(_value,position,type)=>{const value=match[position?Number(position):++index];return type==='@'?localizedMessage(value):value;});}}return text;}
function localizedActionText(message){const text=String(message??''),direct=localizedMessage(text);if(direct!==text)return direct;const separator=' \u00b7 ',separatorIndex=text.indexOf(separator);if(separatorIndex>=0){const label=text.slice(0,separatorIndex),translated=localizedMessage(label);if(translated!==label)return translated+separator+text.slice(separatorIndex+separator.length);}return text;}
function localizedFormat(template,...values){let index=0;return t(template).replace(/%(?:d|@)/g,()=>String(values[index++]??''));}
function selectedLabel(count){return t('%d selected').replace('%d',String(count));}
function toast(message) { const target=document.getElementById('toast'); target.textContent=message; target.classList.add('visible'); clearTimeout(toastTimer); toastTimer=setTimeout(()=>target.classList.remove('visible'),3500); }
function visibleKinds() { return state.settings.visibleKinds?.length ? KINDS.filter(kind=>state.settings.visibleKinds.includes(kind)) : DEFAULT_KINDS; }
function usesFiles(){return state.settings.captureFiles===true||visibleKinds().includes('file')||state.items.some(value=>value.kind==='file'&&!value.trashedAt&&!value.hiddenFromShelf);}
// With stackShelves every visible shelf shares one rope as its own pile. Navigation follows the piles from the left.
const STACK_ORDER=['image','file','link','text'],MAXIMUM_STACK_DEPTH=6;
function stacked(){return state.settings.stackShelves===true;}
function shelfOrder(){const kinds=visibleKinds();return stacked()?STACK_ORDER.filter(kind=>kinds.includes(kind)):kinds;}
function stackGeometry(){const size=state.settings.cardSize||'medium',card={small:120,medium:150,large:202}[size],peek={small:18,medium:22,large:30}[size],zone=(Number(window.innerWidth)||1600)/shelfOrder().length;return {card,peek,zone,depth:Math.max(1,Math.min(MAXIMUM_STACK_DEPTH,1+Math.floor((zone-48-card)/peek)))};}
// The newest card stays on top until someone browses deeper; then the pile follows that card when a copy arrives above it.
function topIndex(kind,values=rowItems(kind)){const top=ui.tops[kind];if(!top?.index||!values.length)return 0;if(values[top.index]?.id===top.id)return top.index;const index=values.findIndex(value=>value.id===top.id);return index<0?Math.min(top.index,values.length-1):index;}
function showOnTop(kind,index,values=rowItems(kind),keepOthers=false){if(!stacked()||!values[index])return;let target=index;if(keepOthers){const current=topIndex(kind,values);target=index<current?index:Math.max(current,index-stackGeometry().depth+1);}ui.tops[kind]={index:target,id:values[target].id};}
function resetShelfStarts(){ui.pages={image:0,text:0,link:0,file:0};ui.tops={image:null,text:null,link:null,file:null};}
function shelfWindow(kind){const values=rowItems(kind),size=shelfStep(),start=stacked()?topIndex(kind,values):(ui.pages[kind]||0)*size;return values.slice(start,start+size);}
function shelfStep(){return stacked()?stackGeometry().depth:shelfPageSize();}
let tokenQuery=null,searchTokens=[];
function matches(value,query) { const hay=searchFold([value.name,value.title,value.text,value.url,fileName(value),value.note,value.ocrText,...(value.tags||[])].join(' '));if(tokenQuery!==query){tokenQuery=query;searchTokens=searchFold(query).trim().split(/\s+/);}return searchTokens.every(token=>hay.includes(token)); }
let shelfItemsSource=null,shelfItemsQuery=null,shelfRows=new Map();
// Ready texts keep their own places at the front, in the order they were made ready.
const readyOrder=(a,b)=>a.readyAt!=null&&b.readyAt!=null?a.readyAt-b.readyAt||(a.id<b.id?-1:1):(b.readyAt!=null)-(a.readyAt!=null);
// A link saved by an earlier build had its createdAt renewed on a re-copy, so the newer of the two decides its place.
const linkTouched=value=>Math.max(value.lastCopiedAt??0,value.createdAt);
function rowItems(kind) {
 if(shelfItemsSource!==state.items||shelfItemsQuery!==ui.search){shelfItemsSource=state.items;shelfItemsQuery=ui.search;shelfRows.clear();}
 const key=kind+':'+!!ui.pinned[kind];if(!shelfRows.has(key))shelfRows.set(key,state.items.filter(value=>value.kind===kind&&!value.trashedAt&&!value.hiddenFromShelf&&(!ui.pinned[kind]||value.pinned)&&(!ui.search||matches(value,ui.search))).sort((a,b)=>kind==='link'?linkTouched(b)-linkTouched(a):readyOrder(a,b)||b.createdAt-a.createdAt));return shelfRows.get(key);
}
function folderIncludes(value,id) { const ids=new Set([id]); let changed=true; while(changed){changed=false; for(const folder of state.folders)if(ids.has(folder.parentId)&&!ids.has(folder.id)){ids.add(folder.id);changed=true;}} return value.folderIds?.some(folder=>ids.has(folder)); }
function libraryBaseItems() { return state.items.filter(value=>{
 if(ui.scope==='trash' ? !value.trashedAt : value.trashedAt)return false;
 if(ui.scope==='saved'&&!saved(value))return false;
 if(ui.scope==='recent'&&saved(value))return false;
 if(ui.favoritesOnly&&!value.pinned)return false;
 if(ui.scope==='pinned'&&!value.pinned)return false;
 if(ui.scope==='unorganized'&&(!saved(value)||value.folderIds?.length||value.tags?.length))return false;
 if(ui.scope==='folder'&&!folderIncludes(value,ui.folder))return false;
 if(ui.scope==='tag'&&!value.tags?.includes(ui.tag))return false;
 if(ui.type!=='all'&&value.kind!==ui.type)return false;
 if(ui.filterTags.some(tag=>!value.tags?.includes(tag)))return false;
 if(ui.days&&value.createdAt<Date.now()-ui.days*86400000)return false;
 let wanted=ui.domain.trim().toLowerCase().replace(/^\.+|\.+$/g,'');if(/[^\x00-\x7f]/.test(wanted)&&!/[\/?#@:\\\s]/.test(wanted))try{wanted=new URL('https://'+wanted).hostname;}catch{}wanted=wanted.replace(/^www\./,'');
 if(wanted){try{const host=new URL(value.url).hostname.replace(/^www\./,'');if(host!==wanted&&!host.endsWith('.'+wanted))return false;}catch{return false;}}
 return true;
 }); }
function libraryItems(){const values=libraryBaseItems().filter(value=>{if(!ui.search)return true;const textMatch=matches(value,ui.search),visualMatch=value.kind==='image'&&libraryImageSearch.ids.has(value.id);return ui.searchMode==='visual'?visualMatch:ui.searchMode==='text'?textMatch:textMatch||visualMatch;});const visualOrder=libraryVisualOrder();return values.sort((a,b)=>ui.sort==='oldest'?a.createdAt-b.createdAt:ui.sort==='title'?compareFoldedOnly(title(a),title(b))||b.createdAt-a.createdAt:ui.sort==='titleDescending'?compareFoldedOnly(title(b),title(a))||b.createdAt-a.createdAt:ui.sort==='relevance'&&visualOrder?libraryMatchRank(a,visualOrder)-libraryMatchRank(b,visualOrder)||b.createdAt-a.createdAt:ui.sort==='copied'?(b.lastCopiedAt??b.createdAt)-(a.lastCopiedAt??a.createdAt):b.createdAt-a.createdAt);}
// Best match as on macOS (LibraryStore.swift): newest first, and once images match by meaning the literal matches come first, newest first, followed by those images in model order.
function libraryVisualOrder(){return ui.sort==='relevance'&&ui.search&&ui.searchMode!=='text'&&libraryImageSearch.ids.size?new Map([...libraryImageSearch.ids].map((id,rank)=>[id,rank])):null;}
function libraryMatchRank(value,order){return ui.searchMode!=='visual'&&matches(value,ui.search)?-1:order.get(value.id)??order.size;}
function libraryImageSearchKey(){if(ui.view!=='library'||!ui.search.trim()||ui.searchMode==='text')return'';const ids=libraryBaseItems().filter(value=>value.kind==='image').map(value=>value.id).sort();return JSON.stringify([ui.search.trim(),ids,state.imageSearch?.revision||0]);}
function queueLibraryImageSearch(){const key=libraryImageSearchKey();if(key===libraryImageSearch.key)return;clearTimeout(imageSearchTimer);const generation=++imageSearchGeneration;libraryImageSearch={key,ids:new Set(),scores:new Map(),available:false,indexing:!!key};if(!key)return;imageSearchTimer=setTimeout(async()=>{const [query,eligibleIds]=JSON.parse(key);if(query.length>2048){libraryImageSearch.indexing=false;render();return;}try{const reply=await api.command('searchImages',{query,eligibleIds});if(generation!==imageSearchGeneration||key!==libraryImageSearchKey())return;const result=reply?.result||{};const allowed=new Set(eligibleIds);libraryImageSearch={key,ids:new Set((result.ids||[]).filter(id=>allowed.has(id))),scores:new Map((result.scores||[]).filter(value=>allowed.has(value.id)&&Number.isFinite(value.score)).map(value=>[value.id,value.score])),available:result.available===true,indexing:result.indexing===true};if(ui.focus&&!libraryItems().some(value=>value.id===ui.focus))focusFirst();render();}catch{if(generation!==imageSearchGeneration)return;libraryImageSearch.indexing=false;libraryImageSearch.available=false;render();}},200);}
function librarySearchStatus(){if(!ui.search||ui.searchMode==='text')return'';if(libraryImageSearch.indexing||state.imageSearch?.indexing)return t('Indexing images locally…');if(!libraryImageSearch.available)return t('Visual search unavailable; text and OCR search remain available.');return'';}
function currentItems() { return ui.view==='library'?libraryItems():rowItems(ui.active); }
function selectedIds() { if(ui.preview){const value=item(ui.preview);return value&&!value.trashedAt&&!(ui.view==='shelves'&&value.hiddenFromShelf)?[ui.preview]:[];} const values=currentItems(); const selected=values.filter(value=>ui.selected.has(value.id)).map(value=>value.id); return selected.length?selected:(ui.focus&&values.some(value=>value.id===ui.focus)?[ui.focus]:[]); }
function reconcileLibraryFocus(){const values=libraryItems(),previous=ui.preview||ui.focus,next=values.find(value=>value.id===previous)||values[0];ui.selected=new Set(values.filter(value=>ui.selected.has(value.id)).map(value=>value.id));ui.focus=next?.id||null;if(!ui.selected.size&&next)ui.selected.add(next.id);if(!values.some(value=>value.id===ui.anchor))ui.anchor=ui.focus;if(ui.preview)ui.preview=next?.id||null;}
// Keep one real keyboard tab stop in the results. Model selection alone does
// not move Chromium focus out of a toolbar/search control or a closed dialog.
function focusLibraryResults(){
 if(ui.view!=='library'||ui.preview||ui.modal||ui.editingText||ui.editor)return false;
 const card=root.querySelector?.('.library-grid [data-item-id="'+ui.focus+'"]'),target=card||root.querySelector?.('.library-grid');
 target?.focus?.({preventScroll:true});card?.scrollIntoView?.({block:'nearest',inline:'nearest'});return !!target;
}
function libraryFocusIdentity(){
 if(ui.view!=='library'||ui.preview||ui.modal)return null;
 const focused=document.activeElement;if(!focused||isEditor(focused))return null;
 const card=focused.closest?.('.library-card');if(card&&focused===card)return{card:card.dataset.itemId};
 const region=['.library-toolbar','.sidebar','.library-controls','.library-filter-panel','.inspector','.library-list-header'].find(selector=>focused.closest?.(selector));
 if(!region)return null;return{region,id:focused.id||'',tag:focused.tagName,data:{...focused.dataset}};
}
function restoreLibraryFocus(identity){
 if(!identity||ui.view!=='library'||ui.preview||ui.modal)return;
 if(identity.card){const card=root.querySelector?.('.library-grid [data-item-id="'+identity.card+'"]');if(card)card.focus?.({preventScroll:true});else focusLibraryResults();return;}
 const controls=[...(root.querySelectorAll?.(identity.region+' button,'+identity.region+' [tabindex]')||[])],target=controls.find(node=>(identity.id?node.id===identity.id:node.tagName===identity.tag&&Object.entries(identity.data).every(([key,value])=>node.dataset[key]===value)));
 target?.focus?.({preventScroll:true});
}
function libraryPaneTargets(){
 const navigation=root.querySelector?.('.sidebar [data-action="scope"].active,.sidebar [data-action="folder-scope"].active,.sidebar [data-action="tag-scope"].active')||root.querySelector?.('.sidebar [data-action="scope"]');
 return[{id:'sidebar',node:navigation},{id:'content',node:root.querySelector?.('.library-grid [data-item-id="'+ui.focus+'"]')||root.querySelector?.('.library-grid')},{id:'inspector',node:root.querySelector?.('.inspector #detail-name')||root.querySelector?.('.inspector input,.inspector textarea,.inspector button:not([disabled])')},{id:'search',node:document.getElementById('search-input')}].filter(value=>value.node?.isConnected!==false&&value.node);
}
async function cycleLibraryPane(direction){
 if(ui.view!=='library'||ui.preview||ui.modal||!await flushInspectorDrafts())return;
 const targets=libraryPaneTargets();if(!targets.length)return;const active=document.activeElement;
 const current=active?.id==='search-input'?'search':active?.closest?.('.sidebar')?'sidebar':active?.closest?.('.inspector')?'inspector':'content';
 const at=targets.findIndex(value=>value.id===current),next=targets[(Math.max(0,at)+direction+targets.length)%targets.length];next.node.focus?.({preventScroll:true});next.node.scrollIntoView?.({block:'nearest',inline:'nearest'});
}
function libraryNavigationControls(){return[...(root.querySelectorAll?.('.sidebar [data-action="scope"],.sidebar [data-action="folder-scope"],.sidebar [data-action="tag-scope"]')||[])];}
async function libraryControlKey(event){
 if(ui.view!=='library'||ui.preview||ui.modal)return false;
 const target=event.target,button=target.closest?.('button');if(!button)return false;
 const modified=event.ctrlKey||event.metaKey||event.altKey||event.shiftKey;if(modified)return false;
 const navigation=libraryNavigationControls(),index=navigation.indexOf(button);
 if(index>=0&&['ArrowUp','ArrowDown','Home','End','ArrowRight','Enter',' '].includes(event.key)){
  event.preventDefault();if(!await flushInspectorDrafts())return true;
  const next=event.key==='Home'?0:event.key==='End'?navigation.length-1:Math.max(0,Math.min(navigation.length-1,index+(event.key==='ArrowUp'?-1:event.key==='ArrowDown'?1:0))),chosen=navigation[next],identity={...chosen.dataset};
  await clickAction(chosen);
  if(['Enter',' ','ArrowRight'].includes(event.key))focusLibraryResults();else libraryNavigationControls().find(node=>Object.entries(identity).every(([key,value])=>node.dataset[key]===value))?.focus?.({preventScroll:true});return true;
 }
 if(['Enter',' '].includes(event.key))return true; // Keep the browser's button activation default.
 if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(event.key)){
  event.preventDefault();const group=button.closest?.('.type-segments')||button.closest?.('.toolbar')||button.closest?.('.library-controls')||button.closest?.('.library-toolbar')||button.closest?.('.inspector-primary-actions');
  const controls=[...(group?.querySelectorAll?.('button:not([disabled])')||[])],at=controls.indexOf(button);if(at<0)return true;
  const next=event.key==='Home'?0:event.key==='End'?controls.length-1:Math.max(0,Math.min(controls.length-1,at+(['ArrowLeft','ArrowUp'].includes(event.key)?-1:1))),chosen=controls[next],identity={...chosen.dataset};
  if(button.closest?.('.type-segments'))await clickAction(chosen);
  const region=button.closest?.('.type-segments')?'.type-segments':button.closest?.('.library-toolbar')?'.library-toolbar':button.closest?.('.library-controls')?'.library-controls':'.inspector-primary-actions';
  [...(root.querySelectorAll?.(region+' button:not([disabled])')||[])].find(node=>Object.entries(identity).every(([key,value])=>node.dataset[key]===value))?.focus?.({preventScroll:true});return true;
 }
 return false;
}
function focusFirst({preferImages=false}={}) {
 const kinds=shelfOrder();
 if(ui.view==='shelves'){
  const preferred=preferImages&&kinds.includes('image')?['image',...kinds.filter(kind=>kind!=='image')]:[ui.active,...kinds.filter(kind=>kind!==ui.active)].filter(kind=>kinds.includes(kind));
  ui.active=preferred.find(kind=>rowItems(kind).length)||kinds[0]||'image';
 }
 const first=currentItems()[0];ui.selected=new Set(first?[first.id]:[]);ui.focus=first?.id||null;ui.anchor=ui.focus;resetShelfStarts();
}
function clearShelfSession(){document.body?.classList?.remove?.('dragging-out');ui.search='';ui.searchOpen=false;ui.searchEditing=false;ui.selecting=false;ui.selected.clear();ui.focus=null;ui.anchor=null;resetShelfStarts();}
function resetShelfSession(){document.body?.classList?.remove?.('dragging-out');clearShelfSession();focusFirst({preferImages:true});}
function reconcileVisibleShelves(previousKinds){
 if(ui.view!=='shelves')return;
 const kinds=visibleKinds();for(const kind of kinds)if(!previousKinds.includes(kind)){ui.pages[kind]=0;ui.tops[kind]=null;}
 const values=kinds.includes(ui.active)?rowItems(ui.active):[];
 if(!values.some(value=>value.id===ui.focus)){focusFirst({preferImages:true});return;}
 ui.selected=new Set(values.filter(value=>ui.selected.has(value.id)).map(value=>value.id));
 if(!ui.selected.size)ui.selected.add(ui.focus);
 if(!values.some(value=>value.id===ui.anchor))ui.anchor=ui.focus;
}
function dirtyPreview(){return !!(inspectorDrafts.size || inspectorSaving || ui.editor?.dirty || ui.videoTrim || textPreviewSaving || ui.editingText && ui.textDraft!==(item(ui.preview)?.text||''));}
/** Closes the image editor and resizes #markup-canvas to 0x0 so its pixel backing store is freed immediately. */
function releaseEditor(){const editor=ui.editor;if(!editor)return;ui.editor=null;const canvas=document.getElementById('markup-canvas');if(canvas){canvas.width=0;canvas.height=0;}}
/** Dismisses preview, image editor, video trim and modal overlays and resets zoom, pan and pointer state. */
function clearBrowsingOverlays(){releaseShortcutRecording(ui.modal);releaseEditor();ui.preview=null;ui.videoTrim=null;ui.editingText=false;ui.modal=null;ui.zoom=1;ui.pan={x:0,y:0};pointer=null;}
function finishPendingNativeState(){if(nativeTransitionSaving||!nativeTransitionBlocked||!pendingNativeState||dirtyPreview())return false;const next=pendingNativeState;pendingNativeState=null;nativeTransitionBlocked=false;clearBrowsingOverlays();applyState(next);return true;}
async function saveForNativeTransition(){nativeTransitionSaving=true;let saved=false;try{saved=await flushPreview();}catch(error){toast(localizedMessage(error.message));}finally{nativeTransitionSaving=false;}
 if(saved){const next=pendingNativeState;pendingNativeState=null;nativeTransitionBlocked=false;clearBrowsingOverlays();if(next)applyState(next);}
 else{nativeTransitionBlocked=true;render();toast(t('Changes could not be saved. Keep this draft open; use Done or Save to retry.'));if(pendingNativeState?.windowVisible===false){pendingNativeState=null;nativeTransitionBlocked=false;void api.command(ui.view==='library'?'library':ui.view==='settings'?'settings':'show').then(applyState).catch(error=>toast(localizedMessage(error.message)));}}}
const PEEK_HOVER_TARGET='.card,.shelf-head,.search-hud,.search-summary,.dialog';
const PEEK_HOVER_QUERY=PEEK_HOVER_TARGET.split(',').map(selector=>`${selector}:hover`).join(',');
let peekHeld=false,hoverPoint=null,peekHoverFrame=0,peekHoverPending=false;
function canHoldPeek(){return Boolean(state.peeking&&ui.view==='shelves'&&state.windowVisible!==false);}
function clearPeekHoverFrame(){
 if(peekHoverFrame&&typeof cancelAnimationFrame==='function')cancelAnimationFrame(peekHoverFrame);
 peekHoverFrame=0;peekHoverPending=false;
}
function hoveredPeekTarget(){
 if(document.querySelector?.(PEEK_HOVER_QUERY))return true;
 if(hoverPoint&&typeof document.elementFromPoint==='function')return !!document.elementFromPoint(hoverPoint.x,hoverPoint.y)?.closest?.(PEEK_HOVER_TARGET);
 return false;
}
function setPeekHeld(held){
 if(!canHoldPeek())held=false;
 if(peekHeld===held)return;
 peekHeld=held;
 void api?.command?.(held?'peekHold':'peekRelease')?.catch?.(()=>{});
}
function reconcilePeekHover(){if(canHoldPeek()&&hoveredPeekTarget())setPeekHeld(true);}
function schedulePeekHoverReconcile(){
 reconcilePeekHover();
 if(peekHeld||peekHoverPending||!canHoldPeek()||typeof requestAnimationFrame!=='function')return;
 peekHoverPending=true;let settled=false;
 const frame=requestAnimationFrame(()=>{settled=true;peekHoverPending=false;peekHoverFrame=0;reconcilePeekHover();});
 if(!settled)peekHoverFrame=frame;
}
function trackHoverTarget(event){
 if(Number.isFinite(event.clientX)&&Number.isFinite(event.clientY)&&ui.view==='shelves'&&state.windowVisible!==false)hoverPoint={x:event.clientX,y:event.clientY};
 if(canHoldPeek())setPeekHeld(!!event.target?.closest?.(PEEK_HOVER_TARGET));
}
function cancelPeekOnInteraction(){
 clearPeekHoverFrame();
 if(!state.peeking)return;
 peekHeld=false;
 state={...state,peeking:false};
 void api?.command?.('cancelPeek')?.catch?.(()=>{});
}
/**
 * Applies a main-process state snapshot (full or surface-only) and re-renders.
 * Image undo histories of deleted items are dropped.
 * @param {object} next State snapshot from the main process.
 * @param {{initial?: boolean}} [options] `initial` marks the first snapshot request.
 */
function applyState(next,{initial=false}={}) {
 if(!next)return;
 if(ui.modal?.type==='record'&&ui.modal.recordingReady&&Object.hasOwn(next,'shortcutRecordingToken')&&next.shortcutRecordingToken!==ui.modal.recordingToken){const previous=ui.modal;ui.modal=null;releaseShortcutRecording(previous);}
 if(next.surfaceOnly===true){
  // The native window can change visibility while its first full IPC snapshot
  // is still in flight. Keep that event until the initial library is ready.
  if(!receivedLibraryState){pendingInitialSurface=next;return;}
  // A full content snapshot can be waiting for an editor save. A later native
  // visibility event must update that pending snapshot, never replace its
  // fresh content with the older rendered library.
  next={...(pendingNativeState||state),...next};
 }else if(Array.isArray(next.items)){
  if(initial&&pendingInitialSurface&&Number.isSafeInteger(next.libraryRevision)&&Number.isSafeInteger(pendingInitialSurface.libraryRevision)&&next.libraryRevision<pendingInitialSurface.libraryRevision){
   // The initial reply was captured before a newer committed library. Re-read
   // the native state instead of attaching its new revision to old content.
   if(!initialLibraryRefresh){initialLibraryRefresh=true;void api.state().then(current=>{initialLibraryRefresh=false;if(!receivedLibraryState)applyState(current,{initial:true});}).catch(error=>{initialLibraryRefresh=false;toast(localizedMessage(error.message));});}return;
  }
  receivedLibraryState=true;if(initial&&pendingInitialSurface&&(!Number.isSafeInteger(next.libraryRevision)||!Number.isSafeInteger(pendingInitialSurface.libraryRevision)||next.libraryRevision===pendingInitialSurface.libraryRevision))next={...next,...pendingInitialSurface};pendingInitialSurface=null;
  // A full snapshot replaces every cached projection after an actual edit.
  delete next.surfaceOnly;
 }else return;
 if(nativeTransitionSaving){pendingNativeState=next;return;}
 const nextSignature=next.viewEvent?JSON.stringify(next.viewEvent):'';
 const changesSurface=(next.view&&next.view!==ui.view)||(next.windowVisible===false&&lastVisibility!==false)||(nextSignature&&nextSignature!==ui.lastEvent&&(next.viewEvent.selectId||next.viewEvent.search||next.viewEvent.settingsTab));
 if(changesSurface&&(ui.preview||ui.editor||ui.editingText||ui.modal||inspectorDrafts.size||inspectorSaving)){
  if(dirtyPreview()){pendingNativeState=next;if(!nativeTransitionBlocked)void saveForNativeTransition();return;}
  pendingNativeState=null;nativeTransitionBlocked=false;clearBrowsingOverlays();
 }
 const previousView=ui.view,previousKinds=visibleKinds(),firstState=lastVisibility===null;
 if(previousView==='library'&&next.view&&next.view!=='library')librarySelection={focus:ui.focus,anchor:ui.anchor,selected:[...ui.selected]};
 const wasHidden=lastVisibility===false&&next.windowVisible===true; lastVisibility=next.windowVisible ?? lastVisibility; const previousSettings=state.settings;state=next;for(const [property,key]of Object.entries({list:'libraryListMode',inspectorVisible:'libraryInspectorVisible',sidebarVisible:'librarySidebarVisible',sidebarWidth:'librarySidebarWidth',inspectorWidth:'libraryInspectorWidth',listColumns:'libraryListColumns'})){if(next.settings[key]!=null&&(firstState||(property==='listColumns'?JSON.stringify(previousSettings?.[key])!==JSON.stringify(next.settings[key]):previousSettings?.[key]!==next.settings[key])))ui[property]=next.settings[key];} if(['shelves','library','settings'].includes(next.view))ui.view=next.view;
 if(!canHoldPeek()){peekHeld=false;clearPeekHoverFrame();if(ui.view!=='shelves'||state.windowVisible===false)hoverPoint=null;}
 const fresh=wasHidden||previousView!==ui.view||firstState;
  if(wasHidden)document.body?.classList?.remove?.('dragging-out');
 if(ui.view==='shelves'&&next.windowVisible===false)clearShelfSession();
 else if(fresh&&!ui.preview){if(ui.view==='shelves')resetShelfSession();else if(ui.view==='library'){if(previousView!=='library'){ui.focus=librarySelection?.focus||null;ui.anchor=librarySelection?.anchor||null;ui.selected=new Set(librarySelection?.selected||[]);}syncSearchSort();reconcileLibraryFocus();}else focusFirst();}
 else if(JSON.stringify(previousKinds)!==JSON.stringify(visibleKinds()))reconcileVisibleShelves(previousKinds);
 const signature=next.viewEvent?JSON.stringify(next.viewEvent):'';
 // Showing a hidden native window can broadcast resize before it is visible.
 // Leave its search/capture event pending until the visible packet arrives;
 // otherwise the fresh-reveal reset would erase an already-consumed event.
 if(lastVisibility!==false&&signature&&signature!==ui.lastEvent){ui.lastEvent=signature;const event=next.viewEvent;if(event.settingsTab)ui.settingsTab=event.settingsTab;if(event.selectId){ui.active=event.kind||item(event.selectId)?.kind||ui.active;ui.focus=event.selectId;ui.selected=new Set([event.selectId]);ui.preview=event.preview?event.selectId:null;ui.editingText=false;ui.editor=null;ui.zoom=1;ui.pan={x:0,y:0};if(event.crop)void beginImageEdit('crop');}if(event.search){ui.searchOpen=true;ui.searchEditing=true;setTimeout(()=>document.getElementById('search-input')?.focus(),0);}}
 if(ui.focus&&!item(ui.focus))ui.focus=null;
 if(imageHistories.size){for(const id of [...imageHistories.keys()]){if(!item(id))imageHistories.delete(id);}}
 if(!ui.focus&&!ui.preview&&lastVisibility!==false)focusFirst();
 render();schedulePeekHoverReconcile();if(fresh&&ui.view==='library'&&lastVisibility!==false)focusLibraryResults();
}
async function command(action,payload={}) { try { const revision=nativeStateRevision;const next=await api.command(action,payload);if((next?.items||next?.surfaceOnly)&&revision===nativeStateRevision)applyState(next);if(next?.result?.error){toast(localizedMessage(next.result.error));return null;}return next; } catch(error){toast(localizedMessage(error?.message||'The action could not be completed.'));return null;} }
function trashGeneration(value){return String(value.trashedAt)+':'+(value.trashRevision||'');}
function button(action,label,extra='') { return `<button data-action="${action}" ${extra}>${esc(t(label))}</button>`; }
function icon(name) {
 const paths={play:'<path d="m8 4 13 8-13 8Z"/>',pause:'<path d="M8 4v16M16 4v16"/>',search:'<circle cx="10.8" cy="10.8" r="6.7"/><path d="m16 16 4.5 4.5"/>',library:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',image:'<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8" cy="9" r="1.5"/><path d="m4 17 5-5 4 4 3-3 5 5"/>',text:'<path d="M4 5h16M4 10h16M4 15h12M4 20h9"/>',link:'<path d="m10 14 4-4m-5 7-2 2a4.2 4.2 0 0 1-6-6l5-5a4.2 4.2 0 0 1 6 0m3-1 2-2a4.2 4.2 0 0 1 6 6l-5 5a4.2 4.2 0 0 1-6 0"/>',file:'<path d="M14 3H6.5A1.5 1.5 0 0 0 5 4.5v15A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V8Zm0 0v5h5"/>',pin:'<path d="m9 3 6 0-1 6 4 4v2H6v-2l4-4-1-6Zm3 12v7"/>',close:'<path d="m6 6 12 12M18 6 6 18"/>',left:'<path d="m14 5-7 7 7 7"/>',right:'<path d="m10 5 7 7-7 7"/>',settings:'<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="9" cy="6" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="9" cy="18" r="2"/>',actions:'<path d="M8 3v14a3 3 0 1 1-3-3h14a3 3 0 1 1-3 3V6a3 3 0 1 1 3 3H5a3 3 0 1 1 3-3"/>',sidebar:'<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16"/>',details:'<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M15 4v16"/>',note:'<path d="M14 4H5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-8M10 14l2-5 7-7 3 3-7 7-5 2Z"/>',filter:'<path d="M3 6h18M6 12h12M10 18h4"/>',list:'<path d="M8 5h13M8 12h13M8 19h13M3 5h.1M3 12h.1M3 19h.1"/>',copy:'<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M15 8V3H3v13h5"/>',select:'<rect x="4" y="4" width="16" height="16" rx="3"/><path d="m8 12 3 3 5-6"/>',minus:'<path d="M5 12h14"/>',maximize:'<rect x="5" y="5" width="14" height="14" rx="1"/>',expand:'<path d="M8 3H3v5M3 3l7 7M16 21h5v-5M21 21l-7-7"/>',history:'<path d="M3 12a9 9 0 1 0 3-7M3 3v6h6M12 7v5l3 2"/>',folder:'<path d="M3 7V5h6l2 2h10v13H3Z"/>',check:'<path d="m5 12 4 4L19 6"/>',marker:'<path d="m5 17 3 3 12-12-5-5L3 15l2 2Zm-3 4h8"/>',rectangle:'<rect x="4" y="5" width="16" height="14" rx="1"/>',ellipse:'<ellipse cx="12" cy="12" rx="9" ry="7"/>',arrow:'<path d="m4 20 16-16M9 4h11v11"/>',line:'<path d="m4 20 16-16"/>',undo:'<path d="m7 4-5 5 5 5M2 9h12a6 6 0 0 1 0 12"/>',redo:'<path d="m17 4 5 5-5 5M22 9H10a6 6 0 0 0 0 12"/>',edit:'<path d="m4 16-1 5 5-1L21 7l-4-4L4 16Zm11-11 4 4"/>',crop:'<path d="M7 2v15h15M2 7h15v15"/>',tag:'<path d="M3 3h8l10 10-8 8L3 11Z"/><circle cx="7" cy="7" r="1"/>',trash:'<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7"/>'};
 return `<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]||paths.library}</svg>`;
}
function iconButton(action,name,label,extra=''){return `<button class="icon-button quiet" data-action="${action}" title="${attr(t(label))}" aria-label="${attr(t(label))}" ${extra}>${icon(name)}</button>`;}
function windowControls(){return `<div class="window-controls">${iconButton('windowMinimize','minus','Minimize')}${iconButton('windowMaximize','maximize',state.windowMaximized?'Restore window':'Maximize')}${iconButton('windowClose','close','Close')}</div>`;}
async function setLibraryLayout(patch){Object.assign(ui,patch);render();const names={list:'libraryListMode',inspectorVisible:'libraryInspectorVisible',sidebarVisible:'librarySidebarVisible',sidebarWidth:'librarySidebarWidth',inspectorWidth:'libraryInspectorWidth',listColumns:'libraryListColumns'};return command('setSettings',{patch:Object.fromEntries(Object.entries(patch).filter(([key])=>names[key]).map(([key,value])=>[names[key],value]))});}
function libraryTitle(){return ui.scope==='folder'?folderPath(ui.folder):ui.scope==='tag'?'# '+ui.tag:t({saved:'My library',recent:'Recent copies',pinned:'Pinned',unorganized:'Unorganized',trash:'Trash'}[ui.scope]||'Library');}
function topbar(){
 if(ui.view==='shelves')return '';
 if(ui.view==='settings')return `<header class="topbar"><span class="window-title">ClipBoardLine — ${esc(t('Settings'))}</span><div class="grow"></div>${iconButton('actions','actions','Actions')}${windowControls()}</header>`;
 return `<header class="topbar library-toolbar">${iconButton('toggle-sidebar','sidebar','Toggle sidebar','aria-pressed="'+ui.sidebarVisible+'"')}<div class="window-title"><strong>${esc(libraryTitle())}</strong><small>${libraryItems().length} ${esc(t('items'))}</small></div><div class="toolbar library-main-tools">${iconButton('new-note','note','New note')}${iconButton('pin','pin','Pin')}${iconButton('view-mode',ui.list?'library':'list',ui.list?'Grid':'List')}${iconButton('toggle-filters','filter','Filters','aria-pressed="'+ui.filtersOpen+'"')}${iconButton('actions','actions','Actions')}</div><div class="grow"></div><label class="library-search">${icon('search')}<input id="search-input" data-focus="library-search" value="${attr(ui.search)}" placeholder="${attr(t('Search library…'))}" aria-label="${attr(t('Search Library'))}"></label>${iconButton('toggle-inspector','details','Show details','aria-pressed="'+ui.inspectorVisible+'"')}${windowControls()}</header>`;
}
function shelfPageSize(){const width=Number(window.innerWidth)||1600, cardWidth={small:120,medium:150,large:202}[state.settings.cardSize||'medium'];return Math.max(1,Math.min(9,Math.floor((width-48+24)/(cardWidth+24))));}
// What a file card shows is read when the card comes into view, so a moved file is noticed.
const fileInfo=new Map();let fileInfoKey='';
function fileImage(value){const source=fileInfo.get(value.id)?.image||'';return /^data:image\/png;base64,[a-z0-9+/=]+$/i.test(source)?source:'';}
function fileMissing(value){return value?.kind==='file'&&fileInfo.get(value.id)?.missing===true;}
function fileSize(bytes){const units=['B','KB','MB','GB','TB'];let size=bytes,unit=0;while(size>=1000&&unit<units.length-1){size/=1000;unit++;}return new Intl.NumberFormat(languageCode(),{maximumFractionDigits:size<10&&unit?1:0}).format(size)+' '+units[unit];}
function fileCaption(value){const info=fileInfo.get(value.id);if(!info)return'';if(info.missing)return t('Moved or deleted');const name=fileName(value),dot=name.lastIndexOf('.'),extension=!info.folder&&dot>0?name.slice(dot+1).toUpperCase():'';return[info.folder?t('Folder'):extension,Number.isFinite(info.bytes)?fileSize(info.bytes):''].filter(Boolean).join(' · ');}
function queueFileDetails(){
 const shown=ui.view==='library'?libraryItems().filter(value=>value.kind==='file').slice(0,200):ui.view==='shelves'&&visibleKinds().includes('file')?shelfWindow('file'):[],previewed=item(ui.preview);
 const values=previewed?.kind==='file'&&!shown.includes(previewed)?[previewed,...shown]:shown,key=JSON.stringify([state.windowVisible!==false,ui.preview,values.map(value=>[value.id,value.createdAt])]);
 if(key===fileInfoKey)return;fileInfoKey=key;if(!values.length||state.windowVisible===false)return;
 const missing=values.map(value=>value.id).slice(0,200);
 Promise.resolve(api.command('fileDetails',{ids:missing})).then(reply=>{
  let changed=false;for(const [id,details]of Object.entries(reply?.result||{})){const previous=fileInfo.get(id);
   // A file that disappeared keeps its last picture, drawn faded.
   const next=details.missing&&previous?.image?{...details,image:previous.image}:details;if(JSON.stringify(previous)!==JSON.stringify(next)){fileInfo.set(id,next);changed=true;}}
  if(fileInfo.size>1000)for(const id of [...fileInfo.keys()].slice(0,fileInfo.size-1000))fileInfo.delete(id);
  if(changed)render();
 }).catch(()=>{});
}
function card(value,index,library=false,staticSelection=false,pile=null) {
 const image=value.kind==='file'?fileImage(value):thumbnail(value),name=title(value),dragHint=t(library?'Drag to add to a folder · Alt+drag to export file copies':value.kind==='file'?'Drag the file itself':value.kind==='image'?'Drag to export file copies':'Drag to insert text · Alt+drag to export file copies');
 const media=value.kind==='image'?`<img src="${attr(image)}" alt="${attr(name)}" loading="lazy">${recording(value)?`<span class="recording-badge" aria-label="${attr(t('Video'))}">${icon('play')}<span>${mediaTime(value.durationMs)}</span></span>`:''}`:value.kind==='text'?`<div class="card-body">${esc(value.text)}</div>${value.readyAt!=null?`<span class="ready-badge">${esc(t('Ready'))}</span>`:''}`:`${image?`<img class="link-thumb" src="${attr(image)}" alt="" loading="lazy">`:`<div class="link-placeholder">${icon(value.kind)}</div>`}<div class="card-title">${esc(name)}</div><div class="card-caption">${esc(value.kind==='file'?fileCaption(value):hostname(value.url))}</div>`;
 const body=library&&ui.list?`<div class="list-title"><div class="list-thumbnail kind-${value.kind}">${value.kind==='text'?icon('text'):image?`<img src="${attr(image)}" alt="" loading="lazy">`:icon(value.kind)}</div><span class="card-title">${esc(name)}</span></div><span class="list-kind">${esc(t(TITLES[value.kind]))}</span><span class="list-tags">${esc(itemTags(value).join(', '))}</span><time class="list-added" datetime="${attr(new Date(value.createdAt).toISOString())}">${esc(new Date(value.createdAt).toLocaleDateString(dateLocale()))}</time>`:library?`<div class="library-media">${media}</div><div class="library-card-info"><div class="card-title">${esc(name)}</div><span class="card-caption">${icon(value.kind)}${esc(value.kind==='link'?hostname(value.url):t(TITLES[value.kind]))}</span>${value.tags?.length?`<span class="card-tags">${itemTags(value).slice(0,2).map(tag=>`<span class="tag">${esc(tag)}</span>`).join('')}</span>`:''}</div>`:`${value.kind==='text'&&value.name?`<div class="card-title">${esc(value.name)}</div>`:''}${media}${value.kind==='image'&&value.name?`<div class="card-caption">${esc(value.name)}</div>`:''}`;
 const width=Number(window.innerWidth)||1600,cw={small:120,medium:150,large:202}[state.settings.cardSize||'medium'],fraction=Math.max(0,Math.min(1,(pile?pile.center:24+cw/2+index*(cw+24))/width)),sag=4*Math.min(30,width*.018)*fraction*(1-fraction);
 return `<article class="card kind-${value.kind} ${!staticSelection&&ui.focus===value.id?'focused':''} ${!staticSelection&&ui.selected.has(value.id)?'selected':''} ${library?'library-card':''} ${recording(value)?'recording-card':''}${fileMissing(value)?' missing-file':''}" ${!library?`style="--sag:${sag.toFixed(2)}px${pile?`;left:${pile.left.toFixed(1)}px;z-index:${pile.layer}`:''}"`:''} data-item-id="${attr(value.id)}" tabindex="${library?(ui.focus===value.id?0:-1):0}" role="option" aria-selected="${!staticSelection&&ui.selected.has(value.id)}" aria-label="${attr((value.readyAt!=null?t('Ready text')+', ':'')+name+(fileMissing(value)?', '+t('Moved or deleted'):''))}" aria-description="${attr(dragHint)}" title="${attr(dragHint)}" draggable="true">${body}<div class="card-controls">${library?iconButton('card-copy','copy','Copy',`data-id="${value.id}" tabindex="-1"`):''}${value.trashedAt?'':`<button data-action="card-pin" data-id="${value.id}" class="${value.pinned?'pinned':''}" ${library?'tabindex="-1"':''} aria-label="${attr(t(value.pinned?'Unpin':'Pin'))}" title="${attr(t(value.pinned?'Unpin':'Pin'))}">${icon('pin')}</button>`}${library?'':`<button data-action="card-remove" data-id="${value.id}" aria-label="${attr(t('Take down'))}" title="${attr(t('Take down'))}">${icon('close')}</button>`}</div>${!library&&index<9?`<span class="card-number" aria-hidden="true">${index+1}</span>`:''}</article>`;
}
function hostname(url) { try{return new URL(url).hostname.replace(/^www\./,'');}catch{return '';}}
function empty(filtered) { return `<div class="empty"><strong>${esc(t(filtered?'No matching items':'No items yet'))}</strong><span>${esc(t(filtered?'Try another search or filter.':'Copy something or import a file to get started.'))}</span></div>`; }
function searchHUD(){if(!ui.searchOpen)return '';const count=visibleKinds().reduce((n,kind)=>n+rowItems(kind).length,0);if(!ui.searchEditing)return `<div class="search-summary"><button data-action="search">${icon('search')}<span>${esc(ui.search||t('Search shelves'))}</span><small>${count}</small><kbd>${esc(hotkey('search'))}</kbd></button>${iconButton('close-search','close','Close')}</div>`;
 return `<section class="search-hud" role="search" aria-label="${attr(t('Search shelves'))}"><header><span class="scope-chips">${visibleKinds().map(kind=>`<span class="scope-chip kind-${kind}">${icon(kind)}${esc(t(TITLES[kind]))}</span>`).join('')}</span><span class="grow"></span>${iconButton('actions','actions','Actions')}${iconButton('close-search','close','Close')}</header><label class="search-field">${icon('search')}<input id="search-input" data-focus="shelf-search" placeholder="${attr(t('Search visible shelves…'))}" value="${attr(ui.search)}" aria-label="${attr(t('Search shelves'))}" autocomplete="off"></label><footer><span>${count} ${esc(t('items'))} · ${esc(t('Visible shelves'))}</span><span class="grow"></span><kbd>↑ ↓</kbd> ${esc(t('Browse results'))}<kbd>Esc</kbd> ${esc(t('Close'))}</footer></section>`;
}
function rope(){return `<svg class="line rope" viewBox="0 0 1000 95" preserveAspectRatio="none" aria-hidden="true"><path d="M 0 32 Q 500 ${32+Math.min(30,(Number(window.innerWidth)||1600)*.018)*2} 1000 32"/></svg>`;}
function pileCards(kind,staticSelection){const {card:width,peek,zone}=stackGeometry(),values=shelfWindow(kind),left=(zone-width-(values.length-1)*peek)/2,origin=shelfOrder().indexOf(kind)*zone;return values.map((value,depth)=>card(value,depth,false,staticSelection,{left:left+depth*peek,center:origin+left+depth*peek+width/2,layer:values.length-depth})).join('');}
function shelfRow(kind,size,staticSelection=false){
 const pile=stacked(),values=rowItems(kind),max=Math.max(0,pile?values.length-1:Math.ceil(values.length/size)-1);if(!pile)ui.pages[kind]=Math.min(ui.pages[kind],max);const page=pile?topIndex(kind,values):ui.pages[kind]||0;
 return `<section class="shelf ${!staticSelection&&ui.active===kind?'active-shelf':''}" data-shelf="${kind}" data-page-size="${size}" aria-label="${attr(t(TITLES[kind]))}"><div class="shelf-head"><button class="shelf-title quiet kind-${kind}" data-action="activate-shelf" data-kind="${kind}">${icon(kind)}${esc(t(TITLES[kind]))}<span class="shelf-count">${values.length}</span></button><div class="grow"></div><div class="shelf-tools">${iconButton('actions','actions','Actions')}${iconButton('search','search','Search shelves')}<button class="icon-button quiet" data-action="pinned-kind" data-kind="${kind}" aria-pressed="${ui.pinned[kind]}" title="${attr(t('Show pinned items'))}">${icon('pin')}</button>${iconButton('page-back','left',pile?'Previous item':'Previous page',`data-kind="${kind}" ${!page?'disabled':''}`)}<span class="selection-info">${values.length?page+1:0} / ${Math.max(1,max+1)}</span>${iconButton('page-next','right',pile?'Next item':'Next page',`data-kind="${kind}" ${page>=max?'disabled':''}`)}${iconButton('toggle-selection','select','Select items','aria-pressed="'+ui.selecting+'"')}${iconButton('library','library','Library')}${iconButton('settings','settings','Settings')}${state.update?.canInstall?`<button class="update-badge" data-action="check-updates" title="${attr(t('Update available'))}">●</button>`:''}${iconButton('hide','close','Hide')}</div></div>${pile?'':rope()}<div class="cards" role="listbox" aria-label="${attr(t(TITLES[kind]))}" aria-multiselectable="true">${values.length?pile?pileCards(kind,staticSelection):values.slice(page*size,page*size+size).map((value,index)=>card(value,index,false,staticSelection)).join(''):empty(ui.search||ui.pinned[kind])}</div></section>`;
}
function shelves(staticSelection=false){const size=shelfPageSize(),kinds=shelfOrder();return `${searchHUD()}<main class="content shelves${stacked()?' stacked':''}" style="--rows:${stacked()?1:kinds.length};--piles:${kinds.length}" aria-label="${attr(t('Clipboard shelves'))}">${stacked()?rope():''}${kinds.map(kind=>shelfRow(kind,size,staticSelection)).join('')}</main>`;}
function sidebar(){const scopes=[['saved','My library','library'],['pinned','Pinned','pin'],['unorganized','Unorganized','folder'],['recent','Recent copies','history'],['trash','Trash','trash']],tags=[...new Set(state.items.filter(value=>!value.trashedAt).flatMap(value=>value.tags||[]))].sort(compareFolded);return `<aside class="sidebar" style="width:${ui.sidebarWidth}px;flex-basis:${ui.sidebarWidth}px" aria-label="${attr(t('Library navigation'))}"><div class="sidebar-heading">ClipBoardLine</div>${scopes.map(([scope,label,symbol])=>`<button data-action="scope" data-scope="${scope}" class="${ui.scope===scope?'active':'quiet'}">${icon(symbol)}${esc(t(label))}</button>`).join('')}<h2>${esc(t('Folders'))}</h2>${orderedFolders().map(folder=>{let depth=0,parent=folder.parentId;const visited=new Set([folder.id]);while(parent&&!visited.has(parent)){visited.add(parent);depth++;parent=state.folders.find(value=>value.id===parent)?.parentId;}return `<div class="folder-row"><button data-action="folder-scope" data-folder="${folder.id}" class="${ui.scope==='folder'&&ui.folder===folder.id?'active':'quiet'}" style="padding-left:${11+depth*14}px" title="${attr(folderPath(folder.id))}">${icon('folder')}${esc(folder.name)}</button><button class="quiet" data-action="folder-menu" data-folder="${folder.id}" aria-label="${attr(t('Folder actions'))}">⋯</button></div>`;}).join('')}${button('new-folder','New folder','class="quiet"')}<h2>${esc(t('Tags'))}</h2>${tags.map(tag=>`<div class="tag-row"><button data-action="tag-scope" data-tag="${attr(tag)}" class="${ui.scope==='tag'&&ui.tag===tag?'active':'quiet'}"><span class="tag-dot"></span>${esc(tag)}</button><button class="quiet" data-action="tag-menu" data-tag="${attr(tag)}" aria-label="${attr(t('Tag actions'))}">⋯</button></div>`).join('')}</aside>`;}
function libraryHasFilters(){return !!(ui.favoritesOnly||ui.search||ui.type!=='all'||ui.days||ui.domain||ui.filterTags.length||ui.searchMode!=='all');}
function libraryEmpty(){const filtered=libraryHasFilters();return `<div class="empty library-empty"><strong>${esc(t(filtered?'No matching items':'Nothing here yet'))}</strong><span>${esc(t(ui.scope==='saved'&&!filtered?'Pin an item, or add a folder or tag to keep it here.':'Try another filter or view your recent copies.'))}</span>${filtered?button('clear-filters','Clear filters'):ui.scope==='saved'?button('scope-recent','View recent copies'):''}</div>`;}
const LIST_COLUMNS={title:{label:'Title',minimum:180,maximum:1200},kind:{label:'Type',minimum:70,maximum:400},tags:{label:'Tags',minimum:80,maximum:800},created:{label:'Added',minimum:100,maximum:500}};
function listColumnsStyle(){return Object.keys(LIST_COLUMNS).map(key=>`--list-${key}-width:${ui.listColumns[key]}px`).join(';');}
function libraryListHeader(){return `<div class="library-list-header" role="group" aria-label="${attr(t('Library columns'))}">${Object.entries(LIST_COLUMNS).map(([key,column])=>{const sorted=key==='title'?['title','titleDescending'].includes(ui.sort):key==='created'?['newest','oldest'].includes(ui.sort):false,ascending=ui.sort==='title'||ui.sort==='oldest',sortable=key==='title'||key==='created',label=t(column.label);return `<div class="library-column" data-column="${key}">${sortable?`<button class="quiet column-sort" data-action="sort-column" data-column="${key}" aria-pressed="${sorted}" title="${attr(label+' · '+t(sorted?(ascending?'Ascending':'Descending'):'Sort'))}"><span>${esc(label)}</span>${sorted?`<span class="sort-direction" aria-hidden="true">${ascending?'↑':'↓'}</span>`:''}</button>`:`<span>${esc(label)}</span>`}<span class="column-resize" data-list-column="${key}" role="separator" aria-orientation="vertical" tabindex="0" aria-valuemin="${column.minimum}" aria-valuemax="${column.maximum}" aria-valuenow="${ui.listColumns[key]}" aria-label="${attr(t('Resize')+' '+label)}"></span></div>`;}).join('')}</div>`;}
function resizeListColumn(column,width){const bounds=LIST_COLUMNS[column];if(!bounds)return;ui.listColumns={...ui.listColumns,[column]:Math.round(Math.max(bounds.minimum,Math.min(bounds.maximum,width)))};const table=document.querySelector('.library-table');table?.style?.setProperty?.('--list-'+column+'-width',ui.listColumns[column]+'px');const grip=document.querySelector('[data-list-column="'+column+'"]');grip?.setAttribute('aria-valuenow',String(ui.listColumns[column]));}
function library(){const values=libraryItems(),tags=[...new Set(state.items.filter(value=>!value.trashedAt).flatMap(value=>value.tags||[]))].sort(compareFolded);return `<main class="content library">${ui.sidebarVisible?sidebar()+`<div class="library-divider" data-library-divider="sidebar" role="separator" aria-orientation="vertical" aria-label="${attr(t('Resize navigation'))}"></div>`:''}<section class="library-main" aria-label="${attr(t('Library results'))}"><div class="library-controls"><div class="type-segments" role="group" aria-label="${attr(t('Type'))}">${[['allTypes','All types','all'],['images','Images','image'],['texts','Texts','text'],['links','Links','link'],['files','Files','file']].map(([action,label,type])=>`<button class="quiet ${ui.type===type?'active':''}" data-action="${action}" aria-pressed="${ui.type===type}">${esc(t(label))}</button>`).join('')}</div><div class="grow"></div>${iconButton('pinnedOnly','pin','Show pinned items','aria-pressed="'+(ui.scope==='pinned'||ui.favoritesOnly)+'"')}${libraryHasFilters()?button('clear-filters','Clear filters','class="quiet clear-library-filters"'):''}${ui.scope==='trash'?button('empty-trash','Empty Trash','class="quiet danger"'):''}<select id="sort-filter" aria-label="${attr(t('Sort'))}">${[['newest','Newest first'],['oldest','Oldest first'],['title','Title'],['titleDescending','Title, Z–A'],['copied','Last copied'],['relevance','Best match']].map(([value,label])=>`<option value="${value}" ${ui.sort===value?'selected':''}>${esc(t(label))}</option>`).join('')}</select></div>${['recent','unorganized'].includes(ui.scope)?`<p class="history-hint">${esc(t('Pins, folders and tags keep items beyond the history limit.'))}</p>`:''}${ui.filtersOpen?`<div class="library-filter-panel"><div class="filter-row"><label>${esc(t('Search in'))}<select id="search-mode-filter" aria-label="${attr(t('Search in'))}">${[['all','Text and visual content'],['text','Text only (including OCR)'],['visual','Visual content only']].map(([mode,label])=>`<option value="${mode}" ${ui.searchMode===mode?'selected':''}>${esc(t(label))}</option>`).join('')}</select></label><label>${esc(t('Added'))}<select id="date-filter" aria-label="${attr(t('Filter by date'))}"><option value="0">${esc(t('Any time'))}</option>${[7,30].map(days=>`<option value="${days}" ${ui.days===days?'selected':''}>${esc(t('Last '+days+' days'))}</option>`).join('')}</select></label><label class="domain-filter-label">${esc(t('Domain'))}<input id="domain-filter" data-focus="domain" value="${attr(ui.domain)}" placeholder="${attr(t('Domain, e.g. youtube.com'))}" aria-label="${attr(t('Domain filter'))}"></label></div>${tags.length?`<fieldset class="filter-tags"><legend>${esc(t('Tags (match all)'))}</legend>${tags.map(tag=>`<label><input type="checkbox" data-filter-tag="${attr(tag)}" ${ui.filterTags.includes(tag)?'checked':''}>${esc(tag)}</label>`).join('')}</fieldset>`:''}</div>`:''}<div class="library-results">${librarySearchStatus()?`<p class="library-search-status" role="status">${esc(librarySearchStatus())}</p>`:''}${ui.list?`<div class="library-table" style="${listColumnsStyle()}">${values.length?libraryListHeader():''}`:''}<div class="library-grid ${ui.list?'list':''}" tabindex="${values.length?-1:0}" role="listbox" aria-label="${attr(t('Library items'))}" aria-multiselectable="true">${values.length?values.map((value,index)=>card(value,index,true)).join(''):libraryEmpty()}</div>${ui.list?'</div>':''}</div></section>${ui.inspectorVisible?`<div class="library-divider" data-library-divider="inspector" role="separator" aria-orientation="vertical" aria-label="${attr(t('Resize details'))}"></div>`+inspector():''}</main>`;}
function inspectorValue(value,key){return inspectorDrafts.get(value.id)?.values[key]??value[key]??'';}
function queueInspectorDraft(key,value){const id=selectedIds().length===1?selectedIds()[0]:null;if(ui.view!=='library'||!id||!item(id))return;const draft=inspectorDrafts.get(id)||{values:{},revision:0};draft.values[key]=value;draft.revision++;inspectorDrafts.set(id,draft);clearTimeout(inspectorTimer);inspectorTimer=setTimeout(()=>void flushInspectorDrafts(),300);}
async function flushInspectorDrafts(){clearTimeout(inspectorTimer);if(inspectorSaving)return inspectorSaving;if(!inspectorDrafts.size)return true;const operation=(async()=>{while(inspectorDrafts.size){const [id,draft]=inspectorDrafts.entries().next().value,revision=draft.revision,values={...draft.values};const result=await command('details',{id,...values});if(!result){toast(t('Changes could not be saved; keep this draft open'));return false;}if(inspectorDrafts.get(id)?.revision===revision)inspectorDrafts.delete(id);}return true;})();inspectorSaving=operation;let result;try{result=await operation;}finally{inspectorSaving=null;render();}return result;}
function inspector(){
 const ids=selectedIds(),value=ids.length===1?item(ids[0]):null;
 const trash=ui.scope==='trash',allPinned=ids.length>0&&ids.every(id=>item(id)?.pinned),primary=`<div class="note-actions inspector-primary-actions">${button('copy','Copy')}${trash?'':button('pin',allPinned?'Unpin':'Pin')}</div>`;
 const retry=value&&inspectorDrafts.has(value.id)?button('save-inspector-draft','Save',`class="detail-save" ${inspectorSaving?'disabled':''}`):'';
 const detail=value?`<div class="inspector-kind">${icon(value.kind)}${esc(t(TITLES[value.kind]))}${iconButton('preview','expand','Preview')}</div><input id="detail-name" data-detail-id="${attr(value.id)}" class="inspector-title" data-focus="detail-name" value="${attr(inspectorValue(value,'name'))}" placeholder="${attr(title(value)||t('Name this item'))}" aria-label="${attr(t('Name'))}">${primary}${retry}
  ${value.kind==='text'?`<label for="detail-text">${esc(t('Content'))}</label><textarea id="detail-text" data-detail-id="${attr(value.id)}" data-focus="detail-text" rows="8">${esc(inspectorValue(value,'text'))}</textarea>`:''}
  ${value.kind==='link'?`<p class="inspector-url">${esc(value.url)}</p><div class="note-actions">${button('open','Open in browser')}${button('refresh-link','Refresh link preview',`data-id="${attr(value.id)}"`)}</div>`:value.kind==='file'?`<p class="inspector-url">${esc(value.path)}</p><div class="note-actions">${button('open-item-file','Open file',`data-id="${attr(value.id)}"`)}${button('reveal-item-file','Show in folder',`data-id="${attr(value.id)}"`)}</div><p>${esc(t('ClipBoardLine keeps the location, not a copy of the file.'))}</p>`:value.kind==='image'?button('open-item-file','Open file',`data-id="${attr(value.id)}"`):value.kind==='text'&&!value.trashedAt?`<div class="note-actions">${button('ready',value.readyAt!=null?'Remove from ready texts':'Make a ready text',`aria-pressed="${value.readyAt!=null}"`)}</div><p>${esc(t('Always pinned and first on the text shelf.'))}</p>`:''}
  <section class="inspector-section"><h3>${esc(t('Folders'))}</h3>${sortedFolders().filter(folder=>value.folderIds?.includes(folder.id)).map(({id:folderId})=>`<div class="membership">${icon('folder')}<span>${esc(folderPath(folderId))}</span>${iconButton('remove-item-folder','close','Remove from folder',`data-id="${attr(value.id)}" data-folder="${attr(folderId)}"`)}</div>`).join('')}${trash?'':button('add-to-folder','Add to folder')}</section>
  <section class="inspector-section"><h3>${esc(t('Tags'))}</h3>${itemTags(value).map(tag=>`<div class="membership">${icon('tag')}<span>#${esc(tag)}</span>${iconButton('remove-item-tag','close','Remove tag',`data-id="${attr(value.id)}" data-tag="${attr(tag)}"`)}</div>`).join('')}${trash?'':button('tag','Add tags')}</section>
  <label for="detail-note">${esc(t('Note'))}</label><textarea id="detail-note" data-detail-id="${attr(value.id)}" data-focus="detail-note" rows="4">${esc(inspectorValue(value,'note'))}</textarea><p>${esc(new Date(value.createdAt).toLocaleString(dateLocale()))}</p>`:`<h2>${esc(selectedLabel(ids.length))}</h2>${primary}${trash?'':`<div class="note-actions">${button('add-to-folder','Add to folder')}${button('tag','Add tags')}</div>`}`;
 const secondary=`<div class="note-actions inspector-secondary-actions">${!value?.retainedAt&&ui.scope!=='trash'?button('retain','Save to library'):''}${button('export','Export copies')}${ui.scope==='trash'?button('restore','Restore')+button('delete','Delete permanently','class="danger"'):button('trash','Move to Trash','class="danger"')}</div>`;
 return `<aside class="inspector" style="width:${ui.inspectorWidth}px;flex-basis:${ui.inspectorWidth}px" aria-label="${attr(t('Item details'))}">${!ids.length?`<div class="inspector-empty">${icon('details')}<p>${esc(t('Select an item to view its details'))}</p></div>`:detail+secondary}</aside>`;
}
function settingRow(label,control,description='') { return `<div class="setting-row"><div class="setting-description"><strong>${esc(t(label))}</strong>${description?`<small>${esc(localizedMessage(description))}</small>`:''}</div>${control}</div>`; }
function toggle(name,label,description='') {return settingRow(label,`<input type="checkbox" data-setting="${name}" data-focus="settings-${name}" ${state.settings[name]?'checked':''} aria-label="${attr(t(label))}">`,description);}
function unsavedHistoryCandidates(kind=ui.historyCleanupKind){return state.items.filter(value=>!value.trashedAt&&!saved(value)&&(kind==='all'||value.kind===kind));}
function settings() { const section=ui.settingsTab;const s=state.settings;let body='';if(section==='general')body=`<div class="settings-group">${settingRow('Language',`<select data-setting="language">${[['system','System language'],['en','English'],['tr','Türkçe'],['es','Español'],['fr','Français'],['pt-BR','Português (Brasil)'],['az','Azərbaycanca'],['zh-Hans','简体中文'],['ja','日本語'],['ko','한국어']].map(([code,label])=>`<option value="${code}" ${(s.language||'system')===code?'selected':''}>${esc(code==='system'?t(label):label)}</option>`).join('')}</select>`)}${settingRow('Colors',`<select data-setting="theme"><option value="soft" ${s.theme!=='neutral'?'selected':''}>${esc(t('Soft colors'))}</option><option value="neutral" ${s.theme==='neutral'?'selected':''}>${esc(t('Neutral glass'))}</option></select>`)}${settingRow('Card size',`<select data-setting="cardSize">${['small','medium','large'].map(size=>`<option value="${size}" ${(s.cardSize||'medium')===size?'selected':''}>${esc(t(size[0].toUpperCase()+size.slice(1)))}</option>`).join('')}</select>`)}${toggle('watchSystemScreenshots','Import Windows screenshots','Watch the Windows Screenshots folder used by PrtSc, Win+Shift+S and Win+PrtSc.')}${toggle('openAfterScreenshot','When something new hangs','Peek briefly without taking focus when a new image or screenshot arrives.')}${toggle('sounds','Sounds')}${toggle('launchAtLogin','Launch at login')}</div><div class="settings-group">${KINDS.map(kind=>settingRow(TITLES[kind],`<input type="checkbox" data-visible-kind="${kind}" data-focus="settings-visible-${kind}" ${visibleKinds().includes(kind)?'checked':''} aria-label="${attr(t(TITLES[kind]))}">`)).join('')}${toggle('stackShelves','Stack shelves on one line','Images on the left, then files, links and texts, each in its own stack.')}</div>`;
 else if(section==='sources')body=`<div class="settings-group">${toggle('captureImages','Capture copied images')}${toggle('captureText','Capture copied text','Text copies never open the shelves automatically.')}${toggle('captureLinks','Capture copied links','A standalone URL becomes a link; paragraphs remain text.')}${toggle('captureFiles','Hang copied files','File cards keep the location, not a copy of the file.')}${toggle('qrLinks','Add links from QR codes in new images','Codes are read on this device. The site is not contacted until you ask for a preview.')}${toggle('fetchLinkMetadata','Fetch link titles and thumbnails','Optional network access to the linked public website or YouTube.')}${toggle('indexImages','Recognize text in new images','On-device OCR indexes new images for search.')}</div><div class="settings-group">${(s.watchFolders||[]).map(folder=>settingRow(folder,`<button data-action="remove-watch-folder" data-path="${attr(folder)}">×</button>`)).join('')}${settingRow('Watch image folders',button('choose-watch-folder','Add folder'),'External originals stay in place.')}</div><p>${esc(t('Private clipboard markers are ignored. YouTube/site metadata may contact the public linked website; OCR runs locally.'))}</p>`;
 else if(section==='history')body=`<div class="settings-group">${KINDS.map(kind=>settingRow(TITLES[kind],`<select data-retention="${kind}" aria-label="${attr(t(TITLES[kind]))}">${[1,3,7,15,30,0].map(days=>`<option value="${days}" ${Number(s.retentionDays[kind])===days?'selected':''}>${esc(days?t('Keep for %d days').replace('%d',String(days)):t('Keep forever'))}</option>`).join('')}</select>`)).join('')}</div><div class="settings-group">${settingRow('Copies to clear',`<select id="history-cleanup-kind" aria-label="${attr(t('Copies to clear'))}">${[['all','All types'],...KINDS.map(kind=>[kind,TITLES[kind]])].map(([kind,label])=>`<option value="${kind}" ${ui.historyCleanupKind===kind?'selected':''}>${esc(t(label))}</option>`).join('')}</select>`)}<p data-history-cleanup-count role="status">${esc(t('%d unsaved copies').replace('%d',String(unsavedHistoryCandidates().length)))}</p>${button('clear-history','Clear unsaved copies…',unsavedHistoryCandidates().length?'':'disabled')}</div><p>${esc(t('Unsaved copies expire to recoverable Trash. Saved items and original files are kept.'))}</p>`;
 else if(section==='shortcuts')body=`<p>${esc(t('Windows uses Control for copy, paste and app commands. Record a combination or turn an action off. Letter keys work only while browsing.'))}</p><div class="settings-group">${Object.entries({toggle:'',search:'',library:'',copyLatest:'',screenshot:'',...s.shortcuts}).map(([action,key])=>settingRow(({toggle:'Show or hide the line',search:'Search shelves from other apps',library:'Open library',copyLatest:'Copy latest image',screenshot:'Screenshot'})[action]||action,`<button id="settings-record-global-${action}" class="key-record" data-action="record-global" data-key-action="${action}">${esc(key||t('Off'))}</button> <button class="quiet" data-action="disable-global" data-key-action="${action}" ${key?'':'disabled'}>${esc(t('Off'))}</button>`)).join('')}</div><input class="shortcut-filter" id="shortcut-filter" data-focus="shortcut-filter" placeholder="${attr(t('Find shortcut…'))}" value="${attr(ui.shortcutsQuery)}"><div class="shortcut-grid">${Object.keys(DEFAULT_KEYS).filter(action=>fold(ACTION_TITLES[action]+' '+t(ACTION_TITLES[action])).includes(fold(ui.shortcutsQuery))).map(action=>settingRow(ACTION_TITLES[action],`<button id="settings-record-local-${action}" class="key-record" data-action="record-local" data-key-action="${action}">${esc(shortcutSettingLabel(action)||t('Off'))}</button>`)).join('')}</div><button data-action="reset-local-shortcuts">${esc(t('Reset'))}</button>`;
 else if(section==='updates'){const update=state.update||{},busy=update.busy||['checking','downloading','installing'].includes(update.status);body=`<div class="settings-group">${toggle('autoCheckUpdates','Automatically check for updates','Checks at launch and hourly. New releases are announced; installation requires your click.')}${settingRow('App updates',button('check-updates',busy?'Working…':'Check for updates',busy?'disabled':''),localizedMessage(update.message||'Signed public updates; no account or token required.'))}${update.checkedAt?settingRow('Last successful check',`<span>${esc(new Date(update.checkedAt).toLocaleString(dateLocale()))}</span>`):''}${update.canInstall||['available','ready'].includes(update.status)?settingRow(update.availableVersion||update.version||'New version',button('install-update',update.status==='ready'?'Install and reopen':'Update and reopen',busy?'disabled class="primary"':'class="primary"'),'Your Library, history and settings stay on this PC.'):''}${update.error?`<p class="warning" role="status">${esc(localizedMessage(update.error))}</p>`:''}</div><p>${esc(t('Windows uses its own signed installer channel. Download integrity is checked before the app is replaced.'))}</p>`;}
 else body=`<h2>ClipBoardLine ${esc(state.version)}</h2><p>${esc(t('Local clipboard shelves and a saved library for Windows.'))}</p><div class="settings-group">${settingRow('Source ancestry','Tendedero · MIT','Based on Alejandro Buján’s Tendedero; separate name and artwork.')}${settingRow('ClipBoardLine additions',t('Search, organization and image tools'),'Extended with shared OCR search, pinning and naming, folders and tags, image markup and crop.')}${settingRow('Recognition','Tesseract OCR','English and Turkish recognition runs on this PC.')}</div><p>${esc(t('OCR and visual image search run locally on this PC. Image contents are not sent to a service.'))}</p>`;
 return `<main class="content settings"><aside class="settings-tabs" aria-label="${attr(t('Settings sections'))}"><div class="settings-identity">${icon('copy')}<strong>ClipBoardLine</strong><small>${esc(state.version)}</small></div>${[['general','General'],['sources','Sources'],['history','History'],['shortcuts','Keyboard shortcuts'],['updates','Updates'],['about','About']].map(([key,label])=>`<button class="${section===key?'active':'quiet'}" data-action="settings-tab" data-tab="${key}">${esc(t(label))}</button>`).join('')}</aside><section class="settings-main"><h1>${esc(t(section==='shortcuts'?'Keyboard shortcuts':section[0].toUpperCase()+section.slice(1)))}</h1>${state.needsDeletionCleanup?`<div class="settings-group" role="status">${settingRow('Deletion cleanup',button('retry-cleanup','Retry cleanup',ui.cleanupBusy?'disabled':''),state.message||'Some backup or media cleanup is still pending. Retry to finish the permanent deletion.')}</div>`:''}${body}</section></main>`; }
// A background packet rebuilds the main tree; retain each pane's viewport only
// while its logical context is unchanged. Explicit keyboard reveal runs later.
let renderedScrollContexts=new Map();
function scrollContexts(){
 const contexts=new Map();if(state.windowVisible===false)return contexts;
 const key=value=>JSON.stringify([ui.view,...value]);
 if(ui.view==='library'){
  contexts.set('.library-results',key(['results',ui.scope,ui.scope==='folder'?ui.folder:null,ui.scope==='tag'?ui.tag:null,ui.favoritesOnly,ui.type,ui.search,ui.searchMode,ui.days,ui.domain,[...ui.filterTags].sort(),ui.sort,ui.list]));
  contexts.set('.sidebar',key(['navigation']));
  const selected=selectedIds().slice().sort(),details=key(['details',selected]);contexts.set('.inspector',details);contexts.set('#detail-text',details);contexts.set('#detail-note',details);
 }else if(ui.view==='settings'){
  contexts.set('.settings-main',key(['settings',ui.settingsTab,ui.settingsTab==='shortcuts'?ui.shortcutsQuery:'']));contexts.set('.settings-tabs',key(['settings-navigation']));
 }else if(ui.view==='shelves')for(const kind of visibleKinds())contexts.set(`.shelf[data-shelf="${kind}"] .cards`,key(['shelf',kind,ui.pages[kind],ui.search,ui.pinned[kind],shelfOrder()]));
 return contexts;
}
function captureScrollPositions(){const positions=[];for(const [selector,key]of renderedScrollContexts){const node=root.querySelector(selector);if(node)positions.push({selector,key,top:node.scrollTop||0,left:node.scrollLeft||0});}return positions;}
function restoreScrollPositions(positions){const contexts=scrollContexts();for(const {selector,key,top,left}of positions){if(contexts.get(selector)!==key)continue;const node=root.querySelector(selector);if(!node)continue;node.scrollTop=Math.max(0,Math.min(top,Math.max(0,node.scrollHeight-node.clientHeight)));node.scrollLeft=Math.max(0,Math.min(left,Math.max(0,node.scrollWidth-node.clientWidth)));}renderedScrollContexts=contexts;}
// Keep the focused inspector field and its editing ancestors connected. Chromium
// loses native undo if the field is detached or moved to another editing root.
function renderWithActiveInspector(html,focused,reuse){
 if(!reuse)return false;
 const inspector=focused.closest('.inspector'),library=inspector?.parentElement,shell=library?.parentElement;
 if(!inspector||!library?.classList.contains('library')||!shell?.classList.contains('shell'))return false;
 const template=document.createElement('template');template.innerHTML=html;
 const nextShell=template.content.querySelector('.shell'),nextLibrary=nextShell?.querySelector('.library'),nextInspector=nextLibrary?.querySelector('.inspector'),nextField=nextInspector?.querySelector('#'+focused.id);
 if(nextField?.dataset.detailId!==focused.dataset.detailId||focused.parentElement!==inspector||nextField.parentElement!==nextInspector)return false;
 for(const node of [...inspector.childNodes])if(node!==focused)node.remove();
 let afterField=false;for(const node of [...nextInspector.childNodes]){if(node===nextField){afterField=true;continue;}if(afterField)inspector.appendChild(node);else inspector.insertBefore(node,focused);}
 for(const attribute of [...nextInspector.attributes])if(inspector.getAttribute(attribute.name)!==attribute.value)inspector.setAttribute(attribute.name,attribute.value);
 for(const attribute of [...nextField.attributes])if(attribute.name!=='value'&&focused.getAttribute(attribute.name)!==attribute.value)focused.setAttribute(attribute.name,attribute.value);
 for(const node of [...library.childNodes])if(node!==inspector)node.remove();
 for(const node of [...nextLibrary.childNodes])if(node!==nextInspector)library.insertBefore(node,inspector);
 for(const node of [...shell.childNodes])if(node!==library)node.remove();
 let afterLibrary=false;for(const node of [...nextShell.childNodes]){if(node===nextLibrary){afterLibrary=true;continue;}if(afterLibrary)shell.appendChild(node);else shell.insertBefore(node,library);}
 return true;
}
let lastShelfMarkup=null,lastShelfFrame=null,lastShelfRows=new Map();
const shelfMediaSignatures=new WeakMap();
function shelfMediaSignature(value){if(!shelfMediaSignatures.has(value))shelfMediaSignatures.set(value,JSON.stringify([value.id,value.mediaRevision,value.updatedAt,value.crop,value.annotations,value.sourceFingerprint]));return shelfMediaSignatures.get(value);}
function sameShelfMedia(left,right){return left?.length===right.length&&left.every((value,index)=>value===right[index]);}
function renderShelfTree(html){
 if(ui.view!=='shelves'){lastShelfMarkup=null;lastShelfFrame=null;lastShelfRows.clear();return false;}
 const shelfRoot=root.querySelector('.shelves'),kinds=shelfOrder(),size=shelfPageSize(),previousRows=lastShelfRows;
 // Managed image URLs remain stable after edits. Include the visible image's
 // edit state so crop/markup or regenerated link thumbnails cannot reuse pixels
 // from the previous revision even when their displayed title did not change.
 const media=new Map(kinds.map(kind=>[kind,shelfWindow(kind).filter(value=>value.kind!=='text'&&value.kind!=='file').map(shelfMediaSignature)]));
 const sameMarkup=lastShelfMarkup===html;lastShelfMarkup=html;
 if(shelfRoot&&sameMarkup&&kinds.every(kind=>sameShelfMedia(previousRows.get(kind)?.media,media.get(kind))))return true;
 // Generate content keys with the same renderer, excluding only selection.
 // New data, pages, language and controls always invalidate the affected row.
 const frame=JSON.stringify([kinds,searchHUD(),stacked()?window.innerWidth:null]),rows=new Map(kinds.map(kind=>[kind,{html:shelfRow(kind,size,true),media:media.get(kind)}])),sameFrame=lastShelfFrame===frame;lastShelfRows=rows;lastShelfFrame=frame;
 if(!shelfRoot||!sameFrame)return false;
 for(const kind of kinds)if(previousRows.get(kind)?.html!==rows.get(kind).html||!sameShelfMedia(previousRows.get(kind)?.media,rows.get(kind).media)){
  const current=shelfRoot.querySelector(`.shelf[data-shelf="${kind}"]`),template=document.createElement('template');template.innerHTML=rows.get(kind).html;
  const next=template.content?.firstElementChild;if(!current||!next)return false;current.replaceWith(next);
 }
 return true;
}
function updateShelfSelection(){
 if(ui.view!=='shelves')return;const shelfRoot=root.querySelector('.shelves');if(!shelfRoot)return;
 for(const row of shelfRoot.querySelectorAll('.shelf'))row.classList.toggle('active-shelf',row.dataset.shelf===ui.active);
 for(const card of shelfRoot.querySelectorAll('.card')){
  const id=card.dataset.itemId,selected=ui.selected.has(id);card.classList.toggle('focused',id===ui.focus);card.classList.toggle('selected',selected);
  if(card.getAttribute('aria-selected')!==String(selected))card.setAttribute('aria-selected',String(selected));
 }
}
let sortedSearch='';
// As on macOS, a search started on Newest first sorts by relevance, and clearing it goes back. A search cleared outside the Library counts too, so the next one starts fresh.
function syncSearchSort(){if(ui.search===sortedSearch||(ui.view!=='library'&&ui.search))return;if(!sortedSearch&&ui.search&&ui.sort==='newest')ui.sort='relevance';else if(!ui.search&&ui.sort==='relevance')ui.sort='newest';sortedSearch=ui.search;}
function render() { syncSearchSort();if(preserveLibraryDrag())return;queueFileDetails();const libraryFocus=libraryFocusIdentity();const scrollPositions=captureScrollPositions();queueLibraryImageSearch();const focused=document.activeElement;const detailID=focused?.dataset?.detailId;const selected=detailID?selectedIds():[];const reuseDetail=!!detailID&&ui.view==='library'&&ui.inspectorVisible&&!ui.preview&&!ui.modal&&state.windowVisible!==false&&selected.length===1&&selected[0]===detailID;const identity=focused?.dataset?.focus;const focusedId=focused?.id;const oldValue=isEditor(focused)?focused.value:null;const selection=(identity||focusedId)&&typeof focused.selectionStart==='number'?[focused.selectionStart,focused.selectionEnd]:null;const draggingClass=document.body?.classList?.contains?.('dragging-out')?' dragging-out':'';document.body.className=`view-${ui.view}${draggingClass}`;root.className=`${state.settings.theme==='neutral'?'neutral':''} size-${state.settings.cardSize||'medium'}`;const html=`<div class="shell ${ui.view==='shelves'?'shelf-shell':'normal-shell'}">${topbar()}${ui.view==='settings'?settings():ui.view==='library'?library():shelves()}${ui.view==='library'?`<footer class="statusbar"><span>${esc(selectedLabel(selectedIds().length))}</span><div class="grow"></div><div class="key-legend"><span><kbd>Space</kbd> ${esc(t('Preview'))}</span><span><kbd>Enter</kbd> ${esc(t('Copy'))}</span><span>${keyHint('pin')} ${esc(t('Pin'))}</span><span>${keyHint('actions')} ${esc(t('Actions'))}</span></div></footer>`:''}</div>`;if(!renderShelfTree(html)&&!renderWithActiveInspector(html,focused,reuseDetail))root.innerHTML=html;updateShelfSelection();root.setAttribute('aria-busy','false');renderOverlay();if(identity||focusedId){let next=focusedId?(detailID?root.querySelector('#'+focusedId):document.getElementById(focusedId)):root.querySelector(`[data-focus="${identity}"]`);if(detailID)next=null;else if(next&&oldValue!=null&&isEditor(next))next.value=oldValue;next?.focus({preventScroll:true});if(selection&&next?.setSelectionRange)try{next.setSelectionRange(...selection);}catch{}}restoreScrollPositions(scrollPositions);restoreLibraryFocus(libraryFocus);}
// Folded-name order of the native Library, by code point: the same fold as search, so ligatures and circled digits stay as typed.
const foldedCodes=value=>Array.from(fold(value),character=>character.codePointAt(0));
const compareFoldedOnly=(a,b)=>{const left=foldedCodes(a),right=foldedCodes(b);for(let at=0;at<Math.min(left.length,right.length);at++)if(left[at]!==right[at])return left[at]-right[at];return left.length-right.length;};
const compareFolded=(a,b)=>compareFoldedOnly(a,b)||(a<b?-1:a>b?1:0);
// Like the Mac Library, an item's tags read in folded-name order.
const itemTags=value=>[...(value.tags||[])].sort(compareFolded);
// Display order follows the native Library's folded-name/ID order while
// retaining parent/child groups. Never reorder the persisted folder array.
function sortedFolders(){
 const keys=new Map(state.folders.map(folder=>[folder.id,foldedCodes(folder.name)]));
 return [...state.folders].sort((a,b)=>{const left=keys.get(a.id),right=keys.get(b.id);for(let at=0;at<Math.min(left.length,right.length);at++)if(left[at]!==right[at])return left[at]-right[at];return left.length-right.length||(a.id<b.id?-1:a.id>b.id?1:0);});
}
function orderedFolders(){
 const sorted=sortedFolders();
 const known=new Set(sorted.map(folder=>folder.id)),children=new Map(),result=[],visited=new Set();
 for(const folder of sorted){const parent=folder.parentId!==folder.id&&known.has(folder.parentId)?folder.parentId:null;if(!children.has(parent))children.set(parent,[]);children.get(parent).push(folder);}
 const visit=folder=>{if(visited.has(folder.id))return;visited.add(folder.id);result.push(folder);for(const child of children.get(folder.id)||[])visit(child);};
 for(const folder of children.get(null)||[])visit(folder);for(const folder of sorted)visit(folder);return result;
}
function pickerFolders(remember=true){
 const folders=remember?orderedFolders():sortedFolders();if(!remember)return folders;
 const rank=new Map((state.settings.recentPinFolderIds||[]).filter(id=>folders.some(folder=>folder.id===id)).map((id,index)=>[id,index]));
 return folders.map((folder,index)=>({folder,index,rank:rank.get(folder.id)??Infinity})).sort((a,b)=>a.rank-b.rank||a.index-b.index).map(value=>value.folder);
}
function folderPath(id) { const names=[];const visited=new Set();while(id&&!visited.has(id)){visited.add(id);const folder=state.folders.find(value=>value.id===id);if(!folder)break;names.unshift(folder.name);id=folder.parentId;}return names.join(' / '); }
function folderSubtreeContains(rootId,targetId){const removed=new Set([rootId]);let changed=true;while(changed){changed=false;for(const folder of state.folders)if(removed.has(folder.parentId)&&!removed.has(folder.id)){removed.add(folder.id);changed=true;}}return removed.has(targetId);}
function dialog(titleText,body,footer='',className='') {return `<div class="modal-backdrop"><section class="dialog ${className}" role="dialog" aria-modal="true" aria-label="${attr(t(titleText))}"><header><h2 class="${className==='palette'?'palette-mode':''}">${className==='palette'?icon('actions'):''}${esc(t(titleText))}</h2><div class="grow"></div>${className==='palette'?`<button class="quiet palette-search-switch" data-action="search">${icon('search')}${esc(t('Search contents'))}</button>`:''}<button class="quiet" data-action="close-modal" aria-label="${attr(t('Close'))}">${icon('close')}</button></header><div class="dialog-body">${body}</div>${footer?`<footer>${footer}</footer>`:''}</section></div>`;}
let shortcutRecorderSerial=0;
function releaseShortcutRecording(modal){if(modal?.type==='record'&&modal.recordingToken)void command('endShortcutRecording',{token:modal.recordingToken});}
function openModal(value) {
 const previous=ui.modal,opener=previous?.returnFocus||document.activeElement;value.returnFocus=opener;value.returnFocusId=previous?.returnFocusId||opener?.id||'';ui.modal=value;
 if(value.type==='record'){
  value.recordingToken=Date.now()+':'+(++shortcutRecorderSerial)+':'+Math.random().toString(36).slice(2);value.recordingReady=false;
  try{renderOverlay();}catch(error){ui.modal=null;releaseShortcutRecording(previous);releaseShortcutRecording(value);throw error;}
  void command('beginShortcutRecording',{token:value.recordingToken}).then(result=>{
   if(ui.modal!==value){releaseShortcutRecording(value);return;}
   if(!result){closeModal();return;}value.recordingReady=true;
   try{renderOverlay();overlays.querySelector('.record-wait')?.focus();}catch(error){closeModal();toast(localizedMessage(error.message));}
  });releaseShortcutRecording(previous);return;
 }
 releaseShortcutRecording(previous);renderOverlay();(overlays.querySelector('input,textarea,button.dialog-option')||overlays.querySelector('[data-action="confirm-modal"]')||overlays.querySelector('button:not([disabled])'))?.focus();
}
function closeModal(expected=ui.modal){if(ui.modal!==expected)return false;const previous=ui.modal,returnFocus=previous?.returnFocusId?document.getElementById(previous.returnFocusId):previous?.returnFocus;ui.modal=null;releaseShortcutRecording(previous);if(ui.view==='library'&&!ui.preview){reconcileLibraryFocus();render();focusLibraryResults();}else{renderOverlay();if(returnFocus&&returnFocus.isConnected!==false)returnFocus.focus({preventScroll:true});}return true;}
function currentModalOptions(){
 const modal=ui.modal;if(!modal)return[];
 if(modal.type==='actions')return actionCommands().filter(value=>matchesCommand(value,modal.query||''));
 if(modal.type==='folder-actions')return state.folders.some(folder=>folder.id===modal.folderId)?[
  {id:'rename-folder',name:t('Rename folder')},...(!state.folders.find(folder=>folder.id===modal.folderId).parentId?[{id:'new-subfolder',name:t('New subfolder')}]:[]),{id:'remove-folder',name:t('Remove folder')}
 ]:[];
 if(modal.type==='tag-actions')return state.items.some(value=>value.tags?.includes(modal.tag))?[
  {id:'rename-tag',name:t('Rename tag')},{id:'remove-global-tag',name:t('Remove tag')}
 ]:[];
 if(modal.type==='folder')return [...pickerFolders(modal.pinning!==false).map(folder=>({id:folder.id,name:folderPath(folder.id)})),...(modal.pinning===false?[]:[{id:'',name:t('Pin without folder')}])].filter(value=>fold(value.name).includes(fold(modal.query||'')));
 return[];
}
function matchesCommand(value,query){return fold(query).split(/\s+/).every(token=>fold(value.title+' '+t(value.title)+' '+(value.aliases||'')+' '+(value.detail||'')).includes(token));}
// Dialog buttons have no id, so a background state push (render() rebuilds the overlay) would drop keyboard
// focus to <body>. Remember which same-named button of the same dialog was focused and focus its replacement.
let overlayModal=null,overlayHTML=null;
function dialogFocusKey(){const el=document.activeElement;if(!ui.modal||ui.modal!==overlayModal||!el||el.id||!el.dataset?.action||!overlays.contains?.(el))return null;const quote=value=>typeof CSS!=='undefined'&&CSS.escape?CSS.escape(String(value)):String(value).replace(/["\\]/g,'\\$&');const selector=['action','command','folder','tag'].map(key=>el.dataset[key]==null?'':`[data-${key}="${quote(el.dataset[key])}"]`).join('');try{return{selector,index:[...overlays.querySelectorAll(selector)].indexOf(el)};}catch{return null;}}
function renderOverlay(){if(ui.modal){const modal=ui.modal,keep=dialogFocusKey();let html='';if(modal.type==='actions'){const options=currentModalOptions();modal.index=Math.max(0,Math.min(modal.index||0,options.length-1));html=dialog('Actions',`<input class="palette-input" id="modal-query" placeholder="${attr(t('Search actions…'))}" value="${attr(modal.query||'')}" aria-label="${attr(t('Search actions…'))}"><div class="dialog-list">${options.length?options.map((value,index)=>`<button class="dialog-option ${modal.index===index?'selected':''}" data-action="execute-command" data-command="${value.id}" ${value.disabled?'disabled':''}><span class="option-icon">${icon(({search:'search',library:'library',copy:'copy',paste:'copy',preview:'image',pin:'pin',pinnedOnly:'pin',folder:'folder',name:'note',tag:'text',remove:'close',undo:'history',export:'copy',trash:'trash',open:'link',copyOCR:'text',markup:'note',crop:'image',edit:'note','new-note':'note','new-folder':'folder',settings:'settings','check-updates':'history',capture:'image',hide:'close',quit:'close'})[value.id]||'actions')}</span><span class="grow"><span class="title">${esc(localizedActionText(value.title))}</span><small>${esc(localizedActionText(value.detail||''))}</small></span>${value.key?`<kbd>${esc(value.key)}</kbd>`:''}</button>`).join(''):`<p>${esc(t('No matching actions'))}</p>`}</div>`,`<span><kbd>↑ ↓</kbd> ${esc(t('Browse'))}</span><span><kbd>Enter</kbd> ${esc(t('Run'))} · <kbd>Esc</kbd> ${esc(t('Close'))}</span>`,'palette');}
else if(modal.type==='folder-actions'){const options=currentModalOptions();modal.index=Math.max(0,Math.min(modal.index||0,options.length-1));const folder=state.folders.find(folder=>folder.id===modal.folderId);html=dialog(folder?.name||'Folder actions',`<div class="dialog-list">${options.map((option,index)=>`<button class="dialog-option ${modal.index===index?'selected':''} ${option.id==='remove-folder'?'danger':''}" data-action="${option.id}" data-folder="${attr(modal.folderId)}">${esc(option.name)}</button>`).join('')}</div>`,button('close-modal','Cancel'));}
else if(modal.type==='tag-actions'){const options=currentModalOptions();modal.index=Math.max(0,Math.min(modal.index||0,options.length-1));html=dialog('# '+modal.tag,`<div class="dialog-list">${options.map((option,index)=>`<button class="dialog-option ${modal.index===index?'selected':''} ${option.id==='remove-global-tag'?'danger':''}" data-action="${option.id}" data-tag="${attr(modal.tag)}">${esc(option.name)}</button>`).join('')}</div>`,button('close-modal','Cancel'));}
else if(modal.type==='folder'){const options=currentModalOptions();modal.index=Math.max(0,Math.min(modal.index||0,options.length-1));html=dialog(modal.pinning===false?'Add to folder':'Pin to folder',`<p>${esc(selectedLabel(modal.ids.length))} · <kbd>Ctrl+N</kbd> ${esc(t('New folder'))}</p><input id="modal-query" placeholder="${attr(t('Search folders…'))}" value="${attr(modal.query||'')}" aria-label="${attr(t('Search folders'))}"><div class="dialog-list">${options.map((folder,index)=>`<button class="dialog-option ${modal.index===index?'selected':''}" data-action="choose-folder" data-folder="${attr(folder.id)}"><span class="option-icon">${folder.id?'▱':'◆'}</span>${esc(folder.name)}</button>`).join('')}</div>`,button('new-folder-in-picker','New folder')+button('close-modal','Cancel')+button('confirm-modal',modal.pinning===false?'Add':'Pin','class="primary"'));}
else if(modal.type==='name'){const value=item(modal.ids[modal.index]);html=dialog('Name and pin',`<p>${modal.index+1} / ${modal.ids.length} · ${esc(t('Enter saves and advances; Esc leaves the rest unchanged.'))}</p>${value?.kind==='image'?`<img class="modal-image" src="${attr(thumbnail(value))}" alt="${attr(t('Selected image'))}">`:`<div class="name-preview">${esc(value?.text||value?.url||fileName(value))}</div>`}<label class="dialog-label" for="name-input">${esc(t('Name'))}</label><input id="name-input" value="${attr(modal.name||'')}" autocomplete="off">`,button('close-modal','Cancel')+button('confirm-modal',modal.index<modal.ids.length-1?'Save and next':'Pin','class="primary"'));}
else if(modal.type==='tags'){const tags=[...new Set(state.items.flatMap(value=>value.tags||[]))].sort(compareFolded).filter(value=>fold(value).includes(fold(modal.query||'')));html=dialog('Add tags',`<p>${esc(localizedFormat('%d selected. Comma-separated names add tags without removing existing tags.',modal.ids.length))}</p><input id="tags-input" value="${attr(modal.value||'')}" placeholder="project, ideas" aria-label="${attr(t('Tags'))}"><div class="dialog-list">${tags.map(tag=>`<button class="dialog-option" data-action="pick-tag" data-tag="${attr(tag)}"># ${esc(tag)}</button>`).join('')}</div>`,button('close-modal','Cancel')+button('confirm-modal','Apply','class="primary"'));}
else if(modal.type==='record'){html=dialog('Record shortcut',`<p>${esc(modal.global?t('Use a modifier with a key. Esc cancels; Backspace turns this shortcut off.'):localizedFormat('Press the shortcut for %@. Esc cancels; Backspace turns it off.',t(ACTION_TITLES[modal.action])))}</p><div class="record-wait" tabindex="0" data-recording-ready="${!!modal.recordingReady}">${esc(modal.recordingReady?(modal.key||t('Press keys…')):t('Loading…'))}</div>`,button('close-modal','Cancel')+button('confirm-modal','Save','class="primary"'));}
else if(modal.type==='confirm'){html=dialog(modal.title,`<p>${esc(localizedActionText(modal.message))}</p>`,button('close-modal','Cancel')+button('confirm-modal',modal.label||'Move to Trash','class="danger"'));}
else{html=dialog(modal.title||'New folder',`<p>${esc(localizedActionText(modal.description||''))}</p><label class="dialog-label" for="simple-input">${esc(localizedActionText(modal.label||'Name'))}</label>${modal.multiline?`<textarea id="simple-input" rows="5">${esc(modal.value||'')}</textarea>`:`<input id="simple-input" value="${attr(modal.value||'')}" maxlength="${modal.type==='rename-tag'?64:500}" autocomplete="off">`}`,button('close-modal','Cancel')+button('confirm-modal','Save','class="primary"'));}if(overlayModal!==modal||overlayHTML!==html){overlays.innerHTML=html;overlayHTML=html;}overlayModal=modal;if(keep)try{overlays.querySelectorAll(keep.selector)[keep.index]?.focus({preventScroll:true});}catch{}return;}
if(ui.preview){overlayModal=null;overlayHTML=null;renderPreview();return;}overlayModal=null;overlayHTML=null;overlays.innerHTML='';}
function previewButton(action,name,label,extra=''){const key=effectiveShortcut(action),dispatch=action==='finishEditing'?'finish-text':action;return `<button class="icon-button quiet" data-action="${dispatch}" title="${attr(t(label)+(key?' · '+key.replaceAll('Arrow',''):''))}" aria-label="${attr(t(label))}" ${extra}>${icon(name)}</button>`;}
function fitImagePreview(){const image=document.getElementById('preview-media'),panel=document.getElementById('preview-dialog');if(!image||!panel)return;const fit=()=>{if(!image.naturalWidth||!image.naturalHeight||ui.editor||item(ui.preview)?.kind!=='image')return;const maxWidth=Math.max(80,(window.innerWidth||1600)*.88),maxHeight=Math.max(80,(window.innerHeight||900)*.86),scale=Math.min(1,maxWidth/image.naturalWidth,maxHeight/image.naturalHeight);panel.dataset.compact=String(image.naturalWidth*scale<280);panel.style.width=Math.round(image.naturalWidth*scale)+'px';panel.style.height=Math.round(image.naturalHeight*scale)+'px';};if(image.complete)fit();else image.onload=fit;}
function youtubeVideoID(input){try{const url=new URL(input),host=url.hostname.toLowerCase();let id;if(host==='youtu.be')id=url.pathname.split('/')[1];else if(['youtube.com','www.youtube.com','m.youtube.com','music.youtube.com'].includes(host))id=url.pathname==='/watch'?url.searchParams.get('v'):/^\/(?:shorts|live|embed)\//.test(url.pathname)?url.pathname.split('/')[2]:null;return /^[A-Za-z0-9_-]{11}$/.test(id||'')?id:null;}catch{return null;}}
function prepareLinkThumbnail(value){if(!youtubeVideoID(value.url))return;const image=document.getElementById('preview-link-media');if(!image)return;const crop=()=>{if(item(ui.preview)?.id!==value.id||image.dataset.letterboxRemoved||!image.naturalWidth)return;const width=image.naturalWidth,height=image.naturalHeight,target=Math.round(width*9/16),padding=Math.floor((height-target)/2);if(width<160||Math.abs(width/height-4/3)>=.03||padding<=2)return;try{const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;const context=canvas.getContext('2d',{willReadFrequently:true});context.drawImage(image,0,0);const pixels=context.getImageData(0,0,width,height).data;const black=(x,y)=>{const index=(y*width+x)*4;return pixels[index]<20&&pixels[index+1]<20&&pixels[index+2]<20&&pixels[index+3]>245;};for(let y=0;y<padding-2;y++)for(let x=0;x<width;x+=Math.max(1,Math.floor(width/128)))if(!black(x,y)||!black(x,height-1-y))return;let content=false;for(let x=0;x<width;x+=Math.max(1,Math.floor(width/128)))if(!black(x,Math.floor(height/2))){content=true;break;}if(!content)return;const output=document.createElement('canvas');output.width=width;output.height=target;output.getContext('2d').drawImage(canvas,0,padding,width,target,0,0,width,target);image.onload=null;image.dataset.letterboxRemoved='true';image.src=output.toDataURL('image/png');}catch{/* A thumbnail that cannot be verified keeps its original content. */}};if(image.complete)crop();else image.onload=crop;}
function fitTextPreview(value){const panel=document.getElementById('preview-dialog');if(!panel)return;const width=Math.min(680,(window.innerWidth||1600)*.8),lines=Math.min(18,Math.max(4,String(value.text||'').slice(0,10000).split('\n').length)),height=Math.min((window.innerHeight||900)*.72,Math.max(260,lines*24+100));panel.style.width=Math.round(width)+'px';panel.style.height=Math.round(height)+'px';}
function fitVideoPreview(value){const panel=document.getElementById('preview-dialog');if(!panel||!recording(value))return;const player=document.getElementById('preview-video'),width=Number(value.width)||player?.videoWidth||720,height=Number(value.height)||player?.videoHeight||450,extra=ui.videoTrim?144:0,maxWidth=Math.max(240,Math.min(720,(window.innerWidth||1600)*.88)),maxHeight=Math.max(240,Math.min(520+extra,(window.innerHeight||900)*.86)),scale=Math.min(maxWidth/width,Math.max(100,maxHeight-extra)/height);panel.style.width=Math.round(width*scale)+'px';panel.style.height=Math.round(height*scale+extra)+'px';}
function videoTrimControls(){const trim=ui.videoTrim;if(!trim)return '';const start=trim.startMs/trim.durationMs*100,end=trim.endMs/trim.durationMs*100,disabled=trim.busy||trim.canceling?'disabled':'';return `<div class="video-trim-controls" aria-label="${attr(t('Trim video'))}"><div class="video-trim-timeline" style="--trim-start:${start}%;--trim-end:${end}%"><div class="video-trim-track"></div><input id="trim-start-range" class="trim-range trim-start" type="range" min="0" max="${trim.durationMs}" step="10" value="${trim.startMs}" data-video-trim="startMs" aria-label="${attr(t('Start time'))}" ${disabled}><input id="trim-end-range" class="trim-range trim-end" type="range" min="0" max="${trim.durationMs}" step="10" value="${trim.endMs}" data-video-trim="endMs" aria-label="${attr(t('End time'))}" ${disabled}></div><div class="video-trim-times"><label>${esc(t('Start time'))}<input id="trim-start" type="number" min="0" max="${(trim.durationMs/1000).toFixed(3)}" step=".01" value="${(trim.startMs/1000).toFixed(2)}" data-video-trim="startMs" data-seconds="true" ${disabled}></label><span>→</span><label>${esc(t('End time'))}<input id="trim-end" type="number" min="0" max="${(trim.durationMs/1000).toFixed(3)}" step=".01" value="${(trim.endMs/1000).toFixed(2)}" data-video-trim="endMs" data-seconds="true" ${disabled}></label><span class="grow"></span><output id="trim-duration">${mediaTime(trim.endMs-trim.startMs)}</output></div><div class="video-trim-hint" role="status">${esc(trim.error||t(trim.busy?'Saving trimmed video…':'Enter saves · Esc cancels'))}</div></div>`;}
function prepareVideoPreview(value,retained){const replacement=document.getElementById('preview-video');let player=replacement;if(retained?.dataset?.videoId===value.id&&retained.dataset.sourceFingerprint===(value.sourceFingerprint||'')){const playing=!retained.paused;replacement?.replaceWith?.(retained);player=retained;if(playing)player.play?.()?.catch?.(()=>{});}if(!player)return;const fit=()=>{if(ui.preview===value.id)fitVideoPreview(item(value.id)||value);};if(!player.dataset.bound){player.dataset.bound='true';player.addEventListener?.('loadedmetadata',fit);player.addEventListener?.('play',()=>{const trim=ui.videoTrim;if(trim?.id===value.id&&(player.currentTime*1000<trim.startMs||player.currentTime*1000>=trim.endMs))player.currentTime=trim.startMs/1000;});player.addEventListener?.('timeupdate',()=>{const trim=ui.videoTrim;if(trim?.id===value.id&&player.currentTime*1000>=trim.endMs){player.pause();player.currentTime=trim.startMs/1000;}});}fit();}
// Native background indexing/clipboard packets can arrive between selecting a
// number field and typing its replacement. Replacing that input loses the
// selection (number inputs expose no setSelectionRange), turning e.g. 4 into
// 46.00 and silently clamping the wrong trim interval. Keep the active controls
// and player mounted for the same source generation; update only their status.
function preserveVideoTrimEditor(value,values,index){
 const trim=ui.videoTrim,controls=document.querySelector('.video-trim-controls'),player=document.getElementById('preview-video');
 if(!trim||trim.id!==value.id||trim.sourceFingerprint!==(value.sourceFingerprint||'')||controls?.trimState!==trim||player?.dataset.videoId!==value.id||player.dataset.sourceFingerprint!==(value.sourceFingerprint||''))return false;
 const position=overlays.querySelector('.preview-navigation .position');if(position)position.textContent=previewPosition(index)+' / '+values.length;
 const pin=overlays.querySelector('[data-action="pin"]');if(pin){pin.setAttribute('aria-pressed',String(!!value.pinned));pin.setAttribute('aria-label',t(value.pinned?'Unpin':'Pin'));}
 for(const [action,disabled]of [['previous',index<=0],['next',index>=values.length-1],['video-trim-cancel',trim.canceling],['video-trim-save',trim.busy||trim.canceling]]){const button=overlays.querySelector('[data-action="'+action+'"]');if(button)button.disabled=!!disabled;}
 const save=overlays.querySelector('[data-action="video-trim-save"]');if(save)save.textContent=t(trim.busy?'Saving…':'Save');
 for(const input of controls.querySelectorAll('input'))input.disabled=!!(trim.busy||trim.canceling);
 const hint=controls.querySelector('.video-trim-hint');if(hint)hint.textContent=trim.error||t(trim.busy?'Saving trimmed video…':'Enter saves · Esc cancels');
 fitVideoPreview(value);return true;
}
function beginVideoTrim(){const value=item(ui.preview);if(!recordingURL(value))return;const player=document.getElementById('preview-video'),durationMs=Math.round(Number(value.durationMs)||Number(player?.duration)*1000);if(!(durationMs>=100)){toast(t('Wait for the video to load.'));return;}player?.pause?.();ui.videoTrim={id:value.id,durationMs,startMs:0,endMs:durationMs,sourceFingerprint:value.sourceFingerprint||'',busy:false,canceling:false,error:''};renderOverlay();setTimeout(()=>document.getElementById('trim-start-range')?.focus(),0);}
function updateVideoTrim(target){const trim=ui.videoTrim;if(!trim||trim.busy||trim.canceling)return;const key=target.dataset.videoTrim,value=Number(target.value)*(target.dataset.seconds?1000:1);if(!Number.isFinite(value)||!['startMs','endMs'].includes(key))return;trim[key]=Math.round(key==='startMs'?Math.max(0,Math.min(trim.endMs-100,value)):Math.min(trim.durationMs,Math.max(trim.startMs+100,value)));trim.error='';for(const side of ['startMs','endMs']){const range=document.getElementById(side==='startMs'?'trim-start-range':'trim-end-range'),number=document.getElementById(side==='startMs'?'trim-start':'trim-end');if(range)range.value=trim[side];if(number&&number!==target)number.value=(trim[side]/1000).toFixed(2);}const timeline=document.querySelector('.video-trim-timeline');timeline?.style?.setProperty?.('--trim-start',trim.startMs/trim.durationMs*100+'%');timeline?.style?.setProperty?.('--trim-end',trim.endMs/trim.durationMs*100+'%');const duration=document.getElementById('trim-duration');if(duration)duration.textContent=mediaTime(trim.endMs-trim.startMs);const player=document.getElementById('preview-video');if(player){player.pause?.();if(Number.isFinite(player.duration))player.currentTime=trim[key]/1000;}}
async function cancelVideoTrim(){const trim=ui.videoTrim;if(!trim)return true;if(trim.canceling)return false;trim.canceling=true;const result=await command('cancelTrim',{id:trim.id});if(!result){trim.canceling=false;trim.error=t('The trim could not be canceled. Try again.');renderOverlay();return false;}if(ui.videoTrim===trim)ui.videoTrim=null;renderOverlay();return true;}
async function saveVideoTrim(){const trim=ui.videoTrim;if(!trim||trim.busy||trim.canceling)return false;trim.busy=true;trim.error='';renderOverlay();const result=await command('trimRecording',{id:trim.id,startMs:trim.startMs,endMs:trim.endMs,sourceFingerprint:trim.sourceFingerprint});if(ui.videoTrim!==trim||trim.canceling)return false;trim.busy=false;if(!result){trim.error=t('The video could not be saved. Keep this range and try again.');renderOverlay();return false;}ui.videoTrim=null;renderOverlay();return true;}

// Background index/OCR packets must not replace the canvas between pointerdown
// and pointerup: a new canvas briefly has a different layout and loses capture.
function renderEmptyPreview(){overlayModal=null;overlayHTML=null;const undo=ui.view==='library'?'undoTrash':'undo',label=ui.view==='library'?'Undo Move to Trash':'Undo take down',available=ui.view==='library'?state.canUndoTrash:state.canUndo;overlays.innerHTML=`<div class="modal-backdrop"><section class="dialog preview-dialog empty-preview" id="preview-dialog" role="dialog" aria-modal="true" aria-label="${attr(t('No items yet'))}"><div class="preview-toolbar browsing-toolbar" role="toolbar" aria-label="${attr(t('Preview controls'))}"><div class="grow"></div><div class="preview-navigation">${button(undo,label,available?'':'disabled')}${previewButton('close-preview','close','Close')}</div></div><div class="preview-body empty"><strong>${esc(t('No items yet'))}</strong><span>${esc(t(label))} ${keyHint(undo)}</span></div></section></div>`;}
// Like macOS, an item that has left the results has no place: "— / n" in the Library, "0 / n" on the shelves.
function previewPosition(index){return index<0?(ui.view==='library'?'—':0):index+1;}
function renderPreview(){overlayModal=null;overlayHTML=null;const value=item(ui.preview);if(!value||value.trashedAt||ui.view==='shelves'&&value.hiddenFromShelf){renderEmptyPreview();return;}const editor=ui.editor,video=recording(value),retained=video?document.getElementById('preview-video'):null,retainedEditor=editor?document.getElementById('markup-canvas')?.closest('.image-document'):null;if(pointer&&editor?.id===value.id&&document.getElementById('markup-canvas'))return;const values=ui.view==='library'?libraryItems():rowItems(value.kind),index=values.findIndex(entry=>entry.id===value.id),position=previewPosition(index);if(preserveTextPreviewEditor(value,values,index)||preserveVideoTrimEditor(value,values,index))return;let tools=ui.videoTrim?`${button('video-trim-cancel','Cancel',ui.videoTrim.canceling?'disabled':'')}${button('video-trim-save',ui.videoTrim.busy?'Saving…':'Save','class="primary" '+(ui.videoTrim.busy||ui.videoTrim.canceling?'disabled':''))}<span class="divider"></span>`:'';if(editor){tools=`${[['select','select','Select annotation'],['pen','edit','Pen'],['marker','marker','Marker'],['rectangle','rectangle','Rectangle'],['ellipse','ellipse','Ellipse'],['arrow','arrow','Arrow'],['line','line','Line'],['text','text','Text annotation'],['crop','crop','Crop image']].map(([tool,symbol,label])=>iconButton('image-tool',symbol,label,`data-tool="${tool}" aria-pressed="${editor.tool===tool}"`)).join('')}<span class="divider"></span><input type="color" id="ink-color" value="${editor.color}" aria-label="${attr(t('Annotation color'))}"><select id="ink-width" aria-label="${attr(t('Stroke width'))}">${[3,7,14,25].map(width=>`<option value="${width}" ${editor.width===width?'selected':''}>${width}px</option>`).join('')}</select><label class="check-label">${esc(t('Fill'))}<input type="checkbox" id="ink-fill" ${editor.fill?'checked':''} aria-label="${attr(t('Fill shapes'))}" ${!['rectangle','ellipse'].includes(editor.tool)?'disabled':''}></label><select id="text-size" aria-label="${attr(t('Text size'))}" ${editor.tool!=='text'?'disabled':''}>${[24,40,64,96].map(size=>`<option value="${size}" ${editor.fontSize===size?'selected':''}>${size}px</option>`).join('')}</select>${iconButton('image-undo','undo','Undo',!editor.history.length?'disabled':'')}${iconButton('image-redo','redo','Redo',!editor.redo.length?'disabled':'')}${button(editor.tool==='crop'?'reset-crop':'clear-annotations',editor.tool==='crop'?'Reset crop':'Clear annotations','class="quiet"')}${button('save-image',editor.tool==='crop'?'Apply crop':'Done','class="primary"')}<span class="divider"></span>`;}
let body='';if(video)body=`<div class="video-stage"><video id="preview-video" data-video-id="${attr(value.id)}" data-source-fingerprint="${attr(value.sourceFingerprint||'')}" crossorigin="anonymous" src="${attr(recordingURL(value))}" poster="${attr(thumbnail(value))}" controls preload="metadata" playsinline aria-label="${attr(title(value))}"></video></div>`;else if(value.kind==='image')body=`<div class="image-stage ${ui.zoom>1?'zoomed':''}"><div class="image-document ${editor?'markup-document':''}" style="transform:translate(${ui.pan.x}px,${ui.pan.y}px) scale(${ui.zoom})">${editor?`<img id="markup-base" alt="" aria-hidden="true" draggable="false"><canvas id="markup-canvas" width="${editor.base.naturalWidth||300}" height="${editor.base.naturalHeight||150}" tabindex="0" aria-label="${attr(t('Image markup canvas'))}"></canvas>`:`<img id="preview-media" src="${attr(previewMedia(value))}" alt="${attr(title(value))}" draggable="false">`}</div></div>`;else if(value.kind==='text')body=ui.editingText?`<textarea id="text-editor" data-preview-id="${attr(value.id)}" class="text-editor" aria-label="${attr(t('Edit text'))}">${esc(ui.textDraft)}</textarea>`:`<pre class="preview-text" data-action="edit" tabindex="0">${esc(value.text)}</pre>`;else if(value.kind==='file')body=`<article class="link-preview file-preview">${fileImage(value)?`<img src="${attr(fileImage(value))}" alt="${attr(t('File preview'))}">`:`<div class="link-placeholder">${icon('file')}</div>`}<h2>${esc(title(value))}</h2><p>${esc(fileMissing(value)?t('The file was moved or deleted'):fileCaption(value))}</p><p>${esc(value.path)}</p>${button('open','Open file',fileMissing(value)?'disabled':'')} ${button('reveal-item-file','Show in folder',fileMissing(value)?'disabled':'')} ${keyHint('open')}</article>`;else body=`<article class="link-preview">${thumbnail(value)?`<img id="preview-link-media" crossorigin="anonymous" src="${attr(thumbnail(value))}" alt="${attr(t('Link thumbnail'))}">`:''}<h2>${esc(title(value))}</h2><p>${esc(value.author||hostname(value.url))}</p><p>${esc(value.url)}</p>${button('open','Open in browser')} ${keyHint('open')}</article>`;
overlays.innerHTML=`<div class="modal-backdrop"><section class="dialog preview-dialog ${video?'video-preview':value.kind==='link'||value.kind==='file'?'link-preview-window':value.kind+'-preview'} ${editor?'editing-preview':''} ${ui.videoTrim?'trim-preview':''}" id="preview-dialog" role="dialog" aria-modal="true" aria-label="${attr(title(value))}"><div class="preview-toolbar ${editor?'editing-toolbar':'browsing-toolbar'}" role="toolbar" aria-label="${attr(t('Preview controls'))}"><div class="preview-tools">${tools}</div><div class="grow"></div><div class="preview-navigation">${previewButton('previous','left','Previous item',index<=0?'disabled':'')}<span class="position" role="status">${position} / ${values.length}</span>${previewButton('next','right','Next item',index>=values.length-1?'disabled':'')}${previewButton('copy','copy','Copy')}${previewButton('pin','pin',value.pinned?'Unpin':'Pin',`aria-pressed="${value.pinned}"`)}${value.kind==='image'&&!editor?previewButton('markup',video?'crop':'edit',video?'Trim video':'Image markup')+(video?'':previewButton('crop','crop','Crop image')):''}${value.kind==='text'?previewButton(ui.editingText?'finishEditing':'edit',ui.editingText?'check':'edit',ui.editingText?'Done':'Edit text'):''}${previewButton('actions','actions','Actions')}${previewButton('close-preview','close','Close')}</div></div><div class="preview-body">${body}</div>${ui.videoTrim?videoTrimControls():''}${editor?`<div class="preview-edit-status" role="status">${esc(t(editor.tool==='crop'?'Drag to crop · Enter applies · Esc cancels':'Space + drag to pan · Ctrl+Z undo · Ctrl+S save'))}</div>`:''}</section></div>`;
if(video){const controls=document.querySelector('.video-trim-controls');if(controls)controls.trimState=ui.videoTrim;prepareVideoPreview(value,retained);}else if(editor){mountEditorDocument(editor,retainedEditor);drawEditor();}else if(value.kind==='image')requestAnimationFrame(fitImagePreview);else if(value.kind==='text')requestAnimationFrame(()=>fitTextPreview(value));else if(value.kind==='link')requestAnimationFrame(()=>prepareLinkThumbnail(value));}
function actionShortcut(action,context){
 if(Object.hasOwn(MARKUP_TOOLS,action)||['markup','crop'].includes(action)){
  if(context==='imageMarkup')return effectiveShortcut(action,context);
  const preview=context==='imagePreview'?[]:[effectiveShortcut('preview',ui.view==='library'?'library':'shelves')];
  if(Object.hasOwn(MARKUP_TOOLS,action))preview.push(effectiveShortcut('markup','imagePreview'),effectiveShortcut(action,'imageMarkup'));
  else preview.push(effectiveShortcut(action,'imagePreview'));
  return preview.every(Boolean)?preview.join(' → '):'';
 }
 return effectiveShortcut(action,context);
}
function actionCommands(){
 const ids=ui.modal?.contextIds||selectedIds(),focused=ui.modal?.contextFocus||ui.preview||ui.focus,value=item(ids.includes(focused)?focused:ids[0]),single=ids.length===1,deleted=ids.some(id=>item(id)?.trashedAt),context=ui.modal?.contextSurface||shortcutContext(),library=ui.view==='library';
 const hasSelection=ids.length>0,image=single&&value?.kind==='image'&&!value.trashedAt,video=single&&recording(value)&&!value.trashedAt,text=single&&value?.kind==='text'&&!value.trashedAt,link=single&&value?.kind==='link'&&!value.trashedAt,file=single&&value?.kind==='file'&&!value.trashedAt,texts=hasSelection&&ids.every(id=>item(id)?.kind==='text');
 const selectedActions=new Set(['copy','paste','preview','pin','ready','folder','name','tag','remove','export','trash']);
 const leading=['search','library','copy','paste','preview','pin','ready','folder','name','tag','crop','marker','markup','edit','copyOCR','pinnedOnly'];
 const keyboard=[...leading,...Object.keys(DEFAULT_KEYS).filter(id=>!['actions','newNote','newFolder'].includes(id)&&!leading.includes(id))];
 const commands=keyboard.map(id=>{
  let reason='';
  if(selectedActions.has(id)&&!hasSelection)reason='Select an item first.';
  else if(deleted&&['paste','preview','pin','ready','folder','name','tag','remove','trash','markup','crop','copyOCR','edit'].includes(id))reason='Restore this item first.';
  else if(['crop',...Object.keys(MARKUP_TOOLS),'copyOCR'].includes(id)&&(!image||video))reason='Select a still image first.';
  else if(id==='markup'&&!image)reason='Select an image first.';
  else if(id==='edit'&&!text)reason='Select a text item first.';
  else if(id==='ready'&&!texts)reason='Select a text item first.';
  else if(id==='open'&&!link&&!file)reason='Select a link first.';
  else if(id==='finishEditing'&&!ui.editingText)reason='Start editing text first.';
  else if(!['search','library','open','edit','markup','crop',...Object.keys(MARKUP_TOOLS)].includes(id)&&!shortcutAllowed(id,context))reason=['librarySearch','allTypes','images','texts','links','files','focusNextPane','focusPreviousPane','newNote','newFolder','undoTrash'].includes(id)?'Available in Library.':'Available on the shelves.';
  else if((id==='undo'&&!state.canUndo)||(id==='undoTrash'&&!state.canUndoTrash))reason='Nothing to undo.';
  if(id==='search'&&library)return{id,title:'Search contents',key:effectiveShortcut('librarySearch',context),detail:'Search this Library view',aliases:'ara arama içerik kütüphane',disabled:false};
  const allPinned=hasSelection&&ids.every(id=>item(id)?.pinned);
  return{id,title:id==='pin'&&allPinned?'Unpin':id==='ready'&&texts&&ids.every(id=>item(id)?.readyAt!=null)?'Remove from ready texts':id==='open'&&file?'Open file':id==='markup'&&video?'Trim video':ACTION_TITLES[id],key:actionShortcut(id,context),detail:reason||(selectedActions.has(id)?selectedLabel(ids.length):(['previous','next','up','down','first','last','previousPage','nextPage'].includes(id)?'Browse selected items':'')),aliases:t(ACTION_TITLES[id])+' '+id,disabled:!!reason};
 });
 const menu=(id,title,reason='',extra={})=>({id,title,detail:reason,disabled:!!reason,...extra});
 const libraryReason=library?'':'Open Library first.';
 commands.push(
  menu('new-note','New note','',{key:effectiveShortcut('newNote',context)}),menu('new-folder','New folder','',{key:effectiveShortcut('newFolder',context)}),menu('import','Import'),menu('capture','Screenshot'),
  ...[['saved','My library'],['recent','Recent copies'],['pinned','Pinned'],['unorganized','Unorganized'],['trash','Trash']].map(([scope,title])=>menu('scope-'+scope,title)),
  menu('retain','Keep in Library',!hasSelection?'Select an item first.':deleted?'Restore this item first.':''),
  menu('restore','Restore',hasSelection&&deleted?'':'Select an item in Trash first.'),menu('delete','Delete permanently',hasSelection&&deleted?'':'Select an item in Trash first.'),menu('empty-trash','Empty Trash',libraryReason),
  menu('edit-details','Edit item details',!single?'Select one item first.':deleted?'Restore this item first.':''),
  ...[['grid','Grid view'],['list','List view'],['toggle-sidebar','Toggle sidebar'],['toggle-inspector','Toggle inspector'],['toggle-filters','Filters']].map(([id,title])=>menu(id,title,libraryReason)),
  menu('clear-filters','Clear filters',libraryReason||(libraryHasFilters()?'':'No filters to clear')),
  ...[['newest','Newest first'],['oldest','Oldest first'],['title','Title A–Z'],['titleDescending','Title Z–A'],['copied','Recently copied'],['relevance','Most relevant']].map(([sort,title])=>menu('sort-'+sort,title,libraryReason)),
  ...[[0,'Any date'],[7,'Last 7 days'],[30,'Last 30 days']].map(([days,title])=>menu('days-'+days,title,libraryReason)),
  menu('refresh-link','Refresh link metadata',link?'':'Select a link first.'),menu('open-item-file','Open file',image||file?'':'Select one image or file first'),menu('reveal-item-file','Show in folder',image||file?'':'Select one image or file first'),
  menu('reset-zoom','Reset zoom',image&&!video?'':'Select a still image first.'),
  menu('image-undo','Undo image markup',ui.editor?.history.length?'':'Nothing to undo.'),menu('image-redo','Redo image markup',ui.editor?.redo.length?'':'Nothing to redo.'),
  menu('delete-annotation','Delete annotation',ui.editor?.selected!=null?'':'Select an annotation first.'),menu('clear-annotations','Clear annotations',ui.editor?.annotations.length?'':'No annotations to clear.'),
  menu('image-save','Save image markup',ui.editor?'':'Start image markup first.'),menu('image-finish','Done editing image',ui.editor?'':'Start image markup first.'),menu('annotation-style','Annotation style',image&&!video?'':'Select a still image first.'),
  ...[['general','General'],['history','History'],['sources','Sources'],['shortcuts','Keyboard shortcuts'],['updates','Updates'],['about','About']].map(([section,title])=>menu('settings-'+section,t('Settings')+' · '+t(title),'',{aliases:'Settings · '+title})),
  menu('clear-history','Clear unsaved copies…'),menu('settings','Settings'),menu('check-updates','Check for updates'),menu('install-update','Update and reopen',state.update?.canInstall||['available','ready'].includes(state.update?.status)?'':'No update available.'),menu('hide','Hide'),menu('quit','Quit ClipBoardLine')
 );
 for(const folder of sortedFolders()){commands.push(menu('folder.rename.'+folder.id,t('Rename folder')+' · '+folderPath(folder.id)));if(!folder.parentId)commands.push(menu('folder.new.'+folder.id,t('New subfolder')+' · '+folderPath(folder.id)));commands.push(menu('folder.delete.'+folder.id,t('Remove folder')+' · '+folderPath(folder.id)));commands.push(menu('folder.open.'+folder.id,t('Open folder')+' · '+folderPath(folder.id)));commands.push(menu('folder.assign.'+folder.id,t('Add to folder')+' · '+folderPath(folder.id),hasSelection&&!deleted?'':'Select an item first.'));if(ids.some(id=>item(id)?.folderIds?.includes(folder.id)))commands.push(menu('folder.remove.'+folder.id,t('Remove from folder')+' · '+folderPath(folder.id),deleted?'Restore this item first.':''));}
 for(const tag of [...new Set(state.items.flatMap(value=>value.tags||[]))].sort(compareFolded)){commands.push(menu('tag.open.'+encodeURIComponent(tag),t('Open tag')+' · '+tag));commands.push(menu('tag.rename.'+encodeURIComponent(tag),t('Rename tag')+' · '+tag));commands.push(menu('tag.delete.'+encodeURIComponent(tag),t('Remove tag')+' · '+tag));}
 return commands;
}
function select(value,extend=false,toggle=false){if(!value)return;const values=ui.view==='library'?libraryItems():rowItems(value.kind);ui.active=value.kind;const index=values.findIndex(entry=>entry.id===value.id);if(extend&&ui.anchor&&values.some(entry=>entry.id===ui.anchor)){const anchor=values.findIndex(entry=>entry.id===ui.anchor);ui.selected=new Set(values.slice(Math.min(anchor,index),Math.max(anchor,index)+1).map(entry=>entry.id));}else if(toggle){ui.selected.has(value.id)?ui.selected.delete(value.id):ui.selected.add(value.id);ui.anchor=value.id;}else{ui.selected=new Set([value.id]);ui.anchor=value.id;}ui.focus=value.id;if(ui.view!=='library'){ui.pages[value.kind]=Math.floor(Math.max(0,index)/shelfPageSize());showOnTop(value.kind,index,values,extend||toggle);}}
/** Brings a neighbouring card to the top of a pile. A chosen group survives; otherwise the top card is the selection. */
function turnPile(kind,steps){const values=rowItems(kind);if(!values.length)return;const index=Math.max(0,Math.min(values.length-1,topIndex(kind,values)+steps));ui.active=kind;if(values.filter(value=>ui.selected.has(value.id)).length>1)showOnTop(kind,index,values);else select(values[index]);render();}
let pileScroll=0,pileScrollKind=null;
function scrollPile(event){
 if(ui.view!=='shelves'||!stacked()||ui.preview||ui.modal||event.ctrlKey)return false;const kind=event.target?.closest?.('.shelf')?.dataset?.shelf;if(!kind)return false;
 event.preventDefault();const delta=(Math.abs(event.deltaX)>Math.abs(event.deltaY)?event.deltaX:event.deltaY)*(event.deltaMode===1?33:1);
 if(kind!==pileScrollKind||pileScroll*delta<0)pileScroll=0;pileScrollKind=kind;pileScroll+=delta/100;const steps=Math.trunc(pileScroll);if(steps){pileScroll-=steps;turnPile(kind,steps);}return true;
}
function revealFocused(){requestAnimationFrame(()=>root.querySelector(`[data-item-id="${ui.focus}"]`)?.scrollIntoView({block:'nearest',inline:'nearest'}));}
async function move(delta,{extend=false,boundary=false,page=false,vertical=false}={}){if(ui.videoTrim&&!await cancelVideoTrim())return;if(ui.editingText&&!await finishText())return;if(ui.editor){if(!await saveImage(false))return;ui.editor=null;}let values=currentItems();if(ui.preview){const value=item(ui.preview);if(value)ui.active=value.kind;values=ui.view==='library'?libraryItems():rowItems(ui.active);}
if(vertical&&!extend&&ui.view!=='library'){const kinds=shelfOrder();let index=kinds.indexOf(ui.active)+delta;const current=values.findIndex(value=>value.id===(ui.preview||ui.focus));while(index>=0&&index<kinds.length){const next=rowItems(kinds[index]);if(next.length){ui.active=kinds[index];const value=next[stacked()?topIndex(kinds[index],next):Math.max(0,Math.min(current,next.length-1))];select(value);if(ui.preview)ui.preview=value.id;ui.zoom=1;ui.pan={x:0,y:0};render();revealFocused();return;}index+=delta;}return;}
if(!values.length)return;let index=values.findIndex(value=>value.id===(ui.preview||ui.focus));const unfocused=index<0;if(unfocused)index=0;const nodes=ui.view==='library'&&!ui.list?[...document.querySelectorAll('.library-grid > .card')]:[];const columns=ui.preview&&ui.view!=='library'?1:nodes.length?Math.max(1,nodes.filter(node=>node.offsetTop===nodes[0].offsetTop).length):1;const verticalEdge=vertical&&ui.view==='library'&&(delta<0?index<columns:Math.floor(index/columns)===Math.floor((values.length-1)/columns));// Like macOS moveVertically, Up on the first row or Down on the last row changes nothing.
if(verticalEdge&&!unfocused)return;const next=unfocused&&!boundary&&!page?0:boundary?(delta<0?0:values.length-1):Math.max(0,Math.min(values.length-1,index+delta*(page?(ui.view==='library'?9:shelfStep()):vertical?columns:1)));select(values[next],extend);if(ui.preview)ui.preview=values[next].id;ui.zoom=1;ui.pan={x:0,y:0};render();revealFocused();focusLibraryResults();}
function beginTextPreviewEditing(value){
 if(value?.kind!=='text'||ui.editingText&&ui.preview===value.id)return;
 clearTimeout(textPreviewTimer);textPreviewDraft={id:value.id,savedText:value.text||'',revision:0,error:false};
 ui.textDraft=value.text||'';ui.editingText=true;renderOverlay();setTimeout(()=>document.getElementById('text-editor')?.focus(),0);
}
function queueTextPreviewDraft(text){
 if(!ui.editingText||item(ui.preview)?.kind!=='text')return;
 if(textPreviewDraft?.id!==ui.preview)textPreviewDraft={id:ui.preview,savedText:item(ui.preview)?.text||'',revision:0,error:false};
 ui.textDraft=text;textPreviewDraft.revision++;textPreviewDraft.error=false;clearTimeout(textPreviewTimer);
 textPreviewTimer=setTimeout(()=>void flushTextPreviewDraft(),300);
}
async function flushTextPreviewDraft(){
 clearTimeout(textPreviewTimer);
 if(textPreviewSaving)return textPreviewSaving;
 if(!ui.editingText)return true;
 if(textPreviewDraft?.id!==ui.preview)textPreviewDraft={id:ui.preview,savedText:item(ui.preview)?.text||'',revision:0,error:false};
 const draft=textPreviewDraft;
 // One in-flight write and one coalesced latest value, regardless of typing rate.
 // A failure leaves the exact draft open for Done or the next input to retry.
 const operation=Promise.resolve().then(async()=>{
  while(ui.editingText&&ui.preview===draft.id&&textPreviewDraft===draft&&ui.textDraft!==draft.savedText){
   const text=ui.textDraft,result=await command('editText',{id:draft.id,text});
   if(!result){draft.error=true;return false;}draft.savedText=text;draft.error=false;
  }
  return true;
 });
 textPreviewSaving=operation;
 try{return await operation;}finally{if(textPreviewSaving===operation)textPreviewSaving=null;}
}
function preserveTextPreviewEditor(value,values,index){
 const editor=document.getElementById('text-editor');
 if(!ui.editingText||value.kind!=='text'||editor?.dataset.previewId!==value.id)return false;
 const position=overlays.querySelector('.preview-navigation .position');if(position)position.textContent=previewPosition(index)+' / '+values.length;
 const pin=overlays.querySelector('[data-action="pin"]');if(pin){pin.setAttribute('aria-pressed',String(!!value.pinned));pin.setAttribute('aria-label',t(value.pinned?'Unpin':'Pin'));}
 for(const [action,disabled]of [['previous',index<=0],['next',index>=values.length-1]]){const button=overlays.querySelector('[data-action="'+action+'"]');if(button)button.disabled=disabled;}
 return true;
}
async function finishText(){if(!ui.editingText)return true;if(!await flushTextPreviewDraft())return false;ui.editingText=false;textPreviewDraft=null;if(finishPendingNativeState())return false;renderOverlay();return true;}
async function flushPreview(){if(ui.videoTrim&&!await cancelVideoTrim())return false;if(!await flushInspectorDrafts())return false;if(!await finishText())return false;if(ui.editor&&!await saveImage(false))return false;return true;}
/**
 * Saves pending preview drafts, then previews an item and releases any open image editor.
 * @param {string} [id] Item to preview; defaults to the focused item.
 */
async function openPreview(id){if(!await flushPreview())return;const value=item(id||ui.focus);if(!value||value.trashedAt)return;ui.preview=value.id;ui.active=value.kind;ui.editingText=false;releaseEditor();ui.zoom=1;ui.pan={x:0,y:0};renderOverlay();}
/** Saves pending preview drafts, then closes the preview and releases any open image editor. */
async function closePreview(){if(!await flushPreview())return;ui.preview=null;releaseEditor();ui.editingText=false;render();focusLibraryResults();}
async function copySelection(keepOpen=false,paste=false,capturedIds=null){if(!await flushPreview())return;const ids=capturedIds||selectedIds();if(!ids.length){toast(t('Select an item first.'));return;}const result=await command(paste?'paste':'copy',{ids,keepOpen});if(!result)return;if(keepOpen)toast(ids.length>1?t('%d items copied').replace('%d',String(ids.length)):t('Copied'));}
const libraryTrashFocus=[];
async function trashLibrarySelection(ids=selectedIds()){
 const expectedModal=ui.modal;
 if(ui.view!=='library'||!await flushPreview())return false;
 const values=libraryItems(),live=ids.filter(id=>item(id)&&!item(id).trashedAt);if(!live.length)return false;
 const at=Math.max(0,values.findIndex(value=>value.id===(ui.preview||ui.focus))),entry={ids:[...live],focus:ui.preview||ui.focus,preview:!!ui.preview},result=await command('trashUndoably',{ids:live});
 if(!result)return false;const removed=result.result?.ids||[];if(!removed.length)return false;libraryTrashFocus.push(entry);if(libraryTrashFocus.length>80)libraryTrashFocus.shift();if(ui.modal!==expectedModal)return true;
 const remaining=libraryItems(),survivors=new Set(remaining.map(value=>value.id)),neighbor=values.slice(at).find(value=>survivors.has(value.id))||values.slice(0,at).reverse().find(value=>survivors.has(value.id)),next=remaining.find(value=>value.id===neighbor?.id)||remaining[0];ui.selected=new Set(next?[next.id]:[]);ui.focus=next?.id||null;ui.anchor=ui.focus;ui.editor=null;ui.editingText=false;ui.preview=entry.preview?next?.id||entry.focus:null;ui.zoom=1;ui.pan={x:0,y:0};render();focusLibraryResults();return true;
}
async function undoLibraryTrash(){
 if(ui.view!=='library'||!await flushPreview())return;const result=await command('undoTrash');if(!result)return;const restored=result.result?.ids||[];if(!restored.length){render();focusLibraryResults();return;}
 let index=libraryTrashFocus.length-1;for(;index>=0;index--)if(libraryTrashFocus[index].ids.some(id=>restored.includes(id)))break;const previous=index>=0?libraryTrashFocus[index]:null;if(index>=0)libraryTrashFocus.splice(index);
 const visible=libraryItems(),value=visible.find(value=>restored.includes(value.id));
 if(value){select(value);if(previous?.preview||ui.preview)ui.preview=value.id;}else reconcileLibraryFocus();render();focusLibraryResults();
}
async function takeDown(ids=selectedIds(),{keepFocus=false}={}){const removable=ids.filter(id=>item(id)?.readyAt==null);if(ids.length&&!removable.length){toast(t('Ready texts stay on the shelf. Remove them from ready texts first.'));return;}ids=removable;if(!ids.length||!await flushPreview())return;const values=currentItems();const restore=ui.preview||ui.focus;
 // Like macOS, the card cross keeps a focus it did not remove; Take down continues right of the removed focus, then left.
 const keep=keepFocus&&!ids.includes(restore)&&values.some(value=>value.id===restore),at=ids.includes(restore)?values.findIndex(value=>value.id===restore):values.findIndex(value=>ids.includes(value.id));
 const next=keep?values.find(value=>value.id===restore):[...values.slice(at+1),...values.slice(0,at+1).reverse()].find(value=>!ids.includes(value.id));const hadPreview=!!ui.preview;const result=await command('remove',{ids});if(!result)return;ui.undoFocus.push({id:restore,preview:hadPreview,kind:ui.active});if(ui.undoFocus.length>32)ui.undoFocus.shift();const kept=[...ui.selected].filter(id=>!ids.includes(id));ui.selected=keep?new Set(kept.length?kept:[restore]):new Set(next?[next.id]:[]);ui.focus=next?.id||null;if(next&&ui.view!=='library'){const remaining=values.filter(value=>!ids.includes(value.id)),index=Math.max(0,remaining.findIndex(value=>value.id===next.id));ui.pages[next.kind]=Math.floor(index/shelfPageSize());showOnTop(next.kind,index,remaining,keep);}ui.preview=hadPreview?next?.id||restore:null;ui.editor=null;ui.zoom=1;ui.pan={x:0,y:0};render();}
async function undoTakeDown(){const last=ui.undoFocus.pop();const result=await command('undo'),restored=last&&item(last.id);/* Undo can leave a text or link that was copied again in Trash; the selection then stays where it is. */if(result&&restored&&!restored.trashedAt&&!restored.hiddenFromShelf){ui.active=last.kind;select(restored);if(last.preview)ui.preview=last.id;render();}}
function startName(ids=selectedIds()){const values=ids.map(item).filter(Boolean);if(!values.length)return;openModal({type:'name',ids:values.map(value=>value.id),index:0,name:values[0].name||''});setTimeout(()=>document.getElementById('name-input')?.select(),0);}
function startFolder(ids=selectedIds(),{pinning=true}={}){if(ids.length)openModal({type:'folder',ids:[...ids],pinning,query:'',index:0});}
function startTags(ids=selectedIds()){if(ids.length)openModal({type:'tags',ids:[...ids],value:'',query:''});}
function openFolderAction(action,id){
 const folder=state.folders.find(folder=>folder.id===id);if(!folder){closeModal();toast(t('Folder unavailable.'));return;}
 if(action==='rename-folder')openModal({type:'rename-folder',title:'Rename folder',id:folder.id,value:folder.name});
 else if(action==='new-subfolder'){if(folder.parentId){closeModal();return;}openModal({type:'new-folder',title:'New folder',value:'',parentId:folder.id});}
 else if(action==='remove-folder')openModal({type:'confirm',title:'Remove folder',label:'Remove folder',message:t('Remove this folder and its subfolders? Item content remains in the library.'),command:'removeFolder',payload:{id:folder.id}});
}
function openTagAction(action,tag){
 if(!state.items.some(value=>value.tags?.includes(tag))){closeModal();return;}
 if(action==='rename-tag')openModal({type:'rename-tag',title:'Rename tag',tag,value:tag});
 else if(action==='remove-global-tag')openModal({type:'confirm',title:'Remove this tag?',label:'Remove tag',message:t('Its contents stay in your library.'),command:'deleteTag',payload:{tag}});
}
async function confirmModal(){const modal=ui.modal;if(!modal||modal.saving)return;modal.saving=true;try{
 if(modal.type==='actions'){const option=currentModalOptions()[modal.index||0];if(option&&!option.disabled){const ids=modal.contextIds,focus=modal.contextFocus;closeModal(modal);await perform(option.id,ids,focus);}return;}
 if(modal.type==='folder-actions'){const option=currentModalOptions()[modal.index||0];if(option)openFolderAction(option.id,modal.folderId);return;}
 if(modal.type==='tag-actions'){const option=currentModalOptions()[modal.index||0];if(option)openTagAction(option.id,modal.tag);return;}
 if(modal.type==='folder'){const option=currentModalOptions()[modal.index||0];if(!option)return;const result=await command(option.id?'folder':'pin',option.id?{ids:modal.ids,folderId:option.id,...(modal.pinning===false?{pinning:false}:{rememberRecent:true})}:{ids:modal.ids,value:true});if(result)closeModal(modal);return;}
 if(modal.type==='name'){const value=modal.name?.trim()||'';const result=await command('name',{ids:[modal.ids[modal.index]],name:value});if(!result||ui.modal!==modal)return;if(modal.index<modal.ids.length-1){modal.index++;modal.name=item(modal.ids[modal.index])?.name||'';renderOverlay();setTimeout(()=>{if(ui.modal===modal)document.getElementById('name-input')?.select();},0);}else closeModal(modal);return;}
 if(modal.type==='tags'){const tags=(modal.value||'').split(',').map(value=>value.trim()).filter(Boolean);for(const id of modal.ids){const value=item(id);if(value&&!await command('tag',{ids:[id],tags:[...new Set([...(value.tags||[]),...tags])]}))return;}closeModal(modal);return;}
 if(modal.type==='record'){if(!modal.recordingReady)return;const key=canonicalShortcut(modal.key||'');
  if(modal.global&&key&&!key.split('+').some(part=>['Ctrl','Alt','Meta'].includes(part))){toast(t('Use Control or Alt with a key for a global shortcut.'));return;}
  if(!modal.global&&key){const contexts=['shelves','library','imagePreview','textPreview','linkPreview','filePreview','imageMarkup','textEditing','settings'];
   // Preview shortcuts depend on their origin; validate both shelf and library contexts.
   const conflict=Object.keys(DEFAULT_KEYS).find(action=>action!==modal.action&&['shelves','library'].some(view=>contexts.some(context=>shortcutAllowed(modal.action,context,view)&&shortcutCandidates(action,context,view).includes(key))));if(conflict){toast(t('This shortcut is already used for %@').replace('%@',t(ACTION_TITLES[conflict])));return;}}
  let saved=modal.global?globalAccelerator(key):key;const previous=state.settings.shortcuts?.[modal.action]||'';if(modal.global&&canonicalShortcut(previous)===saved)saved=previous;
  await command('setSettings',{recordingToken:modal.recordingToken,patch:{[modal.global?'shortcuts':'localShortcuts']:{[modal.action]:saved}}});closeModal(modal);return;}
 if(modal.type==='confirm'){if(modal.command==='trash'&&ui.view==='library'){if(await trashLibrarySelection(modal.payload.ids)&&ui.modal===modal)closeModal(modal);return;}const activeFolderRemoved=modal.command==='removeFolder'&&ui.scope==='folder'&&folderSubtreeContains(modal.payload?.id,ui.folder);const activeTagRemoved=modal.command==='deleteTag'&&ui.scope==='tag'&&ui.tag===modal.payload?.tag;const result=await command(modal.command,modal.payload);if(result&&ui.modal===modal){if(modal.command==='deleteTag'){if(activeTagRemoved){ui.scope='saved';ui.tag=null;ui.favoritesOnly=false;}ui.filterTags=ui.filterTags.filter(tag=>tag!==modal.payload.tag);}if(activeFolderRemoved){ui.scope='saved';ui.folder=null;}if((modal.command!=='removeFolder'&&modal.command!=='deleteTag')||activeFolderRemoved||activeTagRemoved){ui.selected.clear();ui.preview=null;ui.focus=null;focusFirst();}render();closeModal(modal);if(modal.command==='delete'||modal.command==='emptyTrash')toast(t('Deleted %d items permanently').replace('%d',String(result.result?.ids?.length||0)));}return;}
 if(modal.type==='new-folder'){const name=modal.value?.trim();if(!name)return;const result=await command('createFolder',{name,parentId:modal.parentId||null});if(result&&ui.modal===modal){if(modal.returnTo){ui.modal=modal.returnTo;renderOverlay();}else closeModal(modal);}return;}
 if(modal.type==='rename-folder'){if(await command('renameFolder',{id:modal.id,name:modal.value.trim()}))closeModal(modal);return;}
 if(modal.type==='rename-tag'){const next=await command('renameTag',{tag:modal.tag,name:modal.value.trim()});if(next&&ui.modal===modal){const name=typeof next.result?.name==='string'?next.result.name:modal.tag;if(ui.scope==='tag'&&ui.tag===modal.tag)ui.tag=name;ui.filterTags=[...new Set(ui.filterTags.map(tag=>tag===modal.tag?name:tag))];closeModal(modal);reconcileLibraryFocus();render();}return;}
 if(modal.type==='new-note'){const result=await command('newNote',{text:modal.value||t('New note')});if(result&&ui.modal===modal){closeModal(modal);ui.scope='saved';ui.favoritesOnly=false;ui.type='all';ui.sort='newest';ui.days=0;ui.domain='';ui.search='';ui.filterTags=[];ui.searchMode='all';await command('library');if(result.result?.id){select(item(result.result.id));await openPreview(result.result.id);ui.textDraft=item(result.result.id)?.text||'';ui.editingText=true;renderOverlay();setTimeout(()=>document.getElementById('text-editor')?.focus(),0);}}return;}
 if(modal.type==='annotation'){if(ui.editor&&modal.value){checkpoint();const mark={id:++annotationSequence,type:'text',x:modal.x,y:modal.y,text:modal.value,color:ui.editor.color,fontSize:ui.editor.fontSize||40,widthPx:ui.editor.width};if(modal.annotationIndex!=null)ui.editor.annotations[modal.annotationIndex]=mark;else ui.editor.annotations.push(mark);ui.editor.dirty=true;}closeModal(modal);drawEditor();return;}
 }finally{modal.saving=false;}}
async function perform(action,capturedIds=null,capturedFocus=null){if(ui.videoTrim&&!['markup','actions','pin','name','folder','tag'].includes(action)&&!await cancelVideoTrim())return;if(!await flushInspectorDrafts())return;const ids=capturedIds||selectedIds(),focused=capturedFocus||ui.preview||ui.focus;if(['paste','pin','name','folder','tag','copyOCR'].includes(action)&&ids.some(id=>item(id)?.trashedAt))return;const value=item(ids.includes(focused)?focused:ids[0]);if(ids.length>1&&['edit','markup','crop',...Object.keys(MARKUP_TOOLS)].includes(action))return;switch(action){
case 'shelves':if(!await flushPreview())break;releaseShortcutRecording(ui.modal);ui.editor=null;ui.editingText=false;ui.search='';ui.searchOpen=false;ui.preview=null;ui.modal=null;await command('show');focusFirst();render();break;
case 'library':if(!await flushPreview())break;ui.editor=null;ui.editingText=false;ui.preview=null;ui.search='';ui.searchOpen=false;await command('library');reconcileLibraryFocus();render();focusLibraryResults();break;
case 'clear-history':if(!await flushPreview())break;{const kind=ui.view==='settings'?ui.historyCleanupKind:'all',ids=unsavedHistoryCandidates(kind).map(value=>value.id);if(ids.length)openModal({type:'confirm',title:'Clear unsaved copies?',message:t('%d unsaved copies will move to recoverable Library Trash. Pinned items, saved items, folders, tags and original files are kept.').replace('%d',String(ids.length)),command:'clearUnsavedHistory',payload:{kind,ids,captures:Object.fromEntries(ids.map(id=>{const value=item(id);return[id,{revision:value.captureRevision??null,createdAt:value.createdAt,updatedAt:value.updatedAt,lastCopiedAt:value.lastCopiedAt??null}];}))}});}break;
case 'settings':if(!await flushPreview())break;releaseShortcutRecording(ui.modal);ui.editor=null;ui.editingText=false;ui.preview=null;ui.modal=null;await command('settings');break;
case 'hide':if(!await flushPreview())break;releaseShortcutRecording(ui.modal);ui.editor=null;ui.editingText=false;ui.preview=null;ui.modal=null;await command('hide');break;
case 'copy':await copySelection(true,false,ids);break;
case 'paste':await copySelection(false,true,ids);break;
case 'preview':if(ui.preview)await closePreview();else if(value)await openPreview(value.id);break;
case 'close':if(ui.preview)await closePreview();else if(ui.searchOpen){ui.search='';ui.searchOpen=false;focusFirst();render();}else await perform('hide');break;
case 'close-preview':await closePreview();break;
case 'previous':await move(-1);break;case 'next':await move(1);break;
case 'up':await move(-1,{vertical:true});break;case 'down':await move(1,{vertical:true});break;
case 'first':await move(-1,{boundary:true});break;case 'last':await move(1,{boundary:true});break;
case 'extendPrevious':case 'extendNext':case 'extendUp':case 'extendDown':await move(['extendPrevious','extendUp'].includes(action)?-1:1,{extend:true,vertical:['extendUp','extendDown'].includes(action)});break;
case 'previousPage':await move(-1,{page:true});break;case 'nextPage':await move(1,{page:true});break;
case 'pin':if(ids.length){await command('pin',{ids});if(ui.view==='library'){reconcileLibraryFocus();render();focusLibraryResults();}}break;
case 'pinnedOnly':if(ui.view==='library'){if(!await flushPreview())break;if(ui.scope==='pinned'){ui.scope='saved';ui.favoritesOnly=false;}else ui.favoritesOnly=!ui.favoritesOnly;reconcileLibraryFocus();}else{if(!await flushPreview())break;ui.pinned[ui.active]=!ui.pinned[ui.active];// Like macOS setActiveFavorites, F filters the active shelf, keeps it active and keeps a preview item that stays visible.
const values=rowItems(ui.active),next=values.find(value=>value.id===ui.preview)||values[0];if(ui.preview)ui.preview=next?.id||null;ui.pages[ui.active]=0;ui.tops[ui.active]=null;if(next)select(next);else{ui.selected.clear();ui.focus=ui.anchor=null;}}render();break;
case 'folder':startFolder(ids);break;case 'name':startName(ids);break;case 'tag':startTags(ids);break;
case 'remove':if(ui.view==='library')await trashLibrarySelection(ids);else await takeDown(ids);break;case 'undo':await undoTakeDown();break;
case 'undoTrash':await undoLibraryTrash();break;
case 'focusNextPane':await cycleLibraryPane(1);break;case 'focusPreviousPane':await cycleLibraryPane(-1);break;
case 'newNote':if(await flushPreview())await perform('new-note');break;case 'newFolder':if(await flushPreview())await perform('new-folder');break;
case 'trash':if(ids.length)openModal({type:'confirm',title:'Move to Trash',label:'Move to Trash',message:t('Move %d items to recoverable Trash?').replace('%d',String(ids.length)),command:'trash',payload:{ids}});break;
// As in Empty Trash, only the Trash generations the confirmation counted are erased; an item restored, or restored and trashed again, while it is open stays.
case 'delete':{const trashed=ids.map(id=>item(id)).filter(value=>value?.trashedAt!=null);if(trashed.length)openModal({type:'confirm',title:'Delete permanently',label:'Delete permanently',message:t('Delete %d items permanently?').replace('%d',String(trashed.length))+' '+t('They cannot be restored.'),command:'delete',payload:{confirmed:Object.fromEntries(trashed.map(value=>[value.id,trashGeneration(value)]))}});}break;
// Only what the confirmation counted is erased; an item that reaches Trash while it is open stays.
case 'empty-trash':if(ui.view!=='library')break;{const trashed=state.items.filter(value=>value.trashedAt!=null);if(!trashed.length){toast(t('Trash is empty'));break;}openModal({type:'confirm',title:'Empty Trash',label:'Empty Trash',message:t('Empty Trash and delete %d items permanently?').replace('%d',String(trashed.length))+' '+t('They cannot be restored.'),command:'emptyTrash',payload:{confirmed:Object.fromEntries(trashed.map(value=>[value.id,trashGeneration(value)]))}});}break;
case 'restore':if(ids.length){const restored=await command('restore',{ids});if(restored&&ui.view==='library'&&ui.scope==='trash'){reconcileLibraryFocus();render();}}break;
case 'export':if(ids.length)await command('export',{ids});break;
case 'open':if(value?.kind==='link')await command('openLink',{id:value.id});else if(value?.kind==='file')await command('openFile',{id:value.id});break;
case 'ready':if(ids.length&&ids.every(id=>item(id)?.kind==='text'&&!item(id).trashedAt)&&await flushInspectorDrafts()){await command('ready',{ids});render();}break;
case 'copyOCR':if(value?.kind==='image'&&!recording(value)){toast(t('Recognizing image text…'));const result=await command('ocr',{id:value.id});if(result){const text=result.result?.text||item(value.id)?.ocrText||'';if(text){await command('copyOCR',{id:value.id}).then(copy=>{if(!copy)toast(text.slice(0,160));});}else toast(t('No readable text found.'));}}break;
case 'edit':if(value?.kind==='text'){if(!ui.preview)await openPreview(value.id);beginTextPreviewEditing(value);}break;
case 'finish-text':case 'finishEditing':await finishText();break;
case 'markup':if(!ui.preview&&ui.view==='shelves'&&recording(value))break;if(recording(value)){if(ui.videoTrim)await cancelVideoTrim();else{if(!ui.preview)await openPreview(value.id);beginVideoTrim();}}else if(value?.kind==='image'){if(ui.editor)await saveImage(true);else{if(!ui.preview)await openPreview(value.id);await beginImageEdit('select');}}break;
case 'crop':if(value?.kind==='image'&&!recording(value)){if(ui.editor?.tool==='crop')cancelImageCrop();else{if(!ui.preview)await openPreview(value.id);await beginImageEdit('crop');}}break;
case 'actions':openModal({type:'actions',query:'',index:0,contextIds:[...ids],contextFocus:value?.id||null,contextSurface:shortcutContext()});break;
case 'search':releaseShortcutRecording(ui.modal);ui.modal=null;if(ui.view==='settings')await command('show');if(ui.view!=='library')ui.searchOpen=true;ui.searchEditing=true;render();setTimeout(()=>document.getElementById('search-input')?.focus(),0);break;
case 'librarySearch':if(ui.view==='library'){const field=document.getElementById('search-input');field?.focus();field?.select?.();}break;
case 'selectAll':ui.selected=new Set(currentItems().map(value=>value.id));render();break;
case 'switchShelf':{if(!await flushPreview())break;ui.editor=null;const kinds=shelfOrder();ui.active=kinds[(kinds.indexOf(ui.active)+1)%kinds.length];const first=rowItems(ui.active)[stacked()?topIndex(ui.active):0];select(first);if(ui.preview)ui.preview=first?.id||null;ui.zoom=1;ui.pan={x:0,y:0};render();break;}
case 'toggleImages':case 'toggleTexts':case 'toggleLinks':case 'toggleFiles':{const kind={toggleImages:'image',toggleTexts:'text',toggleLinks:'link',toggleFiles:'file'}[action];const kinds=visibleKinds();if(kinds.length===1&&kinds.includes(kind)){await perform('hide');break;}await command('setSettings',{patch:{visibleKinds:kinds.includes(kind)?kinds.filter(value=>value!==kind):KINDS.filter(value=>kinds.includes(value)||value===kind)}});render();break;}
case 'toggleShelves':await command('setSettings',{patch:{visibleKinds:visibleKinds().length===1?(usesFiles()?KINDS:DEFAULT_KINDS):[ui.active]}});break;
case 'allTypes':case 'images':case 'texts':case 'links':case 'files':if(ui.view==='library'){ui.type={allTypes:'all',images:'image',texts:'text',links:'link',files:'file'}[action];focusFirst();render();}break;
case 'new-note':openModal({type:'new-note',title:'New note',label:'Content',value:'',multiline:true});break;
case 'new-folder':openModal({type:'new-folder',title:'New folder',value:'',parentId:null});break;
case 'capture':await command('capture');break;case 'import':await command('import');break;
case 'retain':if(ids.length)await command('retain',{ids});break;
case 'refresh-link':if(value?.kind==='link')await command('refreshLink',{id:value.id});break;
case 'open-item-file':case 'reveal-item-file':if(value?.kind==='image'||value?.kind==='file')await command(action==='open-item-file'?'openFile':'revealFile',{id:value.id});break;
case 'edit-details':if(value){if(!await flushPreview())break;ui.preview=null;ui.editor=null;ui.editingText=false;await command('library');if(!libraryItems().some(entry=>entry.id===value.id)){ui.scope=value.trashedAt?'trash':saved(value)?'saved':'recent';ui.favoritesOnly=false;ui.type='all';ui.days=0;ui.domain='';ui.search='';ui.filterTags=[];ui.searchMode='all';}select(item(value.id));ui.inspectorVisible=true;render();document.getElementById('detail-name')?.focus();}break;
case 'grid':case 'list':await setLibraryLayout({list:action==='list'});break;
case 'toggle-sidebar':await setLibraryLayout({sidebarVisible:!ui.sidebarVisible});break;
case 'toggle-inspector':await setLibraryLayout({inspectorVisible:!ui.inspectorVisible});break;
case 'toggle-filters':ui.filtersOpen=!ui.filtersOpen;render();break;
case 'clear-filters':ui.favoritesOnly=false;ui.search='';ui.searchMode='all';ui.type='all';ui.days=0;ui.domain='';ui.filterTags=[];focusFirst();render();break;
case 'reset-zoom':ui.zoom=1;ui.pan={x:0,y:0};updateTransform();break;
case 'image-undo':imageUndo();renderOverlay();break;case 'image-redo':imageUndo(true);renderOverlay();break;
case 'delete-annotation':if(ui.editor?.selected!=null){checkpoint();ui.editor.annotations.splice(ui.editor.selected,1);ui.editor.selected=null;ui.editor.dirty=true;drawEditor();renderOverlay();}break;
case 'clear-annotations':if(ui.editor?.annotations.length){checkpoint();ui.editor.annotations=[];ui.editor.selected=null;ui.editor.dirty=true;drawEditor();renderOverlay();}break;
case 'image-save':await saveImage(false);break;case 'image-finish':await saveImage(true);break;
case 'annotation-style':if(value?.kind==='image'){if(!ui.preview)await openPreview(value.id);if(!ui.editor)await beginImageEdit();document.getElementById('ink-color')?.focus();}break;
case 'check-updates':ui.settingsTab='updates';await command('settings');await command('checkUpdates');break;
case 'install-update':if(await flushPreview())await command('installUpdate');break;
case 'quit':if(await flushPreview())await command('quit');break;
default:
 if(Object.hasOwn(MARKUP_TOOLS,action)){if(value?.kind==='image'&&!recording(value)){if(!ui.preview)await openPreview(value.id);await beginImageEdit(MARKUP_TOOLS[action]);}}
 else if(/^select[1-9]$/.test(action)){const index=Number(action.slice(6))-1,value=shelfWindow(ui.active)[index];if(value){select(value);render();}}
 else if(action.startsWith('scope-')){if(!await flushPreview())break;ui.preview=null;ui.editor=null;ui.editingText=false;ui.scope=action.slice(6);ui.search='';await command('library');focusFirst();render();}
 else if(action.startsWith('settings-')){ui.settingsTab=action.slice(9);await perform('settings');}
 else if(action.startsWith('sort-')){if(!await flushPreview())break;ui.sort=action.slice(5);reconcileLibraryFocus();render();revealFocused();}
 else if(action.startsWith('days-')){ui.days=Number(action.slice(5));focusFirst();render();}
 else if(action.startsWith('folder.rename.'))openFolderAction('rename-folder',action.slice(14));
 else if(action.startsWith('folder.new.'))openFolderAction('new-subfolder',action.slice(11));
 else if(action.startsWith('folder.delete.'))openFolderAction('remove-folder',action.slice(14));
 else if(action.startsWith('tag.rename.'))openTagAction('rename-tag',decodeURIComponent(action.slice(11)));
 else if(action.startsWith('tag.delete.'))openTagAction('remove-global-tag',decodeURIComponent(action.slice(11)));
 else if(action.startsWith('folder.open.')){if(!await flushPreview())break;ui.preview=null;ui.scope='folder';ui.folder=action.slice(12);ui.search='';await command('library');focusFirst();render();}
 else if(action.startsWith('folder.assign.')){if(ids.length)await command('folder',{ids,folderId:action.slice(14),pinning:false});}
 else if(action.startsWith('folder.remove.')){if(ids.length)await command('unassign',{ids,folderId:action.slice(14)});}
 else if(action.startsWith('tag.open.')){if(!await flushPreview())break;ui.preview=null;ui.scope='tag';ui.tag=decodeURIComponent(action.slice(9));ui.search='';await command('library');focusFirst();render();}
 break;
}}
function imageFingerprint(value){return JSON.stringify([value?.annotations||[],value?.crop||null,value?.mediaUrl||'']);}
// A surface packet can supersede a command reply before its full content
// broadcast arrives. Bind undo history to the acknowledged saved generation,
// rather than the older image that happens to be rendered at that instant.
function rememberImageHistory(editor,savedValue=item(editor.id)){imageHistories.delete(editor.id);imageHistories.set(editor.id,{history:clone(editor.history),redo:clone(editor.redo),saved:imageFingerprint(savedValue)});while(imageHistories.size>32)imageHistories.delete(imageHistories.keys().next().value);}
async function undoImagePreview(redo=false){const value=item(ui.preview),history=imageHistories.get(value?.id);if(value?.kind!=='image'||!history||(redo?history.redo:history.history).length===0)return;await beginImageEdit('select');if(!ui.editor?.base.naturalWidth)return;imageUndo(redo);await saveImage(true);}
function startCropTransaction(editor,returnToMarkup){editor.beforeCrop=clone(editor.crop);editor.beforeCropDirty=editor.dirty;editor.beforeCropDocument={annotations:clone(editor.annotations),crop:clone(editor.crop)};editor.beforeCropHistory=clone(editor.history);editor.beforeCropRedo=clone(editor.redo);editor.cropHistoryCommitted=false;editor.cropReturnToMarkup=returnToMarkup;}
function restoreCropTransaction(editor){editor.crop=clone(editor.beforeCrop);editor.dirty=!!editor.beforeCropDirty;editor.history=clone(editor.beforeCropHistory||editor.history);editor.redo=clone(editor.beforeCropRedo||editor.redo);editor.cropHistoryCommitted=false;}
function commitCropTransaction(editor){if(editor.tool!=='crop'||editor.cropHistoryCommitted)return;const crop=editor.crop;if(crop&&crop.x===0&&crop.y===0&&crop.width===editor.base.naturalWidth&&crop.height===editor.base.naturalHeight)editor.crop=null;const current={annotations:clone(editor.annotations),crop:clone(editor.crop)},previous=editor.beforeCropDocument||{annotations:clone(editor.annotations),crop:clone(editor.beforeCrop)};const changed=JSON.stringify(current)!==JSON.stringify(previous);editor.history=clone(editor.beforeCropHistory||editor.history);editor.redo=clone(editor.beforeCropRedo||editor.redo);if(changed){editor.history.push(previous);if(editor.history.length>80)editor.history.shift();editor.redo=[];}editor.dirty=!!editor.beforeCropDirty||changed;editor.cropHistoryCommitted=true;}
async function beginImageEdit(tool='select'){const value=item(ui.preview);if(value?.kind!=='image'||recording(value))return;if(ui.editor){if(tool==='crop'){if(ui.editor.tool==='crop')return;startCropTransaction(ui.editor,true);}ui.editor.tool=tool;ui.editor.selected=null;renderOverlay();return;}const image=new Image();image.crossOrigin='anonymous';const prior=imageHistories.get(value.id),history=prior?.saved===imageFingerprint(value)?prior:null;const editor={id:value.id,tool,base:image,annotations:clone(value.annotations||[]),crop:clone(value.crop),savedDocument:JSON.stringify([value.annotations||[],value.crop??null]),beforeCrop:clone(value.crop),cropReturnToMarkup:false,beforeCropDirty:false,color:'#ff5252',width:7,fontSize:40,selected:null,history:clone(history?.history||[]),redo:clone(history?.redo||[]),dirty:false};if(tool==='crop')startCropTransaction(editor,false);ui.editor=editor;ui.zoom=1;ui.pan={x:0,y:0};const loaded=new Promise(resolve=>{image.onload=()=>{if(ui.editor===editor)renderOverlay();resolve();};image.onerror=()=>{if(ui.editor===editor){ui.editor=null;toast(t('The original image could not be opened.'));renderOverlay();}resolve();};});image.src=value.originalMediaUrl||value.mediaUrl;renderOverlay();await loaded;}
/** Restores the image before cropping; returns to markup if cropping started there, otherwise closes the editor. */
function cancelImageCrop(){if(!ui.editor||ui.editor.tool!=='crop')return;const editor=ui.editor;restoreCropTransaction(editor);if(editor.cropReturnToMarkup){editor.tool='select';drawEditor();}else releaseEditor();renderOverlay();}
async function applyImageCrop(){const editor=ui.editor;if(!editor||editor.tool!=='crop')return;const finish=!editor.cropReturnToMarkup;if(await saveImage(finish)&&ui.editor===editor){editor.tool='select';renderOverlay();}}
function clone(value){return value==null?value:JSON.parse(JSON.stringify(value));}
function editorSnapshot(){return{annotations:clone(ui.editor.annotations),crop:clone(ui.editor.crop)};}
function checkpoint(){if(!ui.editor||ui.editor.tool==='crop')return;ui.editor.history.push(editorSnapshot());if(ui.editor.history.length>80)ui.editor.history.shift();ui.editor.redo=[];}
function imageUndo(redo=false){const editor=ui.editor;// A drag in progress owns the document until the pointer is released.
if(!editor||pointer)return;if(editor.tool==='crop'){restoreCropTransaction(editor);editor.tool='select';}const from=redo?editor.redo:editor.history;if(!from.length)return;(redo?editor.history:editor.redo).push(editorSnapshot());const snapshot=from.pop();editor.annotations=clone(snapshot.annotations);editor.crop=clone(snapshot.crop);editor.selected=null;editor.dirty=true;renderOverlay();}
function annotationsBounds(annotation){if(annotation.points?.length){const xs=annotation.points.map(point=>point.x),ys=annotation.points.map(point=>point.y);return{x:Math.min(...xs),y:Math.min(...ys),width:Math.max(...xs)-Math.min(...xs),height:Math.max(...ys)-Math.min(...ys)};}if(annotation.type==='text')return{x:annotation.x,y:annotation.y-(annotation.fontSize||40),width:Math.max(...String(annotation.text).split('\n').map(line=>line.length))*(annotation.fontSize||40)*.62,height:String(annotation.text).split('\n').length*(annotation.fontSize||40)*1.25};return{x:Math.min(annotation.x,annotation.x+annotation.width),y:Math.min(annotation.y,annotation.y+annotation.height),width:Math.abs(annotation.width),height:Math.abs(annotation.height)};}
function drawAnnotations(context,annotations){for(const annotation of annotations){context.save();context.strokeStyle=annotation.color||'#ff5252';context.fillStyle=annotation.color||'#ff5252';context.lineWidth=annotation.widthPx||annotation.strokeWidth||7;context.lineCap='round';context.lineJoin='round';if(annotation.type==='pen'||annotation.type==='marker'){context.lineWidth=annotation.widthPx||7;if(annotation.type==='marker'){context.globalAlpha=.32;context.lineWidth*=3;}context.beginPath();(annotation.points||[]).forEach((point,index)=>index?context.lineTo(point.x,point.y):context.moveTo(point.x,point.y));context.stroke();}
else if(annotation.type==='rectangle'){context.strokeRect(annotation.x,annotation.y,annotation.width,annotation.height);if(annotation.fill){context.globalAlpha=.18;context.fillRect(annotation.x,annotation.y,annotation.width,annotation.height);}}
else if(annotation.type==='ellipse'){const b=annotationsBounds(annotation);context.beginPath();context.ellipse(b.x+b.width/2,b.y+b.height/2,Math.max(1,b.width/2),Math.max(1,b.height/2),0,0,Math.PI*2);context.stroke();if(annotation.fill){context.globalAlpha=.18;context.fill();}}
else if(annotation.type==='line'||annotation.type==='arrow'){const end={x:annotation.x+annotation.width,y:annotation.y+annotation.height};context.beginPath();context.moveTo(annotation.x,annotation.y);context.lineTo(end.x,end.y);context.stroke();if(annotation.type==='arrow'){const angle=Math.atan2(annotation.height,annotation.width),head=Math.max(18,context.lineWidth*4);context.beginPath();context.moveTo(end.x-head*Math.cos(angle-.5),end.y-head*Math.sin(angle-.5));context.lineTo(end.x,end.y);context.lineTo(end.x-head*Math.cos(angle+.5),end.y-head*Math.sin(angle+.5));context.stroke();}}
else if(annotation.type==='text'){context.font=`${annotation.fontSize||40}px Segoe UI, sans-serif`;String(annotation.text).split('\n').forEach((line,index)=>context.fillText(line,annotation.x,annotation.y+index*(annotation.fontSize||40)*1.25));}context.restore();}}
// Retain the decoded original and its native image layer. Pointer samples only
// update the transparent vector/crop overlay; export still flattens at full size.
function mountEditorDocument(editor,retained){const placeholder=document.getElementById('markup-canvas')?.closest('.image-document');if(!placeholder)return;if(retained?.markupEditor===editor){placeholder.replaceWith(retained);retained.style.transform=`translate(${ui.pan.x}px,${ui.pan.y}px) scale(${ui.zoom})`;}else{placeholder.markupEditor=editor;const image=document.getElementById('markup-base');editor.base.id='markup-base';editor.base.alt='';editor.base.draggable=false;editor.base.setAttribute('aria-hidden','true');if(image!==editor.base)image?.replaceWith(editor.base);}}
function drawEditor(){const editor=ui.editor;if(!editor||editor.redrawPending)return;editor.redrawPending=true;requestAnimationFrame(()=>{editor.redrawPending=false;if(ui.editor===editor)paintEditor(editor);});}
function paintEditor(editor){const canvas=document.getElementById('markup-canvas');if(!canvas||!editor.base.complete||!editor.base.naturalWidth)return;const width=editor.base.naturalWidth,height=editor.base.naturalHeight;if(width*height>80000000){toast(t('Image exceeds the editable pixel limit.'));return;}if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}const c=canvas.getContext('2d');c.clearRect(0,0,width,height);drawAnnotations(c,editor.annotations);if(editor.tool==='crop'&&editor.crop){const b=editor.crop;c.save();c.fillStyle='#0009';c.fillRect(0,0,width,b.y);c.fillRect(0,b.y+b.height,width,height-b.y-b.height);c.fillRect(0,b.y,b.x,b.height);c.fillRect(b.x+b.width,b.y,width-b.x-b.width,b.height);c.strokeStyle='#95d5ff';c.lineWidth=Math.max(2,width/500);c.strokeRect(b.x,b.y,b.width,b.height);const size=Math.max(10,width/90);for(const [x,y]of[[b.x,b.y],[b.x+b.width/2,b.y],[b.x+b.width,b.y],[b.x,b.y+b.height/2],[b.x+b.width,b.y+b.height/2],[b.x,b.y+b.height],[b.x+b.width/2,b.y+b.height],[b.x+b.width,b.y+b.height]]){c.fillStyle='#ffffff';c.fillRect(x-size/2,y-size/2,size,size);}c.restore();}if(editor.selected!=null&&editor.annotations[editor.selected]){const b=annotationsBounds(editor.annotations[editor.selected]);c.save();c.strokeStyle='#84c8ff';c.lineWidth=Math.max(2,width/700);c.setLineDash([width/130,width/200]);c.strokeRect(b.x-7,b.y-7,b.width+14,b.height+14);c.setLineDash([]);c.fillStyle='#bde7ff';const size=Math.max(12,width/80);c.fillRect(b.x+b.width-size/2,b.y+b.height-size/2,size,size);c.restore();}canvas.dataset.overlayReady='true';}
function canvasPoint(event){const canvas=document.getElementById('markup-canvas');const rect=canvas.getBoundingClientRect();return{x:Math.max(0,Math.min(canvas.width,(event.clientX-rect.left)/rect.width*canvas.width)),y:Math.max(0,Math.min(canvas.height,(event.clientY-rect.top)/rect.height*canvas.height))};}
function within(point,rect,padding=0){return point.x>=rect.x-padding&&point.x<=rect.x+rect.width+padding&&point.y>=rect.y-padding&&point.y<=rect.y+rect.height+padding;}
function cropEdges(point,rect,tolerance){if(!rect||!within(point,rect,tolerance))return null;const edges={};if(Math.abs(point.x-rect.x)<=tolerance)edges.left=true;else if(Math.abs(point.x-rect.x-rect.width)<=tolerance)edges.right=true;if(Math.abs(point.y-rect.y)<=tolerance)edges.top=true;else if(Math.abs(point.y-rect.y-rect.height)<=tolerance)edges.bottom=true;return Object.keys(edges).length?edges:null;}
function resizedCrop(rect,edges,dx,dy,width,height){let left=rect.x,top=rect.y,right=left+rect.width,bottom=top+rect.height;if(edges.left)left=Math.max(0,Math.min(right-1,left+dx));if(edges.right)right=Math.max(left+1,Math.min(width,right+dx));if(edges.top)top=Math.max(0,Math.min(bottom-1,top+dy));if(edges.bottom)bottom=Math.max(top+1,Math.min(height,bottom+dy));return{x:left,y:top,width:right-left,height:bottom-top};}
function editorPointerDown(event){const editor=ui.editor;if(!editor)return;const point=canvasPoint(event);event.currentTarget?.setPointerCapture?.(event.pointerId);if(ui.spacePan){pointer={type:'pan',x:event.clientX,y:event.clientY,pan:{...ui.pan}};return;}if(editor.tool==='text'){openModal({type:'annotation',title:'Text annotation',label:'Text',value:'',multiline:true,x:point.x,y:point.y});return;}const undo={history:[...editor.history],redo:editor.redo,dirty:editor.dirty};if(editor.tool!=='select')checkpoint();if(editor.tool==='crop'){if(!editor.base.naturalWidth)return;const crop=editor.crop;const scale=editor.base.naturalWidth/document.getElementById('markup-canvas').getBoundingClientRect().width;const threshold=14*scale;const edges=cropEdges(point,crop,threshold);if(edges){pointer={type:'crop-resize',start:point,before:clone(crop),edges};}else if(crop&&within(point,crop)&&!(crop.x===0&&crop.y===0&&crop.width===editor.base.naturalWidth&&crop.height===editor.base.naturalHeight)){pointer={type:'crop-move',start:point,before:clone(crop)};}else{pointer={type:'crop-new',start:point,slop:2*scale};}if(pointer.type!=='crop-new')editor.dirty=true;drawEditor();return;}
if(editor.tool==='select'){let selected=-1;for(let index=editor.annotations.length-1;index>=0;index--){if(within(point,annotationsBounds(editor.annotations[index]),12)){selected=index;break;}}editor.selected=selected<0?null:selected;if(selected>=0){const bounds=annotationsBounds(editor.annotations[selected]);pointer={type:Math.abs(point.x-(bounds.x+bounds.width))<25&&Math.abs(point.y-(bounds.y+bounds.height))<25?'annotation-resize':'annotation-move',start:point,before:clone(editor.annotations[selected]),index:selected,undo};}drawEditor();return;}
const annotation={id:++annotationSequence,type:editor.tool,x:point.x,y:point.y,width:0,height:0,widthPx:editor.width,color:editor.color,fill:!!editor.fill};if(['pen','marker'].includes(editor.tool))annotation.points=[point];editor.annotations.push(annotation);editor.selected=null;editor.dirty=true;pointer={type:'draw',start:point,index:editor.annotations.length-1,undo};drawEditor();}
function editorPointerMove(event){if(!pointer)return;if(pointer.type==='list-resize'){resizeListColumn(pointer.column,pointer.width+event.clientX-pointer.x);return;}if(pointer.type==='library-resize'){const side=pointer.column,delta=(event.clientX-pointer.x)*(side==='inspector'?-1:1),width=Math.round(Math.max(side==='sidebar'?180:270,Math.min(side==='sidebar'?320:400,pointer.width+delta)));ui[side+'Width']=width;const node=document.querySelector('.'+(side==='sidebar'?'sidebar':'inspector'));if(node){node.style.width=width+'px';node.style.flexBasis=width+'px';}return;}if(pointer.type==='pan'){ui.pan={x:pointer.pan.x+event.clientX-pointer.x,y:pointer.pan.y+event.clientY-pointer.y};updateTransform();return;}if(!ui.editor)return;const editor=ui.editor,point=canvasPoint(event),dx=point.x-pointer.start.x,dy=point.y-pointer.start.y;if(pointer.type==='crop-new'){// Like macOS, a click that does not drag two screen points is no crop.
if(Math.hypot(dx,dy)<pointer.slop)return;editor.dirty=true;editor.crop={x:Math.min(point.x,pointer.start.x),y:Math.min(point.y,pointer.start.y),width:Math.max(1,Math.abs(dx)),height:Math.max(1,Math.abs(dy))};}
else if(pointer.type==='crop-move'){const b=pointer.before;editor.crop={...b,x:Math.max(0,Math.min(editor.base.naturalWidth-b.width,b.x+dx)),y:Math.max(0,Math.min(editor.base.naturalHeight-b.height,b.y+dy))};}
else if(pointer.type==='crop-resize'){editor.crop=resizedCrop(pointer.before,pointer.edges,dx,dy,editor.base.naturalWidth,editor.base.naturalHeight);editor.dirty=true;}
else if(pointer.type==='annotation-move'){if(!pointer.moved&&(dx||dy)){pointer.moved=true;checkpoint();}const a=clone(pointer.before);a.x+=dx;a.y+=dy;if(a.points)a.points=a.points.map(p=>({x:p.x+dx,y:p.y+dy}));editor.annotations[pointer.index]=a;editor.dirty=true;}
else if(pointer.type==='annotation-resize'){const a=clone(pointer.before);if(a.type==='text')a.fontSize=Math.max(10,(a.fontSize||40)+dy/3);else if(a.points){const b=annotationsBounds(a),sx=Math.max(.1,(b.width+dx)/Math.max(1,b.width)),sy=Math.max(.1,(b.height+dy)/Math.max(1,b.height));a.points=a.points.map(p=>({x:b.x+(p.x-b.x)*sx,y:b.y+(p.y-b.y)*sy}));}else{a.width+=dx;a.height+=dy;}// Like macOS changed(previous), a resize that leaves the mark as it was takes no undo step.
if(!pointer.moved&&JSON.stringify(a)!==JSON.stringify(pointer.before)){pointer.moved=true;checkpoint();}if(pointer.moved){editor.annotations[pointer.index]=a;editor.dirty=true;}}
else if(pointer.type==='draw'){const a=editor.annotations[pointer.index];if(a.points)a.points.push(point);else{let x=dx,y=dy;if(event.shiftKey){if(['rectangle','ellipse'].includes(a.type)){const size=Math.max(Math.abs(x),Math.abs(y));x=Math.sign(x||1)*size;y=Math.sign(y||1)*size;}else{const length=Math.hypot(x,y),angle=Math.round(Math.atan2(y,x)/(Math.PI/4))*Math.PI/4;x=Math.cos(angle)*length;y=Math.sin(angle)*length;}}a.width=x;a.height=y;}}drawEditor();}
/**
 * Renders annotations and crop onto the full-resolution image and saves it.
 * Temporary export canvases are resized to 0x0 right after encoding.
 * @param {boolean} [finish] Close the editor after saving.
 * @returns {Promise<boolean>} False when saving failed and the draft stays open.
 */
async function saveImage(finish=true){const editor=ui.editor;if(!editor)return true;let savedValue;try{const wasCropping=editor.tool==='crop';commitCropTransaction(editor);if(!editor.base.naturalWidth){toast(t('Wait for the original image to load.'));return false;}
  // Like macOS flushEdits, a document that matches the one this editor last saved writes nothing.
  if(editor.dirty&&JSON.stringify([editor.annotations,editor.crop??null])===editor.savedDocument)editor.dirty=false;
  if(editor.dirty){const full=document.createElement('canvas');full.width=editor.base.naturalWidth;full.height=editor.base.naturalHeight;const c=full.getContext('2d');c.drawImage(editor.base,0,0);drawAnnotations(c,editor.annotations);let crop=editor.crop;let output=full;if(crop){crop={x:Math.max(0,Math.round(crop.x)),y:Math.max(0,Math.round(crop.y)),width:Math.max(1,Math.round(crop.width)),height:Math.max(1,Math.round(crop.height))};crop.width=Math.min(crop.width,full.width-crop.x);crop.height=Math.min(crop.height,full.height-crop.y);output=document.createElement('canvas');output.width=crop.width;output.height=crop.height;output.getContext('2d').drawImage(full,crop.x,crop.y,crop.width,crop.height,0,0,crop.width,crop.height);}const sent=JSON.stringify([editor.annotations,editor.crop??null]);let dataUrl='';try{dataUrl=output.toDataURL('image/png');}finally{if(output!==full){output.width=0;output.height=0;}full.width=0;full.height=0;}const result=await command('saveImage',{id:editor.id,dataUrl,crop,annotations:editor.annotations});if(!result)return false;savedValue=result.items?.find(value=>value.id===editor.id);editor.savedDocument=sent;editor.dirty=JSON.stringify([editor.annotations,editor.crop??null])!==sent;}if(finishPendingNativeState())return false;rememberImageHistory(editor,savedValue);if(finish){releaseEditor();renderOverlay();}else if(wasCropping){editor.tool='select';renderOverlay();}return true;}catch(error){toast(t('Image changes could not be saved.')+' '+(error?.message?localizedMessage(error.message):t('Keep this draft open and retry Save.')));return false;}}
function updateTransform(){const node=document.querySelector('.image-document');const stage=document.querySelector('.image-stage');if(node&&stage){const bounds=node.getBoundingClientRect();const maxX=Math.max(0,(bounds.width-stage.clientWidth)/2),maxY=Math.max(0,(bounds.height-stage.clientHeight)/2);ui.pan.x=Math.max(-maxX,Math.min(maxX,ui.pan.x));ui.pan.y=Math.max(-maxY,Math.min(maxY,ui.pan.y));}if(node)node.style.transform=`translate(${ui.pan.x}px,${ui.pan.y}px) scale(${ui.zoom})`;}
function eventShortcut(event){const parts=[];if(event.ctrlKey||event.metaKey)parts.push('Ctrl');if(event.altKey)parts.push('Alt');if(event.shiftKey)parts.push('Shift');const code=event.code||'';const key=code.startsWith('Key')?code.slice(3):code.startsWith('Digit')?code.slice(5):code==='Space'?'Space':event.key;if(!key||['Control','Shift','Alt','Meta'].includes(key))return '';parts.push(key);return canonicalShortcut(parts.join('+'));}
function modalKey(event){const modal=ui.modal;if(!modal)return false;
 // A focused Cancel/Save/option button owns its activation. Enter from an input
 // can still run the dialog default without overriding that focus. Enter clicks on
 // keydown natively; Space clicks on keyup only if the same element saw the keydown,
 // which a background overlay rebuild in between breaks, so click it on keydown.
 const focusedButton=event.target.closest?.('button');
 if(overlays.contains?.(focusedButton)&&['Enter',' '].includes(event.key)&&!event.ctrlKey&&!event.metaKey&&!event.altKey&&!event.shiftKey){if(event.key===' '){event.preventDefault();if(!event.repeat)focusedButton.click();}return true;}
 if(modal.type==='record'){event.preventDefault();if(event.key==='Escape'){closeModal();return true;}if(!modal.recordingReady)return true;if(event.key==='Backspace'||event.key==='Delete'){modal.key='';renderOverlay();return true;}const shortcut=eventShortcut(event);if(shortcut){modal.key=shortcut;renderOverlay();}return true;}if(event.key==='Escape'){event.preventDefault();closeModal();return true;}if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='n'&&modal.type==='folder'){event.preventDefault();const back=modal;openModal({type:'new-folder',title:'New folder',value:'',returnTo:back});return true;}if(['actions','folder','folder-actions','tag-actions'].includes(modal.type)&&['ArrowUp','ArrowDown'].includes(event.key)){event.preventDefault();const options=currentModalOptions();let index=modal.index||0;const step=event.key==='ArrowUp'?-1:1;do{index+=step;}while(index>=0&&index<options.length&&options[index].disabled);if(index>=0&&index<options.length)modal.index=index;const value=document.getElementById('modal-query')?.value||'';renderOverlay();const field=document.getElementById('modal-query');field?.focus();field?.setSelectionRange(value.length,value.length);const selected=overlays.querySelector('.dialog-option.selected');if(['folder-actions','tag-actions'].includes(modal.type))selected?.focus();selected?.scrollIntoView({block:'nearest'});return true;}if(event.key==='Enter'&&!event.repeat&&(!(event.target instanceof HTMLTextAreaElement)||event.ctrlKey||event.metaKey)){event.preventDefault();void confirmModal();return true;}return false;}
function isEditor(target){return target instanceof HTMLElement&&(target.matches('input,textarea,select')||target.isContentEditable);}
document.addEventListener('keydown',async event=>{
 if(event.isComposing||event.keyCode===229)return;
 const columnGrip=event.target.closest?.('[data-list-column]');if(columnGrip&&LIST_COLUMNS[columnGrip.dataset.listColumn]&&['ArrowLeft','ArrowRight','Home','End'].includes(event.key)&&!event.ctrlKey&&!event.metaKey&&!event.altKey){event.preventDefault();const column=columnGrip.dataset.listColumn,bounds=LIST_COLUMNS[column],width=event.key==='Home'?bounds.minimum:event.key==='End'?bounds.maximum:ui.listColumns[column]+(event.key==='ArrowLeft'?-10:10);resizeListColumn(column,width);await setLibraryLayout({listColumns:{...ui.listColumns}});document.querySelector('[data-list-column="'+column+'"]')?.focus();return;}
 const sortHeader=event.target.closest?.('[data-action="sort-column"]');if(sortHeader&&['Enter',' '].includes(event.key)&&!event.ctrlKey&&!event.metaKey&&!event.altKey&&!event.shiftKey){event.preventDefault();await clickAction(sortHeader);return;}
 // Native buttons must keep their activation default. The existing click
 // handler flushes inspector drafts before invoking their captured action.
 const nativeButtonActivation=event.target.closest?.('button')&&['Enter',' '].includes(event.key)&&!event.ctrlKey&&!event.metaKey&&!event.altKey&&!event.shiftKey;
 if(inspectorDrafts.size&&!isEditor(event.target)&&!nativeButtonActivation){event.preventDefault();if(!await flushInspectorDrafts())return;}
 if(ui.modal){if(event.key==='Tab'){const controls=[...overlays.querySelectorAll('button:not([disabled]),input,textarea,select,[tabindex="0"]')];const first=controls[0],last=controls[controls.length-1];if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}}modalKey(event);return;}
 const ctrl=event.ctrlKey||event.metaKey,shortcut=eventShortcut(event);
 if(ui.view==='library'&&!ui.preview){const navigation=resolveShortcut(shortcut),canLeaveEditor=!isEditor(event.target)||ctrl||event.altKey||/^F\d{1,2}$/.test(event.key);if(canLeaveEditor&&['librarySearch','focusNextPane','focusPreviousPane','newNote','newFolder'].includes(navigation)){event.preventDefault();if(await flushInspectorDrafts())await perform(navigation);return;}}
 if(ui.editingText){const action=resolveShortcut(shortcut,'textEditing');if(event.key==='Escape'){event.preventDefault();await finishText();}else if(action==='finishEditing'){event.preventDefault();await finishText();}else if(ctrl&&['pin','pinnedOnly','actions'].includes(action)){event.preventDefault();if(await flushTextPreviewDraft())await perform(action);}return;}
 if(ui.videoTrim){if(event.key==='Escape'){event.preventDefault();await cancelVideoTrim();return;}if(event.key==='Enter'&&!event.altKey&&!event.shiftKey){event.preventDefault();await saveVideoTrim();return;}if(!isEditor(event.target)){const trimAction=resolveShortcut(shortcut,'imagePreview');if(trimAction==='markup'){event.preventDefault();await cancelVideoTrim();return;}if(!['pin','name','folder','tag','actions'].includes(trimAction))return;}}
 if(isEditor(event.target)){
  if(resolveShortcut(shortcut)==='actions'&&ctrl){event.preventDefault();await perform('actions');return;}
  if(event.key==='Escape'&&ui.view==='library'&&event.target.tagName!=='SELECT'){event.preventDefault();if(!await flushInspectorDrafts())return;event.target.blur?.();ui.searchEditing=false;reconcileLibraryFocus();render();focusLibraryResults();return;}
  if(event.key==='Escape'&&event.target.id==='search-input'){event.preventDefault();ui.search='';ui.searchOpen=false;focusFirst();render();return;}
  if(event.target.id==='search-input'&&['Enter','ArrowDown','ArrowUp'].includes(event.key)){event.preventDefault();event.target.blur();ui.searchEditing=false;focusFirst();render();focusLibraryResults();return;}
  return;
 }
 if(ui.view==='library'&&!ui.preview&&event.target.closest?.('button')&&['Enter',' ','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(event.key)&&!ctrl&&!event.altKey&&!event.shiftKey){await libraryControlKey(event);return;}
 if(ui.view==='library'&&ui.preview&&event.target.closest?.('button')&&['Enter',' ','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)&&!ctrl&&!event.altKey&&!event.shiftKey)return;
 if(ui.editor){
  if(ctrl&&event.key.toLowerCase()==='z'){event.preventDefault();imageUndo(event.shiftKey);return;}
  if(ctrl&&event.key.toLowerCase()==='s'){event.preventDefault();await saveImage(false);return;}
  if(event.code==='Space'&&!ctrl&&!event.altKey&&!event.shiftKey){event.preventDefault();ui.spacePan=true;return;}
  if(event.key==='Escape'){event.preventDefault();if(ui.editor.tool==='crop')cancelImageCrop();else await saveImage(true);return;}
  if(event.key==='Enter'&&(!event.altKey&&!event.shiftKey)){event.preventDefault();if(ui.editor.tool==='crop')await applyImageCrop();else if(ctrl)await saveImage(true);return;}
  if(['Backspace','Delete'].includes(event.key)&&!ctrl&&!event.altKey&&!event.shiftKey){event.preventDefault();await perform('delete-annotation');return;}
  const editingAction=resolveShortcut(shortcut,'imageMarkup');
  if(editingAction&&Object.hasOwn(MARKUP_TOOLS,editingAction)){event.preventDefault();ui.editor.tool=MARKUP_TOOLS[editingAction];ui.editor.selected=null;renderOverlay();return;}
 }
 if(ui.preview&&!ui.editor&&item(ui.preview)?.kind==='image'&&ctrl&&!event.altKey&&event.key.toLowerCase()==='z'){event.preventDefault();await undoImagePreview(event.shiftKey);return;}
 const context=shortcutContext();let action=resolveShortcut(shortcut,context);
 // macOS routes a markup key to image-preview browsing only after its canvas
 // tools have declined it; the same order keeps custom tool keys authoritative.
 if(!action&&ui.editor)action=resolveShortcut(shortcut,'imagePreview');
 if(!action)return;
 event.preventDefault();
 if(action==='trash'&&ui.view==='library'){await trashLibrarySelection();return;}
 if(action==='copy'){await copySelection(event.key==='Enter'&&!ctrl&&!event.altKey&&!event.shiftKey?ui.view==='library':true);return;}
 await perform(action);
});
function finishPointerGesture(){const redraw=!!(pointer&&ui.editor),gesture=pointer,editor=ui.editor;pointer=null;
// Like macOS mouseUp, a shape click that never dragged adds no mark and no undo step.
const mark=gesture?.type==='draw'&&editor?.annotations[gesture.index];if(mark&&!mark.points&&!mark.width&&!mark.height){editor.annotations.splice(gesture.index,1);Object.assign(editor,gesture.undo);}
// A mark moved or resized back to where it started takes no undo step either.
else if(gesture?.moved&&editor&&/^annotation-(move|resize)$/.test(gesture.type)&&JSON.stringify(editor.annotations[gesture.index])===JSON.stringify(gesture.before))Object.assign(editor,gesture.undo);
if(redraw)renderOverlay();}
document.addEventListener('keyup',event=>{if(event.code==='Space'){ui.spacePan=false;finishPointerGesture();}});
async function clickAction(target){const action=target.dataset.action;
 if(action==='video-trim-save'){await saveVideoTrim();return;}if(action==='video-trim-cancel'){await cancelVideoTrim();return;}

 if(action==='sort-column'){if(!await flushPreview())return;const column=target.dataset.column;if(column==='title')ui.sort=ui.sort==='title'?'titleDescending':'title';else if(column==='created')ui.sort=ui.sort==='newest'?'oldest':'newest';else return;reconcileLibraryFocus();render();revealFocused();document.querySelector('[data-action="sort-column"][data-column="'+column+'"]')?.focus();return;}
 if(action==='clear-history'){await perform('clear-history');return;}
 if(action==='close-modal'){closeModal();return;}if(action==='confirm-modal'){await confirmModal();return;}
 if(action==='execute-command'){const chosen=actionCommands().find(value=>value.id===target.dataset.command);if(chosen&&!chosen.disabled){const ids=ui.modal?.contextIds,focus=ui.modal?.contextFocus;closeModal();await perform(chosen.id,ids,focus);}return;}
 if(action==='add-to-folder'){const ids=selectedIds();if(ids.some(id=>item(id)?.trashedAt))return;startFolder(ids,{pinning:false});return;}
 if(action==='choose-folder'){const modal=ui.modal;if(!modal)return;const folderId=target.dataset.folder;if(!folderId&&modal.pinning===false)return;const result=await command(folderId?'folder':'pin',folderId?{ids:modal.ids,folderId,...(modal.pinning===false?{pinning:false}:{rememberRecent:true})}:{ids:modal.ids,value:true});if(result)closeModal(modal);return;}
 if(action==='new-folder-in-picker'){const back=ui.modal;openModal({type:'new-folder',title:'New folder',value:'',returnTo:back});return;}
 if(action==='pick-tag'){const modal=ui.modal;const tags=(modal.value||'').split(',').map(value=>value.trim()).filter(Boolean);if(!tags.includes(target.dataset.tag))tags.push(target.dataset.tag);modal.value=tags.join(', ');renderOverlay();document.getElementById('tags-input')?.focus();return;}
 if(action==='card-pin'){if(!item(target.dataset.id)?.trashedAt)await command('pin',{ids:[target.dataset.id]});return;}if(action==='card-remove'){await takeDown([target.dataset.id],{keepFocus:true});return;}
 if(action==='activate-shelf'){ui.active=target.dataset.kind;select(rowItems(ui.active)[stacked()?topIndex(ui.active):0]);render();return;}
 if(action==='pinned-kind'){const kind=target.dataset.kind;ui.active=kind;ui.pinned[kind]=!ui.pinned[kind];select(rowItems(kind)[0]);render();return;}
 if(action==='page-back'||action==='page-next'){ui.active=target.dataset.kind;if(stacked()){turnPile(ui.active,action==='page-next'?1:-1);return;}ui.pages[ui.active]=Math.max(0,(ui.pages[ui.active]||0)+(action==='page-next'?1:-1));select(rowItems(ui.active)[ui.pages[ui.active]*shelfPageSize()]);render();return;}
 if(action==='close-search'){ui.search='';ui.searchOpen=false;focusFirst();render();return;}
 if(action==='scope'){ui.scope=target.dataset.scope;ui.search='';focusFirst();render();return;}
 if(action==='folder-scope'){ui.scope='folder';ui.folder=target.dataset.folder;ui.search='';focusFirst();render();return;}
 if(action==='tag-scope'){ui.scope='tag';ui.tag=target.dataset.tag;ui.search='';focusFirst();render();return;}
 if(['windowMinimize','windowMaximize','windowClose'].includes(action)){if(await flushPreview())await command(action);return;}
 if(action==='toggle-sidebar'){await setLibraryLayout({sidebarVisible:!ui.sidebarVisible});return;}
 if(action==='toggle-inspector'){await setLibraryLayout({inspectorVisible:!ui.inspectorVisible});return;}
 if(action==='toggle-filters'){ui.filtersOpen=!ui.filtersOpen;render();return;}
 if(action==='toggle-selection'){ui.selecting=!ui.selecting;render();return;}
 if(action==='card-copy'){select(item(target.dataset.id));await copySelection(true);return;}
 if(action==='view-mode'){await setLibraryLayout({list:!ui.list});return;}
 if(action==='clear-filters'){ui.search='';ui.type='all';ui.days=0;ui.domain='';ui.filterTags=[];ui.searchMode='all';ui.favoritesOnly=false;focusFirst();render();return;}
 if(action==='settings-tab'){ui.settingsTab=target.dataset.tab;render();return;}
 if(action==='disable-global'){await command('setSettings',{patch:{shortcuts:{[target.dataset.keyAction]:''}}});return;}
 if(action==='record-global'||action==='record-local'){openModal({type:'record',action:target.dataset.keyAction,global:action==='record-global',key:action==='record-global'?state.settings.shortcuts[target.dataset.keyAction]:hotkey(target.dataset.keyAction)});return;}
 if(action==='reset-local-shortcuts'){await command('setSettings',{patch:{localShortcuts:Object.fromEntries(Object.keys(state.settings.localShortcuts||{}).map(action=>[action,null]))}});return;}
 if(action==='retry-cleanup'){if(ui.cleanupBusy)return;ui.cleanupBusy=true;render();try{await command('cleanup',{});}finally{ui.cleanupBusy=false;render();}return;}
 if(action==='choose-watch-folder'){await command('chooseWatchFolder');return;}
 if(action==='remove-watch-folder'){const index=state.settings.watchFolders.indexOf(target.dataset.path);if(index>=0)await command('unwatchFolder',{index});return;}
 if(action==='save-inspector-draft'){await flushInspectorDrafts();return;}
 if(action==='save-detail-name'){const id=selectedIds()[0],name=document.getElementById('detail-name')?.value;if(id&&name!=null)await command('name',{ids:[id],name});return;}
 if(action==='save-detail-text'){const id=selectedIds()[0],text=document.getElementById('detail-text')?.value;if(id&&text!=null)await command('editText',{id,text});return;}
 if(action==='save-detail-note'){const id=selectedIds()[0],note=document.getElementById('detail-note')?.value;if(id&&note!=null)await command('note',{id,note});return;}
 if(action==='remove-item-folder'){await command('unassign',{id:target.dataset.id,folderId:target.dataset.folder});return;}
 if(action==='remove-item-tag'){await command('removeTag',{id:target.dataset.id,tag:target.dataset.tag});return;}
 if(action==='reset-crop'){if(ui.editor){checkpoint();ui.editor.crop=null;ui.editor.dirty=true;drawEditor();renderOverlay();}return;}
 if(action==='clear-annotations'){if(ui.editor){checkpoint();ui.editor.annotations=[];ui.editor.selected=null;ui.editor.dirty=true;drawEditor();renderOverlay();}return;}

 if(action==='folder-menu'){const id=target.dataset.folder;if(state.folders.some(folder=>folder.id===id))openModal({type:'folder-actions',folderId:id,index:0});return;}
 if(['rename-folder','new-subfolder','remove-folder'].includes(action)){openFolderAction(action,target.dataset.folder);return;}
 if(action==='tag-menu'){const tag=target.dataset.tag;if(state.items.some(value=>value.tags?.includes(tag)))openModal({type:'tag-actions',tag,index:0});return;}
 if(['rename-tag','remove-global-tag'].includes(action)){openTagAction(action,target.dataset.tag);return;}
 if(action==='image-tool'){if(ui.editor){if(target.dataset.tool==='crop')await beginImageEdit('crop');else{ui.editor.tool=target.dataset.tool;ui.editor.selected=null;renderOverlay();}}return;}
 if(action==='image-undo'){imageUndo();return;}if(action==='image-redo'){imageUndo(true);return;}if(action==='save-image'){if(ui.editor?.tool==='crop')await applyImageCrop();else await saveImage(true);return;}
 if(action==='reset-image-edits'){if(ui.editor){checkpoint();ui.editor.annotations=[];ui.editor.crop=null;ui.editor.dirty=true;drawEditor();}return;}
 await perform(action);
}
document.addEventListener('click',async event=>{if(inspectorDrafts.size&&!await flushInspectorDrafts())return;if(event.target.classList?.contains('modal-backdrop')&&!ui.modal){void closePreview();return;}const target=event.target.closest('[data-action]');if(target){event.stopPropagation();void clickAction(target);return;}const card=event.target.closest('[data-item-id]');if(card){if(state.peeking&&ui.view==='shelves')cancelPeekOnInteraction();const value=item(card.dataset.itemId);const selectionOnly=event.shiftKey||event.ctrlKey||event.metaKey||ui.selecting;select(value,event.shiftKey,event.ctrlKey||event.metaKey||ui.selecting);render();if(ui.view==='shelves'&&!selectionOnly)void copySelection(true);return;}if(ui.view==='shelves'&&!event.target.closest('.search-hud,.search-summary,.shelf-head,.card,.dialog')&&!ui.preview&&!ui.modal){void perform('hide');}});
// Right-click on a card opens the Actions palette for it. A card that is already part of the
// selection keeps the selected cards on its shelf, like the macOS shelf menu, so the visible selection is what
// Actions acts on; any other card is selected alone.
document.addEventListener('contextmenu',async event=>{const card=event.target.closest?.('[data-item-id]');if(!card||ui.modal||ui.preview||ui.editor)return;event.preventDefault();if(state.peeking&&ui.view==='shelves')cancelPeekOnInteraction();if(inspectorDrafts.size&&!await flushInspectorDrafts())return;const value=item(card.dataset.itemId);if(!value)return;if(ui.selected.has(value.id)){ui.active=value.kind;ui.focus=value.id;if(ui.view!=='library')ui.selected=new Set([...ui.selected].filter(id=>item(id)?.kind===value.kind));if(!ui.selected.has(ui.anchor))ui.anchor=value.id;}else select(value);render();await perform('actions',selectedIds(),value.id);});
document.addEventListener('dblclick',event=>{const card=event.target.closest('[data-item-id]');if(card&&!event.target.closest('button')){void openPreview(card.dataset.itemId);return;}if(event.target.id==='markup-canvas'&&ui.editor?.tool==='select'&&ui.editor.selected!=null){const annotation=ui.editor.annotations[ui.editor.selected];if(annotation?.type==='text')openModal({type:'annotation',title:'Text annotation',label:'Text',value:annotation.text,multiline:true,x:annotation.x,y:annotation.y,annotationIndex:ui.editor.selected});}else if(event.target.closest('.image-stage')&&!ui.editor){ui.zoom=1;ui.pan={x:0,y:0};updateTransform();}});
document.addEventListener('input',async event=>{const target=event.target;if(target.dataset.videoTrim){updateVideoTrim(target);return;}if(['detail-name','detail-text','detail-note'].includes(target.id)){queueInspectorDraft({'detail-name':'name','detail-text':'text','detail-note':'note'}[target.id],target.value);return;}if(target.id==='search-input'){if(!await flushInspectorDrafts())return;}if(target.id==='search-input'){const start=target.selectionStart;ui.search=target.value;ui.selected.clear();ui.focus=null;render();const next=document.getElementById('search-input');next?.focus();next?.setSelectionRange(start,start);}
else if(target.id==='modal-query'){const start=target.selectionStart;ui.modal.query=target.value;ui.modal.index=0;renderOverlay();const field=document.getElementById('modal-query');field?.focus();field?.setSelectionRange(start,start);}
else if(target.id==='name-input')ui.modal.name=target.value;
else if(target.id==='tags-input')ui.modal.value=target.value;
else if(target.id==='simple-input')ui.modal.value=target.value;
else if(target.id==='text-editor')queueTextPreviewDraft(target.value);
else if(target.id==='shortcut-filter'){const start=target.selectionStart;ui.shortcutsQuery=target.value;render();const field=document.getElementById('shortcut-filter');field?.focus();field?.setSelectionRange(start,start);}
else if(target.id==='domain-filter'){ui.domain=target.value;const start=target.selectionStart;focusFirst();render();const field=document.getElementById('domain-filter');field?.focus();field?.setSelectionRange(start,start);}
else if(target.id==='ink-color'&&ui.editor){ui.editor.color=target.value;if(ui.editor.selected!=null){checkpoint();ui.editor.annotations[ui.editor.selected].color=target.value;ui.editor.dirty=true;drawEditor();}}
});
document.addEventListener('change',async event=>{if(!await flushInspectorDrafts())return;const target=event.target;if(target.dataset.setting){const value=target.type==='checkbox'?target.checked:target.value;void command('setSettings',{patch:{[target.dataset.setting]:value}});}
else if(target.dataset.visibleKind){const kinds=visibleKinds();const next=target.checked?[...new Set([...kinds,target.dataset.visibleKind])]:kinds.filter(kind=>kind!==target.dataset.visibleKind);if(next.length)void command('setSettings',{patch:{visibleKinds:KINDS.filter(kind=>next.includes(kind))}});else{target.checked=true;toast(t('Keep at least one shelf visible.'));}}
else if(target.id==='history-cleanup-kind'){if(target.value==='all'||KINDS.includes(target.value))ui.historyCleanupKind=target.value;render();}
else if(target.dataset.retention)void command('setSettings',{patch:{retentionDays:{[target.dataset.retention]:Number(target.value)}}});
else if(target.dataset.filterTag){ui.filterTags=target.checked?[...new Set([...ui.filterTags,target.dataset.filterTag])]:ui.filterTags.filter(tag=>tag!==target.dataset.filterTag);focusFirst();render();}
else if(target.id==='type-filter'){ui.type=target.value;focusFirst();render();}
else if(target.id==='search-mode-filter'){ui.searchMode=target.value;focusFirst();render();}
else if(target.id==='sort-filter'){if(!await flushPreview()){render();return;}ui.sort=target.value;reconcileLibraryFocus();render();revealFocused();}
else if(target.id==='date-filter'){ui.days=Number(target.value);focusFirst();render();}
else if(target.id==='ink-fill'&&ui.editor){ui.editor.fill=target.checked;if(ui.editor.selected!=null){checkpoint();ui.editor.annotations[ui.editor.selected].fill=target.checked;ui.editor.dirty=true;drawEditor();}}else if(target.id==='text-size'&&ui.editor){ui.editor.fontSize=Number(target.value);if(ui.editor.selected!=null&&ui.editor.annotations[ui.editor.selected].type==='text'){checkpoint();ui.editor.annotations[ui.editor.selected].fontSize=Number(target.value);ui.editor.dirty=true;drawEditor();}}else if(target.id==='ink-width'&&ui.editor){ui.editor.width=Number(target.value);if(ui.editor.selected!=null){checkpoint();ui.editor.annotations[ui.editor.selected].widthPx=Number(target.value);ui.editor.dirty=true;drawEditor();}}
});
document.addEventListener('pointerdown',event=>{if(state.peeking&&ui.view==='shelves'&&event.target?.closest?.(PEEK_HOVER_TARGET))cancelPeekOnInteraction();const grip=event.target.closest('[data-list-column]');if(grip&&LIST_COLUMNS[grip.dataset.listColumn]){event.preventDefault();event.stopPropagation?.();const column=grip.dataset.listColumn;pointer={type:'list-resize',column,x:event.clientX,width:ui.listColumns[column]};grip.setPointerCapture?.(event.pointerId);return;}const divider=event.target.closest('[data-library-divider]');if(divider){event.preventDefault();const column=divider.dataset.libraryDivider;pointer={type:'library-resize',column,x:event.clientX,width:ui[column+'Width']};divider.setPointerCapture?.(event.pointerId);return;}if(event.target.id==='markup-canvas'){event.preventDefault();editorPointerDown(event);return;}if(event.target.closest('.image-stage')&&ui.zoom>1&&(!ui.editor||ui.spacePan)){event.preventDefault();pointer={type:'pan',x:event.clientX,y:event.clientY,pan:{...ui.pan}};document.querySelector('.image-stage')?.classList.add('panning');}});
document.addEventListener('pointerover',trackHoverTarget);
document.addEventListener('pointermove',event=>{trackHoverTarget(event);if(pointer){event.preventDefault();editorPointerMove(event);}});
document.documentElement?.addEventListener?.('mouseleave',()=>{hoverPoint=null;if(state.peeking)setPeekHeld(false);});
document.addEventListener('pointerup',()=>{if(pointer?.type==='list-resize')void setLibraryLayout({listColumns:{...ui.listColumns}});if(pointer?.type==='library-resize'){const column=pointer.column;void setLibraryLayout({[column+'Width']:ui[column+'Width']});}finishPointerGesture();document.querySelector('.image-stage')?.classList.remove('panning');});
document.addEventListener('pointercancel',()=>{if(pointer?.type==='list-resize'){resizeListColumn(pointer.column,pointer.width);render();}finishPointerGesture();});
document.addEventListener('wheel',event=>{if(state.peeking&&ui.view==='shelves'&&event.target?.closest?.('.cards,.card,.shelf-head'))cancelPeekOnInteraction();if(scrollPile(event))return;if(!ui.preview||item(ui.preview)?.kind!=='image'||recording(item(ui.preview))||!event.target.closest('.image-stage'))return;event.preventDefault();if(event.shiftKey){ui.pan.x-=event.deltaY;ui.pan.y-=event.deltaX;}else{ui.zoom=Math.min(4,Math.max(1,ui.zoom*(event.deltaY<0?1.13:1/1.13)));if(ui.zoom===1)ui.pan={x:0,y:0};}updateTransform();},{passive:false});
const libraryDragType='application/x-clipboardline-ids';let libraryDragIDs=null,folderDropTarget=null,libraryRenderDeferred=false;
function clearFolderDropTarget(){folderDropTarget?.classList.remove('folder-drop-target');folderDropTarget=null;}
function clearLibraryDrag({flush=true}={}){const deferred=libraryRenderDeferred;libraryDragIDs=null;libraryRenderDeferred=false;clearFolderDropTarget();if(flush&&deferred)render();return deferred;}
// Chromium owns the actual pointer drag. Replacing its source/sidebar nodes
// during an indexing packet can cancel the drop before our handler receives it.
// Accept the latest state now, defer this DOM render only while the same valid
// internal Library selection is being dragged, and flush after the gesture.
function preserveLibraryDrag(){
 if(!libraryDragIDs?.length)return false;
 const targetID=folderDropTarget?.querySelector('[data-action="folder-scope"]')?.dataset.folder;
 if(ui.view!=='library'||state.windowVisible===false||ui.preview||ui.modal||ui.selected.size!==libraryDragIDs.length||libraryDragIDs.some(id=>!ui.selected.has(id)||!item(id)||item(id).trashedAt)||(targetID&&!state.folders.some(folder=>folder.id===targetID))){clearLibraryDrag({flush:false});return false;}
 libraryRenderDeferred=true;return true;
}
function libraryDropFolder(event){if(ui.view!=='library'||!libraryDragIDs?.length||!Array.from(event.dataTransfer?.types||[]).includes(libraryDragType))return null;const row=event.target.closest('.folder-row'),button=event.target.closest('[data-action="folder-scope"]')||row?.querySelector('[data-action="folder-scope"]');return button&&state.folders.some(folder=>folder.id===button.dataset.folder)?{id:button.dataset.folder,row:row||button}:null;}
document.addEventListener('dragstart',event=>{
 const deferred=clearLibraryDrag({flush:false}),card=event.target.closest('[data-item-id]');
 if(!card){if(deferred)render();return;}
 if(state.peeking&&ui.view==='shelves')cancelPeekOnInteraction();
 const value=item(card.dataset.itemId);if(!value||value.trashedAt){event.preventDefault();if(deferred)render();return;}
 if(!ui.selected.has(value.id))select(value);
 const values=selectedIds().map(item).filter(value=>value&&!value.trashedAt),ids=values.map(value=>value.id);
 if(!ids.length){event.preventDefault();if(deferred)render();return;}
 if(typeof card?.addEventListener==='function'){
  const onCardDragEnd=event=>{try{card.removeEventListener('dragend',onCardDragEnd);}catch{}document.body?.classList?.remove?.('dragging-out');clearLibraryDrag();const completed=Boolean(event?.dataTransfer&&event.dataTransfer.dropEffect!=='none');if(ui.view==='shelves')void command('dragEndOverlay',{completed});};
  card.addEventListener('dragend',onCardDragEnd);
 }
 const text=values.filter(value=>value.kind!=='image'&&value.kind!=='file').map(value=>value.kind==='link'?value.url:value.text).join('\n\n');
 event.dataTransfer.effectAllowed='copy';
 if(text)try{event.dataTransfer.setData('text/plain',text);}catch{}
 event.dataTransfer.setData(libraryDragType,JSON.stringify(ids));
 const hasImage=values.some(value=>value.kind==='image'||value.kind==='file');
 if(ui.view==='library'&&!event.altKey){
  libraryDragIDs=ids;libraryRenderDeferred=deferred;
 }else if(hasImage||event.altKey){
  event.preventDefault();
  if(deferred)render();
  if(ui.view==='shelves')document.body?.classList?.add?.('dragging-out');
  void command('startDrag',{ids}).then(result=>{if(!result)toast(t('Use Copy or Export to transfer these items.'));}).finally(()=>{document.body?.classList?.remove?.('dragging-out');});
 }else{
  const links=values.filter(value=>value.kind==='link').map(value=>value.url);
  if(links.length)try{event.dataTransfer.setData('text/uri-list',links.join('\r\n'));}catch{}
  if(ui.view==='shelves'){
   document.body?.classList?.add?.('dragging-out');
   void command('dragStartOverlay');
  }
  if(text&&altDragHintsShown<ALT_DRAG_HINT_LIMIT){altDragHintsShown+=1;toast(t('To drop on the Desktop or a folder as a file, start the drag again while holding Alt'));}
 }
});
document.addEventListener('dragover',event=>{const folder=libraryDropFolder(event);if(!folder){clearFolderDropTarget();return;}event.preventDefault();event.dataTransfer.dropEffect='copy';if(folderDropTarget!==folder.row){clearFolderDropTarget();folderDropTarget=folder.row;folderDropTarget.classList.add('folder-drop-target');}});
document.addEventListener('dragleave',event=>{if(folderDropTarget&&!folderDropTarget.contains(event.relatedTarget))clearFolderDropTarget();});
document.addEventListener('drop',async event=>{
 const folder=libraryDropFolder(event),captured=libraryDragIDs;
 if(!folder){clearLibraryDrag();return;}
 event.preventDefault();event.stopPropagation();const deferred=clearLibraryDrag({flush:false});
 try{
  let ids;try{const raw=event.dataTransfer.getData(libraryDragType);if(raw.length>50000)return;ids=JSON.parse(raw);}catch{return;}
  if(!Array.isArray(ids)||ids.length!==captured.length||ids.length>1000||ids.some((id,index)=>id!==captured[index]||!item(id)||item(id).trashedAt)||!await flushInspectorDrafts()||ui.view!=='library'||state.windowVisible===false||ids.some(id=>!item(id)||item(id).trashedAt)||!state.folders.some(value=>value.id===folder.id))return;
  await command('folder',{ids,folderId:folder.id,pinning:false});
 }finally{if(deferred)render();}
});
document.addEventListener('dragend',event=>{
 document.body?.classList?.remove?.('dragging-out');
 clearLibraryDrag();
 const completed=Boolean(event.dataTransfer&&event.dataTransfer.dropEffect!=='none');
 if(ui.view==='shelves')void command('dragEndOverlay',{completed});
});
window.addEventListener('blur',clearLibraryDrag);
window.addEventListener('resize',()=>{if(ui.view==='shelves'&&!dirtyPreview()){const current=item(ui.focus);if(current)select(current);render();}});
window.addEventListener('blur',()=>{if(ui.modal?.type==='record')closeModal();ui.spacePan=false;finishPointerGesture();});
if(!api){root.innerHTML=`<main class="loading"><h1>ClipBoardLine</h1><p>${esc(t('The secure desktop connection is unavailable. Open this interface through the installed application.'))}</p></main>`;root.setAttribute('aria-busy','false');return;}
if(api.subscribeMotion&&window.clipboardLineShelfMotion){const motion=new window.clipboardLineShelfMotion.ShelfMotion({body:document.body,computed:node=>getComputedStyle(node),height:()=>innerHeight,motion:matchMedia('(prefers-reduced-motion: reduce)')});api.subscribeMotion(value=>motion.run(value));}
api.subscribe(next=>{nativeStateRevision++;const message=next.message;if(message&&message!==state.message)toast(localizedMessage(message));applyState(next);});
const initialStateRevision=nativeStateRevision;
api.state().then(next=>{if(initialStateRevision===nativeStateRevision||!receivedLibraryState)applyState(next,{initial:true});}).catch(error=>{root.innerHTML=`<main class="loading"><h1>ClipBoardLine</h1><p>${esc(localizedMessage(error.message))}</p></main>`;});
})();
