import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("cloudflare:workers", () => ({
  waitUntil: vi.fn(),
  env: {},
}));

import {
  detectLeadSource,
  LEAD_MCP_ROUTE,
  normalizeLeadDomain,
  sha256Base64Url,
} from "@/server/features/lead-magnet/config";
import {
  LEAD_OAUTH_AUTH_SERVER_PATH,
  LEAD_OAUTH_PROTECTED_RESOURCE_PATH,
  LEAD_OAUTH_REGISTER_PATH,
  maybeHandleLeadOAuthRequest,
} from "@/server/features/lead-magnet/oauth/leadOAuthHandler";
import { handleLeadMagnetMcpRequest } from "@/server/features/lead-magnet/mcp/leadMcpTransport";
import { LeadMagnetRepository } from "@/server/features/lead-magnet/repositories/LeadMagnetRepository";
import { checkLeadQuotaAndCache } from "@/server/features/lead-magnet/services/LeadQuotaService";

vi.mock(
  "@/server/features/lead-magnet/repositories/LeadMagnetRepository",
  () => ({
    LeadMagnetRepository: {
      findRecentCachedCheck: vi.fn(),
      countPaidChecksByLead: vi.fn(),
      countPaidChecksByIp: vi.fn(),
      countPaidChecksGlobal: vi.fn(),
      findLeadByAccessToken: vi.fn(),
    },
  }),
);

describe("lead-magnet OAuth metadata & auth gate", () => {
  beforeEach(() => {
    vi.mocked(LeadMagnetRepository.findLeadByAccessToken).mockResolvedValue(
      null,
    );
  });

  it("advertises RFC 9728 protected-resource and RFC 8414 auth-server metadata for /mcp-public", async () => {
    const pr = await maybeHandleLeadOAuthRequest(
      new Request(
        `https://seo.growbiz10x.com${LEAD_OAUTH_PROTECTED_RESOURCE_PATH}`,
      ),
      LEAD_OAUTH_PROTECTED_RESOURCE_PATH,
    );
    expect(pr?.status).toBe(200);
    expect(await pr?.json()).toMatchObject({
      resource: `https://seo.growbiz10x.com${LEAD_MCP_ROUTE}`,
      authorization_servers: [`https://seo.growbiz10x.com${LEAD_MCP_ROUTE}`],
    });

    const as = await maybeHandleLeadOAuthRequest(
      new Request(`https://seo.growbiz10x.com${LEAD_OAUTH_AUTH_SERVER_PATH}`),
      LEAD_OAUTH_AUTH_SERVER_PATH,
    );
    expect(as?.status).toBe(200);
    expect(await as?.json()).toMatchObject({
      issuer: `https://seo.growbiz10x.com${LEAD_MCP_ROUTE}`,
      code_challenge_methods_supported: ["S256"],
    });
  });

  it("supports RFC 7591 dynamic client registration and rejects non-HTTPS redirect URIs", async () => {
    const ok = await maybeHandleLeadOAuthRequest(
      new Request(`https://seo.growbiz10x.com${LEAD_OAUTH_REGISTER_PATH}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          client_name: "ChatGPT",
          redirect_uris: ["https://chatgpt.com/connector_platform_oauth_redirect"],
        }),
      }),
      LEAD_OAUTH_REGISTER_PATH,
    );
    expect(ok?.status).toBe(201);
    const created = (await ok?.json()) as { client_id: string };
    expect(created.client_id).toMatch(/^gmcp_client_/);

    const bad = await maybeHandleLeadOAuthRequest(
      new Request(`https://seo.growbiz10x.com${LEAD_OAUTH_REGISTER_PATH}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          redirect_uris: ["http://evil.example.com/cb"],
        }),
      }),
      LEAD_OAUTH_REGISTER_PATH,
    );
    expect(bad?.status).toBe(400);
  });

  it("challenges unauthenticated /mcp-public requests with WWW-Authenticate resource_metadata", async () => {
    const res = await handleLeadMagnetMcpRequest(
      new Request(`https://seo.growbiz10x.com${LEAD_MCP_ROUTE}`, {
        method: "POST",
      }),
    );
    expect(res.status).toBe(401);
    expect(res.headers.get("www-authenticate")).toContain(
      LEAD_OAUTH_PROTECTED_RESOURCE_PATH,
    );
  });
});

describe("lead-magnet quota shield & helpers", () => {
  beforeEach(() => {
    vi.mocked(LeadMagnetRepository.findRecentCachedCheck).mockResolvedValue(
      null,
    );
    vi.mocked(LeadMagnetRepository.countPaidChecksByLead).mockResolvedValue(0);
    vi.mocked(LeadMagnetRepository.countPaidChecksByIp).mockResolvedValue(0);
    vi.mocked(LeadMagnetRepository.countPaidChecksGlobal).mockResolvedValue(0);
  });

  it("normalizes domains, detects AI client sources, and computes RFC 7636 PKCE S256 hashes", async () => {
    expect(normalizeLeadDomain("https://www.GrowBiz10x.com/pricing")).toBe(
      "growbiz10x.com",
    );
    expect(normalizeLeadDomain("not a domain")).toBeNull();
    expect(detectLeadSource("https://claude.ai/api/mcp/auth_callback")).toBe(
      "Claude",
    );
    expect(
      detectLeadSource("https://chatgpt.com/connector_platform_oauth_redirect"),
    ).toBe("ChatGPT");
    expect(detectLeadSource("http://localhost:8765/callback")).toBe(
      "CLI / Local",
    );
    // Standard RFC 7636 Appendix B test vector
    expect(
      await sha256Base64Url("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"),
    ).toBe("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
  });

  it("enforces per-email, per-IP, and daily global caps, while allowing 24h cache hits", async () => {
    vi.mocked(LeadMagnetRepository.countPaidChecksByLead).mockResolvedValueOnce(3);
    const emailBlocked = await checkLeadQuotaAndCache({
      leadId: "lead-1",
      ipHash: "ip-1",
      domain: "example.com",
      toolName: "check_site_seo",
    });
    expect(emailBlocked.allowed).toBe(false);
    if (!emailBlocked.allowed) expect(emailBlocked.reason).toBe("email_limit");

    vi.mocked(LeadMagnetRepository.countPaidChecksByIp).mockResolvedValueOnce(5);
    const ipBlocked = await checkLeadQuotaAndCache({
      leadId: "lead-1",
      ipHash: "ip-1",
      domain: "example.com",
      toolName: "check_site_seo",
    });
    expect(ipBlocked.allowed).toBe(false);
    if (!ipBlocked.allowed) expect(ipBlocked.reason).toBe("ip_limit");

    vi.mocked(LeadMagnetRepository.countPaidChecksGlobal).mockResolvedValueOnce(
      100,
    );
    const globalBlocked = await checkLeadQuotaAndCache({
      leadId: "lead-1",
      ipHash: "ip-1",
      domain: "example.com",
      toolName: "check_site_seo",
    });
    expect(globalBlocked.allowed).toBe(false);
    if (!globalBlocked.allowed) {
      expect(globalBlocked.reason).toBe("daily_global_cap");
    }

    vi.mocked(LeadMagnetRepository.countPaidChecksByLead).mockResolvedValueOnce(3);
    vi.mocked(LeadMagnetRepository.findRecentCachedCheck).mockResolvedValueOnce({
      id: "chk-1",
      leadId: "other-lead",
      domain: "example.com",
      toolName: "check_site_seo",
      ipHash: "ip-other",
      cacheHit: 0,
      summaryJson: '{"organicTraffic":1200}',
      resultJson: '{"domain":"example.com","organicTraffic":1200}',
      createdAt: new Date().toISOString(),
    });
    const cacheAllowed = await checkLeadQuotaAndCache({
      leadId: "lead-1",
      ipHash: "ip-1",
      domain: "example.com",
      toolName: "check_site_seo",
    });
    expect(cacheAllowed.allowed).toBe(true);
    if (cacheAllowed.allowed) expect(cacheAllowed.cachedCheck?.id).toBe("chk-1");
  });
});
