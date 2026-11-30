import { pgTable, text, integer, serial, boolean, timestamp, date, numeric, doublePrecision, primaryKey, index, uniqueIndex } from 'drizzle-orm/pg-core';

// ─────────── Słowniki ───────────

/** Pracownicy (kierowcy, ładowacze) — ID z listy kadrowej, np. P001 */
export const pracownicy = pgTable('pracownicy', {
  id: text('id').primaryKey(),
  imie: text('imie').notNull().default(''),
  nazwisko: text('nazwisko').notNull().default(''),
  pseudonim: text('pseudonim').notNull().default(''),
  status: text('status').notNull().default('aktywny'), // aktywny | do_wyjasnienia | wyrejestrowany | zwolniony
  firma: text('firma').notNull().default(''),
  umowa: text('umowa').notNull().default(''),
  stanowisko: text('stanowisko').notNull().default(''),
  rola: text('rola').notNull().default(''), // kierowca | pomocnik (z rozpiski)
  telefon: text('telefon').notNull().default(''),
  aliasy: text('aliasy').notNull().default(''),
  pinHash: text('pin_hash'), // logowanie kierowcy w aplikacji na telefonie
  nrPrawaJazdy: text('nr_prawa_jazdy').notNull().default(''),
  kategoriePj: text('kategorie_pj').notNull().default(''), // np. B, C, C+E
  bledneLogowania: integer('bledne_logowania').notNull().default(0),
  blokadaDo: timestamp('blokada_do', { withTimezone: true }),
});

export const pojazdy = pgTable('pojazdy', {
  id: text('id').primaryKey(),
  nrRej: text('nr_rej').notNull().default(''),
  marka: text('marka').notNull().default(''),
  model: text('model').notNull().default(''),
  rodzaj: text('rodzaj').notNull().default(''),
  firma: text('firma').notNull().default(''),
  status: text('status').notNull().default('aktywny'), // aktywny | serwis | nieczynny | sprzedany | wycofany | do_rejestracji | do_odbioru
  zadanie: text('zadanie').notNull().default(''),
  rokProdukcji: text('rok_produkcji').notNull().default(''),
  vin: text('vin').notNull().default(''),
  paliwo: text('paliwo').notNull().default(''),
  dataBadania: date('data_badania'),
  dataOc: date('data_oc'),
  ubezpieczyciel: text('ubezpieczyciel').notNull().default(''),
  uwagi: text('uwagi').notNull().default(''),
  przebieg: integer('przebieg'), // ostatni znany stan licznika (km)
  przebiegData: date('przebieg_data'),
  dmc: text('dmc').notNull().default(''),
  // e-TOLL (pojazdy > 3,5 t DMC): sposób rozliczania i numer urządzenia / identyfikator
  etollTyp: text('etoll_typ').notNull().default(''), // '' | obu | aplikacja | zsl | zwolniony
  etollNumer: text('etoll_numer').notNull().default(''),
  etollUwagi: text('etoll_uwagi').notNull().default(''),
  // ukryty: widoczny tylko dla administratora (poza listami biura, rozpiską, serwisem i przypomnieniami)
  ukryty: boolean('ukryty').notNull().default(false),
  // sprzedaż (status „sprzedany”)
  dataSprzedazy: date('data_sprzedazy'),
  nabywca: text('nabywca').notNull().default(''),
  cenaSprzedazy: numeric('cena_sprzedazy', { precision: 12, scale: 2 }),
  sprzedazUwagi: text('sprzedaz_uwagi').notNull().default(''),
});

/** Brygady MPO (np. 32BR) — odbiorcy zgłoszeń bez dostępu do aplikacji */
export const brygadyMpo = pgTable('brygady_mpo', {
  kod: text('kod').primaryKey(),
  grupa: text('grupa').notNull().default(''),
  aktywna: boolean('aktywna').notNull().default(true),
});

/** Proste słowniki: sektor, typ_deklaracji, zrodlo, rodzaj, kategoria, powod */
export const slownik = pgTable('slownik', {
  typ: text('typ').notNull(),
  kod: text('kod').notNull(),
  nazwa: text('nazwa').notNull().default(''),
  kolejnosc: integer('kolejnosc').notNull().default(0),
  aktywny: boolean('aktywny').notNull().default(true),
}, (t) => [primaryKey({ columns: [t.typ, t.kod] })]);

// ─────────── Użytkownicy biura i sesje ───────────

export const uzytkownicy = pgTable('uzytkownicy', {
  id: serial('id').primaryKey(),
  login: text('login').notNull(),
  nazwa: text('nazwa').notNull(),
  inicjaly: text('inicjaly').notNull().default(''),
  rola: text('rola').notNull().default('dyspozytor'), // admin | dyspozytor | serwis (konto firmy serwisowej, osobny panel /serwis)
  hasloHash: text('haslo_hash').notNull(),
  aktywny: boolean('aktywny').notNull().default(true),
  bledneLogowania: integer('bledne_logowania').notNull().default(0),
  blokadaDo: timestamp('blokada_do', { withTimezone: true }),
}, (t) => [uniqueIndex('uzytkownicy_login_idx').on(t.login)]);

export const sesje = pgTable('sesje', {
  tokenHash: text('token_hash').primaryKey(),
  typ: text('typ').notNull(), // biuro | kierowca
  uzytkownikId: integer('uzytkownik_id'),
  pracownikId: text('pracownik_id'),
  wygasa: timestamp('wygasa', { withTimezone: true }).notNull(),
});

/**
 * Powiadomienia push w telefonach kierowców. Subskrypcja należy do sesji logowania:
 * wylogowanie, zmiana PIN-u albo wygaśnięcie sesji kończy powiadomienia na tym telefonie.
 * Celowo poza eksportem JSON (jak sesje) — po przeniesieniu na inny adres kierowcy włączają je od nowa.
 */
export const pushSubskrypcje = pgTable('push_subskrypcje', {
  id: serial('id').primaryKey(),
  endpoint: text('endpoint').notNull(),
  p256dh: text('p256dh').notNull(),
  auth: text('auth').notNull(),
  pracownikId: text('pracownik_id').notNull().references(() => pracownicy.id, { onDelete: 'cascade' }),
  sesjaHash: text('sesja_hash').notNull().references(() => sesje.tokenHash, { onDelete: 'cascade' }),
  urzadzenie: text('urzadzenie').notNull().default(''), // np. „Android · Chrome” — do podglądu w biurze
  utworzono: timestamp('utworzono', { withTimezone: true }).notNull().defaultNow(),
  ostatnioWyslano: timestamp('ostatnio_wyslano', { withTimezone: true }),
}, (t) => [uniqueIndex('push_endpoint_idx').on(t.endpoint), index('push_pracownik_idx').on(t.pracownikId)]);

// ─────────── Zgłoszenia ───────────

export const zgloszenia = pgTable('zgloszenia', {
  id: serial('id').primaryKey(),
  rok: integer('rok').notNull(),
  nr: integer('nr').notNull(),
  dataPrzyjecia: timestamp('data_przyjecia', { withTimezone: true }).notNull().defaultNow(),
  dyspozytor: text('dyspozytor').notNull().default(''), // inicjały
  zglaszajacy: text('zglaszajacy').notNull().default('MPO'),
  zrodlo: text('zrodlo').notNull().default(''),
  rodzaj: text('rodzaj').notNull().default(''),
  kategoria: text('kategoria').notNull().default(''),
  typDeklaracji: text('typ_deklaracji').notNull().default(''),
  sektor: text('sektor').notNull().default(''),
  ulica: text('ulica').notNull().default(''),
  numer: text('numer').notNull().default(''),
  miejscowosc: text('miejscowosc').notNull().default('Kraków'),
  opis: text('opis').notNull().default(''),
  uwagi: text('uwagi').notNull().default(''),
  // odbiorca: wewnetrzny (nasz kierowca) | mpo (brygada MPO) | inny (BOK, dział pojemników…)
  odbiorcaTyp: text('odbiorca_typ').notNull().default('wewnetrzny'),
  odbiorcaKod: text('odbiorca_kod').notNull().default(''), // kod(y) brygady MPO lub nazwa innego odbiorcy
  kierowcaId: text('kierowca_id').references(() => pracownicy.id),
  status: text('status').notNull().default('nowe'), // nowe | przekazane | w_realizacji | zrealizowane | niezrealizowane | zamkniete
  powod: text('powod').notNull().default(''),
  termin: date('termin'),
  dataRealizacji: date('data_realizacji'),
  odpowiedz: text('odpowiedz').notNull().default(''),
  zImportu: boolean('z_importu').notNull().default(false),
  utworzono: timestamp('utworzono', { withTimezone: true }).notNull().defaultNow(),
  zmieniono: timestamp('zmieniono', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('zgloszenia_rok_nr_idx').on(t.rok, t.nr),
  index('zgloszenia_status_idx').on(t.status),
  index('zgloszenia_kierowca_idx').on(t.kierowcaId),
  index('zgloszenia_data_idx').on(t.dataPrzyjecia),
]);

export const zdarzenia = pgTable('zgloszenia_zdarzenia', {
  id: serial('id').primaryKey(),
  zgloszenieId: integer('zgloszenie_id').notNull().references(() => zgloszenia.id, { onDelete: 'cascade' }),
  kiedy: timestamp('kiedy', { withTimezone: true }).notNull().defaultNow(),
  kto: text('kto').notNull(),
  typ: text('typ').notNull(), // utworzono | status | przypisano | komentarz | zdjecie | edycja
  opis: text('opis').notNull().default(''),
}, (t) => [index('zdarzenia_zgl_idx').on(t.zgloszenieId)]);

export const zdjecia = pgTable('zgloszenia_zdjecia', {
  id: serial('id').primaryKey(),
  zgloszenieId: integer('zgloszenie_id').notNull().references(() => zgloszenia.id, { onDelete: 'cascade' }),
  plik: text('plik').notNull(),
  kiedy: timestamp('kiedy', { withTimezone: true }).notNull().defaultNow(),
  kto: text('kto').notNull(),
});

// ─────────── Urlopy i nieobecności ───────────

export const nieobecnosci = pgTable('nieobecnosci', {
  id: serial('id').primaryKey(),
  pracownikId: text('pracownik_id').notNull().references(() => pracownicy.id),
  typ: text('typ').notNull(), // U | UZ | L4 | X | UB | O (słownik typ_nieobecnosci)
  od: date('od').notNull(),
  do: date('do').notNull(),
  dni: integer('dni').notNull().default(0), // dni robocze w okresie (pn–pt bez świąt)
  status: text('status').notNull().default('wniosek'), // wniosek | zatwierdzony | odrzucony | anulowany
  uwagi: text('uwagi').notNull().default(''),
  zrodlo: text('zrodlo').notNull().default('biuro'), // biuro | kierowca | import
  utworzyl: text('utworzyl').notNull().default(''),
  zdecydowal: text('zdecydowal').notNull().default(''),
  zdecydowano: timestamp('zdecydowano', { withTimezone: true }),
  utworzono: timestamp('utworzono', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('nieobecnosci_prac_idx').on(t.pracownikId), index('nieobecnosci_okres_idx').on(t.od, t.do)]);

/** Roczny wymiar urlopu (z kadr / enova) */
export const limityUrlopow = pgTable('limity_urlopow', {
  pracownikId: text('pracownik_id').notNull().references(() => pracownicy.id),
  rok: integer('rok').notNull(),
  przysluguje: integer('przysluguje').notNull().default(0),
  zalegle: integer('zalegle').notNull().default(0),
}, (t) => [primaryKey({ columns: [t.pracownikId, t.rok] })]);

// ─────────── Rozpiska dzienna ───────────

/**
 * Sekcje rozpiski (Pojemniki, Śmieciarki, Niepołomice…). Kod jest stały i zapisany w wierszach rozpiski,
 * nazwę można zmienić (np. Kłaj → Wieliczka). Pusta tabela = sekcje domyślne (lib/rozpiska.ts).
 */
export const rozpiskaSekcje = pgTable('rozpiska_sekcje', {
  kod: text('kod').primaryKey(),
  nazwa: text('nazwa').notNull(),
  kolejnosc: integer('kolejnosc').notNull().default(0),
  bezAuta: boolean('bez_auta').notNull().default(false), // np. Baza, Inne — kierowca bez auta to nie błąd
  aktywna: boolean('aktywna').notNull().default(true), // nieaktywna: nie pojawia się w nowych rozpiskach
});

export const rozpiski = pgTable('rozpiski', {
  data: date('data').primaryKey(),
  status: text('status').notNull().default('robocza'), // robocza | opublikowana
  uwagi: text('uwagi').notNull().default(''),
  zmienil: text('zmienil').notNull().default(''),
  zmieniono: timestamp('zmieniono', { withTimezone: true }).notNull().defaultNow(),
  opublikowal: text('opublikowal').notNull().default(''),
  opublikowano: timestamp('opublikowano', { withTimezone: true }),
});

/** Wiersz rozpiski: stanowisko pracy w sekcji (rejon / trasa) + auto + skład */
export const rozpiskaPozycje = pgTable('rozpiska_pozycje', {
  id: serial('id').primaryKey(),
  data: date('data').notNull().references(() => rozpiski.data, { onDelete: 'cascade' }),
  sekcja: text('sekcja').notNull(), // słownik „sekcja”: P, S, W, BIO, N, K, B, I
  kolejnosc: integer('kolejnosc').notNull().default(0),
  nazwa: text('nazwa').notNull().default(''), // rejon / trasa, np. „11”, „s1”, „bio S2”
  pojazdId: text('pojazd_id').references(() => pojazdy.id),
  kierowcaId: text('kierowca_id').references(() => pracownicy.id),
  pomocnik1Id: text('pomocnik1_id').references(() => pracownicy.id),
  pomocnik2Id: text('pomocnik2_id').references(() => pracownicy.id),
  pomocnik3Id: text('pomocnik3_id').references(() => pracownicy.id),
  uwagi: text('uwagi').notNull().default(''),
}, (t) => [index('rozpiska_pozycje_data_idx').on(t.data)]);

// ─────────── Flota ───────────

/** Terminy pojazdu z historią: BT (badanie techniczne), OC, AC, LEASING, TACHO (legalizacja), UDT, INNE */
export const pojazdyTerminy = pgTable('pojazdy_terminy', {
  id: serial('id').primaryKey(),
  pojazdId: text('pojazd_id').notNull().references(() => pojazdy.id, { onDelete: 'cascade' }),
  typ: text('typ').notNull(),
  dataOd: date('data_od'),
  dataDo: date('data_do').notNull(),
  numer: text('numer').notNull().default(''), // nr polisy / umowy
  firma: text('firma').notNull().default(''), // ubezpieczyciel / leasingodawca / stacja
  koszt: numeric('koszt', { precision: 12, scale: 2 }),
  uwagi: text('uwagi').notNull().default(''),
  utworzyl: text('utworzyl').notNull().default(''),
  utworzono: timestamp('utworzono', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('pojazdy_terminy_poj_idx').on(t.pojazdId, t.typ)]);

/**
 * Pobyt auta w serwisie zewnętrznym: serwis przyjmuje auto (status pojazdu „w serwisie”), zgłasza „gotowe do odbioru”,
 * biuro potwierdza odbiór (auto wraca do pracy). Jeden otwarty pobyt na pojazd.
 */
export const wizytySerwisowe = pgTable('wizyty_serwisowe', {
  id: serial('id').primaryKey(),
  pojazdId: text('pojazd_id').notNull().references(() => pojazdy.id, { onDelete: 'cascade' }),
  serwisId: integer('serwis_id').references(() => uzytkownicy.id, { onDelete: 'set null' }),
  serwis: text('serwis').notNull().default(''), // nazwa firmy w chwili przyjęcia
  status: text('status').notNull().default('w_serwisie'), // w_serwisie | gotowy | odebrany
  opis: text('opis').notNull().default(''),
  poprzedniStatus: text('poprzedni_status').notNull().default('aktywny'),
  przyjeto: timestamp('przyjeto', { withTimezone: true }).notNull().defaultNow(),
  przyjal: text('przyjal').notNull().default(''),
  gotowe: timestamp('gotowe', { withTimezone: true }),
  odebrano: timestamp('odebrano', { withTimezone: true }),
  odebral: text('odebral').notNull().default(''),
}, (t) => [index('wizyty_poj_idx').on(t.pojazdId, t.status), index('wizyty_serwis_idx').on(t.serwisId, t.status)]);

export const naprawy = pgTable('naprawy', {
  id: serial('id').primaryKey(),
  pojazdId: text('pojazd_id').notNull().references(() => pojazdy.id, { onDelete: 'cascade' }),
  data: date('data').notNull(),
  przebieg: integer('przebieg'),
  warsztat: text('warsztat').notNull().default(''),
  kategoria: text('kategoria').notNull().default('naprawa'), // serwis_okresowy | naprawa | opony | blacharka | przeglad | inne
  zakres: text('zakres').notNull().default(''),
  kosztNetto: numeric('koszt_netto', { precision: 12, scale: 2 }),
  nrFaktury: text('nr_faktury').notNull().default(''),
  serwisId: integer('serwis_id').references(() => uzytkownicy.id, { onDelete: 'set null' }), // wpis dodany przez serwis zewnętrzny
  czynnosci: text('czynnosci').notNull().default(''), // wykonane wymiany z planu przeglądów, np. „olej_silnik,olej_skrzynia”
  wizytaId: integer('wizyta_id').references(() => wizytySerwisowe.id, { onDelete: 'set null' }),
  utworzyl: text('utworzyl').notNull().default(''),
  utworzono: timestamp('utworzono', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('naprawy_poj_idx').on(t.pojazdId, t.data)]);

/**
 * Plan przeglądów okresowych (interwały ustawia administrator): wymiana należna po upływie czasu LUB przebiegu,
 * liczonych od ostatniej wymiany (wpis w historii napraw z daną czynnością albo punkt startowy wpisany ręcznie).
 */
export const pojazdyPrzeglady = pgTable('pojazdy_przeglady', {
  id: serial('id').primaryKey(),
  pojazdId: text('pojazd_id').notNull().references(() => pojazdy.id, { onDelete: 'cascade' }),
  typ: text('typ').notNull(), // olej_silnik | olej_hydraulika | olej_skrzynia | olej_dyferencjal
  interwalKm: integer('interwal_km'),
  interwalMies: integer('interwal_mies'),
  bazaData: date('baza_data'), // ostatnia wymiana sprzed systemu (punkt startowy)
  bazaKm: integer('baza_km'),
  zmienil: text('zmienil').notNull().default(''),
  zmieniono: timestamp('zmieniono', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex('przeglady_poj_typ_idx').on(t.pojazdId, t.typ)]);

export const usterki = pgTable('usterki', {
  id: serial('id').primaryKey(),
  pojazdId: text('pojazd_id').notNull().references(() => pojazdy.id, { onDelete: 'cascade' }),
  zglosilPracownikId: text('zglosil_pracownik_id').references(() => pracownicy.id),
  zglosil: text('zglosil').notNull().default(''),
  opis: text('opis').notNull(),
  pilne: boolean('pilne').notNull().default(false), // auto nie powinno wyjechać
  // miejsce zgłoszenia (GPS telefonu kierowcy, jeśli wyraził zgodę)
  lat: doublePrecision('lat'),
  lng: doublePrecision('lng'),
  dokladnosc: integer('dokladnosc'), // metry
  status: text('status').notNull().default('nowa'), // nowa | w_naprawie | usunieta | odrzucona
  naprawaId: integer('naprawa_id').references(() => naprawy.id, { onDelete: 'set null' }),
  uwagi: text('uwagi').notNull().default(''),
  utworzono: timestamp('utworzono', { withTimezone: true }).notNull().defaultNow(),
  zamknieto: timestamp('zamknieto', { withTimezone: true }),
}, (t) => [index('usterki_poj_idx').on(t.pojazdId, t.status)]);

/** Dokumenty i zdjęcia pojazdu (skan dowodu, polisa, faktura za naprawę) */
export const pojazdyPliki = pgTable('pojazdy_pliki', {
  id: serial('id').primaryKey(),
  pojazdId: text('pojazd_id').notNull().references(() => pojazdy.id, { onDelete: 'cascade' }),
  naprawaId: integer('naprawa_id').references(() => naprawy.id, { onDelete: 'cascade' }),
  usterkaId: integer('usterka_id').references(() => usterki.id, { onDelete: 'cascade' }),
  rodzaj: text('rodzaj').notNull().default('inne'), // dowod | polisa | faktura | zdjecie | umowa | inne
  nazwa: text('nazwa').notNull().default(''),
  plik: text('plik').notNull(),
  kto: text('kto').notNull().default(''),
  kiedy: timestamp('kiedy', { withTimezone: true }).notNull().defaultNow(),
});

/** Terminy dokumentów kierowców (prawo jazdy, badania, kwalifikacja…) — aktualny = najpóźniejszy danego typu */
export const pracownicyTerminy = pgTable('pracownicy_terminy', {
  id: serial('id').primaryKey(),
  pracownikId: text('pracownik_id').notNull().references(() => pracownicy.id, { onDelete: 'cascade' }),
  typ: text('typ').notNull(),
  dataDo: date('data_do').notNull(),
  numer: text('numer').notNull().default(''),
  uwagi: text('uwagi').notNull().default(''),
  utworzyl: text('utworzyl').notNull().default(''),
  utworzono: timestamp('utworzono', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('prac_terminy_idx').on(t.pracownikId, t.typ)]);

export type Zgloszenie = typeof zgloszenia.$inferSelect;
export type Nieobecnosc = typeof nieobecnosci.$inferSelect;
export type Pracownik = typeof pracownicy.$inferSelect;
