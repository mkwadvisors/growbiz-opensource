import { and, desc, eq, gte, inArray, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  leadMagnetChecks,
  leadMagnetLeads,
  leadMagnetTokens,
} from "@/db/schema";

export type LeadRecord = typeof leadMagnetLeads.$inferSelect;
export type LeadCheckRecord = typeof leadMagnetChecks.$inferSelect;
export type LeadTokenRecord = typeof leadMagnetTokens.$inferSelect;

async function upsertLead(input: {
  name: string;
  email: string;
  website: string | null;
  source: string;
  ipHash: string;
}): Promise<{ lead: LeadRecord; created: boolean }> {
  const email = input.email.trim().toLowerCase();
  const now = new Date().toISOString();

  const existing = await db
    .select()
    .from(leadMagnetLeads)
    .where(eq(leadMagnetLeads.email, email))
    .limit(1);

  if (existing[0]) {
    const updatedWebsite = input.website ?? existing[0].website;
    const updatedSource =
      input.source && input.source !== "unknown"
        ? input.source
        : existing[0].source;
    await db
      .update(leadMagnetLeads)
      .set({
        name: input.name.trim() || existing[0].name,
        website: updatedWebsite,
        source: updatedSource,
        ipHash: input.ipHash,
        consentGiven: 1,
        consentAt: now,
        lastSeenAt: now,
      })
      .where(eq(leadMagnetLeads.id, existing[0].id));

    return {
      created: false,
      lead: {
        ...existing[0],
        name: input.name.trim() || existing[0].name,
        website: updatedWebsite,
        source: updatedSource,
        ipHash: input.ipHash,
        consentGiven: 1,
        consentAt: now,
        lastSeenAt: now,
      },
    };
  }

  const id = crypto.randomUUID();
  const row: typeof leadMagnetLeads.$inferInsert = {
    id,
    name: input.name.trim(),
    email,
    website: input.website,
    source: input.source,
    ipHash: input.ipHash,
    consentGiven: 1,
    consentAt: now,
    checksUsed: 0,
    raasRequested: 0,
    raasNotes: null,
    createdAt: now,
    lastSeenAt: now,
  };
  await db.insert(leadMagnetLeads).values(row);

  return {
    created: true,
    lead: {
      id,
      name: row.name,
      email: row.email,
      website: row.website ?? null,
      source: row.source ?? "unknown",
      ipHash: row.ipHash,
      consentGiven: 1,
      consentAt: now,
      checksUsed: 0,
      raasRequested: 0,
      raasNotes: null,
      createdAt: now,
      lastSeenAt: now,
    },
  };
}

async function getLeadById(id: string): Promise<LeadRecord | null> {
  const rows = await db
    .select()
    .from(leadMagnetLeads)
    .where(eq(leadMagnetLeads.id, id))
    .limit(1);
  return rows[0] ?? null;
}

async function createToken(input: {
  leadId: string;
  tokenHash: string;
  tokenType: "auth_code" | "access_token";
  clientId?: string | null;
  redirectUri?: string | null;
  codeChallenge?: string | null;
  expiresAt: string;
}): Promise<void> {
  await db.insert(leadMagnetTokens).values({
    id: crypto.randomUUID(),
    leadId: input.leadId,
    tokenHash: input.tokenHash,
    tokenType: input.tokenType,
    clientId: input.clientId ?? null,
    redirectUri: input.redirectUri ?? null,
    codeChallenge: input.codeChallenge ?? null,
    expiresAt: input.expiresAt,
    consumedAt: null,
    createdAt: new Date().toISOString(),
  });
}

async function consumeAuthCode(tokenHash: string): Promise<LeadTokenRecord | null> {
  const now = new Date().toISOString();
  const rows = await db
    .select()
    .from(leadMagnetTokens)
    .where(
      and(
        eq(leadMagnetTokens.tokenHash, tokenHash),
        eq(leadMagnetTokens.tokenType, "auth_code"),
        isNull(leadMagnetTokens.consumedAt),
      ),
    )
    .limit(1);

  const token = rows[0];
  if (!token || token.expiresAt <= now) return null;

  await db
    .update(leadMagnetTokens)
    .set({ consumedAt: now })
    .where(eq(leadMagnetTokens.id, token.id));

  return token;
}

async function findLeadByAccessToken(tokenHash: string): Promise<LeadRecord | null> {
  const now = new Date().toISOString();
  const rows = await db
    .select({
      token: leadMagnetTokens,
      lead: leadMagnetLeads,
    })
    .from(leadMagnetTokens)
    .innerJoin(leadMagnetLeads, eq(leadMagnetTokens.leadId, leadMagnetLeads.id))
    .where(
      and(
        eq(leadMagnetTokens.tokenHash, tokenHash),
        eq(leadMagnetTokens.tokenType, "access_token"),
      ),
    )
    .limit(1);

  const match = rows[0];
  if (!match || match.token.expiresAt <= now) return null;
  return match.lead;
}

async function countPaidChecksByLead(
  leadId: string,
  sinceIso: string,
): Promise<number> {
  const rows = await db
    .select({ count: sql<number>`count(*)` })
    .from(leadMagnetChecks)
    .where(
      and(
        eq(leadMagnetChecks.leadId, leadId),
        eq(leadMagnetChecks.cacheHit, 0),
        gte(leadMagnetChecks.createdAt, sinceIso),
      ),
    );
  return Number(rows[0]?.count ?? 0);
}

async function countPaidChecksByIp(
  ipHash: string,
  sinceIso: string,
): Promise<number> {
  const rows = await db
    .select({ count: sql<number>`count(*)` })
    .from(leadMagnetChecks)
    .where(
      and(
        eq(leadMagnetChecks.ipHash, ipHash),
        eq(leadMagnetChecks.cacheHit, 0),
        gte(leadMagnetChecks.createdAt, sinceIso),
      ),
    );
  return Number(rows[0]?.count ?? 0);
}

async function countPaidChecksGlobal(sinceIso: string): Promise<number> {
  const rows = await db
    .select({ count: sql<number>`count(*)` })
    .from(leadMagnetChecks)
    .where(
      and(
        eq(leadMagnetChecks.cacheHit, 0),
        gte(leadMagnetChecks.createdAt, sinceIso),
      ),
    );
  return Number(rows[0]?.count ?? 0);
}

async function findRecentCachedCheck(
  domain: string,
  toolName: string,
  sinceIso: string,
): Promise<LeadCheckRecord | null> {
  const rows = await db
    .select()
    .from(leadMagnetChecks)
    .where(
      and(
        eq(leadMagnetChecks.domain, domain),
        eq(leadMagnetChecks.toolName, toolName),
        gte(leadMagnetChecks.createdAt, sinceIso),
      ),
    )
    .orderBy(desc(leadMagnetChecks.createdAt))
    .limit(1);
  return rows[0] ?? null;
}

async function recordCheck(input: {
  leadId: string;
  domain: string;
  toolName: string;
  ipHash: string;
  cacheHit: boolean;
  summaryJson: string;
  resultJson: string;
}): Promise<LeadCheckRecord> {
  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  const check: typeof leadMagnetChecks.$inferInsert = {
    id,
    leadId: input.leadId,
    domain: input.domain,
    toolName: input.toolName,
    ipHash: input.ipHash,
    cacheHit: input.cacheHit ? 1 : 0,
    summaryJson: input.summaryJson,
    resultJson: input.resultJson,
    createdAt: now,
  };
  await db.insert(leadMagnetChecks).values(check);
  await db
    .update(leadMagnetLeads)
    .set({
      checksUsed: sql`${leadMagnetLeads.checksUsed} + 1`,
      lastSeenAt: now,
    })
    .where(eq(leadMagnetLeads.id, input.leadId));

  return {
    id,
    leadId: check.leadId,
    domain: check.domain,
    toolName: check.toolName,
    ipHash: check.ipHash,
    cacheHit: check.cacheHit ?? 0,
    summaryJson: check.summaryJson,
    resultJson: check.resultJson,
    createdAt: now,
  };
}

async function markRaasRequested(leadId: string, notes: string): Promise<void> {
  const now = new Date().toISOString();
  await db
    .update(leadMagnetLeads)
    .set({
      raasRequested: 1,
      raasNotes: notes,
      lastSeenAt: now,
    })
    .where(eq(leadMagnetLeads.id, leadId));
}

async function listLeads(limit = 200): Promise<LeadRecord[]> {
  return db
    .select()
    .from(leadMagnetLeads)
    .orderBy(desc(leadMagnetLeads.lastSeenAt))
    .limit(limit);
}

async function listChecksForLead(leadId: string): Promise<LeadCheckRecord[]> {
  return db
    .select()
    .from(leadMagnetChecks)
    .where(eq(leadMagnetChecks.leadId, leadId))
    .orderBy(desc(leadMagnetChecks.createdAt))
    .limit(50);
}

async function listRecentChecks(limit = 500): Promise<LeadCheckRecord[]> {
  return db
    .select()
    .from(leadMagnetChecks)
    .orderBy(desc(leadMagnetChecks.createdAt))
    .limit(limit);
}

async function getStats(todayStartIso: string): Promise<{
  totalLeads: number;
  totalChecks: number;
  raasRequests: number;
  paidChecksToday: number;
}> {
  const [leadsRow, checksRow, raasRow, todayRow] = await Promise.all([
    db.select({ count: sql<number>`count(*)` }).from(leadMagnetLeads),
    db.select({ count: sql<number>`count(*)` }).from(leadMagnetChecks),
    db
      .select({ count: sql<number>`count(*)` })
      .from(leadMagnetLeads)
      .where(eq(leadMagnetLeads.raasRequested, 1)),
    db
      .select({ count: sql<number>`count(*)` })
      .from(leadMagnetChecks)
      .where(
        and(
          eq(leadMagnetChecks.cacheHit, 0),
          gte(leadMagnetChecks.createdAt, todayStartIso),
        ),
      ),
  ]);

  return {
    totalLeads: Number(leadsRow[0]?.count ?? 0),
    totalChecks: Number(checksRow[0]?.count ?? 0),
    raasRequests: Number(raasRow[0]?.count ?? 0),
    paidChecksToday: Number(todayRow[0]?.count ?? 0),
  };
}

async function resetLimitsForLeads(leadIds: string[]): Promise<number> {
  const uniqueIds = Array.from(new Set(leadIds.filter(Boolean)));
  if (uniqueIds.length === 0) return 0;

  // Preserve saved check history while clearing both preview (checksUsed) and
  // paid/IP rolling-window quota consumption (cacheHit = 1 is excluded from paid counts).
  await db
    .update(leadMagnetLeads)
    .set({ checksUsed: 0 })
    .where(inArray(leadMagnetLeads.id, uniqueIds));

  await db
    .update(leadMagnetChecks)
    .set({ cacheHit: 1 })
    .where(
      and(
        inArray(leadMagnetChecks.leadId, uniqueIds),
        eq(leadMagnetChecks.cacheHit, 0),
      ),
    );

  return uniqueIds.length;
}

async function deleteLeads(leadIds: string[]): Promise<number> {
  const uniqueIds = Array.from(new Set(leadIds.filter(Boolean)));
  if (uniqueIds.length === 0) return 0;

  await db
    .delete(leadMagnetChecks)
    .where(inArray(leadMagnetChecks.leadId, uniqueIds));
  await db
    .delete(leadMagnetTokens)
    .where(inArray(leadMagnetTokens.leadId, uniqueIds));
  await db
    .delete(leadMagnetLeads)
    .where(inArray(leadMagnetLeads.id, uniqueIds));

  return uniqueIds.length;
}

export const LeadMagnetRepository = {
  upsertLead,
  getLeadById,
  createToken,
  consumeAuthCode,
  findLeadByAccessToken,
  countPaidChecksByLead,
  countPaidChecksByIp,
  countPaidChecksGlobal,
  findRecentCachedCheck,
  recordCheck,
  markRaasRequested,
  listLeads,
  listChecksForLead,
  listRecentChecks,
  getStats,
  resetLimitsForLeads,
  deleteLeads,
} as const;
