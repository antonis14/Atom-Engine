param([string]$Zig="zig")
$ErrorActionPreference='Stop'
Push-Location -LiteralPath "$PSScriptRoot/native"
function Invoke-AtomCompiler {
  & $Zig @args
  if ($LASTEXITCODE -ne 0) { throw "Falhou a compilação nativa" }
}
try {
 Invoke-AtomCompiler clang --target=wasm32 -std=c++20 -ffreestanding -O3 -c core.cpp -o core.o
 Invoke-AtomCompiler wasm-ld --no-entry --export-all core.o -o core.wasm
 foreach($lib in 'kernel','shell','bcrypt'){
   Invoke-AtomCompiler lld-link /lib "/def:$lib.def" /machine:x64 "/out:$lib.lib"
 }
 Invoke-AtomCompiler clang --target=x86_64-windows-msvc -Os -c windows.cpp -o win.obj
 Invoke-AtomCompiler lld-link /entry:start /subsystem:windows /nodefaultlib win.obj bcrypt.lib kernel.lib shell.lib /out:player.exe
 Set-Location -LiteralPath $PSScriptRoot
 node build.mjs
 if ($LASTEXITCODE -ne 0) {throw 'Falhou a montagem do aplicativo'}
} finally {Pop-Location}
