# MBPROFIT: system operacyjny

Aplikacja webowa dla biura (komputer) i kierowców (telefon).

**Gotowe moduły:** zgłoszenia, rozpiska dzienna z historią obecności, urlopy i nieobecności, flota (terminy, naprawy, usterki, koszty), statystyki, słowniki (dodawanie pracowników i PIN-y, brygady MPO, kategorie), konta biura, panel serwisów zewnętrznych.
**Stan:** prototyp działający lokalnie, przed pilotażem z biurem i wdrożeniem na serwer. Plan kolejnych kroków jest w `../PLAN_DZIALANIA.md`.

## Uruchomienie lokalne

Wymagany jest Node.js 20.9+. Docker i PostgreSQL nie są potrzebne, bo lokalnie działa PGlite (PostgreSQL w pliku `.data/pglite`).

```powershell
cd C:\Users\Szymo\apka\system
npm install
npm run db:setup   # migracje + import słowników, dziennika, urlopów, rozpiski, terminów floty + konto „admin”
npm run dev        # http://localhost:3000
```

- **Panel biura:** http://localhost:3000. Login `admin`, hasło startowe jest w pliku `system/.env.local`. **Po pierwszym logowaniu zmień hasło** (kliknij nazwę użytkownika w prawym górnym rogu) i usuń linie `ADMIN_…` z `.env.local`.
- **Kierowca:** http://localhost:3000/kierowca. Najpierw nadaj PIN w **Słowniki → Pracownicy i PIN-y**.
- **Nowy pracownik:** dodaj go w **Słowniki → Pracownicy i PIN-y**, bez importu CSV. ID jest nadawane automatycznie; dostęp do telefonu wymaga osobnego nadania PIN-u. Status `zwolniony` lub `wyrejestrowany` usuwa PIN i sesje kierowcy; powrót do aktywności wymaga nowego PIN-u. Zmiana lub usunięcie PIN-u wylogowuje dotychczasowe sesje.

> `npm run db:setup` i `npm run dev` nie mogą działać jednocześnie, bo lokalna baza jest w pliku. Przed ponownym importem zatrzymaj serwer.
> **Baza jest źródłem prawdy.** Ponowne `npm run db:setup` tylko dodaje nowych pracowników i pojazdy, a zmian wprowadzonych w aplikacji nie rusza. Nadpisanie danymi z CSV wymaga świadomej flagi: `npm run db:setup -- --nadpisz`. Zgłoszenia, urlopy z TeamUp, rozpiska z Excela i terminy floty są importowane tylko do pustych tabel.
> Pełny reset: zatrzymaj serwer, usuń folder `.data`, usuń linie `ADMIN_…` z `.env.local` i uruchom `npm run db:setup`.

### Lokalna baza: bezpieczeństwo danych

- **Jeden proces naraz.** Lokalnej bazy (PGlite) nie może używać jednocześnie serwer i skrypt (`db:setup`, `db:eksport`, `db:import`), bo zapisy się mieszają i baza ulega uszkodzeniu (tak było 27.11.2026). Aplikacja zakłada blokadę `.data/pglite.lock`, a drugi proces dostaje komunikat „Lokalna baza jest używana przez inny proces…”. **Zatrzymuj serwer przez Ctrl+C** (baza zamyka się wtedy poprawnie), a dopiero potem uruchamiaj skrypty.
- **Kopia przy każdym starcie.** Przy pierwszym połączeniu aplikacja zapisuje zrzut danych do `.data/kopie/baza-RRRR-MM-DD_GGMM.json`; zostaje 10 najnowszych. Odtworzenie: zatrzymaj serwer, zmień nazwę folderu `.data/pglite`, a potem `npm run db:import -- .data/kopie/<plik>.json`.
- **Migracje schematu** wykonują się automatycznie przy starcie aplikacji. Ręczne `db:setup` jest potrzebne tylko przy pierwszym uruchomieniu.
- **Gdy baza się nie otwiera** („PGlite failed to initialize properly”), najpierw skopiuj cały folder `.data/pglite`. Potem odtwórz dane z najnowszej kopii z `.data/kopie` albo napraw bazę narzędziem `pg_resetwal` z PostgreSQL tej samej wersji (obecnie 19), uruchomionym na kopii.

Na serwerze działa zwykły PostgreSQL, więc te ograniczenia dotyczą tylko komputera, na którym testujesz lokalnie.

## Moduły

### Zgłoszenia

| Kto | Co robi |
|---|---|
| Dyspozytor | **Zgłoszenia → Nowe**: adres (podpowiedzi ulic z historii), opis, sektor, typ deklaracji. Kategoria uzupełnia się sama z opisu. Odbiorca: **nasz kierowca** (zgłoszenie pojawia się w jego telefonie; nieobecni dziś są oznaczeni), **brygada MPO** (tylko rejestracja, np. `32BR`) albo **inny** (BOK, dział MPO). |
| Kierowca | Loguje się na telefonie: wpisuje kilka liter nazwiska, imienia lub ksywki (polskie znaki niewymagane), wybiera siebie z podpowiedzi i podaje PIN. Telefon pamięta logowanie przez **30 dni od ostatniego użycia**, więc kierowca używający aplikacji nie loguje się ponownie. Widzi swoje otwarte zgłoszenia (lista odświeża się co minutę), może nawigować do adresu, oznaczyć **Zrobione** albo **Nie da się** (z powodem), dodać zdjęcie i komentarz. |
| Kierowca: powiadomienia | **🔔 Włącz powiadomienia** na ekranie głównym: telefon dostaje powiadomienie push (Web Push, bez opłat i zewnętrznego dostawcy) o zgłoszeniu przypisanym lub przepisanym na kierowcę, także przy zamkniętej aplikacji; stuknięcie otwiera zgłoszenie. Android: Chrome lub inna przeglądarka; **iPhone: iOS 16.4+ i aplikacja dodana do ekranu początkowego** (instrukcja wyświetla się sama). Działa tylko przez HTTPS (lub localhost). Powiadomienia są przypięte do sesji logowania: wylogowanie, zmiana PIN-u lub status „zwolniony” je wyłącza. Biuro widzi 🔔 przy pracowniku (Słowniki) i w zgłoszeniu. |
| Biuro | Widoki: otwarte, **zaległe** (po terminie), nieprzypisane. Historia zmian, zdjęcia, odpowiedź zwrotna do zgłaszającego, zamknięcie zgłoszenia. **⬇ Eksport do Excela**: plik CSV (średnik, UTF-8 z BOM) z bieżącymi filtrami listy, maks. 50 000 wierszy. |
| Zarząd | **Statystyki**: liczba zgłoszeń, % realizacji, czas realizacji, podział na miesiące, kategorie, sektory, brygady MPO, adresy powtarzające się. |

Import dziennika Excel:
- **Daty bez roku** („01.12”) dostają najpóźniejszy rok, w którym data nie wypada w przyszłości (grudzień 2025 do listopada 2026).
- **Zgłoszenia starsze niż 14 dni bez statusu** w arkuszu dostają status „Zamknięte” z adnotacją „import: brak statusu w arkuszu”, żeby nie zaśmiecały listy otwartych.

### Rozpiska dzienna

| Kto | Co robi |
|---|---|
| Biuro: wybór osób i aut | Pola kierowcy, pomocników i auta mają **wyszukiwanie** (kilka liter nazwiska / ksywki albo numeru rejestracyjnego, bez polskich znaków; klawiatura: strzałki, Enter, Esc). Na liście najpierw wolni; 🟠 z nazwą wiersza = już w rozpisce, ⛔ = nieobecny / auto niedostępne (serwis, pilna usterka, nieważne badanie lub OC), żółte = ostrzeżenia. Wypełnione pole osoby lub auta wpisanego dwa razy ma pomarańczową ramkę. |
| Biuro: **sekcje** | Rozpiska → „Sekcje”: dodawanie sekcji (np. nowa gmina), zmiana nazwy (np. Kłaj → Wieliczka — obowiązuje też w historii, bo wiersze zapamiętują kod), kolejność, „bez auta” (np. Baza), wyłączanie nieużywanych. Usunąć można tylko sekcję bez wpisów. |
| Biuro | Domyślnie na **jutro**. „Utwórz jako kopię z …” przenosi rejony, auta i składy z ostatniej rozpiski. Sekcje: Pojemniki, Śmieciarki, Worki szkło/bio, Niepołomice, Kłaj, Baza, Inne. **Publikacja** (błędy zawsze blokują; błędny zapis opublikowanej rozpiski jest odrzucany i kierowcy zachowują ostatnią poprawną wersję), **wydruk**, **kopiuj tekst** na komunikator. **Historia obecności**: miesięczna siatka liczona z rozpisek i urlopów (zastępuje arkusze miesięczne). |
| Kierowca | Na górze ekranu w telefonie: przydział na dziś i jutro (sekcja, rejon, auto, z kim), gdy rozpiska jest opublikowana. |

**Walidacja na żywo:**

| Błędy | Ostrzeżenia |
|---|---|
| osoba na urlopie, L4 albo z nagłą nieobecnością | niezatwierdzony wniosek urlopowy |
| osoba wpisana dwa razy | badanie lub OC kończy się w ciągu 7 dni |
| auto w serwisie, nieczynne, nieodebrane, niezarejestrowane | to samo auto w kilku wierszach |
| nieważne badanie techniczne lub OC | auto bez kierowcy, kierowca bez auta |
| **otwarta pilna usterka** zgłoszona przez kierowcę | ładowacz wpisany jako kierowca |

Panel boczny pokazuje nieobecnych (z przyciskiem „usuń z rozpiski”) i osoby bez przydziału.

### Urlopy i nieobecności

| Kto | Co robi |
|---|---|
| Biuro | **Kalendarz dostępności** (miesiąc × pracownicy, liczba nieobecnych i dostępnych na każdy dzień), **wnioski** do zatwierdzenia z podglądem salda, dodawanie nieobecności, **limity i saldo** (wymiar i zaległy, wykorzystane, zaplanowane, na żądanie x/4). System blokuje nakładające się wpisy i ostrzega o przekroczeniu limitu. |
| Kierowca | **🌴 Urlop** na telefonie: saldo, wniosek (urlop, na żądanie, L4, okolicznościowy, bezpłatny), anulowanie wniosku przed decyzją. |

Dni są liczone jako robocze: pn–pt bez świąt ustawowych, z Wigilią od 2025 r.

### Flota

| Kto | Co robi |
|---|---|
| Biuro: **Pojazdy** | Lista z kolorowymi terminami badania i OC, liczbą otwartych usterek i kosztem napraw w roku. Dodawanie nowego pojazdu. |
| Biuro: **karta pojazdu** | Kafelki terminów (badanie, OC, AC, leasing, tachograf, UDT), **historia terminów** (firma, nr polisy, koszt), **naprawy** (warsztat, kategoria, przebieg, koszt netto, faktura PDF/zdjęcie; naprawa może zamknąć usterki), **usterki**, **dokumenty** (dowód, polisa, umowa), edycja danych i przebiegu. |
| Biuro: **Terminy** | Terminy po czasie i kończące się w ciągu 30, 60 albo 90 dni, dla całej floty. |
| Biuro: **Usterki** | Zgłoszenia od kierowców i biura; status nowa → w naprawie → usunięta / odrzucona; pilne na górze. |
| Serwis zewnętrzny | Osobny panel **/serwis** (konto firmy z rolą „serwis zewnętrzny”, zakłada administrator w Użytkownikach; logowanie tym samym formularzem co biuro). Widzi całą flotę: dane aut (VIN, przebieg, badanie techniczne), otwarte usterki z opisem i zdjęciami (bez danych kierowcy i GPS) oraz historię serwisową (koszty i nazwy tylko przy własnych wpisach). Może **przyjąć auto** (status „w serwisie”, rozpiska je blokuje), oznaczyć **gotowe do odbioru**, dopisywać prace z kosztem netto, przebiegiem, opcjonalnie nr faktury, zdjęciami/PDF i zamknięciem usterek; własny wpis może usunąć przez 24 h. |
| Biuro: serwis | W karcie pojazdu sekcja **Serwis zewnętrzny**: przekazanie auta do serwisu, **potwierdzenie odbioru** (auto wraca do statusu „aktywny”), historia pobytów. Auta gotowe do odbioru zwiększają licznik przy „Flota” i są wyróżnione na liście. Wpisy serwisów mają dopisek „wpis serwisu”. |
| Biuro: **Przeglądy** | Plan przeglądów okresowych: olej silnikowy, hydrauliczny, w skrzyni biegów i w dyferencjale. **Interwały (km i/lub miesiące) ustawia administrator** w karcie pojazdu, z opcjonalnym punktem startowym (ostatnia wymiana sprzed systemu). Wymiana jest należna po upływie czasu **albo** przebiegu — co pierwsze — od ostatniej wymiany, czyli wpisu w historii napraw z zaznaczoną czynnością (biuro i serwis zaznaczają ją przy wpisie). Zakładka „Przeglądy” zbiera zaległe i zbliżające się (30 dni / 10% interwału km); rozpiska ostrzega o aucie z przeglądem po terminie. |
| Biuro: **e-TOLL** | W danych pojazdu: sposób rozliczania (OBU, aplikacja, ZSL, nie dotyczy), numer urządzenia i uwagi. Pojazd z DMC > 3,5 t bez e-TOLL jest oznaczony w karcie, w zakładce „Przeglądy” i ostrzeżeniem w rozpisce; ciężarowe bez wpisanego DMC są „do sprawdzenia”. |
| Biuro: **status „Prywatny”** (administrator) | Tylko administrator może ustawić lub zdjąć status „Prywatny”. Auto prywatne widzą wyłącznie **administrator i serwisy** (serwis może je przyjąć, oznaczyć gotowe i dopisać prace; status zostaje „Prywatny”). Dyspozytorzy, rozpiska, kierowcy, liczniki i przypomnienia e-mail go nie widzą. W odróżnieniu od „ukrycia” serwis nadal ma do niego dostęp. |
| Biuro: **ukrycie i sprzedaż** (administrator) | Na liście floty widać VIN. W karcie pojazdu sekcja „Administracja pojazdem”: **ukrycie** — pojazd widzi tylko administrator (filtr „ukryte”); znika dyspozytorom, z rozpiski, panelu serwisów, telefonów kierowców, liczników i przypomnień e-mail. **Sprzedaż** — data, nabywca, cena netto, uwagi; status „sprzedany”, auto znika z floty, rozpiski i serwisu, otwarte usterki zamykają się jako odrzucone; można cofnąć. |
| Biuro: **dokumenty kierowców** | Słowniki → „Dokumenty kierowców”: numer i kategorie prawa jazdy oraz terminy (prawo jazdy, badania lekarskie i psychotechniczne, kod 95, karta kierowcy, BHP) z historią. Rozpiska **blokuje** kierowcę prowadzącego auto z przeterminowanym dokumentem i ostrzega 14 dni wcześniej (pomocników nie dotyczy). |
| Biuro: **Koszty** | Najdroższe pojazdy w roku, naprawy według kategorii, tabela: naprawy + koszty terminów (OC, AC, badania), km w roku, zł/km. |
| Kierowca | **🔧** w telefonie: zgłoszenie usterki auta. Kierowca **wpisuje numer rejestracyjny** (ze spacją lub bez, wielkość liter bez znaczenia; podpowiedź: auto z dzisiejszej rozpiski), opcja „pilne — auto nie powinno jeździć”, zdjęcie, **lokalizacja GPS** telefonu (za zgodą; działa tylko przez HTTPS, czyli na serwerze). |
| Biuro: usterki | Przy usterce **miniatury zdjęć** (kliknięcie otwiera pełny rozmiar) i link **📍 miejsce zgłoszenia** do Map Google. Administrator może usunąć pomyłkowy wpis (✕ w karcie pojazdu). |

- **Daty badania i OC** w pojeździe są liczone z najnowszego terminu danego typu. Z tych dat korzysta walidacja rozpiski. Daty wpisuje się wyłącznie przez Terminy w karcie pojazdu, żeby zachować historię.
- **Liczniki w menu:** przy „Flota” liczba terminów po czasie i otwartych usterek.
- **Przypomnienia e-mail** (`/api/cron/przypomnienia`) obejmują terminy po czasie i takie, do których zostało 30, 14, 7, 3 lub 1 dzień, oraz otwarte pilne usterki. Działają po skonfigurowaniu poczty i crona na serwerze (zmienne niżej). **Nie były jeszcze testowane z prawdziwą pocztą.**

## Przeniesienie danych na serwer

Dane wpisane w aplikacji (PIN-y, rozpiski, urlopy, terminy, naprawy, zmiany w zgłoszeniach) przenosi się skryptem, a nie ponownym importem z CSV:

```powershell
npm run db:eksport                        # lokalna baza → ..\dane\eksport\baza-RRRR-MM-DD.json
```

Na serwerze import robi skrypt `wdrozenie\instaluj.ps1 -Import plik.json` (zobacz [instrukcję wdrożenia](WDROZENIE_OVH.md)). Ręcznie, na **nowej, pustej** bazie (bez wcześniejszego `db:setup`):

```powershell
npm.cmd run db:import -- C:\MBPROFIT\transfer\baza.json
```

Skrypty (`db:import`, `db:eksport`, `db:setup`, `konto`) same wczytują `.env.production.local` (na serwerze) albo `.env.local` (lokalnie).

- **Co przenosi:** wszystkie tabele z wyjątkiem sesji logowania, razem z kontami biura (z dotychczasowymi hasłami). Identyfikatory i liczniki zostają zachowane.
- **Zabezpieczenie:** import odmawia działania, jeśli którakolwiek tabela nie jest pusta.
- **Zdjęcia i dokumenty:** folder `uploads/` trzeba skopiować osobno (przez RDP).
- **Plik eksportu zawiera dane osobowe:** nie wysyłaj go mailem, przenieś bezpośrednio na serwer i usuń po imporcie. Folder `dane/eksport/` jest wykluczony z repozytorium.

## Zmienne środowiskowe (serwer)

| Zmienna | Do czego |
|---|---|
| `DATABASE_URL` | na serwerze `postgres://mbprofit:…@127.0.0.1:5432/mbprofit` (tworzy go `instaluj.ps1`); lokalnie puste = PGlite w `.data/pglite`. Wzór: `.env.example` |
| `UPLOADS_DIR` | folder na zdjęcia i dokumenty (domyślnie `uploads/`) |
| `APP_URL` | adres aplikacji w treści maili, np. `https://system.mbprofit.pl` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | wysyłka maili, np. Microsoft 365: `smtp.office365.com`, port `587` |
| `FLOTA_EMAIL` | odbiorcy przypomnień: terminy floty, przeglądy po terminie (zbliżające się — w poniedziałki), dokumenty kierowców, pilne usterki (kilka adresów po przecinku) |
| `CRON_SECRET` | losowy klucz (min. 16 znaków) wymagany do wywołania przypomnień |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | klucze powiadomień push; na serwerze dopisuje je `instaluj.ps1`/`aktualizuj.ps1`, lokalnie powstają same w `.data/vapid.json`. **Nie zmieniaj** — nowe klucze wyłączają powiadomienia na wszystkich telefonach |

## Struktura

```
src/
  app/(biuro)/        panel biura: zgloszenia, rozpiska, urlopy, flota, statystyki, slowniki, uzytkownicy, konto
  app/kierowca/       widok telefonu: zgłoszenia, przydział z rozpiski, urlop, usterka, powiadomienia push
  app/serwis/         panel serwisu zewnętrznego: flota, przyjęcie auta, gotowe do odbioru, historia serwisowa
  app/api/zdjecia/    zdjęcia do zgłoszeń (biuro i właściwy kierowca)
  app/api/pliki/      dokumenty pojazdów (tylko biuro)
  app/api/cron/       przypomnienia e-mail (wywoływane z crona, z kluczem)
  app/api/eksport/    eksport zgłoszeń do CSV (tylko biuro)
  db/schema.ts        model danych (Drizzle ORM)
  db/client.ts        połączenie, migracje, blokada lokalnej bazy
  db/kopia.ts         zrzut bazy (kopia automatyczna i eksport)
  lib/                logowanie, słowniki, zapytania, walidacja rozpiski, dni robocze, flota, zapis plików, poczta
scripts/setup.ts      migracje i import danych z arkuszy (pierwsze uruchomienie)
scripts/przenies-dane.ts  eksport / import całej bazy (przeniesienie na serwer)
scripts/konto.ts      konta biura z wiersza poleceń: lista, nowe hasło (`npm run konto -- haslo admin`)
wdrozenie/            skrypty serwera Windows: instalacja, aktualizacja, kopia nocna, przypomnienia
drizzle/              migracje SQL (zmiana schematu: edytuj schema.ts, potem `npm run db:generate`)
uploads/              zdjęcia i dokumenty (poza repozytorium, objęte kopią zapasową)
```

## Bezpieczeństwo

- Hasła i PIN-y są hashowane (scrypt). Konto blokuje się na 15 minut po 5 błędnych próbach.
- Sesje są przechowywane w bazie, a ciasteczko ma flagę `httpOnly` (na serwerze także `secure`).
- Kierowca widzi tylko zgłoszenia przypisane do siebie i tylko swoje zdjęcia. Dokumenty pojazdów widzi tylko biuro.
- Konto serwisu zewnętrznego nie ma dostępu do panelu biura (każda strona, akcja i API biura je odrzuca — `pobierzUzytkownika()` zwraca dla niego `null`). Z plików widzi tylko zdjęcia usterek i załączniki własnych wpisów.
- Typ wgrywanego pliku jest sprawdzany po zawartości (JPG, PNG, PDF), a nie po nazwie.
- Dane osobowe (adresy mieszkańców, pracownicy): baza i pliki pozostają na Waszym serwerze w EU.

## Znane braki

- Brak SMS-ów: kierowcy bez włączonych powiadomień push widzą nowe zgłoszenia na liście (odświeża się co minutę). Powiadomienia push nie mają gwarancji dostarczenia (tryb oszczędzania baterii, wyciszenie).
- Przypomnienia e-mail czekają na konfigurację poczty na serwerze.
- Kody brygad wewnętrznych odłożone: rejony w rozpisce są zwykłym tekstem.

## Wdrożenie na VPS (OVH)

**Instrukcja krok po kroku: [WDROZENIE_OVH.md](WDROZENIE_OVH.md).** Istniejący Windows Server obsługiwany przez RDP: Node.js 24 LTS, PostgreSQL jako usługa Windows, aplikacja jako usługa (WinSW) za Caddy z HTTPS. Ręcznie instaluje się tylko Node, Git i PostgreSQL, a resztę robią skrypty z `wdrozenie/`:

- `instaluj.ps1 -Domena … -Import baza.json`: pierwsza instalacja razem z przeniesieniem danych i nowym hasłem admina,
- `aktualizuj.ps1`: nowa wersja z GitHuba (kopia, budowa, restart, powrót do poprzedniej wersji przy błędzie),
- `kopia.ps1`: nocna kopia `pg_dump` + JSON + zdjęcia, bez zatrzymywania aplikacji.
