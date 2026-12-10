<#
.SYNOPSIS
  Compara los contratos OpenAPI con las rutas que los controladores exponen de verdad.

.DESCRIPTION
  Un contrato que ya no coincide con el código es peor que no tenerlo: promete
  endpoints que no existen y oculta los que sí. Este script lee las anotaciones
  @RequestMapping y @<Verbo>Mapping de cada controlador, las compara con la
  sección paths de su contrato, y falla si alguna ruta sobra o falta.

  Las rutas /health/* quedan fuera: son sondeos de la plataforma, no API pública.

.EXAMPLE
  pwsh ./infra/scripts/check-api-contracts.ps1
#>
[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'

$root = Resolve-Path (Join-Path $PSScriptRoot '..' '..')
$contractDir = Join-Path $root 'api/openapi'

$services = @(
  @{ Name = 'identity'; Contract = 'identity-v1.yaml'; Repo = 'repositories/sga-identity-service'; Prefix = '/v1/identity' }
  @{ Name = 'people';   Contract = 'people-v1.yaml';   Repo = 'repositories/sga-people-service';   Prefix = '/v1/people' }
  @{ Name = 'academic'; Contract = 'academic-v1.yaml'; Repo = 'repositories/sga-academic-service'; Prefix = '/v1/academic' }
)

function Test-FlowBalance {
  <#
    Los contratos usan YAML en estilo de flujo ({ clave: valor }) para las respuestas
    cortas. Una llave sin cerrar deja el archivo sin parsear, y eso pasa inadvertido
    mientras nadie lo cargue. Esta comprobación no necesita un parser de YAML.
  #>
  param([string]$ContractPath)

  $bad = @()
  $lineNumber = 0
  foreach ($line in Get-Content -Path $ContractPath) {
    $lineNumber++
    $quote = $null
    $outside = [System.Text.StringBuilder]::new()
    foreach ($ch in $line.ToCharArray()) {
      if ($quote) { if ($ch -eq $quote) { $quote = $null }; continue }
      if ($ch -eq "'" -or $ch -eq '"') { $quote = $ch; continue }
      $null = $outside.Append($ch)
    }
    $text = $outside.ToString()
    $braces = ($text.ToCharArray() | Where-Object { $_ -eq '{' }).Count - ($text.ToCharArray() | Where-Object { $_ -eq '}' }).Count
    $brackets = ($text.ToCharArray() | Where-Object { $_ -eq '[' }).Count - ($text.ToCharArray() | Where-Object { $_ -eq ']' }).Count
    if ($braces -ne 0 -or $brackets -ne 0) { $bad += "línea $lineNumber (llaves $braces, corchetes $brackets)" }
  }
  return $bad
}

function Get-ControllerRoutes {
  param([string]$RepoPath, [string]$Prefix)

  $routes = [System.Collections.Generic.HashSet[string]]::new()
  $files = Get-ChildItem -Path $RepoPath -Filter '*Controller.java' -Recurse -File

  foreach ($file in $files) {
    $text = Get-Content -Path $file.FullName -Raw
    $base = ''
    $baseMatch = [regex]::Match($text, '@RequestMapping\("([^"]+)"\)')
    if ($baseMatch.Success) { $base = $baseMatch.Groups[1].Value }

    foreach ($m in [regex]::Matches($text, '@(Get|Post|Patch|Put|Delete)Mapping(?:\("([^"]*)"\))?')) {
      $path = $base + $m.Groups[2].Value
      if ($path -like '/health/*') { continue }
      if (-not $path.StartsWith($Prefix)) { continue }

      # El contrato declara las rutas relativas a su `servers.url`, que es el prefijo.
      $relative = $path.Substring($Prefix.Length)
      if ([string]::IsNullOrEmpty($relative)) { $relative = '/' }
      $null = $routes.Add($relative)
    }
  }
  return $routes
}

function Get-ContractRoutes {
  param([string]$ContractPath)

  $routes = [System.Collections.Generic.HashSet[string]]::new()
  $inPaths = $false

  foreach ($line in Get-Content -Path $ContractPath) {
    if ($line -match '^paths:') { $inPaths = $true; continue }
    if ($inPaths -and $line -match '^\S') { $inPaths = $false }
    if (-not $inPaths) { continue }
    $m = [regex]::Match($line, '^  (/\S*):\s*$')
    if ($m.Success) { $null = $routes.Add($m.Groups[1].Value) }
  }
  return $routes
}

$problems = @()

foreach ($service in $services) {
  $contractPath = Join-Path $contractDir $service.Contract
  $repoPath = Join-Path $root $service.Repo

  if (-not (Test-Path $contractPath)) { $problems += "$($service.Name): falta el contrato $($service.Contract)"; continue }
  if (-not (Test-Path $repoPath)) { $problems += "$($service.Name): falta el repositorio $($service.Repo)"; continue }

  foreach ($bad in Test-FlowBalance -ContractPath $contractPath) {
    $problems += "$($service.Name): $($service.Contract) tiene YAML de flujo sin cerrar en $bad"
  }

  $code = Get-ControllerRoutes -RepoPath $repoPath -Prefix $service.Prefix
  $contract = Get-ContractRoutes -ContractPath $contractPath

  $missing = @($code | Where-Object { -not $contract.Contains($_) } | Sort-Object)
  $extra = @($contract | Where-Object { -not $code.Contains($_) } | Sort-Object)

  Write-Host "$($service.Name): $($code.Count) rutas en el código, $($contract.Count) en el contrato"

  foreach ($route in $missing) { $problems += "$($service.Name): $($service.Prefix)$route existe en el código y no está en $($service.Contract)" }
  foreach ($route in $extra) { $problems += "$($service.Name): $($service.Contract) documenta $($service.Prefix)$route, que ningún controlador expone" }
}

if ($problems.Count -gt 0) {
  Write-Host ''
  Write-Host "Los contratos no coinciden con el código ($($problems.Count) diferencias):" -ForegroundColor Red
  foreach ($problem in $problems) { Write-Host "  - $problem" }
  exit 1
}

Write-Host ''
Write-Host 'Los contratos OpenAPI coinciden con las rutas de los controladores.' -ForegroundColor Green
