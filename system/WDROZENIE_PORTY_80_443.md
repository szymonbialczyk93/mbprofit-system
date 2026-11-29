# HTTPS, gdy porty 80 i 443 są już zajęte

**Do sprawdzenia na VPS przez osobę z dostępem RDP.** Na produkcyjnym serwerze porty 80 i 443 są zajęte przez inny program. Standardowa konfiguracja z [WDROZENIE_OVH.md](WDROZENIE_OVH.md) zakłada, że Caddy zajmie te porty. Gdy są zajęte, `instaluj.ps1` nie uruchamia Caddy, tylko wyświetla ostrzeżenie: działająca strona nie zostanie zepsuta, ale system nie będzie dostępny przez HTTPS.

HTTPS da się zachować. Wybór sposobu zależy od tego, **co zajmuje porty 80 i 443**. Najczęściej na Windows Server jest to IIS, wbudowany serwer WWW Windows.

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
