[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$project = "sga-acceptance-$([guid]::NewGuid().ToString('N'))"
$tempRoot = Join-Path ([System.IO.Path]::GetTempPath()) $project
$composeFile = Join-Path (Join-Path $PSScriptRoot '..') 'compose.spring.yaml'
$envFile = Join-Path $tempRoot '.env'
$null = New-Item -ItemType Directory -Path $tempRoot
$secrets = 1..7 | ForEach-Object { [guid]::NewGuid().ToString('N') }
$adminEmail = "acceptance-$([guid]::NewGuid().ToString('N').Substring(0, 12))@example.invalid"
$adminPassword = $secrets[0]
$adminPersonId = [guid]::NewGuid().ToString('N')
$apiPort = 18081
$webPort = 18089
$dbPort = 15434
$origin = "http://localhost:$webPort"
$apiBase = "$origin/api/v1"

@"
POSTGRES_ADMIN_PASSWORD=$($secrets[1])
IDENTITY_DB_PASSWORD=$($secrets[2])
PEOPLE_DB_PASSWORD=$($secrets[3])
ACADEMIC_DB_PASSWORD=$($secrets[4])
BOOTSTRAP_ADMIN_EMAIL=$adminEmail
BOOTSTRAP_ADMIN_PASSWORD=$adminPassword
BOOTSTRAP_ADMIN_PERSON_ID=$adminPersonId
SERVICE_API_TOKEN=$($secrets[5])$($secrets[6])
SPRING_POSTGRES_PORT=$dbPort
SPRING_API_PORT=$apiPort
SPRING_WEB_PORT=$webPort
SPRING_APP_PUBLIC_URL=$origin
"@ | Set-Content -LiteralPath $envFile -Encoding ascii

$composeArgs = @('--parallel', '1', '--project-name', $project, '--env-file', $envFile, '-f', $composeFile)
$handler = [System.Net.Http.HttpClientHandler]::new()
$cookieJar = [System.Net.CookieContainer]::new()
$handler.CookieContainer = $cookieJar
$http = [System.Net.Http.HttpClient]::new($handler)

function Invoke-SgaApi {
    param([string] $Path, [string] $Method = 'GET', $Body, [string] $CsrfToken, [string] $IdempotencyKey)
    $request = [System.Net.Http.HttpRequestMessage]::new([System.Net.Http.HttpMethod]::new($Method), "$apiBase$Path")
    $request.Headers.TryAddWithoutValidation('Origin', $origin) | Out-Null
    if (-not [string]::IsNullOrWhiteSpace($CsrfToken)) { $request.Headers.TryAddWithoutValidation('X-CSRF-Token', $CsrfToken) | Out-Null }
    if (-not [string]::IsNullOrWhiteSpace($IdempotencyKey)) { $request.Headers.TryAddWithoutValidation('Idempotency-Key', $IdempotencyKey) | Out-Null }
    if ($null -ne $Body) {
        $json = ConvertTo-Json -InputObject $Body -Depth 8 -Compress
        $request.Content = [System.Net.Http.StringContent]::new($json, [System.Text.Encoding]::UTF8, 'application/json')
    }
    $response = $http.SendAsync($request).GetAwaiter().GetResult()
    $content = $response.Content.ReadAsStringAsync().GetAwaiter().GetResult()
    return [pscustomobject]@{ Status = [int]$response.StatusCode; Content = $content }
}

# Debe coincidir con AuthenticationService.MAX_FAILED_ATTEMPTS.
$maxFailedAttempts = 10

function Assert-Status {
    param($Response, [int] $Expected, [string] $Check)
    if ($Response.Status -ne $Expected) { throw "${Check}: se esperaba HTTP $Expected y llegó $($Response.Status)." }
}

function Read-Json($Response) {
    if ([string]::IsNullOrWhiteSpace($Response.Content)) { return $null }
    return $Response.Content | ConvertFrom-Json
}

try {
    & docker compose @composeArgs up --build -d --wait --wait-timeout 900
    if ($LASTEXITCODE -ne 0) { throw 'La plataforma aislada no alcanzó estado saludable.' }

    $anonymous = Invoke-SgaApi -Path '/identity/accounts'
    Assert-Status $anonymous 401 'protección de cuentas sin sesión'

    $login = Invoke-SgaApi -Path '/identity/sessions' -Method POST -Body @{ email = $adminEmail; password = $adminPassword }
    Assert-Status $login 200 'inicio de sesión administrador'
    $session = Read-Json $login
    if ($session.role -ne 'ADMINISTRADOR' -or -not $session.csrfToken) { throw 'La sesión inicial no entrega rol administrador y token CSRF.' }
    $csrf = $session.csrfToken

    $missingCsrf = Invoke-SgaApi -Path '/people' -Method POST -Body @{}
    Assert-Status $missingCsrf 403 'protección CSRF en escrituras'

    $passwordChange = Invoke-SgaApi -Path '/identity/me/password' -Method PATCH -CsrfToken $csrf -Body @{ currentPassword = $adminPassword; newPassword = $secrets[0] + 'A' }
    Assert-Status $passwordChange 200 'cambio inicial de contraseña'
    $roles = Read-Json (Invoke-SgaApi -Path '/identity/roles')
    if ($roles.items.Count -ne 3) { throw 'El catálogo de roles no devolvió los tres roles esperados.' }

    $stamp = [guid]::NewGuid().ToString('N').Substring(0, 8)
    function New-Person([string] $Category, [string] $Suffix) {
        $body = @{ documentType = 'CC'; documentNumber = "90$stamp$Suffix"; firstNames = 'Prueba'; lastNames = "Aceptación $Suffix"; email = "sga-$stamp-$Suffix@example.invalid"; phone = $null; category = $Category }
        $response = Invoke-SgaApi -Path '/people' -Method POST -CsrfToken $csrf -Body $body
        Assert-Status $response 200 "crear persona $Suffix"
        return (Read-Json $response).personId
    }
    $studentOne = New-Person 'ESTUDIANTE' '01'
    $studentTwo = New-Person 'ESTUDIANTE' '02'
    $studentThree = New-Person 'ESTUDIANTE' '04'
    $teacher = New-Person 'DOCENTE' '03'
    $teacherDocument = "90${stamp}03"
    $teacherData = @{ documentType = 'CC'; documentNumber = $teacherDocument; firstNames = 'Prueba'; lastNames = 'Aceptación docente editada'; email = "sga-$stamp-03@example.invalid"; phone = $null; category = 'DOCENTE' }
    $personUpdate = Invoke-SgaApi -Path "/people/$teacher" -Method PATCH -CsrfToken $csrf -Body $teacherData
    Assert-Status $personUpdate 200 'actualizar persona'
    Assert-Status (Invoke-SgaApi -Path "/people/$teacher/status" -Method PATCH -CsrfToken $csrf -Body @{ status = 'INACTIVO' }) 200 'inactivar persona'
    Assert-Status (Invoke-SgaApi -Path "/people/$teacher/status" -Method PATCH -CsrfToken $csrf -Body @{ status = 'ACTIVO' }) 200 'reactivar persona'

    $accountResponse = Invoke-SgaApi -Path '/identity/accounts' -Method POST -CsrfToken $csrf -Body @{
        personId = $studentOne; email = "account-$stamp@example.invalid"; role = 'ESTUDIANTE'; temporaryPassword = 'Initial-Test-Password-2026'
    }
    Assert-Status $accountResponse 200 'crear cuenta'
    $createdAccount = Read-Json $accountResponse
    if (-not $createdAccount.accountId -or $createdAccount.mustChangePassword -ne $true) { throw 'El CRUD de cuentas no aplicó el cambio de contraseña inicial.' }
    $accountId = $createdAccount.accountId
    Assert-Status (Invoke-SgaApi -Path "/identity/accounts/$accountId/role" -Method PATCH -CsrfToken $csrf -Body @{ role = 'DOCENTE' }) 200 'cambio de rol de cuenta'
    Assert-Status (Invoke-SgaApi -Path "/identity/accounts/$accountId/status" -Method PATCH -CsrfToken $csrf -Body @{ status = 'INACTIVO' }) 200 'inactivación de cuenta'
    Assert-Status (Invoke-SgaApi -Path "/identity/accounts/$accountId/status" -Method PATCH -CsrfToken $csrf -Body @{ status = 'ACTIVO' }) 200 'reactivación de cuenta'
    Assert-Status (Invoke-SgaApi -Path "/identity/accounts/$accountId/role" -Method PATCH -CsrfToken $csrf -Body @{ role = 'ESTUDIANTE' }) 200 'restaurar rol de estudiante'

    $periodResponse = Invoke-SgaApi -Path '/academic/periods' -Method POST -CsrfToken $csrf -Body @{
        code = "T$stamp"; name = 'Período de aceptación'; startDate = (Get-Date).ToString('yyyy-MM-dd'); endDate = (Get-Date).AddDays(60).ToString('yyyy-MM-dd')
    }
    Assert-Status $periodResponse 201 'crear período'
    $period = Read-Json $periodResponse
    $periodId = $period.periodId
    Assert-Status (Invoke-SgaApi -Path "/academic/periods/$periodId/status" -Method PATCH -CsrfToken $csrf -Body @{ status = 'ACTIVO' }) 200 'activar período'
    $courseResponse = Invoke-SgaApi -Path '/academic/courses' -Method POST -CsrfToken $csrf -Body @{
        periodId = $periodId; teacherPersonId = $teacher; code = "C$stamp"; name = 'Curso de concurrencia'; credits = 3; capacity = 1
    }
    Assert-Status $courseResponse 201 'crear curso'
    $course = Read-Json $courseResponse
    $courseId = $course.courseId
    $courseUpdate = Invoke-SgaApi -Path "/academic/courses/$courseId" -Method PATCH -CsrfToken $csrf -Body @{
        periodId = $periodId; teacherPersonId = $teacher; code = "C$stamp"; name = 'Curso de aceptación'; credits = 3; capacity = 1
    }
    Assert-Status $courseUpdate 200 'actualizar curso'
    Assert-Status (Invoke-SgaApi -Path "/academic/courses/$courseId/status" -Method PATCH -CsrfToken $csrf -Body @{ status = 'DISPONIBLE' }) 200 'publicar curso'

    $otherCourseResponse = Invoke-SgaApi -Path '/academic/courses' -Method POST -CsrfToken $csrf -Body @{
        periodId = $periodId; teacherPersonId = $null; code = "X$stamp"; name = 'Curso sin docente asignado'; credits = 2; capacity = 20
    }
    Assert-Status $otherCourseResponse 201 'crear curso sin asignación'
    $otherCourse = Read-Json $otherCourseResponse
    Assert-Status (Invoke-SgaApi -Path "/academic/courses/$($otherCourse.courseId)/status" -Method PATCH -CsrfToken $csrf -Body @{ status = 'DISPONIBLE' }) 200 'publicar segundo curso'

    foreach ($user in @(
        @{ PersonId = $teacher; Email = "teacher-$stamp@example.invalid"; Role = 'DOCENTE' },
        @{ PersonId = $studentTwo; Email = "student-$stamp@example.invalid"; Role = 'ESTUDIANTE' },
        @{ PersonId = $studentThree; Email = "third-$stamp@example.invalid"; Role = 'ESTUDIANTE' }
    )) {
        $response = Invoke-SgaApi -Path '/identity/accounts' -Method POST -CsrfToken $csrf -Body @{
            personId = $user.PersonId; email = $user.Email; role = $user.Role; temporaryPassword = 'Initial-Test-Password-2026'
        }
        Assert-Status $response 200 "crear cuenta $($user.Role)"
    }

    $cookieHeader = ($cookieJar.GetCookies([uri]$origin) | ForEach-Object { $_.ToString() }) -join '; '
    if ([string]::IsNullOrWhiteSpace($cookieHeader)) { throw 'El cliente de aceptación no recibió la cookie de sesión HTTP-only.' }
    $enrollmentUrl = "$apiBase/academic/courses/$courseId/enrollments"
    $students = @($studentOne, $studentTwo)
    $results = @($students | ForEach-Object -Parallel {
        $idempotencyKey = "acceptance:$($using:courseId):$_"
        $headers = @{ Origin = $using:origin; Cookie = $using:cookieHeader; 'X-CSRF-Token' = $using:csrf; 'Idempotency-Key' = $idempotencyKey }
        $body = @{ studentPersonId = $_ } | ConvertTo-Json -Compress
        $response = Invoke-WebRequest -Uri $using:enrollmentUrl -Method POST -Headers $headers -ContentType 'application/json' -Body $body -SkipHttpErrorCheck
        $responseBody = if ([int]$response.StatusCode -eq 201) { $response.Content | ConvertFrom-Json } else { $null }
        [pscustomobject]@{ StudentId = [string]$_; Key = $idempotencyKey; Status = [int]$response.StatusCode; EnrollmentId = $responseBody.enrollmentId }
    } -ThrottleLimit 2)
    $statusCodes = @($results.Status | Sort-Object)
    if (($statusCodes -join ',') -ne '201,409') { throw "Cupo concurrente inconsistente: se recibieron HTTP $($statusCodes -join ',')." }
    $winner = $results | Where-Object Status -EQ 201 | Select-Object -First 1
    $loser = $results | Where-Object Status -EQ 409 | Select-Object -First 1
    $winnerStudent = $winner.StudentId
    $replayedEnrollment = Invoke-SgaApi -Path "/academic/courses/$courseId/enrollments" -Method POST -CsrfToken $csrf -IdempotencyKey $winner.Key -Body @{ studentPersonId = $winnerStudent }
    Assert-Status $replayedEnrollment 201 'reintentar matrícula con la misma clave'
    if ((Read-Json $replayedEnrollment).enrollmentId -ne $winner.EnrollmentId) { throw 'El reintento idempotente no devolvió la matrícula original.' }
    $reusedKey = Invoke-SgaApi -Path "/academic/courses/$courseId/enrollments" -Method POST -CsrfToken $csrf -IdempotencyKey $winner.Key -Body @{ studentPersonId = $loser.StudentId }
    Assert-Status $reusedKey 409 'rechazar clave idempotente con otro contenido'
    if ($reusedKey.Content -notmatch 'IDEMPOTENCY_KEY_REUSED') { throw 'La clave reutilizada no informó el conflicto esperado.' }
    $roster = Read-Json (Invoke-SgaApi -Path "/academic/courses/$courseId/enrollments")
    if ($roster.items.Count -ne 1 -or $roster.items[0].status -ne 'ACTIVA') { throw 'La lista de clase no preservó el cupo único.' }
    $enrollmentId = $roster.items[0].enrollmentId
    $secondEnrollmentResponse = Invoke-SgaApi -Path "/academic/courses/$($otherCourse.courseId)/enrollments" -Method POST -CsrfToken $csrf -IdempotencyKey "acceptance-other:$($otherCourse.courseId):$studentThree" -Body @{ studentPersonId = $studentThree }
    Assert-Status $secondEnrollmentResponse 201 'matricular estudiante en curso independiente'
    $secondEnrollment = Read-Json $secondEnrollmentResponse
    $cancelKey = "acceptance-cancel:$($secondEnrollment.enrollmentId)"
    $cancelResponse = Invoke-SgaApi -Path "/academic/enrollments/$($secondEnrollment.enrollmentId)/cancel" -Method PATCH -CsrfToken $csrf -IdempotencyKey $cancelKey -Body @{}
    Assert-Status $cancelResponse 200 'cancelar matrícula'
    Assert-Status (Invoke-SgaApi -Path "/academic/enrollments/$($secondEnrollment.enrollmentId)/cancel" -Method PATCH -CsrfToken $csrf -IdempotencyKey $cancelKey -Body @{}) 200 'reintentar cancelación idempotente'
    $cutsResponse = Invoke-SgaApi -Path "/academic/courses/$courseId/cuts" -Method PATCH -CsrfToken $csrf -Body @{
        items = @(@{ weight = 100; description = 'Corte de aceptación' })
    }
    Assert-Status $cutsResponse 200 'configurar ponderación'
    $cut = (Read-Json $cutsResponse).items[0]

    function Sign-InTestUser([string] $Email) {
        $loginResponse = Invoke-SgaApi -Path '/identity/sessions' -Method POST -Body @{ email = $Email; password = 'Initial-Test-Password-2026' }
        Assert-Status $loginResponse 200 "iniciar sesión de $Email"
        $current = Read-Json $loginResponse
        $newPassword = [guid]::NewGuid().ToString('N') + 'Z'
        $changed = Invoke-SgaApi -Path '/identity/me/password' -Method PATCH -CsrfToken $current.csrfToken -Body @{
            currentPassword = 'Initial-Test-Password-2026'; newPassword = $newPassword
        }
        Assert-Status $changed 200 'cambiar contraseña inicial de cuenta de prueba'
        return $current
    }

    $teacherLogin = Sign-InTestUser "teacher-$stamp@example.invalid"
    $csrf = $teacherLogin.csrfToken
    $teacherCourses = Read-Json (Invoke-SgaApi -Path '/academic/teacher/courses')
    if ($teacherCourses.items.Count -ne 1 -or $teacherCourses.items[0].courseId -ne $courseId) { throw 'El docente recibió cursos fuera de su asignación.' }
    Assert-Status (Invoke-SgaApi -Path "/academic/teacher/courses/$($otherCourse.courseId)/gradebook") 403 'bloquear libro de curso no asignado'
    $gradeResponse = Invoke-SgaApi -Path "/academic/teacher/courses/$courseId/grades" -Method PATCH -CsrfToken $csrf -Body @{
        items = @(@{ enrollmentId = $enrollmentId; cutId = $cut.cutId; value = '4.5' })
    }
    Assert-Status $gradeResponse 200 'guardar calificación docente'

    $winnerEmail = if ($winnerStudent -eq $studentOne) { "account-$stamp@example.invalid" } else { "student-$stamp@example.invalid" }
    $studentLogin = Sign-InTestUser $winnerEmail
    $csrf = $studentLogin.csrfToken
    $studentGrades = Read-Json (Invoke-SgaApi -Path '/academic/student/grades')
    if ($studentGrades.items.Count -ne 1 -or $studentGrades.items[0].courseId -ne $courseId) { throw 'El estudiante no recibió exclusivamente su curso matriculado.' }
    if ($studentGrades.items[0].weightedContribution -ne '4.5' -or $studentGrades.items[0].grades[0].value -ne '4.5') { throw 'La nota ponderada no coincide con el cálculo manual de una ponderación del 100%.' }
    Assert-Status (Invoke-SgaApi -Path '/academic/teacher/courses') 403 'bloquear ruta docente a estudiante'

    $secondStudentLogin = Sign-InTestUser "third-$stamp@example.invalid"
    $csrf = $secondStudentLogin.csrfToken
    $otherStudentGrades = Read-Json (Invoke-SgaApi -Path '/academic/student/grades')
    if ($otherStudentGrades.items.Count -ne 1 -or $otherStudentGrades.items[0].courseId -ne $otherCourse.courseId -or
        $otherStudentGrades.items[0].status -ne 'CANCELADA') { throw 'El segundo estudiante recibió datos ajenos o no recibió solo su historial cancelado.' }


    # --- Restablecimiento de contrasena (HU-32, RN-28 a RN-31) ---
    # Sin SMTP configurado el servicio debe decirlo con su propio codigo y no fingir que envio
    # el enlace: es lo que distingue "no hay correo" de "no existe la cuenta".
    $invalidEmail = Invoke-SgaApi -Path '/identity/password-reset-requests' -Method POST -Body @{ email = 'no-es-un-correo' }
    Assert-Status $invalidEmail 400 'rechazar correo invalido en solicitud de restablecimiento'

    $resetRequest = Invoke-SgaApi -Path '/identity/password-reset-requests' -Method POST -Body @{ email = $adminEmail }
    Assert-Status $resetRequest 503 'avisar que el correo institucional no esta configurado'
    if ((Read-Json $resetRequest).code -ne 'MAIL_NOT_CONFIGURED') {
        throw 'La solicitud de restablecimiento no identifico la falta de SMTP con su propio codigo.'
    }

    # Un enlace inventado no puede abrir la puerta, y el aviso no revela por que falla.
    $forgedToken = Invoke-SgaApi -Path '/identity/password-resets' -Method POST -Body @{
        token = [guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N'); newPassword = $secrets[1] + 'Z9'
    }
    Assert-Status $forgedToken 410 'rechazar enlace de restablecimiento inventado'
    if ((Read-Json $forgedToken).code -ne 'RESET_TOKEN_INVALID') {
        throw 'El enlace inventado no se rechazo con RESET_TOKEN_INVALID.'
    }

    # Una contrasena que no cumple la politica se rechaza antes de mirar el enlace.
    Assert-Status (Invoke-SgaApi -Path '/identity/password-resets' -Method POST -Body @{
        token = [guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N'); newPassword = '123'
    }) 400 'rechazar contrasena debil en el restablecimiento'

    # --- Limite de intentos de inicio de sesion (RN-29) ---
    # Se usa un correo sin cuenta a proposito: el limite se cuenta por correo, de modo que la
    # prueba no deja bloqueada ninguna cuenta que el resto del guion necesite.
    $throttleEmail = "throttle-$stamp@example.invalid"
    $throttled = $false
    for ($attempt = 1; $attempt -le ($maxFailedAttempts + 1); $attempt++) {
        $response = Invoke-SgaApi -Path '/identity/sessions' -Method POST -Body @{
            email = $throttleEmail; password = "contrasena-equivocada-$attempt"
        }
        if ($response.Status -eq 429) {
            if ($attempt -le $maxFailedAttempts) {
                throw "El limite de intentos se activo en el intento $attempt, antes de los $maxFailedAttempts permitidos."
            }
            $throttled = $true
            if ((Read-Json $response).code -ne 'TOO_MANY_ATTEMPTS') {
                throw 'El bloqueo por intentos no se identifico con TOO_MANY_ATTEMPTS.'
            }
            break
        }
        Assert-Status $response 401 "rechazar credencial equivocada en el intento $attempt"
    }
    if (-not $throttled) { throw "Tras $maxFailedAttempts fallos el limite de intentos no se activo." }

    # El bloqueo es del correo, no de la credencial: ni la contrasena correcta entra mientras dura.
    $blockedWithRightPassword = Invoke-SgaApi -Path '/identity/sessions' -Method POST -Body @{
        email = $throttleEmail; password = 'Initial-Test-Password-2026'
    }
    Assert-Status $blockedWithRightPassword 429 'mantener el bloqueo aunque la contrasena sea correcta'

    Write-Output 'ACCEPTANCE_OK: stack aislado, sesión/CSRF, roles, CRUD, aislamiento docente/estudiante, concurrencia de cupos, reproducción/rechazo idempotente, cancelación, nota ponderada, restablecimiento de contraseña y límite de intentos.'
} catch {
    Write-Output 'Acceptance diagnostic from academic-service:'
    & docker compose @composeArgs logs --tail 80 academic-service
    throw
} finally {
    $http.Dispose()
    & docker compose @composeArgs down -v --remove-orphans 2>$null | Out-Null
    $resolvedTemp = [System.IO.Path]::GetFullPath($tempRoot)
    $resolvedBase = [System.IO.Path]::GetFullPath([System.IO.Path]::GetTempPath()).TrimEnd([System.IO.Path]::DirectorySeparatorChar) + [System.IO.Path]::DirectorySeparatorChar
    $isOwnedTemp = ($resolvedTemp.StartsWith($resolvedBase, [System.StringComparison]::OrdinalIgnoreCase) -and
        (Split-Path $resolvedTemp -Leaf).StartsWith('sga-acceptance-'))
    if ($isOwnedTemp) { Remove-Item -LiteralPath $resolvedTemp -Recurse -Force -ErrorAction SilentlyContinue }
}
