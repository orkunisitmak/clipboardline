'use strict';

// The editor's original is a retained native image layer. Its transparent
// overlay intentionally has no base pixels; dimensions alone still cannot
// certify that the asynchronous original and first overlay frame are ready.
function imageEditorRasterReady({width,height}){
 const canvas=document.getElementById('markup-canvas'),base=document.getElementById('markup-base');
 if(!canvas?.isConnected||canvas.width!==width||canvas.height!==height||canvas.dataset.overlayReady!=='true'
   ||!base?.isConnected||!base.complete||base.naturalWidth!==width||base.naturalHeight!==height)return false;
 try{const probe=document.createElement('canvas');probe.width=probe.height=1;const context=probe.getContext('2d');context.drawImage(base,0,0,1,1,0,0,1,1);return context.getImageData(0,0,1,1).data[3]===255;}
 catch{return false;}
}

// Read after a timeout: the same conditions one by one, the renderer's editor
// record, and whether animation frames still run. A 300x150 overlay alone
// cannot tell an original that never decoded from a paint frame that never ran.
async function imageEditorRasterState({width,height}){
 const canvas=document.getElementById('markup-canvas'),base=document.getElementById('markup-base');
 let alpha=null;
 if(base?.complete&&base.naturalWidth){try{const probe=document.createElement('canvas');probe.width=probe.height=1;const context=probe.getContext('2d');context.drawImage(base,0,0,1,1,0,0,1,1);alpha=context.getImageData(0,0,1,1).data[3];}catch(error){alpha=error.name;}}
 const editor=typeof ui==='object'?ui.editor:undefined;
 const frames=await new Promise(resolve=>{const timer=setTimeout(()=>resolve(false),1000);requestAnimationFrame(()=>{clearTimeout(timer);resolve(true);});});
 return{expected:{width,height},
  overlay:canvas?{connected:canvas.isConnected,width:canvas.width,height:canvas.height,overlayReady:canvas.dataset.overlayReady??null}:null,
  original:base?{connected:base.isConnected,complete:base.complete,naturalWidth:base.naturalWidth,naturalHeight:base.naturalHeight,alpha,route:base.src?new URL(base.src).pathname.replace(/^\/[0-9a-f-]{36}/,''):null}:null,
  editor:editor===undefined?'unavailable':editor?{tool:editor.tool,redrawPending:!!editor.redrawPending,retainedOriginal:editor.base===base,baseComplete:editor.base.complete,baseWidth:editor.base.naturalWidth}:null,
  pointer:typeof pointer==='undefined'?'unavailable':pointer?.type??null,modal:typeof ui==='object'?ui.modal?.type??null:'unavailable',
  document:{visibility:document.visibilityState,focused:document.hasFocus()},frames};
}

function unmetImageEditorConditions(state){
 const {expected,overlay,original}=state,unmet=[];
 if(!overlay?.connected)unmet.push('overlay canvas missing');
 else{if(overlay.width!==expected.width||overlay.height!==expected.height)unmet.push(`overlay sized ${overlay.width}x${overlay.height}`);if(overlay.overlayReady!=='true')unmet.push('first overlay frame not painted');}
 if(!original?.connected)unmet.push('original image missing');
 else if(!original.complete||!original.naturalWidth)unmet.push('original not decoded');
 else{if(original.naturalWidth!==expected.width||original.naturalHeight!==expected.height)unmet.push(`original sized ${original.naturalWidth}x${original.naturalHeight}`);if(original.alpha!==255)unmet.push(`original pixels unreadable (${original.alpha})`);}
 if(state.editor&&typeof state.editor==='object'){if(!state.editor.retainedOriginal)unmet.push('editor original is not the mounted image');if(state.editor.redrawPending)unmet.push('editor redraw still pending');}
 if(state.frames===false)unmet.push('animation frames stalled');
 return unmet;
}

async function waitForImageEditorRaster(page,raster){
 let loaded;
 try{loaded=await page.waitForFunction(imageEditorRasterReady,raster);}
 catch(error){
  const state=await page.evaluate(imageEditorRasterState,raster).catch(()=>null);
  console.error('Image editor raster diagnostics: '+JSON.stringify(state?{unmet:unmetImageEditorConditions(state),state}:{unavailable:true}));
  throw error;
 }
 await loaded.dispose();
}

module.exports={imageEditorRasterReady,imageEditorRasterState,unmetImageEditorConditions,waitForImageEditorRaster};
