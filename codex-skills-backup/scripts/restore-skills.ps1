param(
    [switch]$WhatIf
)

$ErrorActionPreference = "Stop"

$backupRoot = Split-Path -Parent $PSScriptRoot
$targets = @(
    @{
        Source = Join-Path $backupRoot "codex-skills"
        Destination = Join-Path $env:USERPROFILE ".codex\skills"
        Label = "Codex skills"
    },
    @{
        Source = Join-Path $backupRoot "agent-skills"
        Destination = Join-Path $env:USERPROFILE ".agents\skills"
        Label = "Agent skills"
    }
)

foreach ($target in $targets) {
    if (-not (Test-Path -LiteralPath $target.Source)) {
        Write-Warning "Skipped $($target.Label): backup folder not found: $($target.Source)"
        continue
    }

    if ($WhatIf) {
        Write-Host "[WhatIf] Would copy $($target.Label) from $($target.Source) to $($target.Destination)"
        continue
    }

    New-Item -ItemType Directory -Force -Path $target.Destination | Out-Null
    Copy-Item -Path (Join-Path $target.Source "*") -Destination $target.Destination -Recurse -Force
    Write-Host "Restored $($target.Label) to $($target.Destination)"
}

Write-Host "Done. Restart Codex after restoring skills so it can reload the skill list."
