import { Parser } from "htmlparser2";
import { publicFetch } from "@/server/lib/public-fetch";

const MAX_HTML_BYTES = 250_000;
const FETCH_TIMEOUT_MS = 8_000;
const MAX_REDIRECTS = 3;

export interface HomepageAuditResult {
  reachable: boolean;
  httpStatus: number | null;
  finalUrl: string;
  usesHttps: boolean;
  title: string | null;
  titleLength: number;
  metaDescription: string | null;
  metaDescriptionLength: number;
  h1Count: number;
  firstH1: string | null;
  hasCanonical: boolean;
  hasViewport: boolean;
  hasNoindex: boolean;
  hasJsonLdSchema: boolean;
  issues: string[];
  error?: string;
}

async function fetchHomepageHtml(domain: string): Promise<{
  status: number;
  finalUrl: string;
  html: string;
}> {
  let currentUrl = `https://${domain}/`;
  const deadline = Date.now() + FETCH_TIMEOUT_MS;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const remaining = Math.max(1_000, deadline - Date.now());
    const response = await publicFetch(currentUrl, {
      redirect: "manual",
      headers: {
        "User-Agent": "Growbiz10xSEO-Audit/1.0 (+https://seo.growbiz10x.com)",
        Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8",
      },
      signal: AbortSignal.timeout(remaining),
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      await response.body?.cancel().catch(() => {});
      if (!location) {
        return { status: response.status, finalUrl: currentUrl, html: "" };
      }
      const next = new URL(location, currentUrl);
      if (next.protocol !== "https:" && next.protocol !== "http:") {
        throw new Error("Unsupported redirect protocol");
      }
      currentUrl = next.href;
      continue;
    }

    const reader = response.body?.getReader();
    if (!reader) {
      return { status: response.status, finalUrl: currentUrl, html: "" };
    }
    const chunks: Uint8Array[] = [];
    let total = 0;
    try {
      while (total < MAX_HTML_BYTES) {
        const { done, value } = await reader.read();
        if (done || !value) break;
        const slice =
          total + value.byteLength > MAX_HTML_BYTES
            ? value.subarray(0, MAX_HTML_BYTES - total)
            : value;
        chunks.push(slice);
        total += slice.byteLength;
      }
    } finally {
      await reader.cancel().catch(() => {});
    }
    const merged = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return {
      status: response.status,
      finalUrl: currentUrl,
      html: new TextDecoder("utf-8", { fatal: false }).decode(merged),
    };
  }

  throw new Error("Too many redirects");
}

function parseHomepageHtml(html: string): Omit<
  HomepageAuditResult,
  "reachable" | "httpStatus" | "finalUrl" | "usesHttps" | "issues" | "error"
> {
  let inTitle = false;
  let inH1 = false;
  let titleBuf = "";
  let firstH1Buf = "";
  let h1Count = 0;
  const state: { metaDescription: string | null } = { metaDescription: null };
  let hasCanonical = false;
  let hasViewport = false;
  let hasNoindex = false;
  let hasJsonLdSchema = false;

  const parser = new Parser({
    onopentag(name, attribs) {
      const tag = name.toLowerCase();
      if (tag === "title" && !titleBuf) inTitle = true;
      if (tag === "h1") {
        h1Count++;
        if (h1Count === 1) inH1 = true;
      }
      if (tag === "meta") {
        const metaName = (attribs.name ?? "").toLowerCase();
        const content = (attribs.content ?? "").trim();
        if (metaName === "description" && content && !state.metaDescription) {
          state.metaDescription = content;
        } else if (metaName === "viewport" && content) {
          hasViewport = true;
        } else if (metaName === "robots" && /\bnoindex\b/i.test(content)) {
          hasNoindex = true;
        }
      }
      if (tag === "link") {
        const rel = (attribs.rel ?? "").toLowerCase();
        if (rel.split(/\s+/).includes("canonical") && attribs.href) {
          hasCanonical = true;
        }
      }
      if (tag === "script") {
        const type = (attribs.type ?? "").toLowerCase();
        if (type === "application/ld+json") {
          hasJsonLdSchema = true;
        }
      }
    },
    ontext(text) {
      if (inTitle) titleBuf += text;
      if (inH1) firstH1Buf += text;
    },
    onclosetag(name) {
      const tag = name.toLowerCase();
      if (tag === "title") inTitle = false;
      if (tag === "h1") inH1 = false;
    },
  });

  parser.write(html);
  parser.end();

  const title = titleBuf.replace(/\s+/g, " ").trim() || null;
  const firstH1 = firstH1Buf.replace(/\s+/g, " ").trim() || null;

  return {
    title,
    titleLength: title?.length ?? 0,
    metaDescription: state.metaDescription,
    metaDescriptionLength: state.metaDescription?.length ?? 0,
    h1Count,
    firstH1,
    hasCanonical,
    hasViewport,
    hasNoindex,
    hasJsonLdSchema,
  };
}

export async function runHomepageCheck(
  domain: string,
): Promise<HomepageAuditResult> {
  try {
    const { status, finalUrl, html } = await fetchHomepageHtml(domain);
    const usesHttps = finalUrl.startsWith("https://");
    const parsed = parseHomepageHtml(html);
    const issues: string[] = [];

    if (status >= 400) issues.push(`Homepage returned HTTP ${status}`);
    if (!usesHttps) issues.push("Homepage does not resolve over HTTPS");
    if (parsed.hasNoindex) {
      issues.push("Homepage has a robots noindex directive blocking search engines");
    }
    if (!parsed.title) {
      issues.push("Missing <title> tag on homepage");
    } else if (parsed.titleLength < 25 || parsed.titleLength > 65) {
      issues.push(
        `Homepage title length (${parsed.titleLength} chars) is outside the 25–65 character sweet spot`,
      );
    }
    if (!parsed.metaDescription) {
      issues.push("Missing meta description on homepage");
    } else if (
      parsed.metaDescriptionLength < 70 ||
      parsed.metaDescriptionLength > 165
    ) {
      issues.push(
        `Meta description length (${parsed.metaDescriptionLength} chars) is outside the 70–165 character range`,
      );
    }
    if (parsed.h1Count === 0) {
      issues.push("Missing <h1> heading on homepage");
    } else if (parsed.h1Count > 1) {
      issues.push(`Multiple <h1> tags found (${parsed.h1Count})`);
    }
    if (!parsed.hasCanonical) {
      issues.push("Missing canonical link tag (<link rel=\"canonical\">)");
    }
    if (!parsed.hasViewport) {
      issues.push("Missing mobile viewport meta tag");
    }
    if (!parsed.hasJsonLdSchema) {
      issues.push(
        "No JSON-LD structured data (Schema.org) detected on homepage — hurts AI visibility and rich snippets",
      );
    }

    return {
      reachable: status > 0 && status < 500,
      httpStatus: status,
      finalUrl,
      usesHttps,
      ...parsed,
      issues,
    };
  } catch (error) {
    return {
      reachable: false,
      httpStatus: null,
      finalUrl: `https://${domain}/`,
      usesHttps: true,
      title: null,
      titleLength: 0,
      metaDescription: null,
      metaDescriptionLength: 0,
      h1Count: 0,
      firstH1: null,
      hasCanonical: false,
      hasViewport: false,
      hasNoindex: false,
      hasJsonLdSchema: false,
      issues: ["Could not fetch homepage directly (blocked by WAF or unreachable)"],
      error: error instanceof Error ? error.message : String(error),
    };
  }
}
