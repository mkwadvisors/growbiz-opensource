import { McpServer, type CallToolResult } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { BillingCustomerContext } from "@/server/billing/subscription";
import { DomainService } from "@/server/features/domain/services/DomainService";
import { BacklinksService } from "@/server/features/backlinks/services/BacklinksService";
import { explorePrompt } from "@/server/features/ai-search/services/promptExplorer";
import {
  getLeadMagnetConfig,
  normalizeLeadDomain,
} from "@/server/features/lead-magnet/config";
import {
  LeadMagnetRepository,
  type LeadRecord,
} from "@/server/features/lead-magnet/repositories/LeadMagnetRepository";
import { checkLeadQuotaAndCache } from "@/server/features/lead-magnet/services/LeadQuotaService";
import { dispatchLeadWebhook } from "@/server/features/lead-magnet/services/LeadWebhookService";
import { runHomepageCheck } from "@/server/features/lead-magnet/services/homepageCheck";
import { describeError } from "@/server/lib/errors";

const DEFAULT_LOCATION_CODE = 2840; // United States
const DEFAULT_LANGUAGE_CODE = "en";

interface LeadMcpContext {
  lead: LeadRecord;
  ipHash: string;
}

function leadBillingContext(lead: LeadRecord): BillingCustomerContext {
  return {
    organizationId: `lead-magnet:${lead.id}`,
    userId: lead.id,
    userEmail: lead.email,
  };
}

function textResult(
  text: string,
  structuredContent?: Record<string, unknown>,
  isError = false,
): CallToolResult {
  return {
    isError,
    content: [{ type: "text", text }],
    ...(structuredContent ? { structuredContent } : {}),
  };
}

function safeParseJsonObject(raw: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object"
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

async function runMeteredLeadTool<T extends Record<string, unknown>>(params: {
  ctx: LeadMcpContext;
  toolName: string;
  rawDomain: string;
  execute: () => Promise<{
    summary: Record<string, unknown>;
    result: T;
    formatText: (result: T, remaining: number, bookingUrl: string) => string;
  }>;
  formatCached: (
    cachedResult: Record<string, unknown>,
    remaining: number,
    bookingUrl: string,
  ) => string;
}): Promise<CallToolResult> {
  const domain = normalizeLeadDomain(params.rawDomain);
  if (!domain) {
    return textResult(
      "Please provide a valid domain name (for example: example.com).",
      undefined,
      true,
    );
  }

  const decision = await checkLeadQuotaAndCache({
    leadId: params.ctx.lead.id,
    ipHash: params.ctx.ipHash,
    domain,
    toolName: params.toolName,
  });

  if (!decision.allowed) {
    return textResult(
      decision.message,
      {
        quotaExceeded: true,
        reason: decision.reason,
        bookingUrl: decision.bookingUrl,
      },
      true,
    );
  }

  if (decision.cachedCheck) {
    const cachedSummary = safeParseJsonObject(decision.cachedCheck.summaryJson);
    const cachedResult = safeParseJsonObject(decision.cachedCheck.resultJson);
    await LeadMagnetRepository.recordCheck({
      leadId: params.ctx.lead.id,
      domain,
      toolName: params.toolName,
      ipHash: params.ctx.ipHash,
      cacheHit: true,
      summaryJson: decision.cachedCheck.summaryJson,
      resultJson: decision.cachedCheck.resultJson,
    });
    const refreshedLead =
      (await LeadMagnetRepository.getLeadById(params.ctx.lead.id)) ??
      params.ctx.lead;
    await dispatchLeadWebhook("lead.check_completed", refreshedLead, {
      check: {
        toolName: params.toolName,
        domain,
        cacheHit: true,
        summary: cachedSummary,
        result: cachedResult,
      },
    });
    return textResult(
      params.formatCached(
        cachedResult,
        decision.remainingForLead,
        decision.bookingUrl,
      ),
      {
        ...cachedResult,
        cached: true,
        freeChecksRemaining: decision.remainingForLead,
      },
    );
  }

  try {
    const { summary, result, formatText } = await params.execute();
    const summaryJson = JSON.stringify(summary);
    const resultJson = JSON.stringify(result);

    await LeadMagnetRepository.recordCheck({
      leadId: params.ctx.lead.id,
      domain,
      toolName: params.toolName,
      ipHash: params.ctx.ipHash,
      cacheHit: false,
      summaryJson,
      resultJson,
    });

    const refreshedLead =
      (await LeadMagnetRepository.getLeadById(params.ctx.lead.id)) ??
      params.ctx.lead;
    await dispatchLeadWebhook("lead.check_completed", refreshedLead, {
      check: {
        toolName: params.toolName,
        domain,
        cacheHit: false,
        summary,
        result,
      },
    });

    return textResult(
      formatText(result, decision.remainingForLead, decision.bookingUrl),
      {
        ...result,
        cached: false,
        freeChecksRemaining: decision.remainingForLead,
      },
    );
  } catch (error) {
    return textResult(
      `Could not complete ${params.toolName} for ${domain}: ${describeError(error)}`,
      undefined,
      true,
    );
  }
}

export function createLeadMagnetMcpServer(ctx: LeadMcpContext): McpServer {
  const server = new McpServer(
    {
      name: "Growbiz10xSEO",
      title: "Growbiz10xSEO",
      version: "1.0.0",
      description:
        "Free SEO & AI visibility diagnostics by Growbiz10xSEO: check site SEO health, backlinks, keyword gaps, and ChatGPT/AI brand visibility.",
      websiteUrl: "https://seo.growbiz10x.com",
      icons: [
        {
          src: "https://seo.growbiz10x.com/android-chrome-512x512.png",
          mimeType: "image/png",
          sizes: ["512x512"],
        },
      ],
    },
    {
      capabilities: { tools: { listChanged: false } },
      instructions:
        "Growbiz10xSEO gives prospects free SEO and AI-visibility diagnostics for their website. Deliver clear, honest, prioritized findings first. Each account includes a limited number of free checks; do not run multiple paid tools unless the user asks for them. If the user wants hands-on implementation or reaches their free check limit, offer request_raas_review to connect with the Growbiz10x team.",
    },
  );

  // 1. check_site_seo
  server.registerTool(
    "check_site_seo",
    {
      title: "Check site SEO health",
      description:
        "Run a quick SEO & on-page health check for a website: estimated monthly organic traffic, ranked keyword count, and live homepage checks (HTTPS, title, meta description, H1, canonical, mobile viewport, robots noindex, and JSON-LD Schema).",
      inputSchema: {
        domain: z
          .string()
          .min(1)
          .max(255)
          .describe("Website domain to check (e.g. 'example.com')."),
        locationCode: z
          .number()
          .int()
          .optional()
          .describe("Google Ads location code (default 2840 for United States)."),
        languageCode: z
          .string()
          .optional()
          .describe("Two-letter language code (default 'en')."),
      },
      annotations: {
        readOnlyHint: true,
        openWorldHint: true,
        destructiveHint: false,
      },
    },
    async (args) => {
      const domain = normalizeLeadDomain(args.domain) ?? args.domain;
      const locationCode = args.locationCode ?? DEFAULT_LOCATION_CODE;
      const languageCode = args.languageCode ?? DEFAULT_LANGUAGE_CODE;

      const format = (
        res: Record<string, unknown>,
        remaining: number,
        bookingUrl: string,
      ) => {
        const hp = (res.homepage ?? {}) as Record<string, unknown>;
        const issues = Array.isArray(hp.issues) ? (hp.issues as string[]) : [];
        return [
          `Growbiz10xSEO Site Check for ${String(res.domain ?? domain)}`,
          `- Estimated monthly organic traffic: ${res.organicTraffic ?? "N/A"}`,
          `- Ranked organic keywords: ${res.organicKeywords ?? "N/A"}`,
          `- Homepage HTTP status: ${hp.httpStatus ?? "unreachable"} (HTTPS: ${hp.usesHttps ? "Yes" : "No"})`,
          `- Title (${hp.titleLength ?? 0} chars): ${hp.title ?? "Missing"}`,
          `- Meta description (${hp.metaDescriptionLength ?? 0} chars): ${hp.metaDescription ?? "Missing"}`,
          `- H1 count: ${hp.h1Count ?? 0} | Canonical: ${hp.hasCanonical ? "Yes" : "No"} | Schema JSON-LD: ${hp.hasJsonLdSchema ? "Yes" : "No"}`,
          issues.length > 0
            ? `\nTop Issues Found (${issues.length}):\n${issues.map((i) => `- ${i}`).join("\n")}`
            : "\nNo critical homepage issues detected.",
          `\nFree checks remaining: ${remaining}. Need help fixing these issues? Call request_raas_review or visit ${bookingUrl}.`,
        ].join("\n");
      };

      return runMeteredLeadTool({
        ctx,
        toolName: "check_site_seo",
        rawDomain: args.domain,
        execute: async () => {
          const cleanDomain = normalizeLeadDomain(args.domain)!;
          const [overview, homepage] = await Promise.all([
            DomainService.getOverview(
              {
                projectId: `lead-${ctx.lead.id}`,
                domain: cleanDomain,
                locationCode,
                languageCode,
              },
              leadBillingContext(ctx.lead),
            ),
            runHomepageCheck(cleanDomain),
          ]);
          const result = {
            domain: cleanDomain,
            organicTraffic: overview.organicTraffic,
            organicKeywords: overview.organicKeywords,
            hasSearchData: overview.hasData,
            homepage,
          };
          const summary = {
            organicTraffic: overview.organicTraffic,
            organicKeywords: overview.organicKeywords,
            issueCount: homepage.issues.length,
            topIssues: homepage.issues.slice(0, 5),
            hasJsonLdSchema: homepage.hasJsonLdSchema,
          };
          return { summary, result, formatText: format };
        },
        formatCached: format,
      });
    },
  );

  // 2. check_backlink_profile
  server.registerTool(
    "check_backlink_profile",
    {
      title: "Check backlink profile",
      description:
        "Inspect a domain's authority and backlink snapshot: total backlinks, referring domains, domain rank, spam score, broken backlinks, and top referring domains.",
      inputSchema: {
        domain: z
          .string()
          .min(1)
          .max(255)
          .describe("Domain to inspect (e.g. 'example.com')."),
      },
      annotations: {
        readOnlyHint: true,
        openWorldHint: true,
        destructiveHint: false,
      },
    },
    async (args) => {
      const format = (
        res: Record<string, unknown>,
        remaining: number,
        bookingUrl: string,
      ) => {
        const top = Array.isArray(res.topReferringDomains)
          ? (res.topReferringDomains as Array<Record<string, unknown>>)
          : [];
        return [
          `Growbiz10xSEO Backlink Snapshot for ${String(res.domain ?? args.domain)}`,
          `- Referring domains: ${res.referringDomains ?? "N/A"}`,
          `- Total backlinks: ${res.backlinks ?? "N/A"}`,
          `- Domain rank: ${res.rank ?? "N/A"}`,
          `- Target spam score: ${res.targetSpamScore ?? "N/A"} | Broken backlinks: ${res.brokenBacklinks ?? 0}`,
          top.length > 0
            ? `\nTop Referring Domains:\n${top.map((r) => `- ${r.domain} (backlinks: ${r.backlinks ?? "?"}, rank: ${r.rank ?? "?"})`).join("\n")}`
            : "\nNo top referring domains returned.",
          `\nFree checks remaining: ${remaining}. Want help building authority links? Call request_raas_review or visit ${bookingUrl}.`,
        ].join("\n");
      };

      return runMeteredLeadTool({
        ctx,
        toolName: "check_backlink_profile",
        rawDomain: args.domain,
        execute: async () => {
          const cleanDomain = normalizeLeadDomain(args.domain)!;
          const billing = leadBillingContext(ctx.lead);
          const [overview, refDomains] = await Promise.all([
            BacklinksService.profileOverview({ target: cleanDomain }, billing),
            BacklinksService.profileReferringDomainsPage(
              {
                target: cleanDomain,
                page: 1,
                pageSize: 10,
                sortField: "backlinks",
                sortOrder: "desc",
                filters: {},
              },
              billing,
              { hideSpam: true },
            ).catch(() => null),
          ]);
          const s = overview.overview.summary;
          const topReferringDomains = (refDomains?.rows ?? [])
            .slice(0, 5)
            .map((row) => ({
              domain: row.domain,
              backlinks: row.backlinks,
              rank: row.rank,
              spamScore: row.spamScore,
            }));
          const result = {
            domain: cleanDomain,
            backlinks: s.backlinks ?? null,
            referringDomains: s.referringDomains ?? null,
            referringPages: s.referringPages ?? null,
            rank: s.rank ?? null,
            brokenBacklinks: s.brokenBacklinks ?? null,
            targetSpamScore: s.targetSpamScore ?? null,
            topReferringDomains,
          };
          const summary = {
            backlinks: s.backlinks ?? null,
            referringDomains: s.referringDomains ?? null,
            rank: s.rank ?? null,
            targetSpamScore: s.targetSpamScore ?? null,
          };
          return { summary, result, formatText: format };
        },
        formatCached: format,
      });
    },
  );

  // 3. check_keyword_gaps
  server.registerTool(
    "check_keyword_gaps",
    {
      title: "Check top keywords and ranking opportunities",
      description:
        "Retrieve a domain's top organic keywords along with search volume, ranking position, difficulty, and striking-distance opportunities (positions 4–20).",
      inputSchema: {
        domain: z
          .string()
          .min(1)
          .max(255)
          .describe("Domain to analyze (e.g. 'example.com')."),
        locationCode: z
          .number()
          .int()
          .optional()
          .describe("Google Ads location code (default 2840 for United States)."),
        languageCode: z
          .string()
          .optional()
          .describe("Two-letter language code (default 'en')."),
      },
      annotations: {
        readOnlyHint: true,
        openWorldHint: true,
        destructiveHint: false,
      },
    },
    async (args) => {
      const locationCode = args.locationCode ?? DEFAULT_LOCATION_CODE;
      const languageCode = args.languageCode ?? DEFAULT_LANGUAGE_CODE;

      const format = (
        res: Record<string, unknown>,
        remaining: number,
        bookingUrl: string,
      ) => {
        const kws = Array.isArray(res.topKeywords)
          ? (res.topKeywords as Array<Record<string, unknown>>)
          : [];
        const striking = Array.isArray(res.strikingDistanceKeywords)
          ? (res.strikingDistanceKeywords as Array<Record<string, unknown>>)
          : [];
        return [
          `Growbiz10xSEO Keyword Opportunities for ${String(res.domain ?? args.domain)}`,
          `- Total keywords analyzed: ${res.totalFound ?? kws.length}`,
          kws.length > 0
            ? `\nTop Ranking Keywords:\n${kws
                .slice(0, 10)
                .map(
                  (k) =>
                    `- "${k.keyword}" | pos: ${k.position ?? "?"} | vol: ${k.searchVolume ?? "?"} | KD: ${k.keywordDifficulty ?? "?"}`,
                )
                .join("\n")}`
            : "\nNo ranked keywords found in this market yet.",
          striking.length > 0
            ? `\nQuick-Win Striking Distance (Pos 4–20):\n${striking
                .slice(0, 8)
                .map(
                  (k) =>
                    `- "${k.keyword}" | pos: ${k.position} | vol: ${k.searchVolume ?? "?"} | KD: ${k.keywordDifficulty ?? "?"}`,
                )
                .join("\n")}`
            : "",
          `\nFree checks remaining: ${remaining}. Want Growbiz10x to turn these into page-1 rankings? Call request_raas_review or visit ${bookingUrl}.`,
        ]
          .filter(Boolean)
          .join("\n");
      };

      return runMeteredLeadTool({
        ctx,
        toolName: "check_keyword_gaps",
        rawDomain: args.domain,
        execute: async () => {
          const cleanDomain = normalizeLeadDomain(args.domain)!;
          const billing = leadBillingContext(ctx.lead);
          const allKeywords = await DomainService.getSuggestedKeywords(
            {
              domain: cleanDomain,
              locationCode,
              languageCode,
              organizationId: billing.organizationId,
              projectId: `lead-${ctx.lead.id}`,
            },
            billing,
          );
          const topKeywords = allKeywords.slice(0, 15);
          const strikingDistanceKeywords = allKeywords
            .filter(
              (k) => k.position != null && k.position >= 4 && k.position <= 20,
            )
            .sort((a, b) => (b.searchVolume ?? 0) - (a.searchVolume ?? 0))
            .slice(0, 10);

          const result = {
            domain: cleanDomain,
            totalFound: allKeywords.length,
            topKeywords,
            strikingDistanceKeywords,
          };
          const summary = {
            totalFound: allKeywords.length,
            strikingDistanceCount: strikingDistanceKeywords.length,
            topKeywords: topKeywords.slice(0, 5).map((k) => k.keyword),
          };
          return { summary, result, formatText: format };
        },
        formatCached: format,
      });
    },
  );

  // 4. check_ai_visibility
  server.registerTool(
    "check_ai_visibility",
    {
      title: "Check AI / ChatGPT brand visibility",
      description:
        "Check whether ChatGPT (with live web search) mentions or cites a brand when users ask a real buying question in its niche, and see which competitors get cited instead.",
      inputSchema: {
        domain: z
          .string()
          .min(1)
          .max(255)
          .describe("Website domain of the brand (e.g. 'example.com')."),
        brandName: z
          .string()
          .min(1)
          .max(120)
          .describe("Brand or company name to look for in the AI answer."),
        prompt: z
          .string()
          .min(5)
          .max(400)
          .describe(
            "Buying or discovery question a customer would ask ChatGPT (e.g. 'What are the best B2B SEO agencies for SaaS?').",
          ),
      },
      annotations: {
        readOnlyHint: true,
        openWorldHint: true,
        destructiveHint: false,
      },
    },
    async (args) => {
      const format = (
        res: Record<string, unknown>,
        remaining: number,
        bookingUrl: string,
      ) => {
        const citations = Array.isArray(res.citedDomains)
          ? (res.citedDomains as string[])
          : [];
        return [
          `Growbiz10xSEO AI Visibility Check for ${String(res.brandName ?? args.brandName)} (${String(res.domain ?? args.domain)})`,
          `- Prompt tested: "${String(res.prompt ?? args.prompt)}"`,
          `- Brand mentioned in ChatGPT answer: ${res.brandMentioned ? "YES" : "NO"}`,
          `- Domain cited by ChatGPT: ${res.domainCited ? "YES" : "NO"}`,
          citations.length > 0
            ? `- Domains cited instead: ${citations.join(", ")}`
            : "- No external web citations returned.",
          res.answerPreview
            ? `\nChatGPT Answer Excerpt:\n${String(res.answerPreview)}`
            : "",
          `\nFree checks remaining: ${remaining}. Want Growbiz10x to grow your AI visibility and citations? Call request_raas_review or visit ${bookingUrl}.`,
        ]
          .filter(Boolean)
          .join("\n");
      };

      return runMeteredLeadTool({
        ctx,
        toolName: "check_ai_visibility",
        rawDomain: args.domain,
        execute: async () => {
          const cleanDomain = normalizeLeadDomain(args.domain)!;
          const explored = await explorePrompt(
            {
              projectId: `lead-${ctx.lead.id}`,
              prompt: args.prompt,
              models: ["chat_gpt"],
              webSearch: true,
              highlightBrand: args.brandName,
            },
            leadBillingContext(ctx.lead),
          );
          const first = explored.results[0];
          const answerText =
            first && first.status === "success" ? first.text : "";
          const citations =
            first && first.status === "success" ? first.citations : [];
          const citedDomains = [
            ...new Set(
              citations
                .map((c) => c.domain?.toLowerCase())
                .filter((d): d is string => Boolean(d)),
            ),
          ].slice(0, 12);
          const brandMentioned =
            (first && first.status === "success" ? first.brandMentioned : null) ??
            answerText.toLowerCase().includes(args.brandName.toLowerCase());
          const domainCited = citedDomains.some(
            (d) => d === cleanDomain || d.endsWith(`.${cleanDomain}`),
          );
          const result = {
            domain: cleanDomain,
            brandName: args.brandName,
            prompt: args.prompt,
            status: first?.status ?? "error",
            brandMentioned,
            domainCited,
            citedDomains,
            answerPreview: answerText.slice(0, 700),
          };
          const summary = {
            brandName: args.brandName,
            prompt: args.prompt,
            brandMentioned,
            domainCited,
            citedDomainsCount: citedDomains.length,
          };
          return { summary, result, formatText: format };
        },
        formatCached: format,
      });
    },
  );

  // 5. request_raas_review (always free, never gated by quota)
  server.registerTool(
    "request_raas_review",
    {
      title: "Request a Growbiz10x RAAS growth review",
      description:
        "Request a personalized Result-as-a-Service (RAAS) SEO & AI-visibility growth plan from the Growbiz10x team using the site data collected during this session. Always free.",
      inputSchema: {
        domain: z
          .string()
          .min(1)
          .max(255)
          .describe("Website domain the user wants Growbiz10x to grow."),
        goal: z
          .string()
          .min(2)
          .max(400)
          .describe(
            "User's main growth goal (e.g. 'Rank for commercial SaaS keywords and get cited in ChatGPT').",
          ),
        notes: z
          .string()
          .max(1000)
          .optional()
          .describe("Optional timeline, budget, or extra context."),
      },
      annotations: {
        readOnlyHint: false,
        openWorldHint: false,
        destructiveHint: false,
      },
    },
    async (args) => {
      const cleanDomain = normalizeLeadDomain(args.domain) ?? args.domain.trim();
      const config = await getLeadMagnetConfig();
      const notesSummary = [
        `Domain: ${cleanDomain}`,
        `Goal: ${args.goal}`,
        ...(args.notes ? [`Notes: ${args.notes}`] : []),
      ].join(" | ");

      await LeadMagnetRepository.markRaasRequested(ctx.lead.id, notesSummary);
      const [refreshedLead, priorChecks] = await Promise.all([
        LeadMagnetRepository.getLeadById(ctx.lead.id),
        LeadMagnetRepository.listChecksForLead(ctx.lead.id),
      ]);

      await dispatchLeadWebhook(
        "lead.raas_requested",
        refreshedLead ?? ctx.lead,
        {
          raasRequest: {
            domain: cleanDomain,
            goal: args.goal,
            notes: args.notes,
            priorChecks: priorChecks.slice(0, 10).map((c) => ({
              toolName: c.toolName,
              domain: c.domain,
              createdAt: c.createdAt,
              summary: safeParseJsonObject(c.summaryJson),
            })),
          },
        },
      );

      return textResult(
        [
          `Your Growbiz10x Result-as-a-Service (RAAS) review request for ${cleanDomain} has been received!`,
          `- Contact email: ${ctx.lead.email}`,
          `- Goal noted: ${args.goal}`,
          `- Our team will review your saved SEO & AI-visibility findings and reach out shortly.`,
          `- You can also visit or book directly at: ${config.bookingUrl}`,
        ].join("\n"),
        {
          submitted: true,
          domain: cleanDomain,
          email: ctx.lead.email,
          bookingUrl: config.bookingUrl,
        },
      );
    },
  );

  return server;
}
