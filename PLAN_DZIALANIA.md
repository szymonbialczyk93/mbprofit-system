# MBPROFIT — plan wdrożenia systemu operacyjnego

Aktualizacja: 27.11.2026. Prototypy wszystkich czterech modułów działają lokalnie (`system/`). **Plan kolejnych kroków: sekcja [„Następne kroki”](#następne-kroki).**

## Cel

Jeden system webowy zamiast kilku arkuszy Excela, Messengera i kalendarza TeamUp. System obejmuje:

1. **Zgłoszenia**: przyjęcie zgłoszenia, przekazanie brygadzie, realizacja w terenie i statystyki.
2. **Urlopy i nieobecności**: wnioski, limity dni i widok dostępności na dany dzień.
3. **Rozpiska dzienna**: obsada aut i brygad z automatyczną kontrolą konfliktów.
4. **Flota**: terminy (badanie techniczne, OC), historia napraw i przypomnienia.

Księgowość i kadry zostają w enova365. Integracja z enova nie jest wymagana.

## Zasady

- **Jedno źródło prawdy.** Każdy pracownik, pojazd i brygada ma jeden identyfikator (`P001`, `V001`, `32BR`) używany we wszystkich modułach. To główny problem obecnych arkuszy: te same osoby i auta są zapisane inaczej w każdym pliku.
- **Wybór z listy zamiast wpisywania.** Literówki (`TAKL`, `RM'`, `10 BD`) znikają same.
- **Telefon dla kierowcy, komputer dla biura.** Kierowca widzi tylko swoje zadania.
- **Małe kroki.** Każda faza kończy się czymś, czego biuro używa na co dzień. Excel działa równolegle do czasu akceptacji.
- **Dane w EU, kopie na NAS, kod w repozytorium Git.**

## Architektura

| Element | Wybór |
|---|---|
| Aplikacja | Next.js 16 (TypeScript), jedna aplikacja dla biura i kierowców (PWA), folder `system/` |
| Baza danych | PostgreSQL przez Drizzle ORM. Lokalnie PGlite (PostgreSQL w pliku, bez instalacji), na serwerze zwykły PostgreSQL; ten sam kod |
| Serwer | VPS w OVH (EU), automatyczny HTTPS (Caddy) |
| Logowanie biura | na razie login i hasło; docelowo konta Microsoft 365 (Entra ID) |
| Logowanie kierowców | wybór z listy i PIN (nadawany w Słownikach) |
| Powiadomienia | na razie automatyczne odświeżanie listy co minutę; docelowo push w telefonie i SMS awaryjny |
| Kopie zapasowe | codzienny zrzut bazy, pobierany przez NAS (Active Backup for Business), docelowo dodatkowo C2 |
| Telematyka ELTE | etap późniejszy, jeśli dostawca udostępni API lub eksport: przebiegi, potwierdzenie obecności auta pod adresem |
| Kod | prywatne repozytorium GitHub; zmiany przez Claude Code lub GitHub Copilot, zawsze jako commity |

## Fazy

### Faza 0: porządek w danych (teraz, bez programowania)

Słowniki zostały wygenerowane w `dane/slowniki/`, opis w `dane/README.md`. **Instrukcja ręcznych poprawek krok po kroku: [`POPRAWKI.md`](POPRAWKI.md)**. Poprawki wpisuje się w `dane/poprawki/`.

- [x] Sprawdzić pojazdy z przeterminowanym badaniem technicznym: 24 auta nie pracują i mają status „serwis” (decyzja z 26.11.2026). Przed powrotem do pracy każde potrzebuje badania; rozpiska blokuje je automatycznie.
- [ ] Uzupełnić **daty OC** (i AC, leasingu): teraz bezpośrednio w systemie, Flota → karta pojazdu → Terminy.
- [x] Słownik pracowników oparty na **liście kadrowej 10/2026** (70 aktywnych, 54 wyrejestrowanych). Pseudonimy przeniesione ze starej listy dla 53 osób.
- [ ] Wyjaśnić **16 osób ze starej listy (rozpiski), których nie ma na liście kadrowej**, w tym 6 zapisanych tylko jako „Nowy…” (status `do_wyjasnienia`).
- [ ] Nadać pseudonimy 17 aktywnym pracownikom, którzy ich nie mają, jeśli pseudonim jest używany w rozpisce.
- [ ] Przypisać 17 pseudonimów z rozpiski, których nie ma w słowniku (King, Luigi, Grzesiek, Mati…). Dla części raport podpowiada osobę.
- [ ] Przypisać ręcznie 39 wpisów urlopowych z TeamUp, których skrypt nie dopasował (kolumna `pracownik_id` w `urlopy_import.csv`).
- [ ] ~~Zatwierdzić numerację brygad wewnętrznych~~: **odłożone**, kody brygad wewnętrznych zostaną nadane później. Do tego czasu system przyjmuje je jako zwykły, edytowalny słownik (może być pusty).
- [ ] Opcjonalnie opisać grupy brygad MPO (BR, BV, BD, BSC, BMN…) w `brygady_mpo_grupy.csv`. Przyda się w statystykach.
- [ ] Rozwinąć skróty typów deklaracji (DJ, DW, DM, DB), sektorów i inicjałów dyspozytorów.
- [ ] Zatwierdzić listę **kategorii zgłoszeń**, statusów i powodów niezrealizowania (propozycje w CSV).

**Gotowe, gdy:** słowniki są kompletne i zatwierdzone przez biuro.

### Faza 1: zgłoszenia (MVP): **prototyp gotowy 26.11.2026**, do testów z dyspozytorami

Stan: działa lokalnie (`system/`, instrukcja w `system/README.md`). Zaimportowano dziennik (4578 zgłoszeń) i słowniki. Przetestowano pełny obieg: dyspozytor tworzy zgłoszenie, kierowca na telefonie oznacza wynik i dodaje zdjęcie, biuro widzi historię. Brakuje jeszcze: powiadomień push/SMS, wdrożenia na VPS i logowania przez M365.

- Słowniki w bazie, z panelem do ich edycji.
- **Dyspozytor:**
  - formularz zgłoszenia: źródło, rodzaj i kategoria, typ deklaracji, sektor, adres, opis,
  - **przekazanie do jednego z dwóch typów odbiorców:**
    - **brygada wewnętrzna** (np. `P17`, `WB2`): zgłoszenie trafia na telefon kierowcy tej brygady w danym dniu (skład z rozpiski; do czasu Fazy 3 ustawiany ręcznie),
    - **brygada MPO** (np. `32BR`): tylko rejestracja w systemie i ewentualnie mail lub eksport do MPO; MPO nie ma dostępu do aplikacji. Wynik realizacji dyspozytor wpisuje ręcznie, jak dziś,
  - lista otwartych i zaległych zgłoszeń z filtrami (osobno nasze i MPO).
- **Kierowca lub brygada (telefon):**
  - lista zgłoszeń na dziś,
  - nawigacja do adresu,
  - „zrealizowane” albo „niezrealizowane” z powodem, zdjęcie i komentarz.
- Odpowiedź zwrotna do zgłaszającego i zamknięcie zgłoszenia.
- **Statystyki:** według sektora, brygady (nasze i MPO osobno), kategorii, źródła i dyspozytora, czas realizacji, adresy powtarzające się.
- Import dziennika 2026 (4578 zgłoszeń). Arkusz konsorcjum 2025 nie jest importowany.
- Eksport do Excela.

**Gotowe, gdy:** dyspozytorzy przez 2 tygodnie pracują tylko w systemie, a zgłoszenia nie są już przekazywane przez Messengera.

### Faza 2: urlopy i nieobecności: **prototyp gotowy 26.11.2026**

Stan: kalendarz dostępności, wnioski z telefonu i od biura, akceptacja, limity i saldo, dni robocze ze świętami. Zaimportowano 218 wpisów z TeamUp. Do zrobienia przez biuro: wpisać wymiar urlopu (Urlopy → Limity) i zdecydować o 17 starych wnioskach „do potwierdzenia” z TeamUp.

- Wniosek (biuro lub kierowca z telefonu), akceptacja i odliczanie od limitu.
- Typy nieobecności: urlop wypoczynkowy, na żądanie, L4, nieobecność nagła, bezpłatny, inne.
- Limity roczne na osobę, wpisywane lub importowane z enova (CSV).
- **Widok dostępności:** kalendarz zespołu i liczba dostępnych osób w danym dniu.
- Import historii z TeamUp (`urlopy_import.csv`).

**Gotowe, gdy:** TeamUp zostaje wyłączony.

### Faza 3: rozpiska dzienna: **prototyp gotowy 26.11.2026**

Stan: edytor z kopiowaniem z poprzedniego dnia, walidacja na żywo (urlopy, duplikaty, auta, badania i OC), publikacja na telefony, wydruk, tekst na komunikator, historia obecności. Zaimportowano ostatnią rozpiskę z Excela (27.11.2026) jako szablon. Rejony i trasy są na razie zwykłym tekstem; kody brygad wewnętrznych dojdą później.

- Plan dnia powstaje z kopii poprzedniego dnia, według sekcji: Pojemniki, Śmieciarki, Worki szkło i bio, Niepołomice, Kłaj, Baza.
- **Walidacja na żywo:**
  - osoba na urlopie lub L4,
  - osoba wpisana dwa razy,
  - pracownik bez przydziału,
  - auto w serwisie albo z przeterminowanym badaniem lub OC.
- Publikacja rozpiski na telefony brygad oraz wydruk.
- Historia obecności liczona automatycznie, co zastępuje arkusze miesięczne („Czerwiec 2026”).

**Gotowe, gdy:** rozpiska Excel nie jest już używana.

### Faza 4: flota: **prototyp gotowy 27.11.2026**

Stan: lista pojazdów z terminami, karta pojazdu (terminy z historią, naprawy z fakturami, usterki, dokumenty, przebieg), zbiorcze terminy, raport kosztów (zł/km), usterki zgłaszane z telefonu kierowcy (włączone wcześniej niż planowano, z Fazy 5). Pilna usterka blokuje auto w rozpisce. Przeniesiono 117 dotychczasowych dat badań do historii terminów. Przypomnienia e-mail są napisane, ale czekają na konfigurację poczty na serwerze.

- Karta pojazdu: dane, dokumenty (skan dowodu, polisa), status.
- Terminy: badanie techniczne, OC i AC, leasing, tachograf, UDT.
- **Przypomnienia** mailem (30, 14, 7, 3 i 1 dzień przed terminem oraz po terminie).
- Historia napraw: data, serwis, przebieg, zakres, koszt, faktura w PDF.
- Raport kosztów na pojazd (rok, kilometr) jako podstawa decyzji o wymianie aut.
- Opcjonalnie przebiegi z ELTE.

**Gotowe, gdy:** arkusz `spisFlotaAKTUALNE.xlsx` nie jest już używany, a każda faktura za naprawę trafia do karty pojazdu.

### Faza 5: rozwój (opcjonalnie)

- Integracja z ELTE: przebiegi automatycznie, potwierdzenie obecności auta pod adresem zgłoszenia.
- Zgłoszenia z maili: szkic zgłoszenia tworzony automatycznie z maila (agent M365 Copilot albo AI w aplikacji).
- Kody brygad wewnętrznych i przypisywanie zgłoszeń do brygady zamiast do osoby.
- Raporty dla MPO i konsorcjum (eksport zgłoszeń za okres).

## Następne kroki

Kolejność: **A → B → C**, potem D, gdy będzie Microsoft 365. Etap E (kopia NAS-a) jest niezależny i warto go zrobić jak najszybciej. Przy każdym zadaniu podany jest wykonawca: **Ty / biuro** albo **Claude** (budowa z pomocą AI).

### Etap A: przygotowanie (2–3 dni)

| # | Zadanie | Kto | Gotowe, gdy |
|---|---|---|---|
| A1 | **Repozytorium Git** i pierwszy commit kodu. Dane osobowe (`dane/zrodla`, `dane/slowniki`, `dane/poprawki`, `dane/eksport`, `POPRAWKI.md`, `.data`, `uploads`, `.env*`) są wykluczone w `.gitignore`. ✅ **Gotowe (27.11)**: prywatne repozytorium `github.com/szymonbialczyk93/mbprofit-system`, gałąź `main` | Ty / Claude | kod jest w repozytorium, każda zmiana to commit |
| A2 | ✅ Poprawki z prototypu: menu w wąskim oknie, **eksport zgłoszeń do Excela** (z Fazy 1). Arkusza „Zgłoszenia z konsorcjum 2025” nie importujemy (decyzja z 27.11.2026) | Claude | ✅ eksport (CSV z BOM) otwiera się w Excelu, menu mieści się w oknie 800 px |
| A3 | ✅ **Skrypt przeniesienia danych** z lokalnej bazy na serwer: `npm run db:eksport` / `db:import` (opis w `system/README.md`) | Claude | ✅ próbne przeniesienie na czystą bazę: wszystkie 16 tabel z tymi samymi liczbami rekordów, liczniki id poprawne |
| A4 | Dane w systemie: konta dyspozytorów (inicjały RM, AN, ŁM…), wymiar urlopów, decyzja o 17 starych wnioskach z TeamUp, 11 nierozpoznanych osób w rozpisce z 27.11, pseudonimy | biuro | zakładki Urlopy → Limity i Rozpiska nie mają braków |
| A5 | Odpowiedzi na [otwarte pytania](#otwarte-pytania) (skróty DJ/DW/DM/DB, sektory, kategorie zgłoszeń) | Ty / biuro | słowniki zatwierdzone |

### Etap B: wdrożenie na serwer (ok. pół dnia z testami)

Prototyp działa tylko na jednym komputerze, a z NAS-em w tej samej sieci jest tylko jeden komputer. Bez serwera nie da się więc zrobić pilotażu z kierowcami ani z dyspozytorami pracującymi zdalnie.

| # | Zadanie | Kto |
|---|---|---|
| B1 | **VPS w OVH z Windows Server** (jest). Sprawdzić: min. 4 GB RAM, 20 GB wolnego miejsca, wolne porty 80/443, dostęp RDP | Ty |
| B2 | **Subdomena**, np. `system.mbprofit.pl`: rekord A na adres VPS, w miejscu, gdzie zarządzana jest domena | Ty |
| B3 | Instalacja z instalatorów: Node.js 24 LTS, Git, PostgreSQL (EDB) jako usługa Windows | Ty (instrukcja: `system/WDROZENIE_OVH.md`, krok 1) |
| B4 | **Instalacja jednym skryptem** `wdrozenie/instaluj.ps1`: baza i użytkownik PostgreSQL, konfiguracja z losowymi hasłami, budowa, usługi, HTTPS (Caddy), zapora, zadania nocne; aktualizacje: `aktualizuj.ps1` | Ty uruchamiasz, skrypty gotowe |
| B5 | Przeniesienie danych (`db:eksport` → `instaluj.ps1 -Import`), nowe hasło admina, konta imienne biura, wyłączenie wspólnego `admin` | Ty |
| B6 | **Kopie zapasowe**: co noc `pg_dump` + JSON + zdjęcia (`kopia.ps1`, bez przerwy w działaniu), retencja 30 dni; kopia poza VPS (automatyczna kopia OVH, docelowo NAS/M365 w etapie E); **test odtworzenia** | Ty + Claude |
| B7 | Monitoring dostępności (np. darmowy UptimeRobot) z mailem o awarii | Claude |

**Gotowe, gdy:** aplikacja działa pod `https://system.mbprofit.pl` z telefonu poza biurem, kopia nocna trafia poza VPS, a odtworzenie zostało przetestowane.

### Etap C: pilotaż (2 tygodnie)

| # | Zadanie | Kto |
|---|---|---|
| C1 | Szkolenie dyspozytorów (ok. 1 h) i kierowców (15 min: PIN, dodanie strony do ekranu telefonu, zgłoszenia, urlop, usterka) | Ty / biuro |
| C2 | **Tydzień 1:** praca równoległa (system i Excel). **Tydzień 2:** tylko system | biuro |
| C3 | Zbieranie uwag i bieżące poprawki | biuro → Claude |
| C4 | Wyłączenie starych narzędzi zgodnie z kryteriami faz: Messenger do zgłoszeń, TeamUp, rozpiska w Excelu, spis floty w Excelu | Ty |

### Etap D: Microsoft 365 i powiadomienia (po zakupie M365)

| # | Zadanie | Kto |
|---|---|---|
| D1 | Przeniesienie poczty `@mbprofit.pl` z cPanelu do M365 (osobny plan) | Ty + Claude |
| D2 | Logowanie biura kontami M365 (Entra ID) zamiast osobnych haseł | Claude |
| D3 | Wysyłka maili przez M365 i **test przypomnień floty**; ustalenie adresu odbiorców (np. `flota@mbprofit.pl`) | Claude + Ty |
| D4 | Powiadomienia push na telefony: nowe zgłoszenie, opublikowana rozpiska, decyzja o urlopie. Opcjonalnie SMS awaryjny (bramka SMS, koszt za wiadomość) | Claude |

### Etap E: kopia zapasowa NAS-a poza firmą (zaległe, można od razu)

| # | Zadanie | Kto |
|---|---|---|
| E1 | Hyper Backup → **Synology C2** (szyfrowanie, co noc) oraz dysk USB raz w tygodniu | Ty zakładasz konto C2 i podłączasz dysk, Claude konfiguruje |
| E2 | Po etapie B: NAS pobiera też kopię serwera, więc trafia ona również do C2 | Claude |
| E3 | Test odtworzenia raz na kwartał | Ty |

### Etap F: rozwój

Pozycje z [Fazy 5](#faza-5-rozwój-opcjonalnie), w kolejności ustalonej po pilotażu.

### Decyzje potrzebne od Ciebie

1. Zgoda na koszt VPS (rząd kilkudziesięciu zł miesięcznie) i nazwa subdomeny.
2. Kto będzie administratorem systemu (konta, PIN-y, kopie zapasowe)?
3. Termin zakupu Microsoft 365 (od niego zależy etap D).
4. Na jaki adres mają przychodzić przypomnienia floty?
5. Czy SMS awaryjne dla kierowców są potrzebne (koszt za wiadomość)?

## Brygady

Kody w kolumnie „przekazane do” dziennika (`32BR`, `89BV`, `10BD`…) to **brygady MPO**: 124 kody w 23 grupach. Ok. 2/3 zgłoszeń z 2026 trafiło do MPO, a ok. 16% do „PROFIT”, czyli do nas.

**Numeracja wewnętrzna: ODŁOŻONA.** Kody nada firma później. Poniższa propozycja (`brygady_wewnetrzne.csv`) to tylko szkic do wykorzystania lub odrzucenia:

- Brygada to **stałe stanowisko pracy** (trasa, rejon, sektor), a nie skład osobowy. Kto jedzie i jakim autem danego dnia, wynika z rozpiski.
- Kod zaczyna się od **litery**, więc nigdy nie pomyli się z kodem MPO (te zaczynają się od cyfry).

| Kod | Sekcja | Źródło w rozpisce |
|---|---|---|
| `P11`–`P24` | Pojemniki | rejony 11–24 |
| `SM1`, `SM2`, `SM5` | Śmieciarki | s1, s2, s5 (sektory) |
| `WS1`, `WS2`, `WS5` | Worki szkło | szkło S1, S2, S5 |
| `WB1`, `WB2`, `WB5` | Worki bio | bio S1, S2, s5 |
| `WB6`–`WB9` | Worki bio | „BIO MAN”, „Bio oko”, „Bio Andes”, „Bio Zuzu” (do nadania stałych nazw) |
| `N1`–`N3` | Niepołomice | 3 auta |
| `K1`–`K3` | Kłaj | 3 auta |
| `BAZA` | Baza | prace na bazie, bez auta |
| `X1`–`X5` | ? | blok bez nagłówka w rozpisce (kol. P–S), zespoły 2–4 osób bez auta (do ustalenia) |

## Otwarte pytania

1. Czy zgłoszenia od MPO przychodzą tylko przez eMedia (99,9% wpisów)? Czy eMedia ma eksport lub API?
2. Jak dziś informujecie MPO o zgłoszeniach przekazanych do ich brygad (mail, telefon, eMedia)? System może wysyłać to automatycznie.
3. Co oznaczają DJ, DW, DM, DB oraz sektory 1, 2 i 5?
4. Kto zatwierdza urlopy i jakie są roczne limity (20 lub 26 dni, zaległe)?
5. Kto będzie administratorem systemu i serwera?

## Ryzyka

| Ryzyko | Jak ograniczamy |
|---|---|
| Kierowcy nie będą używać aplikacji | maksymalnie prosty ekran, duże przyciski, szkolenie 15 min, SMS awaryjny |
| Dane osobowe (adresy mieszkańców, pracownicy) | role i uprawnienia, log zmian, HTTPS, serwer w EU, kopie szyfrowane |
| Utrata danych | codzienna kopia bazy na NAS i poza firmę, test odtworzenia raz na kwartał |
| System zależny od jednej osoby | kod w repozytorium, dokumentacja w projekcie, wdrożenie jednym poleceniem |
| Rozrost zakresu | fazy z jasnym kryterium ukończenia; nowe pomysły trafiają do Fazy 5 |
