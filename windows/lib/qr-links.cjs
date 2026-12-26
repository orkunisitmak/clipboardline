'use strict';
const fs=require('node:fs'),path=require('node:path');
const {Worker,isMainThread,parentPort,workerData}=require('node:worker_threads');
const {paymentIdentifier}=require('./sensitive-text.cjs');
const {decodeQR}=require('./qr.cjs');
const MAXIMUM_LINKS=5,TIMEOUT_MS=15000;

// Decoding runs in this same file on a worker thread, away from the window.
if(!isMainThread&&workerData?.clipboardLineQR){const {data,width,height}=workerData.clipboardLineQR;parentPort.postMessage(decodeQR({data:new Uint8Array(data),width,height}));}

/** Web addresses among scanned texts. Wi-Fi passwords, contacts and payments are not links. */
function qrLinks(payloads,{plainURL,identity=value=>value}){
 const seen=new Set(),links=[];
 for(const payload of payloads){
  if(links.length>=MAXIMUM_LINKS)break;
  if(typeof payload!=='string'||paymentIdentifier(payload))continue;
  const url=plainURL(payload);if(!url||seen.has(identity(url)))continue;
  seen.add(identity(url));links.push(url);
 }
 return links;
}
/** Grayscale copy of Electron's BGRA bitmap over white, so transparent codes keep their contrast. */
function grayscale(bitmap,width,height){
 const data=new Uint8Array(width*height);
 for(let i=0,at=0;i<data.length;i++,at+=4)data[i]=Math.min(255,(bitmap[at]*29+bitmap[at+1]*150+bitmap[at+2]*77>>8)+255-bitmap[at+3]);
 return data;
}
function workerFile(){const unpacked=__filename.replace(/app[.]asar([\\/])/,'app.asar.unpacked$1');return unpacked!==__filename&&fs.existsSync(unpacked)?unpacked:path.resolve(__filename);}
function readQR({bitmap,width,height}){
 return new Promise(resolve=>{
  const data=grayscale(bitmap,width,height).buffer;let worker;
  try{worker=new Worker(workerFile(),{workerData:{clipboardLineQR:{data,width,height}},transferList:[data]});}catch{resolve([]);return;}
  const finish=value=>{clearTimeout(timer);resolve(Array.isArray(value)?value:[]);void worker.terminate();};
  const timer=setTimeout(()=>finish([]),TIMEOUT_MS);
  worker.once('message',finish);worker.once('error',()=>finish([]));worker.once('exit',()=>finish([]));
 });
}
module.exports={qrLinks,readQR,grayscale};
