'use strict';
const path=require('node:path');
// A Windows PowerShell 5.1 helper must not inherit PowerShell 7's module search
// path (GitHub runners launch npm from pwsh). It can select incompatible Core
// security/utility modules, or a user module with the same trusted name.
function windowsEnvironment(environment=process.env){
  const clean={...environment};for(const key of Object.keys(clean))if(key.toLowerCase()==='psmodulepath')delete clean[key];
  clean.PSModulePath=path.win32.join(environment.SystemRoot||environment.SYSTEMROOT||'C:\\Windows','System32','WindowsPowerShell','v1.0','Modules');return clean;
}
const SCREENSHOT_FOLDER_QUERY="$v=(Get-ItemProperty -LiteralPath 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\User Shell Folders' -ErrorAction SilentlyContinue).'{B7BEDE81-DF94-4682-A7D8-57A52620B86F}';if($v){[Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($v))}";
function screenshotFolderQueryCommand(environment=process.env){
  const executable=path.win32.join(environment.SystemRoot||environment.SYSTEMROOT||'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe');
  return{executable,args:['-NoLogo','-NoProfile','-NonInteractive','-Command',SCREENSHOT_FOLDER_QUERY],options:{windowsHide:true,timeout:10000,env:windowsEnvironment(environment)}};
}
module.exports={windowsEnvironment,screenshotFolderQueryCommand};
