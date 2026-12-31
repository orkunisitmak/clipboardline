'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {folderKey}=require('./watch-folders.cjs');
const WATCHED_MEDIA=/[.](png|jpe?g|webp|bmp|mov|mp4)$/i;
// Same shared catalog key as the macOS notice for a watched image that cannot
// be hung, so the renderer shows it in the selected language.
const IMPORT_FAILED='File could not be read or safely saved';
// Only a confirmed missing path counts as removed; an unreadable one is present.
function sourceExists(file){try{fs.lstatSync(file);return true;}catch(error){return error?.code!=='ENOENT';}}

// Watches the "Also watch folders" list and, while its setting is on, the
// system Screenshots folder. Each new image is imported once after its writes
// settle. Like macOS, a folder that cannot be watched is skipped, and a file
// removed before its import is not a failure. Any other import failure,
// including ENOENT from the library while the source still exists, shows the
// shared notice. Every skipped folder, watcher error and failed import is
// also written to the console log, as before.
class FolderWatchers{
  constructor({importFile,imported,notify,closing=()=>false,watch=fs.watch,stat=fs.lstatSync,exists=sourceExists,delay=700}){
    Object.assign(this,{importFile,imported,notify,closing,watch,stat,exists,delay});this.active=[];this.folders=new Set();this.timers=new Map();
  }
  // A debounced import still pending when the list changes is kept while its
  // folder stays watched (including on transient stat/watch errors) and dropped
  // when the folder is removed or skipped as a non-directory/symlink/junction.
  configure(folders){
    for(const watcher of this.active)watcher.close();this.active=[];
    const nextFolders=new Set();
    for(const folder of folders){
      const key=folderKey(folder);
      try{
        const info=this.stat(folder);
        if(!info.isDirectory()||info.isSymbolicLink?.()){console.warn('Watch folder skipped:',folder,info.isSymbolicLink?.()?'symbolic link or junction':'not a directory');continue;}
        const watcher=this.watch(folder,(event,name)=>this.changed(folder,name,event));
        watcher.on('error',error=>{console.warn('Watch folder watcher error:',error?.message||error);});this.active.push(watcher);
        nextFolders.add(key);
      }catch(error){
        console.warn('Watch folder configure error:',error?.message||error);
        if(this.folders.has(key))nextFolders.add(key);
      }
    }
    this.folders=nextFolders;
    for(const [file,{key,timer}] of this.timers)if(!this.folders.has(key)){clearTimeout(timer);this.timers.delete(file);}
  }
  // Windows also reports a change when a file is only read, because its
  // last-access time updates (our own import reads it), or when a sync client
  // or indexer touches its attributes. The size and write time of each file
  // handed to an import are remembered, so such an event does not import the
  // same file again; a real rewrite changes them and imports the new content.
  // A file that is created, removed or renamed (a "rename" event) is forgotten,
  // so copying the same file back imports it even within the debounce. The
  // creation time cannot tell, because NTFS gives a file recreated under the
  // same name within 15 seconds its old creation time. An import that failed
  // because the file itself could not be opened (for example another program
  // still had it locked) is also forgotten, so the next event tries again. One
  // that failed after reading the file is not: that read reports a change, so
  // retrying would show the same notice again for content that cannot import.
  versions=new Map();
  version(file){try{const info=this.stat(file);if(info.isFile())return info.size+':'+info.mtimeMs;if(info.isSymbolicLink?.())return 'symlink:'+info.size+':'+info.mtimeMs;return null;}catch{return null;}}
  changed(folder,name,event){
    const key=folderKey(folder);
    // An event already queued for a watcher that has since been closed arms nothing.
    if(!this.folders.has(key)||!name||!WATCHED_MEDIA.test(String(name)))return;
    const file=path.join(folder,path.basename(String(name)));clearTimeout(this.timers.get(file)?.timer);
    if(event==='rename')this.versions.delete(file);
    this.timers.set(file,{key,timer:setTimeout(()=>{this.timers.delete(file);
      const version=this.version(file);
      if(!version)this.versions.delete(file);
      else{
        if(this.versions.get(file)===version)return;
        this.versions.delete(file);this.versions.set(file,version);
        if(this.versions.size>1000)this.versions.delete(this.versions.keys().next().value);
      }
      Promise.resolve().then(()=>this.importFile(file)).then(record=>this.imported(record),error=>{
        // Only this attempt's entry is dropped, never one a newer event recorded.
        if(error?.path===file&&version&&this.versions.get(file)===version)this.versions.delete(file);
        this.failed(file,error);
      });
    },this.delay)});
  }
  failed(file,error){
    if(this.closing()||error?.code==='ENOENT'&&!this.exists(file))return;
    console.warn('Watch folder import error:',error?.message||error);
    this.notify(IMPORT_FAILED);
  }
  close(){this.configure([]);}
}
module.exports={FolderWatchers,IMPORT_FAILED};
