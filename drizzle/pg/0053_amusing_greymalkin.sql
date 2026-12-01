CREATE TABLE "lead_magnet_checks" (
	"id" text PRIMARY KEY NOT NULL,
	"lead_id" text NOT NULL,
	"domain" text NOT NULL,
	"tool_name" text NOT NULL,
	"ip_hash" text NOT NULL,
	"cache_hit" integer DEFAULT 0 NOT NULL,
	"summary_json" text NOT NULL,
	"result_json" text NOT NULL,
	"created_at" text DEFAULT to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') NOT NULL
);
--> statement-breakpoint
CREATE TABLE "lead_magnet_leads" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"website" text,
	"ip_hash" text NOT NULL,
	"consent_given" integer DEFAULT 1 NOT NULL,
	"consent_at" text DEFAULT to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') NOT NULL,
	"checks_used" integer DEFAULT 0 NOT NULL,
	"raas_requested" integer DEFAULT 0 NOT NULL,
	"raas_notes" text,
	"created_at" text DEFAULT to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') NOT NULL,
	"last_seen_at" text DEFAULT to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') NOT NULL
);
--> statement-breakpoint
CREATE TABLE "lead_magnet_tokens" (
	"id" text PRIMARY KEY NOT NULL,
	"lead_id" text NOT NULL,
	"token_hash" text NOT NULL,
	"token_type" text NOT NULL,
	"client_id" text,
	"redirect_uri" text,
	"code_challenge" text,
	"expires_at" text NOT NULL,
	"consumed_at" text,
	"created_at" text DEFAULT to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') NOT NULL
);
--> statement-breakpoint
ALTER TABLE "lead_magnet_checks" ADD CONSTRAINT "lead_magnet_checks_lead_id_lead_magnet_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."lead_magnet_leads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lead_magnet_tokens" ADD CONSTRAINT "lead_magnet_tokens_lead_id_lead_magnet_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."lead_magnet_leads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "lead_magnet_checks_lead_id_idx" ON "lead_magnet_checks" USING btree ("lead_id");--> statement-breakpoint
CREATE INDEX "lead_magnet_checks_domain_tool_idx" ON "lead_magnet_checks" USING btree ("domain","tool_name","created_at");--> statement-breakpoint
CREATE INDEX "lead_magnet_checks_ip_created_idx" ON "lead_magnet_checks" USING btree ("ip_hash","created_at");--> statement-breakpoint
CREATE INDEX "lead_magnet_checks_created_at_idx" ON "lead_magnet_checks" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "lead_magnet_leads_email_idx" ON "lead_magnet_leads" USING btree ("email");--> statement-breakpoint
CREATE INDEX "lead_magnet_leads_ip_hash_idx" ON "lead_magnet_leads" USING btree ("ip_hash");--> statement-breakpoint
CREATE INDEX "lead_magnet_leads_created_at_idx" ON "lead_magnet_leads" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "lead_magnet_tokens_token_hash_idx" ON "lead_magnet_tokens" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "lead_magnet_tokens_lead_id_idx" ON "lead_magnet_tokens" USING btree ("lead_id");