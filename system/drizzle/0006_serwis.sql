CREATE TABLE "wizyty_serwisowe" (
	"id" serial PRIMARY KEY NOT NULL,
	"pojazd_id" text NOT NULL,
	"serwis_id" integer,
	"serwis" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'w_serwisie' NOT NULL,
	"opis" text DEFAULT '' NOT NULL,
	"poprzedni_status" text DEFAULT 'aktywny' NOT NULL,
	"przyjeto" timestamp with time zone DEFAULT now() NOT NULL,
	"przyjal" text DEFAULT '' NOT NULL,
	"gotowe" timestamp with time zone,
	"odebrano" timestamp with time zone,
	"odebral" text DEFAULT '' NOT NULL
);
--> statement-breakpoint
ALTER TABLE "naprawy" ADD COLUMN "serwis_id" integer;--> statement-breakpoint
ALTER TABLE "naprawy" ADD COLUMN "wizyta_id" integer;--> statement-breakpoint
ALTER TABLE "wizyty_serwisowe" ADD CONSTRAINT "wizyty_serwisowe_pojazd_id_pojazdy_id_fk" FOREIGN KEY ("pojazd_id") REFERENCES "public"."pojazdy"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wizyty_serwisowe" ADD CONSTRAINT "wizyty_serwisowe_serwis_id_uzytkownicy_id_fk" FOREIGN KEY ("serwis_id") REFERENCES "public"."uzytkownicy"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "wizyty_poj_idx" ON "wizyty_serwisowe" USING btree ("pojazd_id","status");--> statement-breakpoint
CREATE INDEX "wizyty_serwis_idx" ON "wizyty_serwisowe" USING btree ("serwis_id","status");--> statement-breakpoint
ALTER TABLE "naprawy" ADD CONSTRAINT "naprawy_serwis_id_uzytkownicy_id_fk" FOREIGN KEY ("serwis_id") REFERENCES "public"."uzytkownicy"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "naprawy" ADD CONSTRAINT "naprawy_wizyta_id_wizyty_serwisowe_id_fk" FOREIGN KEY ("wizyta_id") REFERENCES "public"."wizyty_serwisowe"("id") ON DELETE set null ON UPDATE no action;