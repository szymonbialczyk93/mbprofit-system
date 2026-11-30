# Funkcje wspolne skryptow wdrozenia (dolaczane przez: . "$PSScriptRoot\wspolne.ps1").
# Celowo bez polskich znakow: Windows PowerShell 5.1 czyta pliki bez BOM jako ANSI.

$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

function Write-Krok([string]$tekst) { Write-Host "`n=== $tekst" -ForegroundColor Cyan }
function Write-Ok([string]$tekst) { Write-Host "  OK  $tekst" -ForegroundColor Green }
function Write-Uwaga([string]$tekst) { Write-Host "  UWAGA  $tekst" -ForegroundColor Yellow }

function Assert-Admin {
    $id = [Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()
    if (-not $id.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
        throw 'Uruchom PowerShell jako administrator (prawy przycisk -> Uruchom jako administrator).'
    }
}

# Uruchamia program i przerywa skrypt, gdy zakonczy sie bledem
function Invoke-Program([string]$exe, [string[]]$argumenty, [string]$opis) {
    & $exe @argumenty
    if ($LASTEXITCODE -ne 0) { throw "$opis - blad (kod $LASTEXITCODE)." }
}

function Get-Node {
    $p = 'C:\Program Files\nodejs\node.exe'
    if (Test-Path $p) { return $p }
    $c = Get-Command node.exe -ErrorAction SilentlyContinue
    if ($c) { return $c.Source }
    throw 'Nie znaleziono Node.js. Zainstaluj Node.js 24 LTS (instalator .msi).'
}

function Get-Npm { return Join-Path (Split-Path (Get-Node)) 'npm.cmd' }

function Get-Git {
    $p = 'C:\Program Files\Git\cmd\git.exe'
    if (Test-Path $p) { return $p }
    $c = Get-Command git.exe -ErrorAction SilentlyContinue
    if ($c) { return $c.Source }
    throw 'Nie znaleziono Git. Zainstaluj Git for Windows.'
}

# Katalog bin najnowszej zainstalowanej wersji PostgreSQL (instalator EDB)
function Get-PgBin {
    if ($env:MBP_PG_BIN) { return $env:MBP_PG_BIN }   # inna lokalizacja PostgreSQL (np. test)
    $kat = Get-ChildItem 'C:\Program Files\PostgreSQL' -Directory -ErrorAction SilentlyContinue |
        Where-Object { Test-Path (Join-Path $_.FullName 'bin\pg_dump.exe') } |
        Sort-Object { [int]($_.Name -replace '\D.*$', '') } -Descending |
        Select-Object -First 1
    if (-not $kat) { throw 'Nie znaleziono PostgreSQL w C:\Program Files\PostgreSQL. Zainstaluj go instalatorem EDB.' }
    return Join-Path $kat.FullName 'bin'
}

function Get-PgUsluga {
    $u = Get-Service -Name 'postgresql*' -ErrorAction SilentlyContinue | Sort-Object Name -Descending | Select-Object -First 1
    if (-not $u) { throw 'Nie znaleziono uslugi PostgreSQL (postgresql-x64-...).' }
    return $u
}

# Odczyt pliku .env (KLUCZ=wartosc) do slownika
function Read-EnvFile([string]$plik) {
    $wynik = @{}
    foreach ($linia in Get-Content $plik) {
        if ($linia -match '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$') { $wynik[$Matches[1]] = $Matches[2].Trim() }
    }
    return $wynik
}

function New-Sekret([int]$bajty = 24) {
    $b = New-Object byte[] $bajty
    [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b)
    return -join ($b | ForEach-Object { $_.ToString('x2') })
}

# Czeka, az aplikacja odpowie na http://127.0.0.1:3000/logowanie
function Test-Aplikacja([int]$sekundy = 90) {
    $koniec = (Get-Date).AddSeconds($sekundy)
    while ((Get-Date) -lt $koniec) {
        try {
            $r = Invoke-WebRequest 'http://127.0.0.1:3000/logowanie' -UseBasicParsing -TimeoutSec 10
            if ($r.StatusCode -eq 200) { return $true }
        } catch { Start-Sleep -Seconds 3 }
    }
    return $false
}

# Uprawnienia konta uslugi (LocalService) do katalogow, ktore aplikacja zapisuje
function Set-UprawnieniaAplikacji([string]$Root) {
    $ls = '*S-1-5-19'
    $sys = Join-Path $Root 'app\system'
    New-Item -ItemType Directory -Force -Path (Join-Path $sys '.next'), (Join-Path $sys '.data') | Out-Null
    Invoke-Program icacls.exe @($Root, '/grant', "${ls}:(RX)", '/q') 'Uprawnienia'
    foreach ($k in 'app', 'services') { Invoke-Program icacls.exe @((Join-Path $Root $k), '/grant', "${ls}:(OI)(CI)RX", '/q') 'Uprawnienia' }
    foreach ($k in 'data', 'logs', 'caddy-data', 'app\system\.next', 'app\system\.data') {
        Invoke-Program icacls.exe @((Join-Path $Root $k), '/grant', "${ls}:(OI)(CI)M", '/q') 'Uprawnienia'
    }
}

# Klucze powiadomien push (VAPID) - dopisywane do .env.production.local, jesli ich brakuje.
# Zmiana kluczy wylacza powiadomienia na wszystkich telefonach (kierowcy musza je wlaczyc ponownie), dlatego nigdy ich nie nadpisujemy.
function Add-KluczePush([string]$envPlik, [string]$app) {
    if ((Read-EnvFile $envPlik)['VAPID_PRIVATE_KEY']) { Write-Ok 'klucze powiadomien push juz sa'; return }
    Push-Location $app
    try { $json = & (Get-Node) --input-type=module -e "import { generateVAPIDKeys } from 'web-push'; console.log(JSON.stringify(generateVAPIDKeys()))" }
    finally { Pop-Location }
    if ($LASTEXITCODE -ne 0 -or -not $json) { throw 'Nie udalo sie wygenerowac kluczy powiadomien push.' }
    $k = $json | ConvertFrom-Json
    Add-Content -Path $envPlik -Encoding ASCII -Value @(
        '',
        '# Powiadomienia push dla kierowcow (nie zmieniaj - nowe klucze wylacza powiadomienia na wszystkich telefonach)',
        "VAPID_PUBLIC_KEY=$($k.publicKey)",
        "VAPID_PRIVATE_KEY=$($k.privateKey)"
    )
    Write-Ok 'dopisano klucze powiadomien push do .env.production.local'
}

# Czy baza przyjmuje polaczenia na porcie 5432 (szybki test TCP)
function Test-PortBazy([int]$port = 5432) {
    $c = New-Object Net.Sockets.TcpClient
    try { return $c.ConnectAsync('127.0.0.1', $port).Wait(2000) -and $c.Connected } catch { return $false } finally { $c.Dispose() }
}

# PostgreSQL ma startowac z Windows i wstawac po awarii; jesli nie dziala - uruchom i poczekaj na port.
# Bez bazy kazda strona korzystajaca z danych zwraca blad 500 (tak bylo 01.12.2026: usluga zatrzymana).
function Confirm-PostgreSql {
    $u = Get-PgUsluga
    $svc = Get-CimInstance Win32_Service -Filter "Name='$($u.Name)'"
    if ($svc.StartMode -ne 'Auto') {
        Set-Service $u.Name -StartupType Automatic
        Write-Ok "PostgreSQL: ustawiono automatyczny start ($($u.Name))"
    }
    # po awarii Windows sam ponawia start uslugi (3 proby co minute, licznik zerowany po dobie)
    & sc.exe failure $u.Name reset= 86400 actions= restart/60000/restart/60000/restart/60000 | Out-Null
    if ((Get-Service $u.Name).Status -ne 'Running') {
        Write-Uwaga "PostgreSQL byl zatrzymany - uruchamiam $($u.Name)"
        Start-Service $u.Name
    }
    for ($i = 0; $i -lt 15 -and -not (Test-PortBazy); $i++) { Start-Sleep -Seconds 2 }
    if (-not (Test-PortBazy)) {
        throw "PostgreSQL nie przyjmuje polaczen na porcie 5432. Sprawdz log: $(Split-Path (Get-PgBin))\data\log oraz Podglad zdarzen (Aplikacja)."
    }
    Write-Ok 'PostgreSQL dziala (port 5432)'
}

# Zadanie "MBPROFIT kontrola" co 5 minut: uruchamia baze i aplikacje, jesli stoja
function Register-Kontrola([string]$Root, [string]$app) {
    $ps = 'C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe'
    $wyzw = New-ScheduledTaskTrigger -Once -At (Get-Date).Date -RepetitionInterval (New-TimeSpan -Minutes 5)
    Register-ScheduledTask -TaskName 'MBPROFIT kontrola' -Force `
        -Principal (New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest) `
        -Settings (New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Minutes 4)) `
        -Trigger $wyzw `
        -Action (New-ScheduledTaskAction -Execute $ps -Argument "-NoProfile -ExecutionPolicy Bypass -File `"$app\wdrozenie\kontrola.ps1`" -Root `"$Root`"") | Out-Null
    Write-Ok 'zadanie "MBPROFIT kontrola" (co 5 minut uruchamia baze i aplikacje, jesli stoja)'
}
