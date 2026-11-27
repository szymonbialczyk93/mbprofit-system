CREATE TABLE "naprawy" (
	"id" serial PRIMARY KEY NOT NULL,
	"pojazd_id" text NOT NULL,
	"data" date NOT NULL,
	"przebieg" integer,
	"warsztat" text DEFAULT '' NOT NULL,
	"kategoria" text DEFAULT 'naprawa' NOT NULL,
	"zakres" text DEFAULT '' NOT NULL,
	"koszt_netto" numeric(12, 2),
	"nr_faktury" text DEFAULT '' NOT NULL,
	"utworzyl" text DEFAULT '' NOT NULL,
	"utworzono" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pojazdy_pliki" (
	"id" serial PRIMARY KEY NOT NULL,
	"pojazd_id" text NOT NULL,
	"naprawa_id" integer,
	"usterka_id" integer,
	"rodzaj" text DEFAULT 'inne' NOT NULL,
	"nazwa" text DEFAULT '' NOT NULL,
	"plik" text NOT NULL,
	"kto" text DEFAULT '' NOT NULL,
	"kiedy" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pojazdy_terminy" (
	"id" serial PRIMARY KEY NOT NULL,
	"pojazd_id" text NOT NULL,
	"typ" text NOT NULL,
	"data_od" date,
	"data_do" date NOT NULL,
	"numer" text DEFAULT '' NOT NULL,
	"firma" text DEFAULT '' NOT NULL,
	"koszt" numeric(12, 2),
	"uwagi" text DEFAULT '' NOT NULL,
	"utworzyl" text DEFAULT '' NOT NULL,
	"utworzono" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "usterki" (
	"id" serial PRIMARY KEY NOT NULL,
	"pojazd_id" text NOT NULL,
	"zglosil_pracownik_id" text,
	"zglosil" text DEFAULT '' NOT NULL,
	"opis" text NOT NULL,
	"pilne" boolean DEFAULT false NOT NULL,
	"status" text DEFAULT 'nowa' NOT NULL,
	"naprawa_id" integer,
	"uwagi" text DEFAULT '' NOT NULL,
	"utworzono" timestamp with time zone DEFAULT now() NOT NULL,
	"zamknieto" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "pojazdy" ADD COLUMN "przebieg" integer;--> statement-breakpoint
ALTER TABLE "pojazdy" ADD COLUMN "przebieg_data" date;--> statement-breakpoint
ALTER TABLE "pojazdy" ADD COLUMN "dmc" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "naprawy" ADD CONSTRAINT "naprawy_pojazd_id_pojazdy_id_fk" FOREIGN KEY ("pojazd_id") REFERENCES "public"."pojazdy"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pojazdy_pliki" ADD CONSTRAINT "pojazdy_pliki_pojazd_id_pojazdy_id_fk" FOREIGN KEY ("pojazd_id") REFERENCES "public"."pojazdy"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pojazdy_pliki" ADD CONSTRAINT "pojazdy_pliki_naprawa_id_naprawy_id_fk" FOREIGN KEY ("naprawa_id") REFERENCES "public"."naprawy"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pojazdy_pliki" ADD CONSTRAINT "pojazdy_pliki_usterka_id_usterki_id_fk" FOREIGN KEY ("usterka_id") REFERENCES "public"."usterki"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pojazdy_terminy" ADD CONSTRAINT "pojazdy_terminy_pojazd_id_pojazdy_id_fk" FOREIGN KEY ("pojazd_id") REFERENCES "public"."pojazdy"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usterki" ADD CONSTRAINT "usterki_pojazd_id_pojazdy_id_fk" FOREIGN KEY ("pojazd_id") REFERENCES "public"."pojazdy"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usterki" ADD CONSTRAINT "usterki_zglosil_pracownik_id_pracownicy_id_fk" FOREIGN KEY ("zglosil_pracownik_id") REFERENCES "public"."pracownicy"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usterki" ADD CONSTRAINT "usterki_naprawa_id_naprawy_id_fk" FOREIGN KEY ("naprawa_id") REFERENCES "public"."naprawy"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "naprawy_poj_idx" ON "naprawy" USING btree ("pojazd_id","data");--> statement-breakpoint
CREATE INDEX "pojazdy_terminy_poj_idx" ON "pojazdy_terminy" USING btree ("pojazd_id","typ");--> statement-breakpoint
CREATE INDEX "usterki_poj_idx" ON "usterki" USING btree ("pojazd_id","status");