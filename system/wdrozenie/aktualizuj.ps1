# Aktualizacja MBPROFIT do najnowszej wersji z GitHub: kopia -> pobranie kodu -> budowa -> restart -> sprawdzenie.
# Przy nieudanej budowie skrypt sam wraca do poprzedniej wersji kodu. Przerwa w dzialaniu: ok. 2-4 minuty.
#   powershell -NoProfile -ExecutionPolicy Bypass -File C:\MBPROFIT\app\system\wdrozenie\aktualizuj.ps1
param(
    [string]$Root = 'C:\MBPROFIT',
    [switch]$Wymus   # przebuduj nawet bez nowych zmian w kodzie
)
. "$PSScriptRoot\wspolne.ps1"
Assert-Admin

$repo = Join-Path $Root 'app'
$app = Join-Path $repo 'system'
$git = Get-Git; $npm = Get-Npm
# safe.directory: repozytorium moglo zostac pobrane przez innego administratora
function Invoke-Git { & $git -c 'safe.directory=*' -C $repo @args }

function Build-Aplikacja {
    Push-Location $app
    try {
        & $npm ci --include=dev --no-audit --no-fund | Out-Host; if ($LASTEXITCODE -ne 0) { return $false }
        & $npm run build | Out-Host; if ($LASTEXITCODE -ne 0) { return $false }
        return $true
    } finally { Pop-Location }
}

Write-Krok '1/5 Sprawdzenie bazy i kodu na serwerze'
Confirm-PostgreSql
Register-Kontrola $Root $app
$zmiany = Invoke-Git status --porcelain --untracked-files=no
if ($zmiany) { throw "Na serwerze sa reczne zmiany w kodzie - nie aktualizuje:`n$zmiany" }
$stary = (Invoke-Git rev-parse HEAD).Trim()
Invoke-Program $git @('-c', 'safe.directory=*', '-C', $repo, 'fetch', '--quiet') 'git fetch'
$nowy = (Invoke-Git rev-parse '@{u}').Trim()
if ($stary -eq $nowy -and -not $Wymus) { Write-Ok 'brak nowej wersji - nic do zrobienia'; exit 0 }
Invoke-Git log --oneline "$stary..$nowy"

Write-Krok '2/5 Kopia przed aktualizacja'
& "$PSScriptRoot\kopia.ps1" -Root $Root
if ($LASTEXITCODE -ne 0) { throw 'Kopia nieudana - aktualizacja przerwana (nic nie zmieniono).' }

Write-Krok '3/5 Pobranie kodu i budowa'
$prace = Join-Path $Root 'aktualizacja-trwa.txt'   # wstrzymuje zadanie "MBPROFIT kontrola" na czas budowy
Set-Content $prace "$(Get-Date -Format s) aktualizacja"
Invoke-Program $git @('-c', 'safe.directory=*', '-C', $repo, 'merge', '--ff-only', '--quiet', $nowy) 'git merge'
Stop-Service MBPROFIT
if (-not (Build-Aplikacja)) {
    Write-Uwaga "Budowa nieudana - wracam do poprzedniej wersji $stary"
    Invoke-Program $git @('-c', 'safe.directory=*', '-C', $repo, 'reset', '--hard', '--quiet', $stary) 'git reset'
    if (-not (Build-Aplikacja)) { Remove-Item $prace -ErrorAction SilentlyContinue; throw 'Nie udalo sie zbudowac takze poprzedniej wersji. Sprawdz komunikaty powyzej.' }
    Set-UprawnieniaAplikacji $Root
    Start-Service MBPROFIT
    Remove-Item $prace -ErrorAction SilentlyContinue
    throw 'Aktualizacja nieudana - przywrocono poprzednia wersje i uruchomiono aplikacje.'
}

Add-KluczePush (Join-Path $app '.env.production.local') $app
Write-Krok '4/5 Uruchomienie (migracje bazy wykonuja sie same przy starcie)'
Remove-Item $prace -ErrorAction SilentlyContinue
Set-UprawnieniaAplikacji $Root
Start-Service MBPROFIT

Write-Krok '5/5 Sprawdzenie'
if (-not (Test-Aplikacja)) { throw "Aplikacja nie odpowiada po aktualizacji. Sprawdz $Root\logs\app; kopia sprzed aktualizacji jest w $Root\backups." }
Write-Ok "zaktualizowano do $(Invoke-Git log -1 --format='%h %s')"
