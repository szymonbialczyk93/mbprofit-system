# Kopia zapasowa MBPROFIT: baza (pg_dump + eksport JSON), zdjecia/dokumenty, konfiguracja, wersja kodu.
# Aplikacja dziala dalej w trakcie kopii. Uruchamiane co noc przez Harmonogram zadan (konto SYSTEM).
#   powershell -NoProfile -ExecutionPolicy Bypass -File C:\MBPROFIT\app\system\wdrozenie\kopia.ps1
param(
    [string]$Root = 'C:\MBPROFIT',
    [int]$Dni = 30,             # kopie starsze niz tyle dni sa usuwane (zawsze zostaja 3 najnowsze)
    [string]$KopiaPoza = ''      # opcjonalnie: drugi katalog (np. dysk sieciowy), do ktorego trafia gotowa kopia
)
. "$PSScriptRoot\wspolne.ps1"

$app = Join-Path $Root 'app\system'
$envPlik = Join-Path $app '.env.production.local'
$cel = Join-Path (Join-Path $Root 'backups') (Get-Date -Format 'yyyy-MM-dd_HHmm')
New-Item -ItemType Directory -Force -Path (Join-Path $Root 'logs') | Out-Null
Start-Transcript -Path (Join-Path $Root 'logs\kopia.log') -Append | Out-Null
try {
    $cfg = Read-EnvFile $envPlik
    if (-not ($cfg['DATABASE_URL'] -like 'postgres*')) { throw 'DATABASE_URL w .env.production.local nie wskazuje PostgreSQL.' }
    New-Item -ItemType Directory -Force -Path $cel | Out-Null

    Write-Krok 'Baza: kontrola uslugi'
    Confirm-PostgreSql

    Write-Krok 'Baza: pg_dump'
    Invoke-Program (Join-Path (Get-PgBin) 'pg_dump.exe') @('--format=custom', "--file=$cel\baza.dump", $cfg['DATABASE_URL']) 'pg_dump'
    Write-Ok ("baza.dump {0:N1} MB" -f ((Get-Item "$cel\baza.dump").Length / 1MB))

    Write-Krok 'Baza: eksport JSON (niezalezny od wersji PostgreSQL)'
    Push-Location $app
    try { Invoke-Program (Get-Node) @('.\node_modules\tsx\dist\cli.mjs', '.\scripts\przenies-dane.ts', 'eksport', "$cel\baza.json") 'Eksport JSON' }
    finally { Pop-Location }

    Write-Krok 'Zdjecia i dokumenty'
    $uploads = if ($cfg['UPLOADS_DIR']) { $cfg['UPLOADS_DIR'] } else { Join-Path $Root 'data\uploads' }
    & robocopy.exe $uploads "$cel\uploads" /E /R:2 /W:5 /NP /NFL /NDL | Out-Null
    if ($LASTEXITCODE -ge 8) { throw "Kopiowanie zdjec - blad robocopy (kod $LASTEXITCODE)." }
    Write-Ok 'uploads'

    Write-Krok 'Konfiguracja i wersja kodu'
    Copy-Item $envPlik "$cel\.env.production.local"
    & robocopy.exe (Join-Path $Root 'services') "$cel\services" /E /XF *.exe *.log /R:2 /W:5 /NP /NFL /NDL | Out-Null
    if ($LASTEXITCODE -ge 8) { throw "Kopiowanie konfiguracji uslug - blad robocopy (kod $LASTEXITCODE)." }
    & (Get-Git) -c "safe.directory=*" -C (Join-Path $Root 'app') rev-parse HEAD | Set-Content "$cel\commit.txt"
    Get-FileHash "$cel\baza.dump", "$cel\baza.json" -Algorithm SHA256 | Format-List | Out-File "$cel\sumy.txt"
    Set-Content "$cel\GOTOWE.txt" "OK $(Get-Date -Format 's')"
    Write-Ok $cel

    if ($KopiaPoza) {
        Write-Krok "Kopia poza serwerem: $KopiaPoza"
        & robocopy.exe $cel (Join-Path $KopiaPoza (Split-Path $cel -Leaf)) /E /R:2 /W:5 /NP /NFL /NDL | Out-Null
        if ($LASTEXITCODE -ge 8) { throw "Kopia poza serwerem - blad robocopy (kod $LASTEXITCODE)." }
        Write-Ok 'skopiowano'
    }

    Write-Krok "Usuwanie kopii starszych niz $Dni dni"
    $kopie = Get-ChildItem (Join-Path $Root 'backups') -Directory | Where-Object { Test-Path (Join-Path $_.FullName 'GOTOWE.txt') } | Sort-Object Name -Descending
    $kopie | Select-Object -Skip 3 | Where-Object { $_.CreationTime -lt (Get-Date).AddDays(-$Dni) } |
        ForEach-Object { Remove-Item $_.FullName -Recurse -Force; Write-Ok "usunieto $($_.Name)" }
    Write-Host "`nKopia gotowa: $cel" -ForegroundColor Green
}
catch {
    Write-Host "`nKOPIA NIEUDANA: $($_.Exception.Message)" -ForegroundColor Red
    Stop-Transcript | Out-Null
    exit 1
}
Stop-Transcript | Out-Null
exit 0
