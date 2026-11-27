CREATE TABLE "brygady_mpo" (
	"kod" text PRIMARY KEY NOT NULL,
	"grupa" text DEFAULT '' NOT NULL,
	"aktywna" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pojazdy" (
	"id" text PRIMARY KEY NOT NULL,
	"nr_rej" text DEFAULT '' NOT NULL,
	"marka" text DEFAULT '' NOT NULL,
	"model" text DEFAULT '' NOT NULL,
	"rodzaj" text DEFAULT '' NOT NULL,
	"firma" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'aktywny' NOT NULL,
	"zadanie" text DEFAULT '' NOT NULL,
	"rok_produkcji" text DEFAULT '' NOT NULL,
	"vin" text DEFAULT '' NOT NULL,
	"paliwo" text DEFAULT '' NOT NULL,
	"data_badania" date,
	"data_oc" date,
	"ubezpieczyciel" text DEFAULT '' NOT NULL,
	"uwagi" text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pracownicy" (
	"id" text PRIMARY KEY NOT NULL,
	"imie" text DEFAULT '' NOT NULL,
	"nazwisko" text DEFAULT '' NOT NULL,
	"pseudonim" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'aktywny' NOT NULL,
	"firma" text DEFAULT '' NOT NULL,
	"umowa" text DEFAULT '' NOT NULL,
	"stanowisko" text DEFAULT '' NOT NULL,
	"rola" text DEFAULT '' NOT NULL,
	"telefon" text DEFAULT '' NOT NULL,
	"aliasy" text DEFAULT '' NOT NULL,
	"pin_hash" text,
	"bledne_logowania" integer DEFAULT 0 NOT NULL,
	"blokada_do" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "sesje" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"typ" text NOT NULL,
	"uzytkownik_id" integer,
	"pracownik_id" text,
	"wygasa" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "slownik" (
	"typ" text NOT NULL,
	"kod" text NOT NULL,
	"nazwa" text DEFAULT '' NOT NULL,
	"kolejnosc" integer DEFAULT 0 NOT NULL,
	"aktywny" boolean DEFAULT true NOT NULL,
	CONSTRAINT "slownik_typ_kod_pk" PRIMARY KEY("typ","kod")
);
--> statement-breakpoint
CREATE TABLE "uzytkownicy" (
	"id" serial PRIMARY KEY NOT NULL,
	"login" text NOT NULL,
	"nazwa" text NOT NULL,
	"inicjaly" text DEFAULT '' NOT NULL,
	"rola" text DEFAULT 'dyspozytor' NOT NULL,
	"haslo_hash" text NOT NULL,
	"aktywny" boolean DEFAULT true NOT NULL,
	"bledne_logowania" integer DEFAULT 0 NOT NULL,
	"blokada_do" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "zgloszenia_zdarzenia" (
	"id" serial PRIMARY KEY NOT NULL,
	"zgloszenie_id" integer NOT NULL,
	"kiedy" timestamp with time zone DEFAULT now() NOT NULL,
	"kto" text NOT NULL,
	"typ" text NOT NULL,
	"opis" text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "zgloszenia_zdjecia" (
	"id" serial PRIMARY KEY NOT NULL,
	"zgloszenie_id" integer NOT NULL,
	"plik" text NOT NULL,
	"kiedy" timestamp with time zone DEFAULT now() NOT NULL,
	"kto" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "zgloszenia" (
	"id" serial PRIMARY KEY NOT NULL,
	"rok" integer NOT NULL,
	"nr" integer NOT NULL,
	"data_przyjecia" timestamp with time zone DEFAULT now() NOT NULL,
	"dyspozytor" text DEFAULT '' NOT NULL,
	"zglaszajacy" text DEFAULT 'MPO' NOT NULL,
	"zrodlo" text DEFAULT '' NOT NULL,
	"rodzaj" text DEFAULT '' NOT NULL,
	"kategoria" text DEFAULT '' NOT NULL,
	"typ_deklaracji" text DEFAULT '' NOT NULL,
	"sektor" text DEFAULT '' NOT NULL,
	"ulica" text DEFAULT '' NOT NULL,
	"numer" text DEFAULT '' NOT NULL,
	"miejscowosc" text DEFAULT 'Kraków' NOT NULL,
	"opis" text DEFAULT '' NOT NULL,
	"uwagi" text DEFAULT '' NOT NULL,
	"odbiorca_typ" text DEFAULT 'wewnetrzny' NOT NULL,
	"odbiorca_kod" text DEFAULT '' NOT NULL,
	"kierowca_id" text,
	"status" text DEFAULT 'nowe' NOT NULL,
	"powod" text DEFAULT '' NOT NULL,
	"termin" date,
	"data_realizacji" date,
	"odpowiedz" text DEFAULT '' NOT NULL,
	"z_importu" boolean DEFAULT false NOT NULL,
	"utworzono" timestamp with time zone DEFAULT now() NOT NULL,
	"zmieniono" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "zgloszenia_zdarzenia" ADD CONSTRAINT "zgloszenia_zdarzenia_zgloszenie_id_zgloszenia_id_fk" FOREIGN KEY ("zgloszenie_id") REFERENCES "public"."zgloszenia"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "zgloszenia_zdjecia" ADD CONSTRAINT "zgloszenia_zdjecia_zgloszenie_id_zgloszenia_id_fk" FOREIGN KEY ("zgloszenie_id") REFERENCES "public"."zgloszenia"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "zgloszenia" ADD CONSTRAINT "zgloszenia_kierowca_id_pracownicy_id_fk" FOREIGN KEY ("kierowca_id") REFERENCES "public"."pracownicy"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uzytkownicy_login_idx" ON "uzytkownicy" USING btree ("login");--> statement-breakpoint
CREATE INDEX "zdarzenia_zgl_idx" ON "zgloszenia_zdarzenia" USING btree ("zgloszenie_id");--> statement-breakpoint
CREATE UNIQUE INDEX "zgloszenia_rok_nr_idx" ON "zgloszenia" USING btree ("rok","nr");--> statement-breakpoint
CREATE INDEX "zgloszenia_status_idx" ON "zgloszenia" USING btree ("status");--> statement-breakpoint
CREATE INDEX "zgloszenia_kierowca_idx" ON "zgloszenia" USING btree ("kierowca_id");--> statement-breakpoint
CREATE INDEX "zgloszenia_data_idx" ON "zgloszenia" USING btree ("data_przyjecia");