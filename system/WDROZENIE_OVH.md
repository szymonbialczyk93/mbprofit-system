# OVH: Windows Server przez RDP, baza PGlite na dysku

**Wykorzystujesz istniejący VPS z Windows Server. Nie instalujesz Linuxa, Dockera, IIS ani osobnego PostgreSQL.** Zostaje obecny silnik PGlite: baza jest przechowywana w lokalnym katalogu na dysku VPS. Technicznie to katalog plików, nie jeden plik SQLite.

Docelowo: przeglądarka → Caddy z HTTPS → jedna instancja aplikacji Next.js → PGlite na dysku VPS. Aplikacja i Caddy działają jako usługi Windows, niezależnie od sesji RDP.

Wszystkie polecenia są dla **PowerShell**. Kroki oznaczone **KOMPUTER** wykonuj u siebie; **VPS** — w oknie RDP. Na VPS używaj PowerShell uruchomionego jako administrator. Przy błędzie przerwij wykonywanie kolejnych poleceń.

## 1. VPS: zainstaluj potrzebne narzędzia

Sprawdź wersję przez `winver`. Poniższy wariant zakłada Windows Server x64 obsługiwany przez Node.js 22, np. 2019, 2022 lub 2025.

Przez przeglądarkę na VPS pobierz:

| Narzędzie | Co wybrać |
| --- | --- |
| [Node.js](https://nodejs.org/dist/latest-v22.x/) | najnowsza poprawkowa wersja 22.x, instalator Windows x64 `.msi`; domyślna ścieżka instalacji |
| [Git for Windows](https://git-scm.com/downloads/win) | instalator x64 |
| [WinSW](https://github.com/winsw/winsw/releases) | stabilna wersja **2.x**, plik `WinSW-x64.exe`; konfiguracja poniżej jest dla 2.x |
| [Caddy](https://caddyserver.com/download) | Windows amd64, standardowa kompilacja; potrzebny plik `caddy.exe` |

Po instalacji Node i Git zamknij PowerShell i otwórz go ponownie:

```powershell
node.exe --version
npm.cmd --version
git --version
```

Oczekiwane: Node `v22.x`. Używamy `npm.cmd`, aby nie zmieniać polityki wykonywania skryptów tylko z powodu blokowania `npm.ps1`.

Nie zmieniaj konfiguracji RDP ani reguł jego zapory.

## 2. VPS: przygotuj stałe katalogi

Nie trzymaj aplikacji ani bazy na Pulpicie, w folderze pobranych plików, OneDrive lub udostępnionym dysku RDP.

```powershell
New-Item -ItemType Directory -Path C:\MBPROFIT
icacls.exe C:\MBPROFIT /inheritance:r
icacls.exe C:\MBPROFIT /grant:r '*S-1-5-32-544:(OI)(CI)F' '*S-1-5-18:(OI)(CI)F'

'app','data','services','logs','backups','transfer','maintenance','caddy-data' |
    ForEach-Object { New-Item -ItemType Directory -Path "C:\MBPROFIT\$_" }
New-Item -ItemType Directory -Path C:\MBPROFIT\data\uploads
New-Item -ItemType Directory -Path C:\MBPROFIT\services\app
New-Item -ItemType Directory -Path C:\MBPROFIT\services\caddy
New-Item -ItemType Directory -Path C:\MBPROFIT\logs\app
New-Item -ItemType Directory -Path C:\MBPROFIT\logs\caddy
```

Wykonuj te polecenia przy pierwszej instalacji, w nowym katalogu. Jeśli `C:\MBPROFIT` już istnieje i zawiera dane, najpierw sprawdź jego zawartość — nie nadpisuj istniejącego wdrożenia.

Identyfikatory SID w `icacls` oznaczają administratorów i SYSTEM; działają także na polskiej wersji Windows.

Układ danych:

```text
C:\MBPROFIT\app\system        kod aplikacji
C:\MBPROFIT\data\pglite       baza PGlite — powstanie przy imporcie
C:\MBPROFIT\data\uploads      zdjęcia i dokumenty
C:\MBPROFIT\services          konfiguracja usług i Caddy
C:\MBPROFIT\backups           kopie zapasowe
```

## 3. VPS: pobierz kod i zależności

```powershell
git clone https://github.com/szymonbialczyk93/mbprofit-system.git C:\MBPROFIT\app
Set-Location C:\MBPROFIT\app\system
npm.cmd ci --include=dev
```

Repozytorium jest prywatne — zaloguj się do GitHub, gdy Git Credential Manager o to poprosi. Nie wpisuj tokena w adresie repozytorium.

**Klonowanie nie przenosi niezacommitowanych zmian z Twojego komputera.** Kod używany do eksportu i importu powinien być w tej samej wersji, z tymi samymi migracjami. Przed wdrożeniem wyślij do GitHub te zmiany, które mają działać na serwerze.

Nie kopiuj `node_modules` ani `.next` z komputera. Katalog `drizzle` musi pozostać przy aplikacji — zawiera migracje.

## 4. VPS: ustaw bazę plikową i katalog zdjęć

W folderze `C:\MBPROFIT\app\system` utwórz plik **`.env.production.local`**. Możesz skopiować `.env.example`, ale sprawdź nazwę pliku — bez dodatkowego `.txt`.

Wpisz:

```dotenv
NODE_ENV=production
TZ=Europe/Warsaw
DATABASE_URL=C:\MBPROFIT\data\pglite
UPLOADS_DIR=C:\MBPROFIT\data\uploads
APP_URL=https://system.mbprofit.pl
CRON_SECRET=UZUPELNIJ_LOSOWYM_SEKRETEM
SMTP_HOST=
SMTP_PORT=587
SMTP_USER=
SMTP_PASS=
SMTP_FROM=
FLOTA_EMAIL=
```

Zastąp domenę własną. Sekret możesz wygenerować:

```powershell
node.exe -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

**`DATABASE_URL` jest tu ścieżką Windows, a nie adresem `postgres://`.** Obecny kod obsługuje taki zapis i uruchamia PGlite. Stała ścieżka poza kodem chroni przed przypadkowym utworzeniem nowej bazy po zmianie katalogu aplikacji.

Nie kopiuj lokalnego `.env.local` na VPS: mógłby nadpisać konfigurację. Nie ustawiaj też sprzecznych zmiennych `DATABASE_URL` i `UPLOADS_DIR` na poziomie konta/systemu — zmienne procesu mają pierwszeństwo przed plikiem.

Zweryfikuj ścieżkę bez otwierania bazy:

```powershell
node.exe --env-file=.env.production.local -p "process.env.DATABASE_URL"
```

Wynikiem musi być `C:\MBPROFIT\data\pglite`. Skrypty bazodanowe nie wczytują `.env` samodzielnie, dlatego dalej jawnie używamy opcji Node `--env-file`.

## 5. KOMPUTER: wyeksportuj obecną bazę

Zatrzymaj lokalną aplikację przez **Ctrl+C**. Po końcowym eksporcie nie wprowadzaj już danych na komputerze — dalsza praca będzie na VPS.

```powershell
Set-Location C:\_Repos\mbprofit-system\system
npm.cmd run db:eksport -- ..\dane\eksport\baza-vps.json
```

Przed eksportem sprawdź, czy zmienna procesu `DATABASE_URL` nie wskazuje przypadkiem innej bazy. Gdy obecna lokalna baza jest standardowo w `.data\pglite`, skrypt ma korzystać właśnie z niej.

Zachowaj wynik eksportu z liczbami rekordów. Eksport przenosi konta biura, hashe haseł, PIN-y i dane aplikacji. Nie przenosi sesji — użytkownicy zalogują się ponownie.

Przez przekierowanie dysków w RDP lub kopiowanie plików przenieś:

| Z komputera | Na VPS |
| --- | --- |
| `dane\eksport\baza-vps.json` | `C:\MBPROFIT\transfer\baza.json` |
| **zawartość** `system\uploads` | `C:\MBPROFIT\data\uploads` |

Jeśli lokalnie ustawiałeś własny `UPLOADS_DIR`, kopiuj pliki z niego. Jeśli nie ma załączników, pusty katalog docelowy jest poprawny.

W katalogu `uploads` powinny być bezpośrednio foldery miesięcy, np. `2026-11`, a nie dodatkowy poziom `uploads\uploads`.

**Nie kopiuj działającej bazy `.data\pglite` na żywo.** Używamy istniejącego eksportu/importu, a na VPS nadal powstanie lokalna baza PGlite, nie osobny serwer PostgreSQL.

## 6. VPS: zaimportuj dane do pustej bazy PGlite

Aplikacja na VPS nie może jeszcze działać. Uruchom:

```powershell
Set-Location C:\MBPROFIT\app\system
node.exe --env-file=.env.production.local .\node_modules\tsx\dist\cli.mjs `
    .\scripts\przenies-dane.ts import C:\MBPROFIT\transfer\baza.json
```

Oczekiwany komunikat: `Import zakończony`. Porównaj liczby rekordów z eksportem.

**Nie wykonuj wcześniej `npm run db:setup`.** Import sam tworzy schemat i wymaga pustych tabel. Nie generuj nowego administratora, skoro przenosisz dotychczasowe konta.

Jeśli import przerwie się w połowie, może pozostawić część danych. Nie ponawiaj go na tej samej niepustej bazie. Usuń przyczynę, przy zatrzymanej aplikacji zmień nazwę nowego katalogu `C:\MBPROFIT\data\pglite` i importuj ponownie do pustej ścieżki. Nie kasuj katalogu z jedyną kopią danych.

## 7. VPS: sprawdź i zbuduj aplikację

Przy zatrzymanej aplikacji:

```powershell
Set-Location C:\MBPROFIT\app\system
npm.cmd run lint
npm.cmd run build
```

Po każdym poleceniu sprawdź, że zakończyło się powodzeniem. Next.js sam odczytuje `.env.production.local` podczas builda.

Na próbę uruchom:

```powershell
node.exe --env-file=.env.production.local .\node_modules\next\dist\bin\next `
    start --hostname 127.0.0.1 --port 3000
```

W przeglądarce **na VPS** otwórz `http://127.0.0.1:3000/logowanie`. Na tym etapie sprawdzasz tylko, czy strona odpowiada. Pełne logowanie testuj dopiero po HTTPS — ciasteczka w produkcji są `secure`.

Zatrzymaj proces przez **Ctrl+C** przed kolejnym krokiem.

## 8. VPS: uruchom aplikację jako usługę Windows

Nie zostawiaj aplikacji w oknie PowerShell/RDP. Usługa ma działać także po wylogowaniu i uruchamiać się po restarcie.

Skopiuj pobrany `WinSW-x64.exe` do:

```text
C:\MBPROFIT\services\app\mbprofit.exe
```

Obok utwórz **`mbprofit.xml`**:

```xml
<service>
  <id>MBPROFIT</id>
  <name>MBPROFIT</name>
  <description>Aplikacja Next.js z lokalna baza PGlite</description>
  <executable>C:\Program Files\nodejs\node.exe</executable>
  <arguments>--env-file=C:\MBPROFIT\app\system\.env.production.local C:\MBPROFIT\app\system\node_modules\next\dist\bin\next start --hostname 127.0.0.1 --port 3000</arguments>
  <workingdirectory>C:\MBPROFIT\app\system</workingdirectory>
  <startmode>Automatic</startmode>
  <delayedAutoStart>true</delayedAutoStart>
  <stoptimeout>60 sec</stoptimeout>
  <stopparentprocessfirst>true</stopparentprocessfirst>
  <onfailure action="restart" delay="10 sec"/>
  <serviceaccount>
    <domain>NT AUTHORITY</domain>
    <user>LocalService</user>
  </serviceaccount>
  <logpath>C:\MBPROFIT\logs\app</logpath>
  <log mode="roll-by-size">
    <sizeThreshold>10240</sizeThreshold>
    <keepFiles>8</keepFiles>
  </log>
</service>
```

Jeśli Node zainstalowałeś gdzie indziej, popraw `executable`. Usługa uruchamia bezpośrednio Node, bez dodatkowego procesu `npm`.

Nadaj kontu LocalService odczyt kodu oraz zapis danych, cache i logów:

```powershell
New-Item -ItemType Directory -Force -Path C:\MBPROFIT\app\system\.data
icacls.exe C:\MBPROFIT /grant '*S-1-5-19:(RX)'
icacls.exe C:\MBPROFIT\app /grant '*S-1-5-19:(OI)(CI)RX'
icacls.exe C:\MBPROFIT\services /grant '*S-1-5-19:(OI)(CI)RX'
icacls.exe C:\MBPROFIT\data /grant '*S-1-5-19:(OI)(CI)M'
icacls.exe C:\MBPROFIT\logs /grant '*S-1-5-19:(OI)(CI)M'
icacls.exe C:\MBPROFIT\app\system\.next /grant '*S-1-5-19:(OI)(CI)M'
icacls.exe C:\MBPROFIT\app\system\.data /grant '*S-1-5-19:(OI)(CI)M'
icacls.exe C:\MBPROFIT\caddy-data /grant '*S-1-5-19:(OI)(CI)M'

& C:\MBPROFIT\services\app\mbprofit.exe install
Start-Service -Name MBPROFIT
Get-Service -Name MBPROFIT
Invoke-WebRequest http://127.0.0.1:3000/logowanie -UseBasicParsing |
    Select-Object StatusCode
```

Oczekiwane: `Running` i HTTP `200`. Błędy sprawdzaj w `C:\MBPROFIT\logs\app` oraz Podglądzie zdarzeń Windows.

**Sprawdź też zatrzymywanie**, zanim powierzysz usłudze bazę:

```powershell
Stop-Service -Name MBPROFIT
Get-Service -Name MBPROFIT
Test-Path C:\MBPROFIT\data\pglite.lock
```

Oczekiwane: `Stopped` i `False`. WinSW próbuje zatrzymać program sygnałem Ctrl+C, na który kod bazy reaguje zamknięciem PGlite. Jeśli usługa wymusza zakończenie, pozostaje blokada lub proces nadal działa, wyjaśnij przyczynę w logach przed kopiowaniem/importowaniem bazy. Nie używaj wymuszonego zabijania procesu jako zwykłego sposobu zatrzymywania.

```powershell
Start-Service -Name MBPROFIT
```

Nie uruchamiaj drugiej instancji, trybu cluster, równoległego `npm run dev` ani eksportu obok działającej usługi. Wielu użytkowników w przeglądarkach jest w porządku — ograniczenie dotyczy procesów otwierających bazę.

## 9. VPS i DNS: opublikuj aplikację przez HTTPS

Potrzebujesz subdomeny, np. `system.mbprofit.pl`. U operatora DNS dodaj rekord **A** dla `system`, wskazujący publiczny IPv4 VPS. Rekord `AAAA` dodawaj tylko przy działającym IPv6; stary, błędny `AAAA` usuń.

Sprawdź:

```powershell
Resolve-DnsName system.mbprofit.pl -Type A
Get-NetTCPConnection -State Listen -LocalPort 80,443 -ErrorAction SilentlyContinue
```

Dalszy wariant zakłada wolne porty 80/443. Jeśli zajmuje je istniejący IIS lub inna aplikacja, nie zatrzymuj jej w ciemno: najpierw trzeba uzgodnić wspólny reverse proxy albo oddzielny adres IP.

Skopiuj `caddy.exe` do `C:\MBPROFIT\services\caddy`. Drugi egzemplarz WinSW zapisz tam jako **`caddy-service.exe`**.

Utwórz `C:\MBPROFIT\services\caddy\Caddyfile` **bez rozszerzenia `.txt`**:

```caddyfile
{
    storage file_system {
        root C:\MBPROFIT\caddy-data
    }
}

system.mbprofit.pl {
    encode zstd gzip
    reverse_proxy 127.0.0.1:3000
}
```

Zastąp domenę własną. Nie wystawiaj katalogów bazy ani `uploads` jako plików statycznych — kontrolę dostępu realizuje aplikacja.

Obok utwórz **`caddy-service.xml`**:

```xml
<service>
  <id>MBPROFITCaddy</id>
  <name>MBPROFIT HTTPS</name>
  <executable>C:\MBPROFIT\services\caddy\caddy.exe</executable>
  <arguments>run --config C:\MBPROFIT\services\caddy\Caddyfile --adapter caddyfile</arguments>
  <workingdirectory>C:\MBPROFIT\services\caddy</workingdirectory>
  <startmode>Automatic</startmode>
  <stoptimeout>60 sec</stoptimeout>
  <onfailure action="restart" delay="10 sec"/>
  <serviceaccount>
    <domain>NT AUTHORITY</domain>
    <user>LocalService</user>
  </serviceaccount>
  <logpath>C:\MBPROFIT\logs\caddy</logpath>
  <log mode="roll-by-size">
    <sizeThreshold>10240</sizeThreshold>
    <keepFiles>8</keepFiles>
  </log>
</service>
```

Otwórz tylko porty WWW:

```powershell
New-NetFirewallRule -DisplayName 'MBPROFIT HTTP' -Direction Inbound `
    -Action Allow -Protocol TCP -LocalPort 80
New-NetFirewallRule -DisplayName 'MBPROFIT HTTPS' -Direction Inbound `
    -Action Allow -Protocol TCP -LocalPort 443

& C:\MBPROFIT\services\caddy\caddy.exe validate `
    --config C:\MBPROFIT\services\caddy\Caddyfile --adapter caddyfile
& C:\MBPROFIT\services\caddy\caddy-service.exe install
Start-Service -Name MBPROFITCaddy
Get-Service -Name MBPROFIT,MBPROFITCaddy
```

Jeżeli masz dodatkowy firewall sieciowy OVH, dopuść tam również przychodzące TCP 80/443. **Nie otwieraj portu 3000.** Caddy potrzebuje też działającego DNS i dostępu wychodzącego do uzyskania certyfikatu.

Na swoim komputerze i telefonie otwórz `https://system.mbprofit.pl`. Caddy sam uzyska i będzie odnawiać certyfikat. Przy problemie sprawdź DNS, porty oraz `C:\MBPROFIT\logs\caddy`. Nie omijaj ostrzeżeń certyfikatu jako rozwiązania produkcyjnego.

## 10. Sprawdź pełną pracę i niezależność od RDP

Przed oddaniem systemu sprawdź:

- logowanie dotychczasowym kontem biura oraz PIN-em kierowcy;
- stare zgłoszenia, rozpiski, urlopy i dane floty;
- zapis próbnego zgłoszenia, nowego zdjęcia i odczyt starego załącznika;
- dodanie i pobranie dokumentu pojazdu;
- działanie telefonu przez internet komórkowy i lokalizację GPS po zgodzie.

Następnie **wyloguj się z Windows na VPS**, a nie tylko zamknij okno RDP. Aplikacja ma nadal odpowiadać na telefonie.

W uzgodnionym oknie wykonaj restart VPS. Po restarcie sprawdź stronę, logowanie i:

```powershell
Get-Service -Name MBPROFIT,MBPROFITCaddy
```

Obie usługi mają działać bez ponownego ręcznego uruchamiania Node.

Po akceptacji migracji i utworzeniu kopii usuń tymczasowy `C:\MBPROFIT\transfer\baza.json`. Zawiera dane firmy i nie powinien zostawać w folderach transferowych.

## 11. VPS: codzienna kopia bazy i zdjęć

PGlite tworzy dodatkowe kopie JSON przy pierwszym użyciu bazy w procesie. Przy tym wdrożeniu są w `C:\MBPROFIT\app\system\.data\kopie`, **nie obok katalogu wskazanego przez `DATABASE_URL`**. To nie zastępuje harmonogramu ani kopii poza VPS.

Utwórz `C:\MBPROFIT\maintenance\backup.ps1` o treści:

```powershell
$ErrorActionPreference = 'Stop'
$node = 'C:\Program Files\nodejs\node.exe'
$app = 'C:\MBPROFIT\app\system'
$backup = Join-Path 'C:\MBPROFIT\backups' (Get-Date -Format 'yyyy-MM-dd_HHmmss')
if ((Get-Service MBPROFIT).Status -ne 'Running') {
    throw 'Aplikacja nie dziala; sprawdz jej stan przed wykonaniem kopii.'
}
New-Item -ItemType Directory -Path $backup | Out-Null
Stop-Service MBPROFIT
if ((Get-Service MBPROFIT).Status -ne 'Stopped' -or
    (Test-Path 'C:\MBPROFIT\data\pglite.lock')) {
    throw 'Baza nie zostala poprawnie zwolniona. Nie wykonano kopii.'
}
Push-Location $app
try {
    & $node --env-file=.env.production.local .\node_modules\tsx\dist\cli.mjs `
        .\scripts\przenies-dane.ts eksport (Join-Path $backup 'baza.json')
    if ($LASTEXITCODE -ne 0) { throw 'Eksport bazy nie powiodl sie.' }
    Copy-Item C:\MBPROFIT\data\uploads (Join-Path $backup 'uploads') -Recurse
    Copy-Item .env.production.local (Join-Path $backup '.env.production.local')
    Copy-Item C:\MBPROFIT\services (Join-Path $backup 'services') -Recurse
    & 'C:\Program Files\Git\cmd\git.exe' -c safe.directory=C:\MBPROFIT\app `
        -C C:\MBPROFIT\app rev-parse HEAD |
        Set-Content (Join-Path $backup 'commit.txt')
    if ($LASTEXITCODE -ne 0) { throw 'Nie zapisano wersji kodu.' }
    Get-FileHash (Join-Path $backup 'baza.json') -Algorithm SHA256 |
        Format-List | Out-File (Join-Path $backup 'suma-bazy.txt')
    Set-Content (Join-Path $backup 'GOTOWE.txt') 'OK'
}
finally {
    Pop-Location
    Start-Service MBPROFIT
}
```

Kopia obejmuje dane aplikacji, załączniki, konfigurację i hash kodu. Eksport JSON pomija sesje logowania — po odtworzeniu trzeba będzie zalogować się ponownie.

Skrypt zakłada standardową ścieżkę instalacji Git; popraw ją, jeśli wybrałeś inną. Jednorazowe `safe.directory` pozwala zadaniu SYSTEM odczytać wersję repozytorium utworzonego przez administratora, bez zmieniania globalnych ustawień Git.

Uruchom testowo:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File C:\MBPROFIT\maintenance\backup.ps1
```

`Bypass` dotyczy tylko tego uruchomienia, nie zmienia polityki systemowej. Plik skryptu i katalog kopii mają pozostać dostępne tylko administratorom i SYSTEM.

Sprawdź plik `GOTOWE.txt` w nowej kopii i ponowne działanie strony. Na czas eksportu i kopiowania zdjęć aplikacja jest zatrzymana; użytkownik może zobaczyć 502. Harmonogram ustaw w oknie nocnym.

W **Harmonogramie zadań → Utwórz zadanie**:

1. Nazwa: `MBPROFIT backup`, konto: `SYSTEM`, uprawnienia najwyższe; zadanie ma działać bez zalogowanego użytkownika.
2. Wyzwalacz: codziennie, np. 02:00; sprawdź strefę czasową Windows Server.
3. Program: `C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe`.
4. Argumenty: `-NoProfile -ExecutionPolicy Bypass -File C:\MBPROFIT\maintenance\backup.ps1`.
5. Ustawienia: nie uruchamiaj nowej instancji, jeśli poprzednia działa. Nie ustawiaj automatycznego przerywania podczas eksportu.

Przetestuj zadanie przyciskiem **Uruchom**. Sprawdź wynik, świeży `GOTOWE.txt` i działanie aplikacji. Przy błędzie sprawdź historię zadania; nie traktuj samego utworzenia folderu jako sukcesu.

**Kopiuj ukończone kopie także poza VPS**, np. na NAS. Szyfruj je i ogranicz dostęp — zawierają dane oraz sekrety. Ustaw retencję, np. 14 dziennych i 8 tygodniowych, monitoruj wolne miejsce i brak nowych kopii. Powyższy skrypt sam niczego nie usuwa.

### Obowiązkowy test odtwarzania

W oddzielnym katalogu testowym, przy osobno zainstalowanych zależnościach:

1. Ustaw w testowym `.env.production.local` **inne** ścieżki bazy i zdjęć, np. `C:\MBPROFIT-test\data\pglite` oraz `C:\MBPROFIT-test\data\uploads`. Zweryfikuj ścieżkę poleceniem z kroku 4.
2. Wyłącz SMTP i nie uruchamiaj tam usług produkcyjnych.
3. Zaimportuj `baza.json` z kopii poleceniem z kroku 6 do tej nowej pustej bazy. Skopiuj zdjęcia do testowego `uploads`.
4. Zbuduj tę samą wersję kodu i uruchom na innym porcie, np. 3100.
5. Sprawdź raport importu i załączniki. Do pełnego testu logowania użyj oddzielnego HTTPS, np. testowej subdomeny przez Caddy — produkcyjne ciasteczka nie zadziałają prawidłowo po zwykłym HTTP.

Nie testuj odtwarzania na ścieżce bazy produkcyjnej.

## 12. Aktualizowanie i odtwarzanie po awarii

Przy PGlite nie uruchamiaj builda ani narzędzi bazodanowych równolegle z usługą. Build również może dotknąć bazy.

Aktualizacja:

1. Wykonaj sprawdzoną kopię z kroku 11 i zanotuj wersję kodu.
2. Zatrzymaj `Stop-Service MBPROFIT`; potwierdź zatrzymanie i zwolnienie blokady.
3. W `C:\MBPROFIT\app` wykonaj `git pull --ff-only`.
4. W `C:\MBPROFIT\app\system` wykonaj kolejno `npm.cmd ci --include=dev`, `npm.cmd run lint`, `npm.cmd run build`. Przy błędzie nie przechodź dalej.
5. Upewnij się, że LocalService nadal ma uprawnienia do `.next` i `.data` jak w kroku 8, szczególnie gdy katalogi odtworzono od nowa.
6. Wykonaj `Start-Service MBPROFIT`, sprawdź logi, logowanie i zapis danych.

Nie usuwaj katalogu `C:\MBPROFIT\data` ani nie nadpisuj go świeżą kopią aplikacji. Migracje schematu aplikacja wykonuje sama. Nie uruchamiaj `db:setup` przy aktualizacjach.

Odtwarzanie po awarii:

1. Zatrzymaj aplikację. Zachowaj uszkodzony katalog bazy pod inną nazwą do diagnostyki.
2. Przygotuj kod zgodny z `commit.txt` kopii oraz konfigurację usług.
3. Wskaż w `.env.production.local` nowy, pusty katalog PGlite i nowy katalog zdjęć. Odtwórz dane przez import `baza.json`, a załączniki skopiuj z tej samej kopii.
4. Zainstaluj zależności, zbuduj kod, sprawdź uprawnienia i uruchom usługę jak wcześniej.
5. Sprawdź dane i załączniki, dopiero potem dopuść użytkowników. Import JSON nie odtwarza sesji.

Sam powrót do starego kodu po niezgodnej migracji nie wystarczy — potrzebna może być również baza sprzed aktualizacji. Odtworzenie starszej kopii oznacza utratę późniejszych zapisów.

## 13. Opcjonalnie: przypomnienia e-mail

Po uruchomieniu podstawowego systemu uzupełnij SMTP i `FLOTA_EMAIL` w `.env.production.local`, a następnie zrestartuj usługę. Obecny kod obsługuje SMTP loginem i hasłem; nie implementuje OAuth2.

Przypomnienia wywołuje żądanie GET do:

```text
http://127.0.0.1:3000/api/cron/przypomnienia
Authorization: Bearer WARTOSC_CRON_SECRET
```

Ustaw osobne zadanie Harmonogramu, np. na 06:00, które wykona takie żądanie. To wywołanie działającej aplikacji — **nie** osobny proces otwierający PGlite. Nie planuj go równocześnie z backupem. Zweryfikuj wynik `wyslano` i faktyczne doręczenie wiadomości; brak terminów do przypomnienia nie testuje SMTP.

## Źródła

- [Caddy jako usługa Windows](https://caddyserver.com/docs/running#windows-service)
- [WinSW 2.x: konto usługi, katalog roboczy i zatrzymywanie](https://github.com/winsw/winsw/blob/v2.12.0/doc/xmlConfigFile.md)
- [Microsoft: reguły zapory](https://learn.microsoft.com/en-us/powershell/module/netsecurity/new-netfirewallrule)
- [Microsoft: uprawnienia icacls](https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/icacls)
- [Node.js 22: opcje, w tym --env-file](https://nodejs.org/docs/latest-v22.x/api/cli.html)
