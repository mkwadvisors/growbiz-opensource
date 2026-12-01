import { createServerFn } from "@tanstack/react-start";
import { requireAuthenticatedContext } from "@/serverFunctions/middleware";
import {
  getLeadMagnetConfig,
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

export const getLeadMagnetDashboard = createServerFn({ method: "GET" })
  .middleware(requireAuthenticatedContext)
  .handler(async (): Promise<LeadMagnetDashboardData> => {
    const todayStartIso = startOfUtcDayIso();
    const [stats, config, leads, recentChecks] = await Promise.all([
      LeadMagnetRepository.getStats(todayStartIso),
      getLeadMagnetConfig(),
      LeadMagnetRepository.listLeads(200),
      LeadMagnetRepository.listRecentChecks(500),
    ]);

    const checksByLead = new Map<string, LeadCheckRecord[]>();
    for (const check of recentChecks) {
      const list = checksByLead.get(check.leadId);
      if (list) list.push(check);
      else checksByLead.set(check.leadId, [check]);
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
      })),
    };
  });
