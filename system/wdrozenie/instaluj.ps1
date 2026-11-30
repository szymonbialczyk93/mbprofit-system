# Pierwsza instalacja MBPROFIT na Windows Server (PostgreSQL + Node.js + Caddy HTTPS + uslugi Windows).
# Wymagane wczesniej (instalatory z okienkami): Node.js 24 LTS, Git for Windows, PostgreSQL (EDB).
# Uruchom w PowerShell jako administrator, np.:
#   powershell -NoProfile -ExecutionPolicy Bypass -File C:\MBPROFIT\app\system\wdrozenie\instaluj.ps1 `
#       -Domena system.mbprofit.pl -Import C:\MBPROFIT\transfer\baza.json [-BezHttps]
# -BezHttps: porty 80/443 obsluguje juz inny serwer WWW (np. nginx) - bez Caddy, patrz WDROZENIE_PORTY_80_443.md
# Skrypt mozna uruchomic ponownie - kroki juz wykonane sa pomijane (nie nadpisuje bazy ani .env.production.local).
param(
    [Parameter(Mandatory = $true)][string]$Domena,
    [string]$Import = '',
    [string]$Root = 'C:\MBPROFIT',
    [string]$Repo = 'https://github.com/szymonbialczyk93/mbprofit-system.git',
    [switch]$BezHttps
)
. "$PSScriptRoot\wspolne.ps1"
Assert-Admin

$app = Join-Path $Root 'app\system'
$envPlik = Join-Path $app '.env.production.local'
$uslugi = Join-Path $Root 'services'

Write-Krok '1/9 Sprawdzenie narzedzi'
$node = Get-Node; $npm = Get-Npm; $git = Get-Git; $pgBin = Get-PgBin; $pgUsluga = Get-PgUsluga
$wersjaNode = (& $node --version).TrimStart('v')
if ([int]($wersjaNode.Split('.')[0]) -lt 22) { throw "Node.js $wersjaNode jest za stary - potrzebny 22 lub nowszy (zalecany 24 LTS)." }
if ($pgUsluga.Status -ne 'Running') { Start-Service $pgUsluga.Name }
Write-Ok "Node $wersjaNode, $(& $git --version), PostgreSQL: $pgBin ($($pgUsluga.Name))"
if ($Import -and -not (Test-Path $Import)) { throw "Nie ma pliku importu: $Import" }

Write-Krok '2/9 Katalogi'
New-Item -ItemType Directory -Force -Path $Root | Out-Null
# dostep tylko dla administratorow i SYSTEM (SID-y dzialaja tez w polskim Windows); usluga dostaje swoje prawa w kroku 7
Invoke-Program icacls.exe @($Root, '/inheritance:r', '/grant:r', '*S-1-5-32-544:(OI)(CI)F', '*S-1-5-18:(OI)(CI)F', '/q') 'Uprawnienia katalogu'
foreach ($k in 'data\uploads', 'services\app', 'services\caddy', 'logs\app', 'logs\caddy', 'backups', 'transfer', 'caddy-data') {
    New-Item -ItemType Directory -Force -Path (Join-Path $Root $k) | Out-Null
}
Write-Ok $Root

Write-Krok '3/9 Kod aplikacji'
if (Test-Path (Join-Path $Root 'app\.git')) { Write-Ok 'kod juz pobrany (aktualizacje: wdrozenie\aktualizuj.ps1)' }
else {
    if (Test-Path (Join-Path $Root 'app\*')) { throw "Katalog $Root\app nie jest pusty, a nie zawiera repozytorium. Sprawdz go recznie." }
    Invoke-Program $git @('clone', $Repo, (Join-Path $Root 'app')) 'git clone'
}

Write-Krok '4/9 Baza PostgreSQL i plik .env.production.local'
if (Test-Path $envPlik) {
    Write-Ok 'plik .env.production.local juz istnieje - nie zmieniam go'
    $cfg = Read-EnvFile $envPlik
    Invoke-Program (Join-Path $pgBin 'psql.exe') @('-tAq', '-c', 'select 1', $cfg['DATABASE_URL']) 'Polaczenie z baza' | Out-Null
    Write-Ok 'polaczenie z baza dziala'
} else {
    $haslo = Read-Host -AsSecureString 'Haslo uzytkownika "postgres" (ustawione w instalatorze PostgreSQL)'
    $env:PGPASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($haslo))
    $psql = Join-Path $pgBin 'psql.exe'
    function Invoke-Sql([string]$sql) { & $psql -h 127.0.0.1 -U postgres -d postgres -v ON_ERROR_STOP=1 -tAq -c $sql; if ($LASTEXITCODE -ne 0) { throw "SQL nie powiodl sie: $sql" } }
    try {
        $hasloBazy = New-Sekret 24   # tylko cyfry i litery a-f - bezpieczne w adresie URL
        if ((Invoke-Sql "select 1 from pg_roles where rolname = 'mbprofit'") -eq '1') {
            Invoke-Sql "alter role mbprofit with login password '$hasloBazy'"
            Write-Ok 'uzytkownik bazy mbprofit istnial - ustawiono nowe haslo'
        } else {
            Invoke-Sql "create role mbprofit with login password '$hasloBazy'"
            Write-Ok 'utworzono uzytkownika bazy mbprofit'
        }
        if ((Invoke-Sql "select 1 from pg_database where datname = 'mbprofit'") -eq '1') { Write-Ok 'baza mbprofit juz istnieje' }
        else {
            Invoke-Sql "create database mbprofit owner mbprofit encoding 'UTF8' template template0"
            Write-Ok 'utworzono baze mbprofit'
        }
        # baza dostepna tylko z tego serwera - nigdy z internetu
        Invoke-Sql "alter system set listen_addresses = 'localhost'"
    } finally { Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue }
    Restart-Service $pgUsluga.Name
    Start-Sleep -Seconds 3
    Write-Ok 'PostgreSQL nasluchuje tylko na localhost'

    @(
        '# Konfiguracja produkcyjna MBPROFIT - utworzona przez wdrozenie\instaluj.ps1. Nie dodawaj do repozytorium.'
        'NODE_ENV=production'
        'TZ=Europe/Warsaw'
        "DATABASE_URL=postgres://mbprofit:$hasloBazy@127.0.0.1:5432/mbprofit"
        "UPLOADS_DIR=$Root\data\uploads"
        "APP_URL=https://$Domena"
        "CRON_SECRET=$(New-Sekret 32)"
        ''
        '# Poczta - przypomnienia o terminach floty (uzupelnij i zrestartuj usluge: Restart-Service MBPROFIT)'
        'SMTP_HOST='
        'SMTP_PORT=587'
        'SMTP_USER='
        'SMTP_PASS='
        'SMTP_FROM='
        'FLOTA_EMAIL='
    ) | Set-Content -Path $envPlik -Encoding ASCII
    Write-Ok "zapisano $envPlik (haslo bazy i sekret wygenerowane losowo)"
}

Write-Krok '5/9 Zaleznosci i budowa aplikacji (kilka minut)'
$dziala = (Get-Service MBPROFIT -ErrorAction SilentlyContinue).Status -eq 'Running'
if ($dziala) { Stop-Service MBPROFIT }
Push-Location $app
try {
    Invoke-Program $npm @('ci', '--include=dev', '--no-audit', '--no-fund') 'npm ci'
    Invoke-Program $npm @('run', 'build') 'Budowa aplikacji'
    Add-KluczePush $envPlik $app
    Write-Ok 'zbudowano'

    Write-Krok '6/9 Dane'
    if ($Import) {
        Invoke-Program $node @('.\node_modules\tsx\dist\cli.mjs', '.\scripts\przenies-dane.ts', 'import', $Import) 'Import danych'
        Write-Host ''
        Write-Uwaga 'Konto admin mialo haslo testowe - ustawiam nowe:'
        Invoke-Program $node @('.\node_modules\tsx\dist\cli.mjs', '.\scripts\konto.ts', 'haslo', 'admin') 'Nowe haslo admina'
        Write-Uwaga "Po sprawdzeniu danych usun plik $Import (zawiera dane osobowe)."
    } else {
        Invoke-Program $node @('.\node_modules\tsx\dist\cli.mjs', '.\scripts\konto.ts', 'lista') 'Lista kont'
        Write-Ok 'bez importu (uzyj -Import plik.json przy pierwszej instalacji)'
    }
} finally { Pop-Location }

Write-Krok '7/9 Uslugi Windows: aplikacja i HTTPS'
$winsw = Join-Path $uslugi 'WinSW-x64.exe'
if (-not (Test-Path $winsw)) {
    Invoke-WebRequest 'https://github.com/winsw/winsw/releases/download/v2.12.0/WinSW-x64.exe' -OutFile $winsw -UseBasicParsing
}
Copy-Item $winsw (Join-Path $uslugi 'app\mbprofit.exe') -Force

@"
<service>
  <id>MBPROFIT</id>
  <name>MBPROFIT</name>
  <description>System MBPROFIT (Next.js), baza PostgreSQL</description>
  <executable>$node</executable>
  <arguments>--env-file=$envPlik $app\node_modules\next\dist\bin\next start --hostname 127.0.0.1 --port 3000</arguments>
  <workingdirectory>$app</workingdirectory>
  <startmode>Automatic</startmode>
  <delayedAutoStart>true</delayedAutoStart>
  <depend>$($pgUsluga.Name)</depend>
  <stoptimeout>30 sec</stoptimeout>
  <onfailure action="restart" delay="10 sec"/>
  <serviceaccount><domain>NT AUTHORITY</domain><user>LocalService</user></serviceaccount>
  <logpath>$Root\logs\app</logpath>
  <log mode="roll-by-size"><sizeThreshold>10240</sizeThreshold><keepFiles>8</keepFiles></log>
</service>
"@ | Set-Content (Join-Path $uslugi 'app\mbprofit.xml') -Encoding UTF8

Set-UprawnieniaAplikacji $Root
if (-not (Get-Service MBPROFIT -ErrorAction SilentlyContinue)) { Invoke-Program (Join-Path $uslugi 'app\mbprofit.exe') @('install') 'Instalacja uslugi MBPROFIT' }
Start-Service MBPROFIT
if (Test-Aplikacja) { Write-Ok 'aplikacja odpowiada na http://127.0.0.1:3000' }
else { throw "Aplikacja nie odpowiada. Sprawdz logi w $Root\logs\app" }

if ($BezHttps) {
    Write-Ok 'pomijam Caddy (-BezHttps): HTTPS zapewnia istniejacy serwer WWW - patrz WDROZENIE_PORTY_80_443.md'
} else {
    $caddy = Join-Path $uslugi 'caddy\caddy.exe'
    if (-not (Test-Path $caddy)) {
        Invoke-WebRequest 'https://caddyserver.com/api/download?os=windows&arch=amd64' -OutFile $caddy -UseBasicParsing
    }
    Copy-Item $winsw (Join-Path $uslugi 'caddy\caddy-service.exe') -Force

@"
{
    storage file_system {
        root $Root\caddy-data
    }
}

$Domena {
    encode zstd gzip
    reverse_proxy 127.0.0.1:3000
}
"@ | Set-Content (Join-Path $uslugi 'caddy\Caddyfile') -Encoding ASCII

@"
<service>
  <id>MBPROFITCaddy</id>
  <name>MBPROFIT HTTPS</name>
  <description>Caddy - HTTPS dla systemu MBPROFIT</description>
  <executable>$caddy</executable>
  <arguments>run --config $uslugi\caddy\Caddyfile --adapter caddyfile</arguments>
  <workingdirectory>$uslugi\caddy</workingdirectory>
  <startmode>Automatic</startmode>
  <stoptimeout>30 sec</stoptimeout>
  <onfailure action="restart" delay="10 sec"/>
  <serviceaccount><domain>NT AUTHORITY</domain><user>LocalService</user></serviceaccount>
  <logpath>$Root\logs\caddy</logpath>
  <log mode="roll-by-size"><sizeThreshold>10240</sizeThreshold><keepFiles>8</keepFiles></log>
</service>
"@ | Set-Content (Join-Path $uslugi 'caddy\caddy-service.xml') -Encoding UTF8

    Invoke-Program $caddy @('validate', '--config', "$uslugi\caddy\Caddyfile", '--adapter', 'caddyfile') 'Sprawdzenie Caddyfile'
    if (-not (Get-Service MBPROFITCaddy -ErrorAction SilentlyContinue)) { Invoke-Program (Join-Path $uslugi 'caddy\caddy-service.exe') @('install') 'Instalacja uslugi MBPROFITCaddy' }

    $zajete = Get-NetTCPConnection -State Listen -LocalPort 80, 443 -ErrorAction SilentlyContinue |
        Where-Object { (Get-Process -Id $_.OwningProcess -ErrorAction SilentlyContinue).Name -ne 'caddy' }
    if ($zajete) {
        Write-Uwaga "Porty 80/443 zajmuje inny program (PID: $(($zajete.OwningProcess | Sort-Object -Unique) -join ', ')). Caddy nie zostal uruchomiony - patrz WDROZENIE_PORTY_80_443.md (uruchom skrypt ponownie z -BezHttps)."
    } else {
        Restart-Service MBPROFITCaddy
        Write-Ok 'HTTPS (Caddy) uruchomiony'
    }
}

Write-Krok '8/9 Zapora'
if ($BezHttps) {
    Write-Ok 'reguly dla 80/443 bez zmian (obsluguje je istniejacy serwer WWW); porty 3000 i 5432 pozostaja zamkniete'
} else {
    foreach ($p in 80, 443) {
        if (-not (Get-NetFirewallRule -DisplayName "MBPROFIT $p" -ErrorAction SilentlyContinue)) {
            New-NetFirewallRule -DisplayName "MBPROFIT $p" -Direction Inbound -Action Allow -Protocol TCP -LocalPort $p | Out-Null
        }
    }
    Write-Ok 'otwarte tylko porty 80 i 443 (porty 3000 i 5432 pozostaja zamkniete)'
}

Write-Krok '9/9 Harmonogram: kopia o 02:00, przypomnienia o 06:00'
$ps = 'C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe'
$system = New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest
$ustawienia = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Hours 2)
Register-ScheduledTask -TaskName 'MBPROFIT kopia' -Force -Principal $system -Settings $ustawienia `
    -Trigger (New-ScheduledTaskTrigger -Daily -At '02:00') `
    -Action (New-ScheduledTaskAction -Execute $ps -Argument "-NoProfile -ExecutionPolicy Bypass -File `"$app\wdrozenie\kopia.ps1`" -Root `"$Root`"") | Out-Null
Register-ScheduledTask -TaskName 'MBPROFIT przypomnienia' -Force -Principal $system -Settings $ustawienia `
    -Trigger (New-ScheduledTaskTrigger -Daily -At '06:00') `
    -Action (New-ScheduledTaskAction -Execute $ps -Argument "-NoProfile -ExecutionPolicy Bypass -File `"$app\wdrozenie\przypomnienia.ps1`" -Root `"$Root`"") | Out-Null
Write-Ok 'zadania "MBPROFIT kopia" i "MBPROFIT przypomnienia"'

Write-Host "`nGOTOWE. Otworz https://$Domena (rekord DNS A musi wskazywac adres tego serwera)." -ForegroundColor Green
Write-Host 'Teraz wykonaj pierwsza kopie i sprawdz ja:  Start-ScheduledTask "MBPROFIT kopia"' -ForegroundColor Green
