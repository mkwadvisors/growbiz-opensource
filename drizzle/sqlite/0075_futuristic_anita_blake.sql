CREATE TABLE `lead_magnet_checks` (
	`id` text PRIMARY KEY NOT NULL,
	`lead_id` text NOT NULL,
	`domain` text NOT NULL,
	`tool_name` text NOT NULL,
	`ip_hash` text NOT NULL,
	`cache_hit` integer DEFAULT 0 NOT NULL,
	`summary_json` text NOT NULL,
	`result_json` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`lead_id`) REFERENCES `lead_magnet_leads`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `lead_magnet_checks_lead_id_idx` ON `lead_magnet_checks` (`lead_id`);--> statement-breakpoint
CREATE INDEX `lead_magnet_checks_domain_tool_idx` ON `lead_magnet_checks` (`domain`,`tool_name`,`created_at`);--> statement-breakpoint
CREATE INDEX `lead_magnet_checks_ip_created_idx` ON `lead_magnet_checks` (`ip_hash`,`created_at`);--> statement-breakpoint
CREATE INDEX `lead_magnet_checks_created_at_idx` ON `lead_magnet_checks` (`created_at`);--> statement-breakpoint
CREATE TABLE `lead_magnet_leads` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`website` text,
	`ip_hash` text NOT NULL,
	`consent_given` integer DEFAULT 1 NOT NULL,
	`consent_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`checks_used` integer DEFAULT 0 NOT NULL,
	`raas_requested` integer DEFAULT 0 NOT NULL,
	`raas_notes` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`last_seen_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `lead_magnet_leads_email_idx` ON `lead_magnet_leads` (`email`);--> statement-breakpoint
CREATE INDEX `lead_magnet_leads_ip_hash_idx` ON `lead_magnet_leads` (`ip_hash`);--> statement-breakpoint
CREATE INDEX `lead_magnet_leads_created_at_idx` ON `lead_magnet_leads` (`created_at`);--> statement-breakpoint
CREATE TABLE `lead_magnet_tokens` (
	`id` text PRIMARY KEY NOT NULL,
	`lead_id` text NOT NULL,
	`token_hash` text NOT NULL,
	`token_type` text NOT NULL,
	`client_id` text,
	`redirect_uri` text,
	`code_challenge` text,
	`expires_at` text NOT NULL,
	`consumed_at` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`lead_id`) REFERENCES `lead_magnet_leads`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `lead_magnet_tokens_token_hash_idx` ON `lead_magnet_tokens` (`token_hash`);--> statement-breakpoint
CREATE INDEX `lead_magnet_tokens_lead_id_idx` ON `lead_magnet_tokens` (`lead_id`);