param(
  [Parameter(Mandatory = $true)][int]$ProcessId
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version 2
$Title = 'Agent Privacy Broker design preview'
$preview = Get-Process -Id $ProcessId
if ($preview.ProcessName -ne 'apb-desktop' -or $preview.MainWindowTitle -ne $Title) { throw 'Expected the preview process' }

Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
Add-Type -AssemblyName System.Windows.Forms
Add-Type -Namespace Apb -Name Native -MemberDefinition @'
[System.Runtime.InteropServices.DllImport("user32.dll")] public static extern System.IntPtr GetForegroundWindow();
[System.Runtime.InteropServices.DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(System.IntPtr hWnd, out uint processId);
[System.Runtime.InteropServices.DllImport("user32.dll")] public static extern bool SetForegroundWindow(System.IntPtr hWnd);
'@

$expected = @('Overview', 'Setup', 'Vault', 'Clients', 'Audit', 'Policy', 'Settings')
$timeoutMs = 3000
$stepMs = 100
$ae = [System.Windows.Automation.AutomationElement]
$tree = [System.Windows.Automation.TreeScope]

function Fail([string]$reason) {
  [Console]::Error.WriteLine('keyboard smoke failed: ' + $reason)
  exit 1
}

function Wait-For([scriptblock]$probe) {
  $deadline = [DateTime]::UtcNow.AddMilliseconds($timeoutMs)
  do {
    $value = & $probe
    if ($value) { return $value }
    Start-Sleep -Milliseconds $stepMs
  } while ([DateTime]::UtcNow -lt $deadline)
  return $null
}

function Find-Window {
  $both = [System.Windows.Automation.AndCondition]::new([System.Windows.Automation.Condition[]]@(
    [System.Windows.Automation.PropertyCondition]::new($ae::ProcessIdProperty, $ProcessId)
    [System.Windows.Automation.PropertyCondition]::new($ae::NameProperty, $Title)
    [System.Windows.Automation.PropertyCondition]::new($ae::ControlTypeProperty, [System.Windows.Automation.ControlType]::Window)
  ))
  $found = $ae::RootElement.FindAll($tree::Children, $both)
  if ($found.Count -eq 1) { return $found[0] }
  return $null
}

function Test-Foreground([int]$handle) {
  $fg = [Apb.Native]::GetForegroundWindow()
  if ($fg -eq [IntPtr]::Zero -or $fg.ToInt64() -ne $handle) { return $false }
  $owner = [uint32]0
  [void][Apb.Native]::GetWindowThreadProcessId($fg, [ref]$owner)
  return ([int]$owner -eq $ProcessId)
}

function Get-FocusInApp([int]$handle) {
  try { $focus = $ae::FocusedElement } catch { return $null }
  if ($null -eq $focus) { return $null }
  $walker = [System.Windows.Automation.TreeWalker]::ControlViewWalker
  $node = $focus
  for ($depth = 0; $depth -lt 64 -and $null -ne $node; $depth++) {
    if ($node.Current.NativeWindowHandle -eq $handle) { return $focus }
    $node = $walker.GetParent($node)
  }
  return $null
}

function Send-Key([string]$keys, [int]$handle) {
  if (-not (Test-Foreground $handle)) { Fail 'preview window is not the foreground window' }
  [System.Windows.Forms.SendKeys]::SendWait($keys)
}

function Test-Button($element, [string]$name) {
  return ($null -ne $element -and
    $element.Current.ControlType -eq [System.Windows.Automation.ControlType]::Button -and
    $element.Current.Name -eq $name)
}

$window = Wait-For { Find-Window }
if ($null -eq $window) { Fail 'preview window not found' }
$handle = [int]$window.Current.NativeWindowHandle
if ($handle -eq 0) { Fail 'preview window has no handle' }
if ($window.Current.IsOffscreen) { Fail 'preview window is offscreen' }

[void][Apb.Native]::SetForegroundWindow([IntPtr]$handle)
if (-not (Wait-For { Test-Foreground $handle })) {
  $documents = $window.FindAll($tree::Descendants, [System.Windows.Automation.PropertyCondition]::new(
    $ae::ControlTypeProperty, [System.Windows.Automation.ControlType]::Document
  ))
  if ($documents.Count -ne 1) { Fail 'expected one preview document for keyboard focus' }
  $documents[0].SetFocus()
  if (-not (Wait-For { Test-Foreground $handle })) { Fail 'preview window did not become the foreground window' }
  Write-Output 'preview document acquired foreground focus'
}

$reached = $false
for ($attempt = 0; $attempt -lt 3 -and -not $reached; $attempt++) {
  Send-Key '{TAB}' $handle
  $reached = [bool](Wait-For { Test-Button (Get-FocusInApp $handle) $expected[0] })
  if (-not $reached) {
    $stray = Get-FocusInApp $handle
    if ($null -ne $stray -and $stray.Current.ControlType -eq [System.Windows.Automation.ControlType]::Button -and $expected -contains $stray.Current.Name) {
      Fail 'focus entered navigation out of order'
    }
  }
}
if (-not $reached) { Fail 'first navigation button not reachable by Tab' }

for ($i = 1; $i -lt $expected.Count; $i++) {
  $name = $expected[$i]
  Send-Key '{TAB}' $handle
  if (-not (Wait-For { Test-Button (Get-FocusInApp $handle) $name })) { Fail ('navigation button ' + ($i + 1) + ' of ' + $expected.Count + ' not focused in order') }
}

function Invoke-NavigationKey([string]$keys, [string]$target) {
  Send-Key $keys $handle
  $moved = Wait-For {
    $focus = Get-FocusInApp $handle
    $null -ne $focus -and
      $focus.Current.ControlType -ne [System.Windows.Automation.ControlType]::Button -and
      $focus.Current.Name -eq $target
  }
  if (-not $moved) { Fail ('heading did not take focus on ' + $target) }
}

Invoke-NavigationKey '{ENTER}' $expected[-1]
foreach ($i in -1, -2) {
  Send-Key '+{TAB}' $handle
  if (-not (Wait-For { Test-Button (Get-FocusInApp $handle) $expected[$i] })) { Fail 'reverse Tab order failed' }
}
Invoke-NavigationKey ' ' $expected[-2]

Write-Output 'keyboard smoke passed: 7 navigation buttons, Tab and Shift+Tab order, Enter and Space moved heading focus'
