CREATE TABLE "rozpiska_sekcje" (
	"kod" text PRIMARY KEY NOT NULL,
	"nazwa" text NOT NULL,
	"kolejnosc" integer DEFAULT 0 NOT NULL,
	"bez_auta" boolean DEFAULT false NOT NULL,
	"aktywna" boolean DEFAULT true NOT NULL
);
