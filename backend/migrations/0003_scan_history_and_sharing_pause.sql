CREATE TYPE "public"."scan_event_kind" AS ENUM('VIEW', 'CALL_FAMILY');--> statement-breakpoint
CREATE TABLE "qr_scan_events" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "qr_scan_events_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"user_id" uuid NOT NULL,
	"qr_code_id" uuid NOT NULL,
	"kind" "scan_event_kind" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "customer_profiles" ADD COLUMN "public_paused_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "customer_profiles" ADD COLUMN "public_paused_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "qr_scan_events" ADD CONSTRAINT "qr_scan_events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "qr_scan_events" ADD CONSTRAINT "qr_scan_events_qr_code_id_qr_codes_id_fk" FOREIGN KEY ("qr_code_id") REFERENCES "public"."qr_codes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "qr_scan_events_user_created_idx" ON "qr_scan_events" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "qr_scan_events_created_at_idx" ON "qr_scan_events" USING btree ("created_at");--> statement-breakpoint
ALTER TABLE "customer_profiles" ADD CONSTRAINT "customer_profiles_pause_consistency" CHECK ("customer_profiles"."public_paused_until" IS NULL OR "customer_profiles"."public_paused_at" IS NOT NULL);