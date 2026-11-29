# HTTPS, gdy porty 80 i 443 są już zajęte

**Do sprawdzenia na VPS przez osobę z dostępem RDP.** Na produkcyjnym serwerze porty 80 i 443 są zajęte przez inny program. Standardowa konfiguracja z [WDROZENIE_OVH.md](WDROZENIE_OVH.md) zakłada, że Caddy zajmie te porty. Gdy są zajęte, `instaluj.ps1` nie uruchamia Caddy, tylko wyświetla ostrzeżenie: działająca strona nie zostanie zepsuta, ale system nie będzie dostępny przez HTTPS.

HTTPS da się zachować. Wybór sposobu zależy od tego, **co zajmuje porty 80 i 443**. Najczęściej na Windows Server jest to IIS, wbudowany serwer WWW Windows.

## Ustalenia z 29.11.2026: na VPS działa nginx (strona mbprofit-kamery.pl)

Sprawdzone z zewnątrz, bez logowania na serwer:

- `mbprofit-kamery.pl` wskazuje na adres VPS **51.38.68.130**;
- na porcie 80 odpowiada **nginx 1.29 w wersji dla Windows** (nagłówek `Server: nginx/1.29.0.1 SnowDrop`) i przekierowuje na HTTPS;
- na porcie 443 jest certyfikat **Let's Encrypt** wystawiony 28.11.2026, czyli na serwerze działa już jakiś program, który sam odnawia certyfikaty (np. win-acme albo certbot).

**Wniosek: wariant B (nginx).** Do istniejącego nginx dopisuje się drugą stronę dla `system.mbprofit.pl`, a Caddy nie jest potrzebny. Strona kamer działa dalej bez zmian, bo nginx rozróżnia strony po nazwie domeny. Szczegóły w sekcji [Wariant B: nginx](#wariant-b-nginx-na-tym-serwerze) poniżej. Polecenia diagnostyczne z końca pliku nadal warto uruchomić, żeby potwierdzić, gdzie leży konfiguracja nginx i jaki program odnawia certyfikaty.

## Możliwe rozwiązania

| Wariant | Adres dla kierowców | Kiedy pasuje |
|---|---|---|
| **A. Istniejący IIS przekazuje ruch do aplikacji** (bez Caddy) | `https://system.mbprofit.pl` | **gdy porty trzyma IIS**: najczęstszy przypadek, **rekomendowany** |
| **B. To samo w innym programie, który już tam działa** (nginx, Apache/XAMPP, inny Caddy) | `https://system.mbprofit.pl` | gdy porty zajmuje taki program: dopisuje się w nim jedną stronę |
| **C. Drugi adres IP z OVH** dla VPS-a | `https://system.mbprofit.pl` | gdy nie chcecie ruszać istniejącego serwera WWW. Caddy działa jak w instrukcji, tylko na drugim adresie. Dodatkowy IP w OVH to zwykle jednorazowa opłata |
| **D. Caddy na innym porcie**, np. 8443 | `https://system.mbprofit.pl:8443` | **odradzane**: certyfikat wymaga dostępu do API DNS domeny, część sieci (hotele, firmy, niektóre Wi-Fi) blokuje nietypowe porty, a adres jest mniej wygodny dla kierowców |

### Wariant A w praktyce

- IIS dostaje nową stronę dla `system.mbprofit.pl`, która przekazuje ruch do aplikacji na `127.0.0.1:3000`. Potrzebne są dwa darmowe dodatki Microsoftu: **URL Rewrite** i **Application Request Routing**.
- Certyfikat Let's Encrypt wystawia i co jakiś czas sam odnawia darmowy program **win-acme**.
- Strony, które już działają w IIS, zostają nietknięte, bo IIS rozróżnia strony po nazwie domeny (SNI).
- Po potwierdzeniu wariantu skrypt `instaluj.ps1` dostanie opcję, np. `-Https IIS`, a instrukcja opis kroków.

## Wariant B: nginx na tym serwerze

**Przed zmianami:** ustal, kto opiekuje się stroną kamer, i uzgodnij z nim termin. Każdą zmianę w nginx sprawdza się poleceniem `nginx -t` przed przeładowaniem. Błąd w konfiguracji wyłączyłby także stronę kamer.

### 1. Rekord DNS

Rekord **A** dla `system.mbprofit.pl` ma wskazywać **51.38.68.130**, czyli ten sam adres co `mbprofit-kamery.pl`.

### 2. Aplikacja bez Caddy

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File C:\MBPROFIT\app\system\wdrozenie\instaluj.ps1 `
    -Domena system.mbprofit.pl -Import C:\MBPROFIT\transfer\baza.json -BezHttps
```

Z przełącznikiem `-BezHttps` skrypt nie pobiera ani nie instaluje Caddy i nie zmienia reguł zapory dla portów 80/443. Aplikacja działa jako usługa tylko na `127.0.0.1:3000`, a HTTPS zapewnia nginx.

### 3. Certyfikat dla system.mbprofit.pl

Użyj **tego samego programu**, który odnawia certyfikat kamer (patrz polecenia diagnostyczne niżej), i dodaj w nim drugą domenę. Przykład dla win-acme z walidacją przez pliki w katalogu nginx:

```powershell
wacs.exe --source manual --host system.mbprofit.pl --validation filesystem --webroot "C:\nginx\html" `
    --store pemfiles --pemfilespath "C:\nginx\ssl" --installation none
```

Ścieżki `C:\nginx\…` zastąp rzeczywistymi. Walidacja przez pliki wymaga, żeby nginx dla `system.mbprofit.pl` na porcie 80 serwował `/.well-known/acme-challenge/` z katalogu `--webroot`, czyli pierwszego bloku z punktu 4. Dlatego najpierw dodaj sam blok `listen 80`, przeładuj nginx, wystaw certyfikat, a dopiero potem dodaj blok `listen 443`.

Jeśli certyfikat kamer odnawia certbot, odpowiednikiem jest `certbot certonly --webroot -w C:\nginx\html -d system.mbprofit.pl`.

### 4. Strona w nginx

W pliku konfiguracji nginx (`nginx.conf` albo plik dołączany z `conf.d`, tam gdzie jest blok `server` kamer) dopisz **obok** istniejących bloków, nie zmieniając ich:

```nginx
# MBPROFIT: system zgłoszeń, rozpiski, urlopów i floty
server {
    listen 80;
    server_name system.mbprofit.pl;

    location /.well-known/acme-challenge/ {
        root C:/nginx/html;          # ten sam katalog co --webroot przy certyfikacie
    }
    location / {
        return 301 https://$host$request_uri;
    }
}

server {
    listen 443 ssl;
    http2 on;
    server_name system.mbprofit.pl;

    ssl_certificate     C:/nginx/ssl/system.mbprofit.pl-chain.pem;   # nazwy plików zgodne z programem do certyfikatów
    ssl_certificate_key C:/nginx/ssl/system.mbprofit.pl-key.pem;

    client_max_body_size 10m;        # zdjęcia i dokumenty do 6 MB; domyślny 1 MB blokowałby wysyłanie zdjęć

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Host $host;
        proxy_set_header X-Forwarded-Proto https;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_read_timeout 120s;
    }
}
```

Uwagi:

- W ścieżkach nginx na Windows używa się `/` zamiast `\`.
- `http2 on;` wymaga nginx 1.25.1 lub nowszego. Ten serwer ma 1.29, więc jest w porządku.
- **`Host` i `X-Forwarded-Host` są konieczne.** Bez nich aplikacja odrzuca zapisy formularzy jako żądania z obcej strony.

Sprawdzenie i przeładowanie, w katalogu nginx:

```powershell
.\nginx.exe -t
.\nginx.exe -s reload
```

Jeśli nginx działa jako usługa Windows (np. przez NSSM albo WinSW), zamiast `-s reload` może być potrzebny `Restart-Service <nazwa>`. Nazwę pokażą polecenia diagnostyczne.

### 5. Sprawdzenie

- `https://system.mbprofit.pl` otwiera logowanie z ważnym certyfikatem;
- `https://mbprofit-kamery.pl` działa jak wcześniej;
- w systemie da się zalogować i dodać zgłoszenie ze zdjęciem z telefonu (to sprawdza `client_max_body_size`);
- program do certyfikatów ma zaplanowane odnawianie także dla `system.mbprofit.pl`.

## Co sprawdzić na serwerze

Uruchom poniższe polecenia w **PowerShell jako administrator** i przekaż wynik (np. do rozmowy z Claude albo osobie prowadzącej wdrożenie). Polecenia niczego nie zmieniają, tylko odczytują stan.

**1. Który program zajmuje porty 80 i 443:**

```powershell
Get-NetTCPConnection -State Listen -LocalPort 80,443 | Select-Object LocalAddress, LocalPort, OwningProcess, @{n='Program';e={(Get-Process -Id $_.OwningProcess).Name}}
```

**2. Czy działa IIS i jakie ma strony:**

```powershell
Get-Service W3SVC -ErrorAction SilentlyContinue; Import-Module WebAdministration -ErrorAction SilentlyContinue; Get-Website | Select-Object Name, State, @{n='Adresy';e={$_.bindings.Collection.bindingInformation -join ', '}}
```

**3. Jakie adresy IP ma serwer:**

```powershell
Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -notlike '127.*' } | Select-Object IPAddress, InterfaceAlias
```

### Jak czytać wynik

| Wynik | Znaczenie | Wariant |
|---|---|---|
| program **`System`** (PID 4) przy portach i usługa `W3SVC` w stanie `Running` | porty trzyma IIS (albo inna usługa korzystająca z http.sys) | **A** |
| nazwa programu, np. `nginx`, `httpd`, `caddy` | porty trzyma inny serwer WWW | **B** |
| `System` (PID 4), ale bez usługi `W3SVC` | inna usługa Windows korzystająca z http.sys; trzeba ustalić jaka: `netsh http show servicestate` | do ustalenia |
| więcej niż jeden publiczny adres IP w poleceniu 3 | można przypisać Caddy osobny adres | **C** możliwy bez dokupowania IP |

Warto też zapisać, **co działa na zajętych portach** (np. strona firmowa, panel innego programu) i kto się tym opiekuje. Przy wariantach A i B dodaje się nową stronę obok istniejących, więc trzeba uważać, żeby nie zmienić ich ustawień.

### Dodatkowo dla nginx (ten serwer)

**4. Gdzie jest nginx i jak jest uruchamiany:**

```powershell
Get-Process nginx | Select-Object Id, Path -Unique
Get-CimInstance Win32_Service | Where-Object { $_.PathName -match 'nginx|nssm|winsw' } | Select-Object Name, State, PathName
```

Plik konfiguracji leży zwykle w podfolderze `conf` obok `nginx.exe` (`conf\nginx.conf`). Przed zmianami **zrób jego kopię**.

**5. Jaki program odnawia certyfikat kamer:**

```powershell
Get-ScheduledTask | Where-Object { $_.TaskName -match 'acme|wacs|certbot|letsencrypt|cert' } | Select-Object TaskName, State, @{n='Polecenie';e={$_.Actions.Execute + ' ' + $_.Actions.Arguments}}
Test-Path 'C:\ProgramData\win-acme', 'C:\Certbot'
```

Zadanie z `wacs.exe` lub folder `C:\ProgramData\win-acme` oznacza win-acme, a `certbot` lub folder `C:\Certbot` oznacza certbota.

## Gotowość produkcyjna

nginx przed aplikacją to typowy układ produkcyjny. Przy kilku osobach w biurze i około 80 kierowcach obciążenie jest niewielkie. Sam sposób wdrożenia nie blokuje produkcji, ale przed jej ogłoszeniem trzeba domknąć poniższe punkty.

### Ryzyka wspólnego serwera z kamerami

| Ryzyko | Jak ograniczyć |
|---|---|
| **Jeden nginx dla dwóch systemów:** błąd w konfiguracji wyłącza oba | zawsze `nginx -t` przed przeładowaniem, kopia pliku konfiguracji, zmiany w uzgodnionym terminie z opiekunem kamer |
| **Wspólne zasoby:** oprogramowanie kamer (zwłaszcza nagrywanie) może zużywać dużo RAM, CPU i dysku | przed wdrożeniem sprawdzić wolną pamięć i miejsce na dysku; system potrzebuje ok. 1–1,5 GB RAM i kilku GB dysku |
| **Restart lub awaria serwera** zatrzymuje oba systemy | usługi startują same po restarcie; okno aktualizacji Windows ustawić w nocy (poza 02:00, gdy działa kopia) |
| **nginx dla Windows** jest mniej wydajny niż wersja linuksowa (oficjalnie ma ograniczenia) | przy tej skali bez znaczenia; ustalić, kto i jak go aktualizuje |
| **Dwóch administratorów jednego serwera** | ustalić, kto za co odpowiada i kto może restartować serwer |

### Lista kontrolna przed uruchomieniem produkcyjnym

- [ ] **Instalacja na VPS:** `instaluj.ps1 -BezHttps` i strona w nginx (ten plik). Skrypty zostały sprawdzone lokalnie na PostgreSQL, ale na serwerze jeszcze nie działały.
- [ ] **Testy z sekcji 5 [WDROZENIE_OVH.md](WDROZENIE_OVH.md):** logowanie biura i kierowców, zgłoszenie ze zdjęciem z telefonu przez internet komórkowy, restart VPS-a. Dodatkowo: **strona kamer działa jak wcześniej**.
- [ ] **Kopia poza serwerem.** Bez niej awaria VPS-a oznacza utratę danych. Na start wystarczy automatyczna kopia VPS-a w panelu OVH albo cotygodniowe kopiowanie najnowszej kopii na NAS.
- [ ] **Test odtworzenia kopii** według sekcji 6 [WDROZENIE_OVH.md](WDROZENIE_OVH.md).
- [ ] **Konta:** nowe hasło admina (ustawia je skrypt), konta imienne dla biura, wyłączenie wspólnego `admin`, PIN-y dla kierowców.
- [ ] **Certyfikat** dla `system.mbprofit.pl` ma zaplanowane automatyczne odnawianie.
- [ ] **Monitoring dostępności**, np. darmowy UptimeRobot z mailem, gdy strona nie odpowiada.
- [ ] **Dostęp RDP:** silne hasła, a jeśli się da, dostęp ograniczony do adresów IP biura (dotyczy serwera niezależnie od systemu).
- [ ] **Pilotaż (etap C planu):** 1–2 tygodnie pracy równolegle z Excelem, zanim wyłączycie stare narzędzia.
