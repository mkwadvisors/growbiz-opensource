import { sql } from "drizzle-orm";
import {
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

// ============================================================================
// Public ChatGPT Lead-Magnet MCP: isolated from internal agency workspaces.
// Stores prospect signups, hashed PKCE/bearer tokens, and saved SEO check
// results (which also serve as a 24-hour response cache for cost protection).
// ============================================================================

export const leadMagnetLeads = sqliteTable(
  "lead_magnet_leads",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    website: text("website"),
    source: text("source").notNull().default("unknown"),
    ipHash: text("ip_hash").notNull(),
    consentGiven: integer("consent_given").notNull().default(1),
    consentAt: text("consent_at")
      .notNull()
      .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`),
    checksUsed: integer("checks_used").notNull().default(0),
    raasRequested: integer("raas_requested").notNull().default(0),
    raasNotes: text("raas_notes"),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`),
    lastSeenAt: text("last_seen_at")
      .notNull()
      .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`),
  },
  (table) => [
    uniqueIndex("lead_magnet_leads_email_idx").on(table.email),
    index("lead_magnet_leads_ip_hash_idx").on(table.ipHash),
    index("lead_magnet_leads_created_at_idx").on(table.createdAt),
  ],
);

export const leadMagnetTokens = sqliteTable(
  "lead_magnet_tokens",
  {
    id: text("id").primaryKey(),
    leadId: text("lead_id")
      .notNull()
      .references(() => leadMagnetLeads.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    tokenType: text("token_type").notNull(),
    clientId: text("client_id"),
    redirectUri: text("redirect_uri"),
    codeChallenge: text("code_challenge"),
    expiresAt: text("expires_at").notNull(),
    consumedAt: text("consumed_at"),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`),
  },
  (table) => [
    uniqueIndex("lead_magnet_tokens_token_hash_idx").on(table.tokenHash),
    index("lead_magnet_tokens_lead_id_idx").on(table.leadId),
  ],
);

export const leadMagnetChecks = sqliteTable(
  "lead_magnet_checks",
  {
    id: text("id").primaryKey(),
    leadId: text("lead_id")
      .notNull()
      .references(() => leadMagnetLeads.id, { onDelete: "cascade" }),
    domain: text("domain").notNull(),
    toolName: text("tool_name").notNull(),
    ipHash: text("ip_hash").notNull(),
    cacheHit: integer("cache_hit").notNull().default(0),
    summaryJson: text("summary_json").notNull(),
    resultJson: text("result_json").notNull(),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`),
  },
  (table) => [
    index("lead_magnet_checks_lead_id_idx").on(table.leadId),
    index("lead_magnet_checks_domain_tool_idx").on(
      table.domain,
      table.toolName,
      table.createdAt,
    ),
    index("lead_magnet_checks_ip_created_idx").on(
      table.ipHash,
      table.createdAt,
    ),
    index("lead_magnet_checks_created_at_idx").on(table.createdAt),
  ],
);
