CREATE TABLE "pojazdy_przeglady" (
	"id" serial PRIMARY KEY NOT NULL,
	"pojazd_id" text NOT NULL,
	"typ" text NOT NULL,
	"interwal_km" integer,
	"interwal_mies" integer,
	"baza_data" date,
	"baza_km" integer,
	"zmienil" text DEFAULT '' NOT NULL,
	"zmieniono" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pracownicy_terminy" (
	"id" serial PRIMARY KEY NOT NULL,
	"pracownik_id" text NOT NULL,
	"typ" text NOT NULL,
	"data_do" date NOT NULL,
	"numer" text DEFAULT '' NOT NULL,
	"uwagi" text DEFAULT '' NOT NULL,
	"utworzyl" text DEFAULT '' NOT NULL,
	"utworzono" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "naprawy" ADD COLUMN "czynnosci" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "pojazdy" ADD COLUMN "etoll_typ" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "pojazdy" ADD COLUMN "etoll_numer" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "pojazdy" ADD COLUMN "etoll_uwagi" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "pracownicy" ADD COLUMN "nr_prawa_jazdy" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "pracownicy" ADD COLUMN "kategorie_pj" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "pojazdy_przeglady" ADD CONSTRAINT "pojazdy_przeglady_pojazd_id_pojazdy_id_fk" FOREIGN KEY ("pojazd_id") REFERENCES "public"."pojazdy"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pracownicy_terminy" ADD CONSTRAINT "pracownicy_terminy_pracownik_id_pracownicy_id_fk" FOREIGN KEY ("pracownik_id") REFERENCES "public"."pracownicy"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "przeglady_poj_typ_idx" ON "pojazdy_przeglady" USING btree ("pojazd_id","typ");--> statement-breakpoint
CREATE INDEX "prac_terminy_idx" ON "pracownicy_terminy" USING btree ("pracownik_id","typ");