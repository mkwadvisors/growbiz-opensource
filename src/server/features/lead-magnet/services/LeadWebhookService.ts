import { runAfterResponse } from "@/server/lib/background";
import { getLeadMagnetConfig } from "@/server/features/lead-magnet/config";
import type { LeadRecord } from "@/server/features/lead-magnet/repositories/LeadMagnetRepository";

export type LeadWebhookEvent =
  | "lead.connected"
  | "lead.check_completed"
  | "lead.raas_requested";

export interface LeadWebhookPayload {
  event: LeadWebhookEvent;
  timestamp: string;
  source: "growbiz10xseo-mcp-public";
  lead: {
    id: string;
    name: string;
    email: string;
    website: string | null;
    source: string;
    consentGiven: boolean;
    checksUsed: number;
    raasRequested: boolean;
  };
  check?: {
    toolName: string;
    domain: string;
    cacheHit: boolean;
    summary: Record<string, unknown>;
    result?: Record<string, unknown>;
  };
  raasRequest?: {
    domain: string;
    goal: string;
    notes?: string;
    priorChecks: Array<{
      toolName: string;
      domain: string;
      createdAt: string;
      summary: Record<string, unknown>;
    }>;
  };
}

async function deliverWebhook(
  webhookUrl: string,
  payload: LeadWebhookPayload,
): Promise<void> {
  try {
    const response = await fetch(webhookUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "Growbiz10xSEO-LeadWebhook/1.0",
        "X-Growbiz10x-Event": payload.event,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) {
      console.warn("[lead-magnet] webhook delivery failed", {
        event: payload.event,
        status: response.status,
      });
    }
  } catch (error) {
    console.warn("[lead-magnet] webhook delivery error", {
      event: payload.event,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

export async function dispatchLeadWebhook(
  event: LeadWebhookEvent,
  lead: LeadRecord,
  extra?: Pick<LeadWebhookPayload, "check" | "raasRequest">,
): Promise<void> {
  const { webhookUrl } = await getLeadMagnetConfig();
  if (!webhookUrl) return;

  const payload: LeadWebhookPayload = {
    event,
    timestamp: new Date().toISOString(),
    source: "growbiz10xseo-mcp-public",
    lead: {
      id: lead.id,
      name: lead.name,
      email: lead.email,
      website: lead.website,
      source: lead.source,
      consentGiven: lead.consentGiven === 1,
      checksUsed: lead.checksUsed,
      raasRequested: lead.raasRequested === 1,
    },
    ...extra,
  };

  runAfterResponse(deliverWebhook(webhookUrl, payload));
}
