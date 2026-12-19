$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or $env:RUNNER_OS -ne 'Windows') {
    throw 'Requires disposable hosted Windows'
}
$vswhere = Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio/Installer/vswhere.exe'
$install = & $vswhere -latest -products '*' -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
if (!$install) { throw 'Missing C toolchain' }
$setup = Join-Path $install 'VC\Auxiliary\Build\vcvars64.bat'
$object = Join-Path $env:RUNNER_TEMP 'apb-native-owner.obj'
cmd.exe /d /c "call `"$setup`" >nul && cl.exe /nologo /c /MD /W4 /WX /std:c17 /Fo`"$object`" scripts\native-owner-windows.c"
if ($LASTEXITCODE) { throw 'Native owner compilation failed' }
cargo rustc --offline --locked --release -p apb-vault --bin apb-vault -- --cfg apb_hosted -C "link-arg=$object"
if ($LASTEXITCODE) { throw 'Native owner link failed' }
& ./target/release/apb-vault.exe
if ($LASTEXITCODE) { throw 'Native owner verification failed' }
