# Kontrola co 5 minut (Harmonogram zadan, konto SYSTEM): jesli PostgreSQL albo aplikacja stoi - uruchom.
# Zapisuje do logs\kontrola.log tylko wtedy, gdy cos naprawial albo wystapil blad.
param([string]$Root = 'C:\MBPROFIT')
. "$PSScriptRoot\wspolne.ps1"
$log = Join-Path $Root 'logs\kontrola.log'
function Write-Log([string]$t) { Add-Content $log "$(Get-Date -Format 's') $t" }
# trwa aktualizacja (aktualizuj.ps1 celowo zatrzymal aplikacje) - nie przeszkadzaj, chyba ze znacznik jest stary
$prace = Join-Path $Root 'aktualizacja-trwa.txt'
if ((Test-Path $prace) -and (Get-Item $prace).LastWriteTime -gt (Get-Date).AddHours(-1)) { exit 0 }
try {
    $pg = Get-PgUsluga
    if ($pg.Status -ne 'Running') { Write-Log "PostgreSQL ($($pg.Name)) byl w stanie $($pg.Status) - uruchamiam"; Start-Service $pg.Name }
    foreach ($n in 'MBPROFIT', 'MBPROFITCaddy') {
        $s = Get-Service $n -ErrorAction SilentlyContinue
        if ($s -and $s.StartType -ne 'Disabled' -and $s.Status -ne 'Running') { Write-Log "$n byl w stanie $($s.Status) - uruchamiam"; Start-Service $n }
    }
} catch { Write-Log "BLAD: $($_.Exception.Message)"; exit 1 }
exit 0
