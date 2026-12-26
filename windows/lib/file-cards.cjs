'use strict';
const fs=require('node:fs'),path=require('node:path');
const {execFile}=require('node:child_process');
const {windowsEnvironment}=require('./windows-environment.cjs');
const MAXIMUM_FILES=100,MAXIMUM_PATH=32767;

/** Full paths of a file copy: absolute, unique and at most MAXIMUM_FILES. */
function filePaths(values){
 if(!Array.isArray(values))return[];
 return[...new Set(values.filter(value=>typeof value==='string'&&value.length<=MAXIMUM_PATH&&!value.includes('\0')&&path.isAbsolute(value)).map(value=>path.normalize(value)))].slice(0,MAXIMUM_FILES);
}
/** Only the locations on the clipboard; the files are never opened. */
function clipboardFiles(){
 if(process.platform!=='win32')return Promise.resolve([]);
 const script=__dirname.includes('app.asar')?path.join(process.resourcesPath,'native','windows-file-drop.ps1'):path.join(__dirname,'..','native','windows-file-drop.ps1');
 const executable=path.join(process.env.SystemRoot||'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe');
 return new Promise(resolve=>{execFile(executable,['-NoLogo','-NoProfile','-STA','-NonInteractive','-ExecutionPolicy','Bypass','-File',script],{windowsHide:true,timeout:12000,maxBuffer:16*1024*1024,env:windowsEnvironment()},(error,stdout)=>{
  if(error)return resolve([]);
  try{resolve(filePaths(JSON.parse(stdout.trim()).files));}catch{resolve([]);}
 });});
}
/** What a card shows. A missing file is reported, never treated as an error. */
async function fileDetails(file,{picture=async()=>null}={}){
 let stat;try{stat=await fs.promises.stat(file);}catch{return{missing:true};}
 let image=null;try{image=await picture(file);}catch{}
 return{missing:false,folder:stat.isDirectory(),...(stat.isFile()?{bytes:stat.size}:{}),...(image?{image}:{})};
}
module.exports={MAXIMUM_FILES,filePaths,clipboardFiles,fileDetails};
