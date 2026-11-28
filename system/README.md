# MBPROFIT: system operacyjny

Aplikacja webowa dla biura (komputer) i kierowców (telefon).

**Gotowe moduły:** zgłoszenia, rozpiska dzienna z historią obecności, urlopy i nieobecności, flota (terminy, naprawy, usterki, koszty), statystyki, słowniki (dodawanie pracowników i PIN-y, brygady MPO, kategorie), konta biura.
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

Aktualny wariant wdrożenia to Windows Server w OVH z PGlite na lokalnym dysku — powyższe ograniczenia obowiązują również na VPS. Osobny PostgreSQL pozostaje opcją na później.

## Moduły

### Zgłoszenia

| Kto | Co robi |
|---|---|
| Dyspozytor | **Zgłoszenia → Nowe**: adres (podpowiedzi ulic z historii), opis, sektor, typ deklaracji. Kategoria uzupełnia się sama z opisu. Odbiorca: **nasz kierowca** (zgłoszenie pojawia się w jego telefonie; nieobecni dziś są oznaczeni), **brygada MPO** (tylko rejestracja, np. `32BR`) albo **inny** (BOK, dział MPO). |
| Kierowca | Loguje się PIN-em na telefonie. Widzi swoje otwarte zgłoszenia (lista odświeża się co minutę), może nawigować do adresu, oznaczyć **Zrobione** albo **Nie da się** (z powodem), dodać zdjęcie i komentarz. |
| Biuro | Widoki: otwarte, **zaległe** (po terminie), nieprzypisane. Historia zmian, zdjęcia, odpowiedź zwrotna do zgłaszającego, zamknięcie zgłoszenia. **⬇ Eksport do Excela**: plik CSV (średnik, UTF-8 z BOM) z bieżącymi filtrami listy, maks. 50 000 wierszy. |
| Zarząd | **Statystyki**: liczba zgłoszeń, % realizacji, czas realizacji, podział na miesiące, kategorie, sektory, brygady MPO, adresy powtarzające się. |

Import dziennika Excel:
- **Daty bez roku** („01.12”) dostają najpóźniejszy rok, w którym data nie wypada w przyszłości (grudzień 2025 do listopada 2026).
- **Zgłoszenia starsze niż 14 dni bez statusu** w arkuszu dostają status „Zamknięte” z adnotacją „import: brak statusu w arkuszu”, żeby nie zaśmiecały listy otwartych.

### Rozpiska dzienna

| Kto | Co robi |
|---|---|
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

Na serwerze, z jawnie wczytanym `DATABASE_URL`, na **nowej, pustej** bazie (bez wcześniejszego `db:setup`). Dla Windows/PGlite polecenie i konfiguracja są w [instrukcji wdrożenia](WDROZENIE_OVH.md); plik `.env` nie jest automatycznie wczytywany przez skrypt:

```powershell
node.exe --env-file=.env.production.local .\node_modules\tsx\dist\cli.mjs `
  .\scripts\przenies-dane.ts import C:\MBPROFIT\transfer\baza.json
```

- **Co przenosi:** wszystkie tabele z wyjątkiem sesji logowania, razem z kontami biura (z dotychczasowymi hasłami). Identyfikatory i liczniki zostają zachowane.
- **Zabezpieczenie:** import odmawia działania, jeśli którakolwiek tabela nie jest pusta.
- **Zdjęcia i dokumenty:** folder `uploads/` trzeba skopiować osobno (np. `scp -r`).
- **Plik eksportu zawiera dane osobowe:** nie wysyłaj go mailem, przenieś bezpośrednio na serwer i usuń po imporcie. Folder `dane/eksport/` jest wykluczony z repozytorium.

## Zmienne środowiskowe (serwer)

| Zmienna | Do czego |
|---|---|
| `DATABASE_URL` | na obecnym VPS `C:\MBPROFIT\data\pglite` (PGlite); lokalnie puste = `.data/pglite`; `postgres://…` tylko przy przejściu na osobny PostgreSQL. Wzór: `.env.example` |
| `UPLOADS_DIR` | folder na zdjęcia i dokumenty (domyślnie `uploads/`) |
| `APP_URL` | adres aplikacji w treści maili, np. `https://system.mbprofit.pl` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | wysyłka maili, np. Microsoft 365: `smtp.office365.com`, port `587` |
| `FLOTA_EMAIL` | odbiorcy przypomnień floty (kilka po przecinku) |
| `CRON_SECRET` | losowy klucz (min. 16 znaków) wymagany do wywołania przypomnień |

## Struktura

```
src/
  app/(biuro)/        panel biura: zgloszenia, rozpiska, urlopy, flota, statystyki, slowniki, uzytkownicy, konto
  app/kierowca/       widok telefonu: zgłoszenia, przydział z rozpiski, urlop, usterka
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
drizzle/              migracje SQL (zmiana schematu: edytuj schema.ts, potem `npm run db:generate`)
uploads/              zdjęcia i dokumenty (poza repozytorium, objęte kopią zapasową)
```

## Bezpieczeństwo

- Hasła i PIN-y są hashowane (scrypt). Konto blokuje się na 15 minut po 5 błędnych próbach.
- Sesje są przechowywane w bazie, a ciasteczko ma flagę `httpOnly` (na serwerze także `secure`).
- Kierowca widzi tylko zgłoszenia przypisane do siebie i tylko swoje zdjęcia. Dokumenty pojazdów widzi tylko biuro.
- Typ wgrywanego pliku jest sprawdzany po zawartości (JPG, PNG, PDF), a nie po nazwie.
- Dane osobowe (adresy mieszkańców, pracownicy): baza i pliki pozostają na Waszym serwerze w EU.

## Znane braki

- Brak powiadomień push i SMS dla kierowców: lista w telefonie odświeża się co minutę.
- Przypomnienia e-mail czekają na konfigurację poczty na serwerze.
- Kody brygad wewnętrznych odłożone: rejony w rozpisce są zwykłym tekstem.

## Wdrożenie na VPS (OVH)

**Instrukcja krok po kroku: [WDROZENIE_OVH.md](WDROZENIE_OVH.md).** Aktualny wariant: istniejący Windows Server obsługiwany przez RDP, Node.js 22, PGlite na lokalnym dysku, usługi Windows przez WinSW i Caddy z HTTPS. Bez Linuxa, Dockera i instalowania osobnego PostgreSQL.

Przy przenoszeniu istniejących danych użyj importu na pustej bazie — **nie uruchamiaj wcześniej `db:setup`**. Aplikacja, import, eksport i build nie mogą równocześnie otwierać tej samej bazy PGlite. Instrukcja obejmuje przeniesienie danych, usługi niezależne od RDP, kopie, odtwarzanie i aktualizacje. Starszy plan w `../PLAN_DZIALANIA.md` opisuje również docelowe opcje na później.
