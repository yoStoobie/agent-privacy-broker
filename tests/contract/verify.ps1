$ErrorActionPreference = 'Stop'
$root = Join-Path $PSScriptRoot '../../schemas/v1'
$examples = Get-Content (Join-Path $root 'examples.json') -Raw | ConvertFrom-Json -AsHashtable
$schemas = @{}
$checks = 0

function Assert-ContractCase($name, $value, $expected, $label) {
    $json = ConvertTo-Json -InputObject $value -Compress -Depth 8
    $valid = Test-Json -Json $json -Schema $schemas[$name] -ErrorAction SilentlyContinue
    if ($valid -ne $expected) { throw "Contract failed: $name $label" }
    $script:checks++
}

if ($examples.Count -ne 3) { throw 'Unexpected example groups' }
foreach ($name in 'request', 'capabilities', 'status') {
    $schemas[$name] = Get-Content (Join-Path $root "$name.schema.json") -Raw
    if (!$examples[$name].Count) { throw "Missing $name examples" }
    foreach ($sample in $examples[$name]) {
        Assert-ContractCase $name $sample $true 'example'
        Assert-ContractCase $name ($sample + @{ extra = 'synthetic' }) $false 'extra field'
        foreach ($key in $sample.Keys) {
            $copy = @{} + $sample
            $copy.Remove($key)
            Assert-ContractCase $name $copy $false 'missing field'
            $copy[$key] = 1
            Assert-ContractCase $name $copy $false 'wrong type'
            $copy[$key] = 'x' * 256
            Assert-ContractCase $name $copy $false 'overlength'
        }
        $copy = @{} + $sample
        $copy.protocol_version = '2'
        Assert-ContractCase $name $copy $false 'unsupported version'
    }
}

$intent = $examples.request[1]
$marker = 'SYNTHETIC-' + [guid]::NewGuid().ToString('N')
foreach ($key in 'value', 'url', 'selector', 'client_id', 'identity', 'headers', 'session_handle', 'approval', 'request_id') {
    Assert-ContractCase request ($intent + @{ $key = $marker }) $false 'forbidden input'
}
foreach ($method in 'approve_operation', 'read_secret', 'request_operation') {
    Assert-ContractCase request @{ protocol_version = '1'; method = $method } $false 'unsupported or incomplete method'
}
foreach ($bad in @(
    @{ target_id = 'https://fixture.invalid' },
    @{ reference_id = $marker },
    @{ purpose = '#fictional-field' },
    @{ purpose = $marker },
    @{ operation_id = 'fixture.api.check' },
    @{ target_id = 'fixture.api' },
    @{ idempotency_key = 'demo-' + ('a' * 33) },
    @{ idempotency_key = "demo-001`n" }
)) {
    $copy = @{} + $intent
    foreach ($key in $bad.Keys) { $copy[$key] = $bad[$key] }
    Assert-ContractCase request $copy $false 'invalid fixture intent'
}

$catalog = $examples.capabilities[1]
$first = $catalog.capabilities[0]
Assert-ContractCase capabilities @{ protocol_version = '1'; capabilities = @($first, $first) } $false 'duplicate'
Assert-ContractCase capabilities @{ protocol_version = '1'; capabilities = @(($first + @{ value = $marker })) } $false 'nested value'

$pending = $examples.status[0]
$receipt = $examples.status[3]
Assert-ContractCase status ($pending + @{ receipt_id = 'audit_01' }) $false 'premature receipt'
Assert-ContractCase status ($receipt + @{ error = $marker }) $false 'downstream error'
Assert-ContractCase status ($receipt + @{ receipt = $pending }) $false 'nested status'
foreach ($sample in $examples.status) {
    $copy = @{} + $sample
    $copy.state = 'unregistered'
    Assert-ContractCase status $copy $false 'unknown state'
    $copy = @{} + $sample
    $copy.request_id = 'req_' + ('a' * 33)
    Assert-ContractCase status $copy $false 'oversized ID'
    if ($sample.receipt_id) {
        foreach ($other in $examples.status) {
            if ($sample.state -eq $other.state) { continue }
            $copy = @{} + $sample
            $copy.state = $other.state
            Assert-ContractCase status $copy $false 'mismatched terminal receipt'
        }
    }
}
Write-Output "Contract checks passed ($checks)"
