'use strict';
// "Copy new screenshots to the clipboard": a screenshot or a watched-folder image
// also goes to the clipboard when the user turned the setting on, like macOS.
// Recordings and text files only hang; an item removed before the copy is left alone.
// A direct paste writes the clipboard and sends Ctrl+V; the target app reads the
// clipboard after that keystroke, so a capture arriving during a paste or within
// PASTE_SETTLE_MS after it hangs without replacing what is being pasted.
const PASTE_SETTLE_MS=1000;
// Captures copy after their shelves open, and an earlier capture's opening can
// finish last. Each capture takes a turn when it arrives; once a later one has
// been copied, an earlier one no longer replaces it on the clipboard.
function captureOrder(){
  let arrived=0,copied=0;
  return {arrive:()=>++arrived,superseded:turn=>Number.isInteger(turn)&&turn<copied,copied:turn=>{if(Number.isInteger(turn)&&turn>copied)copied=turn;}};
}
function copiesNewCapture(settings,item,items,pasting=false){
  return settings?.copyNewCaptures===true&&!pasting&&item?.kind==='image'&&!item.recording&&!item.trashedAt&&Array.isArray(items)&&items.includes(item);
}
async function copyNewCapture({settings,item,items,write,pasting=false,order=null,turn=null,warn=console.warn,failed=()=>{}}){
  if(!copiesNewCapture(settings,item,items,pasting)||order?.superseded(turn))return false;
  try{await write([item]);order?.copied(turn);return true;}
  catch(error){warn('New capture copy error:',error?.message||error);await failed('The new screenshot was not copied');return false;}
}
module.exports={captureOrder,copiesNewCapture,copyNewCapture,PASTE_SETTLE_MS};
