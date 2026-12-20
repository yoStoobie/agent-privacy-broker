$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
if ($env:GITHUB_ACTIONS -ne 'true' -or !$env:RUNNER_TEMP) { throw 'Hosted runner required' }
$src = (Resolve-Path scripts/provider.c).Path
Get-FileHash $src, $PSCommandPath | ForEach-Object { "$($_.Hash) $(Split-Path $_.Path -Leaf)" }
Set-Location $env:RUNNER_TEMP
if ((Get-FileHash source.tar.gz).Hash -ne '809c73022dfbda5dc7c6c6908cb838d59cbbace61c02f4e6b5cbf0b3c456ca03') {
    throw 'Unreviewed source'
}
if (Test-Path openssl-3.5.10) { throw 'Expected clean source directory' }
tar -xzf source.tar.gz
Set-Location openssl-3.5.10
$env:PERL5LIB = (Resolve-Path 'external/perl/Text-Template-1.56/lib').Path
$env:PERL5OPT = $null
$env:OPENSSL_CONF = $null
$env:OPENSSL_MODULES = $null
$arch = [Runtime.InteropServices.RuntimeInformation]::OSArchitecture.ToString()
"image=$env:ImageOS release=$env:ImageVersion arch=$arch"
if ($IsWindows) {
    $vs = & "${env:ProgramFiles(x86)}\Microsoft Visual Studio\Installer\vswhere.exe" -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
    if (!$vs -or $arch -ne 'X64') { throw 'Expected x64 MSVC' }
    Import-Module "$vs\Common7\Tools\Microsoft.VisualStudio.DevShell.dll"
    Enter-VsDevShell -VsInstallPath $vs -SkipAutomaticLocation -DevCmdArguments '-arch=x64 -host_arch=x64'
    "MSVC=$env:VCToolsVersion SDK=$env:WindowsSDKVersion"
    if ((perl -e 'print $^O') -ne 'MSWin32') { throw 'Expected native Windows Perl' }
    $target = 'VC-WIN64A'
    Get-CimInstance Win32_Processor | Select-Object -ExpandProperty Name
} else {
    cc --version
    make --version
    if ($IsMacOS) {
        xcrun --show-sdk-version
        sysctl -n machdep.cpu.brand_string
        $target = if ($arch -eq 'Arm64') { 'darwin64-arm64-cc' } else { 'darwin64-x86_64-cc' }
    } else {
        lscpu | Select-String 'Model name'
        $target = 'linux-x86_64'
    }
}
perl -MText::Template -MTest::More -e 'die unless $Text::Template::VERSION eq q(1.56); print qq(Perl $^V Text::Template $Text::Template::VERSION Test::More $Test::More::VERSION\n)'
$flags = @('no-shared','no-module','no-dso','no-asm','no-comp','no-zlib','no-sock','no-docs')
"target=$target flags=$flags"
perl Configure $target @flags
if ($IsWindows) {
    nmake /nologo build_libs > build.log
    nmake /nologo 'test\evp_test.exe' >> build.log
    cl /nologo /O2 /MT /std:c11 /Iinclude $src libssl.lib libcrypto.lib advapi32.lib crypt32.lib user32.lib gdi32.lib psapi.lib /Fe:provider.exe
    $deps = dumpbin /dependents provider.exe
    $test = './test/evp_test.exe'
} else {
    make -j3 build_libs > build.log
    make -j3 test/evp_test >> build.log
    cc -O2 -Iinclude $src libssl.a libcrypto.a -pthread -o provider.exe
    $deps = if ($IsMacOS) { otool -L provider.exe } else { ldd provider.exe }
    $test = './test/evp_test'
}
$deps
if ($deps -match 'lib(ssl|crypto)|ws2_32') { throw 'Unexpected dynamic dependency' }
(Get-FileHash provider.exe).Hash
$env:EVP_TEST_EXTENDED = '1'
foreach ($case in 'kem_768_keygen','kem_768_encap','kem_768_decap','dsa_keygen','dsa_siggen','dsa_sigver','dsa_65_wycheproof_sign','dsa_65_wycheproof_verify') {
    $path = "test/recipes/30-test_evp_data/evppkey_ml_$case.txt"
    & $test $path *> vectors.log
    if ($LASTEXITCODE -ne 0 -or !(Select-String -Path vectors.log -Pattern '^\s*ok 1\b') -or (Select-String -Path vectors.log -Pattern 'not ok|#\s*skip(?:ped)?\b')) {
        throw "Vector check failed for $case"
    }
    "PASS $case"
}
