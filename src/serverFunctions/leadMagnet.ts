import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireAuthenticatedContext } from "@/serverFunctions/middleware";
import {
  getLeadMagnetConfig,
  LEAD_QUOTA_WINDOW_MS,
  startOfUtcDayIso,
} from "@/server/features/lead-magnet/config";
import {
  LeadMagnetRepository,
  type LeadCheckRecord,
  type LeadRecord,
} from "@/server/features/lead-magnet/repositories/LeadMagnetRepository";

export interface LeadWithChecks {
  lead: LeadRecord;
  checks: LeadCheckRecord[];
  paidChecksUsed: number;
}

export interface LeadMagnetDashboardData {
  stats: {
    totalLeads: number;
    totalChecks: number;
    raasRequests: number;
    paidChecksToday: number;
  };
  limits: {
    maxChecksPerEmail: number;
    maxChecksPerIp: number;
    dailyGlobalCap: number;
    bookingUrl: string;
    webhookConfigured: boolean;
  };
  leads: LeadWithChecks[];
}

const leadIdsInputSchema = z.object({
  leadIds: z.array(z.string().min(1).max(128)).min(1).max(200),
});

export const getLeadMagnetDashboard = createServerFn({ method: "GET" })
  .middleware(requireAuthenticatedContext)
  .handler(async (): Promise<LeadMagnetDashboardData> => {
    const todayStartIso = startOfUtcDayIso();
    const quotaSinceIso = new Date(
      Date.now() - LEAD_QUOTA_WINDOW_MS,
    ).toISOString();
    const [stats, config, leads, recentChecks] = await Promise.all([
      LeadMagnetRepository.getStats(todayStartIso),
      getLeadMagnetConfig(),
      LeadMagnetRepository.listLeads(200),
      LeadMagnetRepository.listRecentChecks(500),
    ]);

    const checksByLead = new Map<string, LeadCheckRecord[]>();
    const paidByLead = new Map<string, number>();
    for (const check of recentChecks) {
      const list = checksByLead.get(check.leadId);
      if (list) list.push(check);
      else checksByLead.set(check.leadId, [check]);

      if (check.cacheHit === 0 && check.createdAt >= quotaSinceIso) {
        paidByLead.set(check.leadId, (paidByLead.get(check.leadId) ?? 0) + 1);
      }
    }

    return {
      stats,
      limits: {
        maxChecksPerEmail: config.maxChecksPerEmail,
        maxChecksPerIp: config.maxChecksPerIp,
        dailyGlobalCap: config.dailyGlobalCap,
        bookingUrl: config.bookingUrl,
        webhookConfigured: Boolean(config.webhookUrl),
      },
      leads: leads.map((lead) => ({
        lead,
        checks: checksByLead.get(lead.id) ?? [],
        paidChecksUsed: paidByLead.get(lead.id) ?? 0,
      })),
    };
  });

export const resetLeadLimits = createServerFn({ method: "POST" })
  .middleware(requireAuthenticatedContext)
  .inputValidator(leadIdsInputSchema)
  .handler(async ({ data }): Promise<{ resetCount: number }> => {
    const resetCount = await LeadMagnetRepository.resetLimitsForLeads(
      data.leadIds,
    );
    return { resetCount };
  });

export const deleteLeadRecords = createServerFn({ method: "POST" })
  .middleware(requireAuthenticatedContext)
  .inputValidator(leadIdsInputSchema)
  .handler(async ({ data }): Promise<{ deletedCount: number }> => {
    const deletedCount = await LeadMagnetRepository.deleteLeads(data.leadIds);
    return { deletedCount };
  });
