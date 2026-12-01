import { getOptionalEnvValue } from "@/server/lib/runtime-env";
import { domainField } from "@/types/schemas/domain";

export const LEAD_MCP_ROUTE = "/mcp-public";
export const LEAD_OAUTH_SCOPE = "lead:mcp";
export const LEAD_TOKEN_PREFIX = "gmcp_";
export const LEAD_CODE_TTL_MS = 10 * 60 * 1000;
export const LEAD_ACCESS_TOKEN_TTL_SECONDS = 60 * 60 * 24 * 30;
export const LEAD_CACHE_WINDOW_MS = 24 * 60 * 60 * 1000;
export const LEAD_QUOTA_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

export interface LeadMagnetConfig {
  maxChecksPerEmail: number;
  maxChecksPerIp: number;
  dailyGlobalCap: number;
  bookingUrl: string;
  webhookUrl: string | null;
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export async function getLeadMagnetConfig(): Promise<LeadMagnetConfig> {
  const [perEmail, perIp, dailyCap, bookingUrl, webhookUrl] = await Promise.all([
    getOptionalEnvValue("LEAD_MAX_CHECKS_PER_EMAIL"),
    getOptionalEnvValue("LEAD_MAX_CHECKS_PER_IP"),
    getOptionalEnvValue("LEAD_DAILY_GLOBAL_CAP"),
    getOptionalEnvValue("LEAD_BOOKING_URL"),
    getOptionalEnvValue("LEAD_WEBHOOK_URL"),
  ]);

  return {
    maxChecksPerEmail: parsePositiveInt(perEmail, 3),
    maxChecksPerIp: parsePositiveInt(perIp, 5),
    dailyGlobalCap: parsePositiveInt(dailyCap, 100),
    bookingUrl: bookingUrl?.trim() || "https://growbiz10x.com",
    webhookUrl: webhookUrl?.trim() || null,
  };
}

export function extractClientIp(request: Request): string {
  const cfIp = request.headers.get("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp;
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (forwarded) return forwarded;
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "unknown";
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return bytesToHex(new Uint8Array(digest));
}

export async function sha256Base64Url(value: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return bytesToBase64Url(new Uint8Array(digest));
}

export function randomBase64Url(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return bytesToBase64Url(bytes);
}

export function normalizeLeadDomain(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const parsed = domainField.safeParse(trimmed);
  if (parsed.success) return parsed.data.toLowerCase();
  try {
    const withProtocol = /^https?:\/\//i.test(trimmed)
      ? trimmed
      : `https://${trimmed}`;
    const host = new URL(withProtocol).hostname.toLowerCase().replace(/^www\./, "");
    return host.includes(".") ? host : null;
  } catch {
    return null;
  }
}

export function startOfUtcDayIso(now = new Date()): string {
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  ).toISOString();
}

export function detectLeadSource(redirectUri: string): string {
  try {
    const url = new URL(redirectUri);
    const host = url.hostname.toLowerCase();
    if (host === "chatgpt.com" || host.endsWith(".chatgpt.com") || host === "openai.com" || host.endsWith(".openai.com")) {
      return "ChatGPT";
    }
    if (host === "claude.ai" || host.endsWith(".claude.ai") || host === "claude.com" || host.endsWith(".claude.com")) {
      return "Claude";
    }
    if (host.includes("cursor")) return "Cursor";
    if (host.includes("windsurf") || host.includes("codeium")) return "Windsurf";
    if (host.includes("perplexity")) return "Perplexity";
    if (host === "localhost" || host === "127.0.0.1" || host === "[::1]") {
      return "CLI / Local";
    }
    return host || "MCP Client";
  } catch {
    return "MCP Client";
  }
}
