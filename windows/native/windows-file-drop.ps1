$ErrorActionPreference='Stop'
# Read-only: prints the locations of files copied in Explorer and exits.
try {
 [Console]::OutputEncoding=New-Object Text.UTF8Encoding($false)
 Add-Type -AssemblyName System.Windows.Forms
 $files=@()
 if([System.Windows.Forms.Clipboard]::ContainsFileDropList()){
  $files=@([System.Windows.Forms.Clipboard]::GetFileDropList()|Select-Object -First 100)
 }
 ConvertTo-Json -Compress -InputObject @{files=@($files)}
}catch{'{"files":[]}';exit 1}
