# Wdrożenie na OVH: Windows Server + PostgreSQL

Wykorzystujesz istniejący VPS z Windows Server. Dostęp jest przez RDP.

```text
telefon / przeglądarka ──HTTPS──▶ Caddy (usługa „MBPROFIT HTTPS”, porty 80/443)
                                    └─▶ aplikacja Next.js (usługa „MBPROFIT”, tylko 127.0.0.1:3000)
                                          ├─▶ PostgreSQL (usługa postgresql-x64-…, tylko localhost:5432)
                                          └─▶ zdjęcia i dokumenty: C:\MBPROFIT\data\uploads
```

Wszystko działa jako usługi Windows: niezależnie od tego, czy ktoś jest zalogowany przez RDP, i automatycznie po restarcie serwera.

**Większość pracy wykonują skrypty z folderu `system/wdrozenie/`.** Ręcznie instalujesz tylko trzy programy z instalatorów i przenosisz dane.

| Skrypt | Do czego |
| --- | --- |
| `instaluj.ps1` | pierwsza instalacja: katalogi i uprawnienia, baza i użytkownik PostgreSQL, plik konfiguracji z losowymi hasłami, budowa, import danych, nowe hasło admina, usługi, HTTPS, zapora, zadania nocne |
| `aktualizuj.ps1` | nowa wersja z GitHub: kopia → pobranie → budowa → restart → sprawdzenie; przy błędzie budowy sam wraca do poprzedniej wersji |
| `kopia.ps1` | kopia bazy (pg_dump i JSON), zdjęć i konfiguracji **bez zatrzymywania aplikacji**, usuwanie starych kopii |
| `przypomnienia.ps1` | codzienny e-mail o terminach floty (działa po uzupełnieniu SMTP) |

Wymagania: Windows Server 2019, 2022 lub 2025 (x64), co najmniej 4 GB RAM i 20 GB wolnego miejsca. Polecenia wpisuj w **PowerShell uruchomionym jako administrator**. Kroki oznaczone **KOMPUTER** wykonujesz u siebie, a **VPS** w oknie RDP.

---

## 1. VPS: zainstaluj trzy programy

Pobierz je przeglądarką na VPS i zainstaluj z domyślnymi ustawieniami, chyba że w tabeli jest inaczej.

| Program | Co wybrać | Uwagi przy instalacji |
| --- | --- | --- |
| [Node.js](https://nodejs.org/en/download) | **24 LTS**, Windows Installer (.msi) x64 | domyślnie; okienko „Tools for Native Modules” możesz pominąć |
| [Git for Windows](https://git-scm.com/downloads/win) | 64-bit | domyślnie |
| [PostgreSQL](https://www.enterprisedb.com/downloads/postgres-postgresql-downloads) | najnowsza wersja, Windows x86-64 | patrz niżej |

Ustawienia instalatora PostgreSQL:

- **Komponenty:** PostgreSQL Server, pgAdmin 4 i Command Line Tools. **Stack Builder odznacz.**
- **Hasło użytkownika `postgres`:** wymyśl silne hasło i zapisz je w menedżerze haseł. Skrypt zapyta o nie tylko raz, przy instalacji, a potem przyda się do odtwarzania kopii.
- **Port** zostaw 5432, a **Locale** zostaw `[Default locale]`.
- Na końcu nie uruchamiaj Stack Buildera.

Zamknij PowerShell, otwórz go ponownie jako administrator i sprawdź:

```powershell
node.exe --version
git --version
Get-Service postgresql*
```

Oczekiwane wyniki: `v24.x`, wersja Git i usługa `postgresql-x64-…` w stanie `Running`.

## 2. DNS: subdomena

U operatora domeny dodaj rekord **A**: `system` (czyli `system.mbprofit.pl`) wskazujący publiczny adres IPv4 VPS-a. Rekord `AAAA` dodaj tylko wtedy, gdy VPS ma działające IPv6. Zmiana zwykle zaczyna działać po kilku do kilkudziesięciu minut.

```powershell
Resolve-DnsName system.mbprofit.pl -Type A
```

Jeśli w panelu OVH jest włączony **Network Firewall** dla adresu IP, dopuść w nim przychodzące TCP 80 i 443.

## 3. KOMPUTER: wyeksportuj dane

1. Zatrzymaj lokalny system: w oknie `URUCHOM.bat` albo `npm run dev` naciśnij **Ctrl+C**. Od tej chwili nie wprowadzaj już danych na komputerze.
2. W folderze `system` aplikacji uruchom:

   ```powershell
   npm.cmd run db:eksport -- ..\dane\eksport\baza-vps.json
   ```

   Zachowaj wypisane liczby rekordów, przydadzą się do porównania po imporcie.
3. Przez RDP skopiuj na VPS, np. zaznaczając w kliencie RDP „Dyski lokalne” i przeciągając pliki:

| Z komputera | Na VPS |
| --- | --- |
| `dane\eksport\baza-vps.json` | `C:\MBPROFIT\transfer\baza.json` |
| **zawartość** folderu `system\uploads` (foldery miesięcy, np. `2026-11`) | `C:\MBPROFIT\data\uploads` |

Foldery `C:\MBPROFIT\transfer` i `C:\MBPROFIT\data\uploads` utwórz ręcznie, jeśli jeszcze ich nie ma. Plik eksportu zawiera dane osobowe, więc nie wysyłaj go mailem i nie wrzucaj na publiczne dyski.

> Przed eksportem upewnij się, że na GitHubie jest wersja kodu, która ma działać na serwerze. Serwer pobiera kod tylko z GitHuba.

## 4. VPS: pobierz kod i uruchom instalację

```powershell
git clone https://github.com/szymonbialczyk93/mbprofit-system.git C:\MBPROFIT\app
```

Repozytorium jest prywatne, więc przy pierwszym pobraniu otworzy się okno logowania do GitHuba. Zaloguj się w nim. Nie wpisuj tokena w adres repozytorium.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File C:\MBPROFIT\app\system\wdrozenie\instaluj.ps1 `
    -Domena system.mbprofit.pl -Import C:\MBPROFIT\transfer\baza.json
```

`-ExecutionPolicy Bypass` dotyczy tylko tego jednego uruchomienia i nie zmienia ustawień systemu.

Skrypt zapyta o hasło użytkownika `postgres` z kroku 1, a potem wykona 9 kroków, wypisując postęp. Budowa trwa kilka minut. Przy błędzie zatrzymuje się z opisem, co poprawić, i można go uruchomić ponownie: wykonane kroki pomija, a istniejącej bazy ani konfiguracji nie nadpisuje.

**Zapisz nowe hasło konta `admin`**, które skrypt wypisze po imporcie. Testowe hasło z komputera przestaje wtedy działać.

Co skrypt ustawia (dla wiedzy, bez potrzeby powtarzania ręcznie):

- `C:\MBPROFIT` dostępny tylko dla administratorów i SYSTEM. Usługa działa na ograniczonym koncie LocalService, które może tylko czytać kod i zapisywać dane, logi oraz cache.
- PostgreSQL: użytkownik i baza `mbprofit` z losowym hasłem. Baza nasłuchuje **tylko na localhost**, więc z internetu jest niedostępna.
- `C:\MBPROFIT\app\system\.env.production.local`: adres bazy, katalog zdjęć, adres strony i sekret do przypomnień. Ten plik zawiera hasła: nie kopiuj go do repozytorium ani na pocztę.
- Usługi **MBPROFIT** i **MBPROFIT HTTPS**: WinSW i Caddy pobrane z oficjalnych stron, certyfikat HTTPS uzyskiwany i odnawiany automatycznie.
- Zapora Windows przepuszcza tylko porty 80 i 443. Porty 3000 (aplikacja) i 5432 (baza) zostają zamknięte.
- Harmonogram zadań: **MBPROFIT kopia** o 02:00 i **MBPROFIT przypomnienia** o 06:00.
- Klucze powiadomień push dla kierowców (`VAPID_…` w `.env.production.local`). Nie zmieniaj ich: nowe klucze wyłączają powiadomienia na wszystkich telefonach. Plik konfiguracji jest w każdej nocnej kopii.

Jeśli skrypt zgłosi, że porty 80/443 zajmuje inny program (np. IIS), nie wyłączaj go w ciemno. Najpierw ustal, co na nim działa. Sposoby na zachowanie HTTPS w takiej sytuacji i polecenia diagnostyczne są w [WDROZENIE_PORTY_80_443.md](WDROZENIE_PORTY_80_443.md). **Na obecnym serwerze produkcyjnym porty są zajęte, więc najpierw przejdź przez ten plik.**

## 5. Sprawdź działanie

Na komputerze i na telefonie przez internet komórkowy otwórz `https://system.mbprofit.pl` i sprawdź:

- logowanie kontem `admin` (nowym hasłem) i PIN-em kierowcy;
- stare zgłoszenia, rozpiski, urlopy, flotę oraz zdjęcie starej usterki;
- dodanie próbnego zgłoszenia ze zdjęciem i dokumentu pojazdu, a potem ich usunięcie;
- zgłoszenie usterki z telefonu z lokalizacją GPS;
- **powiadomienia push:** na telefonie kierowcy stuknij „🔔 Włącz powiadomienia” (na iPhonie najpierw dodaj stronę do ekranu początkowego) i sprawdź, czy przychodzi powiadomienie próbne, a potem przypisz temu kierowcy próbne zgłoszenie w biurze.

Następnie:

1. **Wyloguj się z Windows** na VPS (Start → Wyloguj), a nie tylko zamknij okno RDP. Strona ma dalej działać.
2. W spokojnej porze zrestartuj VPS. Po restarcie strona ma działać bez żadnych ręcznych kroków.
3. Wykonaj pierwszą kopię i sprawdź, czy w `C:\MBPROFIT\backups\<data>` jest `GOTOWE.txt`:

   ```powershell
   Start-ScheduledTask 'MBPROFIT kopia'
   Get-Content C:\MBPROFIT\logs\kopia.log -Tail 20
   ```

4. Załóż konta imienne. W systemie wejdź w **Użytkownicy** i dodaj konto `admin` dla siebie i jednej osoby z zarządu oraz konta `dyspozytor` dla biura. Potem wyłącz wspólne konto `admin`.
5. Usuń `C:\MBPROFIT\transfer\baza.json` i plik eksportu z komputera, po upewnieniu się, że kopia z punktu 3 się udała.

## 6. Kopie zapasowe

Co noc o 02:00 `kopia.ps1` zapisuje w `C:\MBPROFIT\backups\RRRR-MM-DD_GGMM\`:

| Plik | Zawartość |
| --- | --- |
| `baza.dump` | pełna kopia bazy (`pg_dump`); odtwarzana przez `pg_restore` |
| `baza.json` | te same dane w formacie aplikacji, niezależnym od wersji PostgreSQL; odtwarzany przez `db:import`, także lokalnie na komputerze |
| `uploads\` | zdjęcia i dokumenty |
| `.env.production.local`, `services\` | konfiguracja (zawiera hasła) |
| `commit.txt`, `sumy.txt`, `GOTOWE.txt` | wersja kodu, sumy kontrolne, znacznik udanej kopii |

Aplikacja działa w trakcie kopii. Kopie starsze niż 30 dni są usuwane, ale 3 najnowsze zostają zawsze. Log jest w `C:\MBPROFIT\logs\kopia.log`.

**Kopia poza serwerem jest konieczna.** Awaria lub utrata VPS-a zabiera ze sobą również kopie leżące na nim. Docelowe rozwiązanie ustalamy w etapie E planu (NAS, Microsoft 365). Do tego czasu:

- **Najprościej:** w panelu OVH włącz dla VPS-a opcję **automatycznej kopii zapasowej** (płatna, kilkanaście zł miesięcznie). OVH codziennie kopiuje cały serwer poza nim.
- **Dodatkowo raz w tygodniu:** przez RDP skopiuj najnowszy folder z `C:\MBPROFIT\backups` na NAS, np. do `zarzad\kopie-systemu`.
- `kopia.ps1` ma parametr `-KopiaPoza <ścieżka>`. Po ustaleniu miejsca docelowego (np. folder synchronizowany z firmowym OneDrive/SharePoint) wystarczy dopisać go w zadaniu Harmonogramu.

### Test odtworzenia (raz po wdrożeniu, potem co kwartał)

Odtwarza kopię do osobnej, testowej bazy i porównuje liczbę zgłoszeń. Produkcja działa w tym czasie normalnie.

```powershell
$pg = (Get-ChildItem 'C:\Program Files\PostgreSQL\*\bin' | Select-Object -Last 1).FullName
$kopia = (Get-ChildItem C:\MBPROFIT\backups -Directory | Sort-Object Name | Select-Object -Last 1).FullName
& "$pg\psql.exe" -h 127.0.0.1 -U postgres -c "create database mbprofit_test owner mbprofit template template0 encoding 'UTF8'"
& "$pg\pg_restore.exe" -h 127.0.0.1 -U postgres -d mbprofit_test --no-owner --role=mbprofit "$kopia\baza.dump"
& "$pg\psql.exe" -h 127.0.0.1 -U postgres -d mbprofit_test -c "select count(*) as zgloszenia from zgloszenia"
& "$pg\psql.exe" -h 127.0.0.1 -U postgres -d mbprofit -c "select count(*) as zgloszenia from zgloszenia"
& "$pg\psql.exe" -h 127.0.0.1 -U postgres -c "drop database mbprofit_test"
```

Przy każdym poleceniu psql zapyta o hasło `postgres`. Obie liczby zgłoszeń powinny być równe albo produkcyjna nieco większa, jeśli po kopii doszły nowe zgłoszenia.

## 7. Aktualizacje

Po wysłaniu nowej wersji na GitHub:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File C:\MBPROFIT\app\system\wdrozenie\aktualizuj.ps1
```

Skrypt najpierw robi kopię, potem pobiera kod, buduje go i uruchamia aplikację. Zmiany w bazie (migracje) wykonują się same przy starcie aplikacji. Przerwa w działaniu trwa około 2–4 minut, więc aktualizuj poza godzinami pracy biura. Jeśli budowa się nie uda, skrypt sam wraca do poprzedniej wersji.

Nie zmieniaj ręcznie plików kodu na serwerze. Skrypt wykryje takie zmiany i odmówi aktualizacji.

**Pierwsza aktualizacja serwera zainstalowanego wersją sprzed 01.12.2026** (commit `bde8b73` lub starszy): uruchom skrypt **dwa razy**. Pierwsze uruchomienie wykonuje jeszcze starą wersję skryptu: pobiera i buduje nowy kod. Drugie, z przełącznikiem `-Wymus`, wykonuje już nowy skrypt: dopisuje klucze powiadomień push, ustawia automatyczny start PostgreSQL i zakłada zadanie kontrolne.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File C:\MBPROFIT\app\system\wdrozenie\aktualizuj.ps1 -Wymus
```

**Windows Update:** restarty są bezpieczne, bo PostgreSQL po nagłym zatrzymaniu sam odtwarza spójny stan, a usługi startują automatycznie. Mimo to ustaw okno restartów na noc, poza godziną 02:00.

**Zabezpieczenie bazy** (od 01.12.2026; wcześniej zatrzymana usługa PostgreSQL powodowała błąd 500 na stronach korzystających z danych):

- `instaluj.ps1`, `aktualizuj.ps1` i nocna `kopia.ps1` sprawdzają, czy PostgreSQL działa. Ustawiają jego automatyczny start, a po awarii Windows sam uruchamia usługę ponownie (3 próby co minutę).
- Zadanie **MBPROFIT kontrola** co 5 minut uruchamia PostgreSQL, aplikację i Caddy, jeśli stoją. Nie przeszkadza w trakcie aktualizacji. Wpisy pojawiają się w `C:\MBPROFIT\logs\kontrola.log` tylko wtedy, gdy zadanie coś naprawiało. Jeśli przybywa ich często, sprawdź przyczynę w logu PostgreSQL (`C:\Program Files\PostgreSQL\<wersja>\data\log`).

## 8. Odtwarzanie po awarii

**Uszkodzona baza lub błędnie usunięte dane:** odtwarzasz bazę z wybranej kopii, a obecną zostawiasz pod inną nazwą do wglądu.

```powershell
$pg = (Get-ChildItem 'C:\Program Files\PostgreSQL\*\bin' | Select-Object -Last 1).FullName
$kopia = 'C:\MBPROFIT\backups\2026-12-01_0200'   # wybrana kopia z GOTOWE.txt
Stop-Service MBPROFIT
& "$pg\psql.exe" -h 127.0.0.1 -U postgres -c "alter database mbprofit rename to mbprofit_przed_odtworzeniem"
& "$pg\psql.exe" -h 127.0.0.1 -U postgres -c "create database mbprofit owner mbprofit template template0 encoding 'UTF8'"
& "$pg\pg_restore.exe" -h 127.0.0.1 -U postgres -d mbprofit --no-owner --role=mbprofit "$kopia\baza.dump"
robocopy "$kopia\uploads" C:\MBPROFIT\data\uploads /E
Start-Service MBPROFIT
```

Sprawdź dane w aplikacji. Gdy wszystko jest w porządku, starą bazę można później usunąć (`drop database mbprofit_przed_odtworzeniem`). Wszystko, co zapisano po wykonaniu kopii, trzeba wprowadzić ponownie.

**Nowy serwer (utrata VPS-a):** wykonaj kroki 1, 2 i 4, podając w `-Import` plik `baza.json` z ostatniej kopii, a zawartość jej folderu `uploads` skopiuj do `C:\MBPROFIT\data\uploads`. Konta i hasła biura przechodzą z danymi. Skrypt ustawi tylko nowe hasło kontu `admin`.

**Nikt nie może się zalogować** (zapomniane hasło, zablokowane konto):

```powershell
Set-Location C:\MBPROFIT\app\system
npm.cmd run konto -- lista
npm.cmd run konto -- haslo <login>
```

Polecenie ustawia nowe losowe hasło, odblokowuje i włącza konto.

## 9. Przypomnienia e-mail (opcjonalnie)

W `C:\MBPROFIT\app\system\.env.production.local` uzupełnij `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` i `FLOTA_EMAIL` (kilka adresów rozdzielasz przecinkami). Dla Microsoft 365 `SMTP_HOST` to `smtp.office365.com`, a skrzynka musi mieć włączone uwierzytelnione SMTP. Następnie:

```powershell
Restart-Service MBPROFIT
Start-ScheduledTask 'MBPROFIT przypomnienia'
Get-Content C:\MBPROFIT\logs\przypomnienia.log -Tail 5
```

`wyslano=True` oznacza wysłanie. Jeśli w log jest „brak terminów do przypomnienia”, nie było czego wysłać, więc SMTP nie zostało jeszcze sprawdzone.

## 10. Gdy coś nie działa

| Objaw | Gdzie szukać |
| --- | --- |
| strona nie odpowiada | `Get-Service MBPROFIT,MBPROFITCaddy,postgresql*`; logi w `C:\MBPROFIT\logs\app` |
| błąd certyfikatu lub brak HTTPS | rekord DNS A, porty 80/443 w zaporze OVH; `C:\MBPROFIT\logs\caddy` |
| „Brak dostępu” albo wylogowywanie | strona musi być otwierana przez `https://`; ciasteczka logowania nie działają przez zwykłe `http://` |
| kopia nieudana | `C:\MBPROFIT\logs\kopia.log`, historia zadania w Harmonogramie |
| po zmianie `.env.production.local` nic się nie zmieniło | `Restart-Service MBPROFIT` |

## Co się zmieniło względem wersji z PGlite

- **Baza:** PostgreSQL jako usługa Windows zamiast PGlite w katalogu. Baza nie ulega uszkodzeniu przy nagłym restarcie, a kopia nie wymaga zatrzymywania aplikacji (wcześniej co noc była przerwa i błąd 502).
- **Mniej ręcznej pracy:** pliki XML usług, Caddyfile, uprawnienia, zapora i zadania Harmonogramu są tworzone przez `instaluj.ps1`, a nie przepisywane z instrukcji.
- **Skrypty bazy same czytają konfigurację:** `db:import`, `db:eksport` i `konto` czytają `.env.production.local`, więc nie trzeba już podawać `node --env-file … tsx\dist\cli.mjs`.
- **Bez zmian:** WinSW, Caddy, katalogi `C:\MBPROFIT` i użycie `npm.cmd`.

## Źródła

- [PostgreSQL: instalator dla Windows (EDB)](https://www.postgresql.org/download/windows/)
- [PostgreSQL: pg_dump](https://www.postgresql.org/docs/current/app-pgdump.html) i [pg_restore](https://www.postgresql.org/docs/current/app-pgrestore.html)
- [Caddy jako usługa Windows](https://caddyserver.com/docs/running#windows-service)
- [WinSW 2.x: konfiguracja XML](https://github.com/winsw/winsw/blob/v2.12.0/doc/xmlConfigFile.md)
- [Microsoft: Register-ScheduledTask](https://learn.microsoft.com/en-us/powershell/module/scheduledtasks/register-scheduledtask)
