# Dane i słowniki

## Skąd pochodzą

- `zrodla/` zawiera eksporty obecnych arkuszy (JSON) i kalendarzy TeamUp (`.ics`). **Zawiera dane osobowe, nie publikować.**
- `poprawki/` zawiera **ręczne poprawki** wypełniane przez biuro: terminy pojazdów, przypisania osób, pseudonimów i urlopów. Skrypt je wczytuje i nigdy nie nadpisuje. Instrukcja: [`POPRAWKI.md`](../POPRAWKI.md).
- `slowniki/` zawiera wygenerowane słowniki (nie edytować ręcznie, są nadpisywane) do uzupełnienia i zatwierdzenia przez biuro. CSV z separatorem `;` i kodowaniem UTF-8 otwiera się bezpośrednio w Excelu.

Odświeżenie danych po zmianach w arkuszach:

```powershell
.\tools\xlsx-to-json.ps1 -Path "C:\…\spisFlotaAKTUALNE.xlsx" -Sheets "Arkusz1","Slowniki" -OutFile dane\zrodla\flota.json
.\tools\xlsx-to-json.ps1 -Path "C:\…\Rozpiska_MB_FIX.xlsx" -Sheets "Dzienna rozpiska","Lista Pracowników","Czerwiec 2026" -OutFile dane\zrodla\rozpiska.json
.\tools\xlsx-to-json.ps1 -Path "C:\…\DZIENNIK ZGŁOSZEŃ 2026.xlsx" -Sheets "Zgłoszenia 2026" -OutFile dane\zrodla\dziennik.json
.\tools\xlsx-to-json.ps1 -Path "C:\…\Lista pracowników 10 2026.xlsx" -OutFile dane\zrodla\lista_pracownikow.json
node tools\build-slowniki.mjs
```

Lista kadrowa: wiersze 2–71 to obecni pracownicy, wiersze z „X” w kolumnie „Wyrej” to osoby wyrejestrowane. Archiwum poniżej (od wiersza 129) jest pomijane.

> Uwaga: skrypt nadpisuje pliki w `slowniki/`. Ręcznie uzupełnione kolumny (np. `data_oc`, `pracownik_id`) trzeba wcześniej przenieść albo uzupełniać już w systemie, po imporcie.

## Pliki w `slowniki/`

| Plik | Zawartość | Do zrobienia |
|---|---|---|
| `_raport_jakosci.csv` | **wszystkie wykryte problemy**: przeterminowane badania techniczne, braki, duplikaty, niedopasowania | przejść listę |
| `pojazdy.csv` | 136 pojazdów (124 niesprzedane), ID `V001…`, tablice w jednolitym formacie | uzupełnić `data_oc`, `ubezpieczyciel`, brakujące badania techniczne |
| `pracownicy.csv` | 140 osób, ID `P001…`. **Podstawa: lista kadrowa 10/2026** (70 aktywnych + 54 wyrejestrowanych) z firmą, umową i stanowiskiem; pseudonimy i sekcje ze starej listy z rozpiski; 16 osób `do_wyjasnienia` (są w rozpisce, nie ma ich na liście kadrowej); `aliasy` z TeamUp | wyjaśnić statusy `do_wyjasnienia`, nadać brakujące pseudonimy, uzupełnić telefony i limity urlopu |
| `brygady_wewnetrzne.csv` | szkic 39 brygad wewnętrznych z ostatniej rozpiski, **tylko poglądowo** | **odłożone**: kody nada firma później |
| `brygady_mpo.csv` | 124 kody brygad MPO z dziennika (np. `32BR`) z liczbą zgłoszeń | potwierdzić aktywne |
| `brygady_mpo_grupy.csv` | 23 grupy brygad MPO (BR, BV, BD, BSC…) | opcjonalnie opisać |
| `odbiorcy_inni.csv` | inne wpisy w polu „przekazane do” (PROFIT, MPO, BOK, nazwiska) | zdecydować, które zostają jako odbiorcy |
| `dyspozytorzy.csv` | inicjały RM, AN, ŁM, BL, MB, MJ | wpisać imiona, nazwiska i e-maile |
| `sektory.csv`, `typy_deklaracji.csv` | 1/2/5 oraz DJ/DW/DM/DB | rozwinąć nazwy |
| `zrodla_zgloszen.csv` | eMedia, telefon, e-mail, SMS, inne | zatwierdzić |
| `kategorie_zgloszen.csv` | propozycja podkategorii na podstawie opisów (z liczbą trafień) | zatwierdzić lub poprawić |
| `statusy_zgloszen.csv`, `powody_niezrealizowania.csv` | propozycja cyklu życia zgłoszenia | zatwierdzić |
| `sekcje_pracy.csv` | Pojemniki, Śmieciarki, Worki szkło i bio, Niepołomice, Kłaj, Baza | zatwierdzić |
| `typy_nieobecnosci.csv` | urlop, na żądanie, L4, nagła, bezpłatny, inne | zatwierdzić |
| `urlopy_import.csv` | 255 wpisów z TeamUp, 216 przypisanych do pracownika | przypisać pozostałe 39 (podpowiedzi w raporcie) |
