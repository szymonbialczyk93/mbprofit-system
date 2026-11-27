CREATE TABLE "limity_urlopow" (
	"pracownik_id" text NOT NULL,
	"rok" integer NOT NULL,
	"przysluguje" integer DEFAULT 0 NOT NULL,
	"zalegle" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "limity_urlopow_pracownik_id_rok_pk" PRIMARY KEY("pracownik_id","rok")
);
--> statement-breakpoint
CREATE TABLE "nieobecnosci" (
	"id" serial PRIMARY KEY NOT NULL,
	"pracownik_id" text NOT NULL,
	"typ" text NOT NULL,
	"od" date NOT NULL,
	"do" date NOT NULL,
	"dni" integer DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'wniosek' NOT NULL,
	"uwagi" text DEFAULT '' NOT NULL,
	"zrodlo" text DEFAULT 'biuro' NOT NULL,
	"utworzyl" text DEFAULT '' NOT NULL,
	"zdecydowal" text DEFAULT '' NOT NULL,
	"zdecydowano" timestamp with time zone,
	"utworzono" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "limity_urlopow" ADD CONSTRAINT "limity_urlopow_pracownik_id_pracownicy_id_fk" FOREIGN KEY ("pracownik_id") REFERENCES "public"."pracownicy"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nieobecnosci" ADD CONSTRAINT "nieobecnosci_pracownik_id_pracownicy_id_fk" FOREIGN KEY ("pracownik_id") REFERENCES "public"."pracownicy"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "nieobecnosci_prac_idx" ON "nieobecnosci" USING btree ("pracownik_id");--> statement-breakpoint
CREATE INDEX "nieobecnosci_okres_idx" ON "nieobecnosci" USING btree ("od","do");