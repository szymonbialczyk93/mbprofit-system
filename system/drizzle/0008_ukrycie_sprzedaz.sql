ALTER TABLE "pojazdy" ADD COLUMN "ukryty" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "pojazdy" ADD COLUMN "data_sprzedazy" date;--> statement-breakpoint
ALTER TABLE "pojazdy" ADD COLUMN "nabywca" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "pojazdy" ADD COLUMN "cena_sprzedazy" numeric(12, 2);--> statement-breakpoint
ALTER TABLE "pojazdy" ADD COLUMN "sprzedaz_uwagi" text DEFAULT '' NOT NULL;