import { sql } from "drizzle-orm";
import {
  index,
  integer,
  pgTable,
  text,
  uniqueIndex,
} from "drizzle-orm/pg-core";

const isoNow = sql`to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`;

// Postgres mirror of lead_magnet tables. Column notes: see ../lead-magnet.schema.ts.
export const leadMagnetLeads = pgTable(
  "lead_magnet_leads",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    website: text("website"),
    source: text("source").notNull().default("unknown"),
    ipHash: text("ip_hash").notNull(),
    consentGiven: integer("consent_given").notNull().default(1),
    consentAt: text("consent_at").notNull().default(isoNow),
    checksUsed: integer("checks_used").notNull().default(0),
    raasRequested: integer("raas_requested").notNull().default(0),
    raasNotes: text("raas_notes"),
    createdAt: text("created_at").notNull().default(isoNow),
    lastSeenAt: text("last_seen_at").notNull().default(isoNow),
  },
  (table) => [
    uniqueIndex("lead_magnet_leads_email_idx").on(table.email),
    index("lead_magnet_leads_ip_hash_idx").on(table.ipHash),
    index("lead_magnet_leads_created_at_idx").on(table.createdAt),
  ],
);

export const leadMagnetTokens = pgTable(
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
    createdAt: text("created_at").notNull().default(isoNow),
  },
  (table) => [
    uniqueIndex("lead_magnet_tokens_token_hash_idx").on(table.tokenHash),
    index("lead_magnet_tokens_lead_id_idx").on(table.leadId),
  ],
);

export const leadMagnetChecks = pgTable(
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
    createdAt: text("created_at").notNull().default(isoNow),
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
