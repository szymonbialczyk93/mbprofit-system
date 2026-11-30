CREATE TABLE "push_subskrypcje" (
	"id" serial PRIMARY KEY NOT NULL,
	"endpoint" text NOT NULL,
	"p256dh" text NOT NULL,
	"auth" text NOT NULL,
	"pracownik_id" text NOT NULL,
	"sesja_hash" text NOT NULL,
	"urzadzenie" text DEFAULT '' NOT NULL,
	"utworzono" timestamp with time zone DEFAULT now() NOT NULL,
	"ostatnio_wyslano" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "push_subskrypcje" ADD CONSTRAINT "push_subskrypcje_pracownik_id_pracownicy_id_fk" FOREIGN KEY ("pracownik_id") REFERENCES "public"."pracownicy"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "push_subskrypcje" ADD CONSTRAINT "push_subskrypcje_sesja_hash_sesje_token_hash_fk" FOREIGN KEY ("sesja_hash") REFERENCES "public"."sesje"("token_hash") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "push_endpoint_idx" ON "push_subskrypcje" USING btree ("endpoint");--> statement-breakpoint
CREATE INDEX "push_pracownik_idx" ON "push_subskrypcje" USING btree ("pracownik_id");