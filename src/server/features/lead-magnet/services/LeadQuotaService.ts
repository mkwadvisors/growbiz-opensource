import {
  getLeadMagnetConfig,
  LEAD_CACHE_WINDOW_MS,
  LEAD_QUOTA_WINDOW_MS,
  startOfUtcDayIso,
} from "@/server/features/lead-magnet/config";
import {
  LeadMagnetRepository,
  type LeadCheckRecord,
} from "@/server/features/lead-magnet/repositories/LeadMagnetRepository";

export type QuotaDecision =
  | {
      allowed: true;
      cachedCheck: LeadCheckRecord | null;
      remainingForLead: number;
      bookingUrl: string;
    }
  | {
      allowed: false;
      reason: "email_limit" | "ip_limit" | "daily_global_cap";
      message: string;
      bookingUrl: string;
    };

export async function checkLeadQuotaAndCache(input: {
  leadId: string;
  ipHash: string;
  domain: string;
  toolName: string;
}): Promise<QuotaDecision> {
  const config = await getLeadMagnetConfig();
  const nowMs = Date.now();
  const cacheSinceIso = new Date(nowMs - LEAD_CACHE_WINDOW_MS).toISOString();
  const quotaSinceIso = new Date(nowMs - LEAD_QUOTA_WINDOW_MS).toISOString();
  const todayStartIso = startOfUtcDayIso(new Date(nowMs));

  const [cachedCheck, emailChecks, ipChecks, globalToday] = await Promise.all([
    LeadMagnetRepository.findRecentCachedCheck(
      input.domain,
      input.toolName,
      cacheSinceIso,
    ),
    LeadMagnetRepository.countPaidChecksByLead(input.leadId, quotaSinceIso),
    LeadMagnetRepository.countPaidChecksByIp(input.ipHash, quotaSinceIso),
    LeadMagnetRepository.countPaidChecksGlobal(todayStartIso),
  ]);

  if (cachedCheck) {
    return {
      allowed: true,
      cachedCheck,
      remainingForLead: Math.max(0, config.maxChecksPerEmail - emailChecks),
      bookingUrl: config.bookingUrl,
    };
  }

  if (emailChecks >= config.maxChecksPerEmail) {
    return {
      allowed: false,
      reason: "email_limit",
      bookingUrl: config.bookingUrl,
      message: `You have used all ${config.maxChecksPerEmail} free Growbiz10xSEO checks included with your account. Call request_raas_review or visit ${config.bookingUrl} to get a full hands-on SEO & AI-visibility audit and Result-as-a-Service (RAAS) growth plan from the Growbiz10x team.`,
    };
  }

  if (ipChecks >= config.maxChecksPerIp) {
    return {
      allowed: false,
      reason: "ip_limit",
      bookingUrl: config.bookingUrl,
      message: `The free check limit for your network has been reached. Call request_raas_review or visit ${config.bookingUrl} to request a full Growbiz10xSEO audit and RAAS plan.`,
    };
  }

  if (globalToday >= config.dailyGlobalCap) {
    return {
      allowed: false,
      reason: "daily_global_cap",
      bookingUrl: config.bookingUrl,
      message: `Growbiz10xSEO's free daily check capacity is currently full. Please try again tomorrow, or call request_raas_review / visit ${config.bookingUrl} to request a priority audit from our team.`,
    };
  }

  return {
    allowed: true,
    cachedCheck: null,
    remainingForLead: Math.max(0, config.maxChecksPerEmail - emailChecks - 1),
    bookingUrl: config.bookingUrl,
  };
}
