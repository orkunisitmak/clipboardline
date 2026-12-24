'use strict';
// "Copy new screenshots to the clipboard": a screenshot or a watched-folder image
// also goes to the clipboard when the user turned the setting on, like macOS.
// Recordings and text files only hang; an item removed before the copy is left alone.
// A direct paste writes the clipboard and sends Ctrl+V; the target app reads the
// clipboard after that keystroke, so a capture arriving during a paste or within
// PASTE_SETTLE_MS after it hangs without replacing what is being pasted. `pasting`
// may be a function, so a paste that starts while a copy waits is seen as well.
// `clipboardChanged` reports whether something else (the user, another app or a
// direct paste) wrote the clipboard after the capture arrived; that choice wins.
// null (or an error) means the clipboard state is unknown: the copy is skipped and
// reported, so the user does not paste the old clipboard unaware.
const PASTE_SETTLE_MS=1000;
// Captures copy after their shelves open, and an earlier capture's opening can
// finish last. Each capture takes a turn when it arrives; once a later one has
// been copied, an earlier one no longer replaces it on the clipboard. The copies
// themselves run one at a time, because a clipboard write resolves only after it
// reads the clipboard back, and another copy could slip in during that read.
function captureOrder(){
  let arrived=0,copied=0,queue=Promise.resolve();
  return {
    arrive:()=>++arrived,
    superseded:turn=>Number.isInteger(turn)&&turn<copied,
    copied:turn=>{if(Number.isInteger(turn)&&turn>copied)copied=turn;},
    serialize(task){const run=queue.then(task,task);queue=run.catch(()=>{});return run;}
  };
}
function copiesNewCapture(settings,item,items,pasting=false){
  return settings?.copyNewCaptures===true&&!pasting&&item?.kind==='image'&&!item.recording&&!item.trashedAt&&Array.isArray(items)&&items.includes(item);
}
// `settings` may also be a function, so a copy waiting its turn sees the setting turned off.
async function copyNewCapture({settings,item,items,write,pasting=false,clipboardChanged=()=>false,order=null,turn=null,warn=console.warn,failed=()=>{}}){
  const eligible=()=>copiesNewCapture(typeof settings==='function'?settings():settings,item,items,typeof pasting==='function'?pasting():pasting)&&!order?.superseded(turn);
  if(!eligible())return false;
  // Checked again once its turn to write comes: a later capture may have been copied meanwhile.
  // The notice waits outside the queue, so a slow notice never holds up the next copy.
  const attempt=async()=>{
    if(!eligible())return 'skipped';
    let changed=null;try{changed=await clipboardChanged();}catch{}
    // A paste or a later copy that started meanwhile wins quietly, before an unknown state is reported.
    if(!eligible())return 'skipped';
    if(changed===null||changed===undefined)return 'failed';
    if(changed)return 'skipped';
    try{await write([item]);order?.copied(turn);return 'copied';}
    catch(error){warn('New capture copy error:',error?.message||error);return 'failed';}
  };
  const outcome=await(order?order.serialize(attempt):attempt());
  if(outcome==='failed')await failed('The new screenshot was not copied');
  return outcome==='copied';
}
// A capture opens in the crop editor and is copied before it is cropped. When an
// edit to the last copied capture is saved while that copy is still on the
// clipboard (same sequence), the edited image replaces it. Anything copied
// since, a turned-off setting or a removed item leaves the clipboard alone.
async function recopyEditedCapture({settings,item,items,last,current,write,warn=console.warn,failed=()=>{}}){
  // A capture taken off the shelf (kept in the Library) is forgotten, like one in Trash.
  if(!copiesNewCapture(settings,item,items)||item.hiddenFromShelf||!last||last.id!==item.id)return false;
  // The unedited copy may still be on the clipboard, but that cannot be checked:
  // nothing is written, and the user hears that the edit did not reach it.
  if(!Number.isInteger(last.sequence)||!Number.isInteger(current)){await failed('The edited screenshot was not copied');return false;}
  if(current!==last.sequence)return false;
  try{await write([item]);return true;}
  // The unedited copy is still on the clipboard, so the notice says which one failed.
  catch(error){warn('Edited capture copy error:',error?.message||error);await failed('The edited screenshot was not copied');return false;}
}
// The sequence of the app's own copy, read only while the clipboard still carries
// the app's marker, so a copy the user makes during the read-back is not taken for
// the app's own. false means something else is on the clipboard by now; null means
// the clipboard could not be checked.
async function ownCopySequence({clipboard,sequence,marker}){
  try{
    const before=await sequence();if(!Number.isInteger(before))return null;
    let owned=false;
    for(const entry of await clipboard.read()){if(!entry.types.includes('web application/x.clipboardline'))continue;
      const bytes=Buffer.from(await (await entry.getType('web application/x.clipboardline')).arrayBuffer());
      if(bytes.equals(marker))owned=true;}
    const after=await sequence();if(!Number.isInteger(after))return null;
    return owned&&after===before?before:false;
  }catch{return null;}
}
// Whether the clipboard changed after a capture arrived, other than by an earlier
// capture's copy (`own`). When that earlier copy could not be checked, a changed
// sequence may be its own, so the answer is null: unknown.
function clipboardChangedSince({then,now,own=null,unverified=false}){
  if(!Number.isInteger(then)||!Number.isInteger(now))return null;
  if(now===then||now===own)return false;
  return unverified?null:true;
}
module.exports={ownCopySequence,clipboardChangedSince,captureOrder,copiesNewCapture,copyNewCapture,recopyEditedCapture,PASTE_SETTLE_MS};
