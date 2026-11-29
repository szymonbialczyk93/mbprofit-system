# Codzienne przypomnienia e-mail o terminach floty i pilnych usterkach (Harmonogram zadan, 06:00).
# Bez skonfigurowanego SMTP aplikacja niczego nie wysyla - wtedy skrypt tylko zapisuje wynik w logu.
param([string]$Root = 'C:\MBPROFIT')
. "$PSScriptRoot\wspolne.ps1"

$cfg = Read-EnvFile (Join-Path $Root 'app\system\.env.production.local')
$log = Join-Path $Root 'logs\przypomnienia.log'
try {
    $r = Invoke-RestMethod 'http://127.0.0.1:3000/api/cron/przypomnienia' -Headers @{ Authorization = "Bearer $($cfg['CRON_SECRET'])" } -TimeoutSec 120
    Add-Content $log "$(Get-Date -Format 's') wyslano=$($r.wyslano) terminy=$($r.terminy) pilne=$($r.pilne) $($r.powod)"
} catch {
    Add-Content $log "$(Get-Date -Format 's') BLAD: $($_.Exception.Message)"
    exit 1
}
exit 0
