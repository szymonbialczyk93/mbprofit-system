CREATE TABLE "rozpiska_pozycje" (
	"id" serial PRIMARY KEY NOT NULL,
	"data" date NOT NULL,
	"sekcja" text NOT NULL,
	"kolejnosc" integer DEFAULT 0 NOT NULL,
	"nazwa" text DEFAULT '' NOT NULL,
	"pojazd_id" text,
	"kierowca_id" text,
	"pomocnik1_id" text,
	"pomocnik2_id" text,
	"pomocnik3_id" text,
	"uwagi" text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rozpiski" (
	"data" date PRIMARY KEY NOT NULL,
	"status" text DEFAULT 'robocza' NOT NULL,
	"uwagi" text DEFAULT '' NOT NULL,
	"zmienil" text DEFAULT '' NOT NULL,
	"zmieniono" timestamp with time zone DEFAULT now() NOT NULL,
	"opublikowal" text DEFAULT '' NOT NULL,
	"opublikowano" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "rozpiska_pozycje" ADD CONSTRAINT "rozpiska_pozycje_data_rozpiski_data_fk" FOREIGN KEY ("data") REFERENCES "public"."rozpiski"("data") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rozpiska_pozycje" ADD CONSTRAINT "rozpiska_pozycje_pojazd_id_pojazdy_id_fk" FOREIGN KEY ("pojazd_id") REFERENCES "public"."pojazdy"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rozpiska_pozycje" ADD CONSTRAINT "rozpiska_pozycje_kierowca_id_pracownicy_id_fk" FOREIGN KEY ("kierowca_id") REFERENCES "public"."pracownicy"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rozpiska_pozycje" ADD CONSTRAINT "rozpiska_pozycje_pomocnik1_id_pracownicy_id_fk" FOREIGN KEY ("pomocnik1_id") REFERENCES "public"."pracownicy"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rozpiska_pozycje" ADD CONSTRAINT "rozpiska_pozycje_pomocnik2_id_pracownicy_id_fk" FOREIGN KEY ("pomocnik2_id") REFERENCES "public"."pracownicy"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rozpiska_pozycje" ADD CONSTRAINT "rozpiska_pozycje_pomocnik3_id_pracownicy_id_fk" FOREIGN KEY ("pomocnik3_id") REFERENCES "public"."pracownicy"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "rozpiska_pozycje_data_idx" ON "rozpiska_pozycje" USING btree ("data");