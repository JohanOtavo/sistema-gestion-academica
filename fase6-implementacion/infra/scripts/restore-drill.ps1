[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$project = "sga-restore-drill-$([guid]::NewGuid().ToString('N'))"
$tempRoot = Join-Path ([System.IO.Path]::GetTempPath()) $project
$composeFile = Join-Path (Join-Path $PSScriptRoot '..') "$project.yaml"
$envFile = Join-Path $tempRoot '.env'
$backupPath = Join-Path $tempRoot 'backup'
$backupScript = Join-Path $PSScriptRoot 'backup.ps1'
$databases = @('sga_identity', 'sga_people', 'sga_academic')
$composePrefix = @('--env-file', $envFile, '-f', $composeFile)

New-Item -ItemType Directory -Path $tempRoot | Out-Null
$passwords = 1..4 | ForEach-Object { [guid]::NewGuid().ToString('N') }
@"
name: $project
services:
  postgres:
    image: postgres:16.16-alpine
    environment:
      POSTGRES_USER: sga_admin
      POSTGRES_PASSWORD: $($passwords[0])
      POSTGRES_DB: postgres
      IDENTITY_DB_PASSWORD: $($passwords[1])
      PEOPLE_DB_PASSWORD: $($passwords[2])
      ACADEMIC_DB_PASSWORD: $($passwords[3])
    volumes:
      - restore_drill_data:/var/lib/postgresql/data
      - ./postgres/init:/docker-entrypoint-initdb.d:ro
    healthcheck:
      test: ["CMD", "pg_isready", "-U", "sga_admin", "-d", "postgres"]
      interval: 3s
      timeout: 2s
      retries: 20
volumes:
  restore_drill_data:
"@ | Set-Content -LiteralPath $composeFile -Encoding utf8
Set-Content -LiteralPath $envFile -Value '' -Encoding ascii

try {
    & docker compose @composePrefix up -d --wait
    if ($LASTEXITCODE -ne 0) { throw 'No inició PostgreSQL para el ensayo aislado.' }

    foreach ($database in $databases) {
        $seed = "CREATE TABLE acceptance_probe (value text NOT NULL); INSERT INTO acceptance_probe(value) VALUES ('original');"
        & docker compose @composePrefix exec -T postgres psql -U sga_admin -d $database -v ON_ERROR_STOP=1 -c $seed | Out-Null
        if ($LASTEXITCODE -ne 0) { throw "No se pudo preparar la base $database." }
    }

    & $backupScript -Action Backup -BackupPath $backupPath -EnvFile $envFile -ComposeFile $composeFile | Out-Null
    foreach ($database in $databases) {
        & docker compose @composePrefix exec -T postgres psql -U sga_admin -d $database -v ON_ERROR_STOP=1 -c "UPDATE acceptance_probe SET value='mutated';" | Out-Null
        if ($LASTEXITCODE -ne 0) { throw "No se pudo preparar el cambio de ensayo en $database." }
    }

    $tamperedPath = Join-Path $tempRoot 'tampered-backup'
    Copy-Item -LiteralPath $backupPath -Destination $tamperedPath -Recurse
    Set-Content -LiteralPath (Join-Path $tamperedPath 'sga_identity.dump') -Value 'tampered' -Encoding ascii
    $tamperRejected = $false
    try {
        & $backupScript -Action Restore -BackupPath $tamperedPath -EnvFile $envFile -ComposeFile $composeFile -Confirmation RESTAURAR 2>$null | Out-Null
    } catch { $tamperRejected = $true }
    if (-not $tamperRejected) { throw 'El respaldo alterado no fue rechazado por SHA-256.' }

    $interruptedPath = Join-Path $tempRoot 'interrupted-backup'
    Copy-Item -LiteralPath $backupPath -Destination $interruptedPath -Recurse
    $brokenDump = Join-Path $interruptedPath 'sga_people.dump'
    Set-Content -LiteralPath $brokenDump -Value 'invalid PostgreSQL archive' -Encoding ascii
    $interruptedManifestPath = Join-Path $interruptedPath 'manifest.json'
    $interruptedManifest = Get-Content -LiteralPath $interruptedManifestPath -Raw | ConvertFrom-Json
    $peopleEntry = $interruptedManifest.databases | Where-Object name -EQ 'sga_people' | Select-Object -First 1
    $peopleEntry.sha256 = (Get-FileHash -LiteralPath $brokenDump -Algorithm SHA256).Hash
    $interruptedManifest | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath $interruptedManifestPath -Encoding utf8
    $restoreInterrupted = $false
    try {
        & $backupScript -Action Restore -BackupPath $interruptedPath -EnvFile $envFile -ComposeFile $composeFile -Confirmation RESTAURAR 2>$null | Out-Null
    } catch { $restoreInterrupted = $true }
    if (-not $restoreInterrupted) { throw 'El ensayo no provocó la interrupción prevista durante la restauración.' }
    $firstDatabase = (& docker compose @composePrefix exec -T postgres psql -U sga_admin -d sga_identity -Atc 'SELECT value FROM acceptance_probe LIMIT 1').Trim()
    $secondDatabase = (& docker compose @composePrefix exec -T postgres psql -U sga_admin -d sga_people -Atc 'SELECT value FROM acceptance_probe LIMIT 1').Trim()
    if ($firstDatabase -ne 'original' -or $secondDatabase -ne 'mutated') {
        throw 'El ensayo no confirmó el estado parcial esperado tras interrumpir la segunda base.'
    }

    & $backupScript -Action Restore -BackupPath $backupPath -EnvFile $envFile -ComposeFile $composeFile -Confirmation RESTAURAR | Out-Null
    foreach ($database in $databases) {
        $actual = (& docker compose @composePrefix exec -T postgres psql -U sga_admin -d $database -Atc 'SELECT value FROM acceptance_probe LIMIT 1').Trim()
        if ($LASTEXITCODE -ne 0 -or $actual -ne 'original') { throw "La restauración no recuperó los datos de $database." }
    }

    Write-Output 'DRILL_OK: se detectó integridad alterada, se simuló una falla tras la primera base y el reintento recuperó las tres bases.'
} finally {
    & docker compose @composePrefix down -v --remove-orphans 2>$null | Out-Null
    $resolvedTemp = [System.IO.Path]::GetFullPath($tempRoot)
    $resolvedBase = [System.IO.Path]::GetFullPath([System.IO.Path]::GetTempPath()).TrimEnd([System.IO.Path]::DirectorySeparatorChar) + [System.IO.Path]::DirectorySeparatorChar
    $isOwnedTemp = ($resolvedTemp.StartsWith($resolvedBase, [System.StringComparison]::OrdinalIgnoreCase) -and
        (Split-Path $resolvedTemp -Leaf).StartsWith('sga-restore-drill-'))
    if ($isOwnedTemp) { Remove-Item -LiteralPath $resolvedTemp -Recurse -Force -ErrorAction SilentlyContinue }
    if ((Split-Path -Leaf $composeFile).StartsWith('sga-restore-drill-')) { Remove-Item -LiteralPath $composeFile -Force -ErrorAction SilentlyContinue }
}
