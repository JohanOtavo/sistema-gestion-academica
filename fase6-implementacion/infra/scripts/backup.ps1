[CmdletBinding()]
param(
    [ValidateSet('Backup', 'Restore')]
    [string] $Action = 'Backup',
    [string] $BackupPath,
    [string] $EnvFile = (Join-Path (Join-Path $PSScriptRoot '..\..') '.env'),
    [string] $ComposeFile = (Join-Path (Join-Path $PSScriptRoot '..') 'compose.spring.yaml'),
    [string] $Confirmation,
    [string] $S3Uri,
    [string] $KmsKeyId
)

$ErrorActionPreference = 'Stop'
$composeFile = (Resolve-Path $ComposeFile).Path
$envPath = [System.IO.Path]::GetFullPath($EnvFile)
$databases = @('sga_identity', 'sga_people', 'sga_academic')

function Invoke-Compose {
    param([string[]] $Arguments)
    & docker compose --env-file $envPath -f $composeFile @Arguments | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "docker compose falló (código $LASTEXITCODE)." }
}

function Invoke-Docker {
    param([string[]] $Arguments)
    & docker @Arguments | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "docker falló (código $LASTEXITCODE)." }
}

if (-not (Test-Path -LiteralPath $envPath -PathType Leaf)) {
    throw "No se encontró el archivo de entorno: $envPath. Copia .env.example a .env y completa sus valores."
}

$containerId = (& docker compose --env-file $envPath -f $composeFile ps -q postgres).Trim()
if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace($containerId)) {
    throw 'No se encontró el contenedor PostgreSQL. Levanta primero la pila Spring con Docker Compose.'
}

if ($Action -eq 'Backup') {
    if (-not [string]::IsNullOrWhiteSpace($S3Uri)) {
        if ($S3Uri -notmatch '^s3://[^/]+(?:/[^\s]*)?$' -or [string]::IsNullOrWhiteSpace($KmsKeyId)) {
            throw 'Para publicar el respaldo en S3 indica un URI s3:// válido y un ID de clave KMS.'
        }
        if (-not (Get-Command aws -ErrorAction SilentlyContinue)) {
            throw 'No se encontró AWS CLI. Instálalo y configura autenticación mediante IAM antes de publicar el respaldo.'
        }
    }
    $stamp = [DateTime]::UtcNow.ToString('yyyyMMdd-HHmmssZ')
    if ([string]::IsNullOrWhiteSpace($BackupPath)) {
        $BackupPath = Join-Path $PSScriptRoot "..\backups\$stamp"
    }
    $target = [System.IO.Path]::GetFullPath($BackupPath)
    New-Item -ItemType Directory -Path $target -Force | Out-Null
    $manifest = [ordered]@{ createdAtUtc = [DateTime]::UtcNow.ToString('o'); format = 'PostgreSQL custom'; databases = @() }

    foreach ($database in $databases) {
        $fileName = "$database.dump"
        $containerPath = "/tmp/sga-$stamp-$fileName"
        $dumpCommand = 'PGPASSWORD="$POSTGRES_PASSWORD" pg_dump -U sga_admin -Fc ' + $database + " > '$containerPath'"
        Invoke-Compose @('exec', '-T', 'postgres', 'sh', '-c', $dumpCommand)
        try {
            Invoke-Docker @('cp', "${containerId}:$containerPath", (Join-Path $target $fileName))
        } finally {
            Invoke-Compose @('exec', '-T', 'postgres', 'rm', '-f', $containerPath)
        }
        $hash = (Get-FileHash -LiteralPath (Join-Path $target $fileName) -Algorithm SHA256).Hash
        $manifest.databases += [ordered]@{ name = $database; file = $fileName; sha256 = $hash }
    }

    $manifest | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath (Join-Path $target 'manifest.json') -Encoding utf8
    Write-Output "Respaldo creado en: $target"
    if (-not [string]::IsNullOrWhiteSpace($S3Uri)) {
        $remoteTarget = "$($S3Uri.TrimEnd('/'))/$stamp"
        & aws s3 sync $target $remoteTarget --sse aws:kms --sse-kms-key-id $KmsKeyId --only-show-errors
        if ($LASTEXITCODE -ne 0) { throw 'No fue posible cargar el respaldo cifrado en el destino S3.' }
        Write-Output "Respaldo cifrado sincronizado en: $remoteTarget"
    } else {
        Write-Output 'Guarda esta carpeta en almacenamiento cifrado y fuera del equipo de desarrollo.'
    }
    exit 0
}

if ([string]::IsNullOrWhiteSpace($BackupPath)) { throw 'Para restaurar indica -BackupPath como carpeta local de respaldo o directorio temporal.' }
if (-not [string]::IsNullOrWhiteSpace($S3Uri)) {
    if ($S3Uri -notmatch '^s3://[^/]+(?:/[^\s]*)?$') { throw 'Para descargar el respaldo indica un URI s3:// válido para una sola carpeta de respaldo.' }
    if (-not (Get-Command aws -ErrorAction SilentlyContinue)) {
        throw 'No se encontró AWS CLI. Instálalo y configura autenticación IAM con permisos de lectura y descifrado KMS.'
    }
    $restorePath = [System.IO.Path]::GetFullPath($BackupPath)
    New-Item -ItemType Directory -Path $restorePath -Force | Out-Null
    & aws s3 sync $S3Uri $restorePath --only-show-errors
    if ($LASTEXITCODE -ne 0) { throw 'No fue posible descargar el respaldo. No se modificaron las bases.' }
} else {
    $restorePath = (Resolve-Path $BackupPath).Path
}
$manifestPath = Join-Path $restorePath 'manifest.json'
if (-not (Test-Path -LiteralPath $manifestPath -PathType Leaf)) { throw 'La carpeta no contiene manifest.json.' }
$manifest = Get-Content -LiteralPath $manifestPath -Raw | ConvertFrom-Json
foreach ($database in $databases) {
    $entry = $manifest.databases | Where-Object name -EQ $database | Select-Object -First 1
    if (-not $entry) { throw "El respaldo no incluye la base $database." }
    $dump = Join-Path $restorePath $entry.file
    if (-not (Test-Path -LiteralPath $dump -PathType Leaf)) { throw "Falta el archivo $($entry.file)." }
    $actualHash = (Get-FileHash -LiteralPath $dump -Algorithm SHA256).Hash
    if ($actualHash -ne $entry.sha256) { throw "No coincide el SHA-256 de $($entry.file); se cancela la restauración." }
}

Write-Warning 'La restauración reemplazará los datos actuales de las tres bases de Fase 6.'
$restoreConfirmation = $Confirmation
if ([string]::IsNullOrEmpty($restoreConfirmation)) {
    $restoreConfirmation = Read-Host 'Escribe RESTAURAR para continuar'
}
if ($restoreConfirmation -cne 'RESTAURAR') { throw 'Restauración cancelada.' }

foreach ($database in $databases) {
    $entry = $manifest.databases | Where-Object name -EQ $database | Select-Object -First 1
    $containerPath = "/tmp/sga-restore-$database.dump"
    Invoke-Docker @('cp', (Join-Path $restorePath $entry.file), "${containerId}:$containerPath")
    try {
        $restoreCommand = 'PGPASSWORD="$POSTGRES_PASSWORD" pg_restore --clean --if-exists --no-owner -U sga_admin --role ' + $database + ' -d ' + $database + ' ' + $containerPath
        Invoke-Compose @('exec', '-T', 'postgres', 'sh', '-c', $restoreCommand)
    } finally {
        Invoke-Compose @('exec', '-T', 'postgres', 'rm', '-f', $containerPath)
    }
}

Write-Output 'Restauración completada. Revisa el estado de los servicios y las migraciones.'
