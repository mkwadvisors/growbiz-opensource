import { Parser } from "htmlparser2";
import { publicFetch } from "@/server/lib/public-fetch";

const MAX_HTML_BYTES = 350_000;
const MAX_TEXT_BYTES = 150_000;
const FETCH_TIMEOUT_MS = 8_000;
const AUX_TIMEOUT_MS = 5_000;
const MAX_REDIRECTS = 3;

export interface AuditFinding {
  severity: "critical" | "high" | "medium" | "pass";
  category:
    | "Technical & Crawlability"
    | "On-Page SEO"
    | "Content & Media"
    | "AI & Social Readiness";
  title: string;
  detail: string;
  fix?: string;
}

export interface HomepageAuditResult {
  reachable: boolean;
  httpStatus: number | null;
  finalUrl: string;
  usesHttps: boolean;
  responseTimeMs: number | null;
  htmlSizeKb: number;
  title: string | null;
  titleLength: number;
  metaDescription: string | null;
  metaDescriptionLength: number;
  h1Count: number;
  firstH1: string | null;
  h2Count: number;
  h3Count: number;
  topHeadings: string[];
  wordCount: number;
  isLikelyJsRendered: boolean;
  totalImages: number;
  imagesMissingAlt: number;
  internalLinks: number;
  externalLinks: number;
  hasCanonical: boolean;
  canonicalUrl: string | null;
  hasViewport: boolean;
  hasNoindex: boolean;
  hasLangAttr: boolean;
  hasOgTags: boolean;
  hasOgImage: boolean;
  hasTwitterCard: boolean;
  hasJsonLdSchema: boolean;
  schemaTypes: string[];
  robotsTxtFound: boolean;
  sitemapFound: boolean;
  sitemapUrlCount: number | null;
  llmsTxtFound: boolean;
  llmsTxtBytes: number;
  aiCrawlersBlocked: string[];
  categoryScores: {
    technical: number;
    onPage: number;
    contentMedia: number;
    aiSocial: number;
  };
  findings: AuditFinding[];
  issues: string[];
  error?: string;
}

async function readResponseTextCapped(
  response: Response,
  maxBytes: number,
): Promise<{ text: string; bytes: number }> {
  const reader = response.body?.getReader();
  if (!reader) return { text: "", bytes: 0 };
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (total < maxBytes) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      const slice =
        total + value.byteLength > maxBytes
          ? value.subarray(0, maxBytes - total)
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
    text: new TextDecoder("utf-8", { fatal: false }).decode(merged),
    bytes: total,
  };
}

async function fetchWithRedirects(
  startUrl: string,
  timeoutMs: number,
  maxBytes: number,
): Promise<{
  status: number;
  finalUrl: string;
  text: string;
  bytes: number;
  elapsedMs: number;
}> {
  let currentUrl = startUrl;
  const started = Date.now();
  const deadline = started + timeoutMs;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const remaining = Math.max(1_000, deadline - Date.now());
    const response = await publicFetch(currentUrl, {
      redirect: "manual",
      headers: {
        "User-Agent": "Growbiz10xSEO-Audit/1.0 (+https://seo.growbiz10x.com)",
        Accept: "text/html,application/xhtml+xml,text/plain,application/xml;q=0.9,*/*;q=0.8",
      },
      signal: AbortSignal.timeout(remaining),
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      await response.body?.cancel().catch(() => {});
      if (!location) {
        return {
          status: response.status,
          finalUrl: currentUrl,
          text: "",
          bytes: 0,
          elapsedMs: Date.now() - started,
        };
      }
      const next = new URL(location, currentUrl);
      if (next.protocol !== "https:" && next.protocol !== "http:") {
        throw new Error("Unsupported redirect protocol");
      }
      currentUrl = next.href;
      continue;
    }

    const { text, bytes } = await readResponseTextCapped(response, maxBytes);
    return {
      status: response.status,
      finalUrl: currentUrl,
      text,
      bytes,
      elapsedMs: Date.now() - started,
    };
  }

  throw new Error("Too many redirects");
}

function extractSchemaTypes(rawJson: string): string[] {
  const types: string[] = [];
  const visit = (node: unknown) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      for (const item of node) visit(item);
      return;
    }
    const obj = node as Record<string, unknown>;
    const t = obj["@type"];
    if (typeof t === "string" && t.trim()) types.push(t.trim());
    else if (Array.isArray(t)) {
      for (const item of t) {
        if (typeof item === "string" && item.trim()) types.push(item.trim());
      }
    }
    if (obj["@graph"]) visit(obj["@graph"]);
  };
  try {
    visit(JSON.parse(rawJson));
  } catch {
    // Ignore malformed JSON-LD blocks
  }
  return types;
}

function parseHomepageHtml(html: string, domain: string) {
  let inTitle = false;
  let inH1 = false;
  let inH2 = false;
  let inJsonLd = false;
  let ignoreDepth = 0;

  let titleBuf = "";
  let firstH1Buf = "";
  let currentHeadingBuf = "";
  let jsonLdBuf = "";
  let visibleText = "";

  const state = {
    metaDescription: null as string | null,
    canonicalUrl: null as string | null,
    h1Count: 0,
    h2Count: 0,
    h3Count: 0,
    topHeadings: [] as string[],
    totalImages: 0,
    imagesMissingAlt: 0,
    internalLinks: 0,
    externalLinks: 0,
    hasCanonical: false,
    hasViewport: false,
    hasNoindex: false,
    hasLangAttr: false,
    hasOgTitle: false,
    hasOgDescription: false,
    hasOgImage: false,
    hasTwitterCard: false,
    hasJsonLdSchema: false,
    schemaTypes: [] as string[],
  };

  const parser = new Parser({
    onopentag(name, attribs) {
      const tag = name.toLowerCase();
      if (tag === "script" || tag === "style" || tag === "noscript" || tag === "svg") {
        ignoreDepth++;
      }
      if (tag === "html" && attribs.lang?.trim()) {
        state.hasLangAttr = true;
      }
      if (tag === "title" && !titleBuf) inTitle = true;
      if (tag === "h1") {
        state.h1Count++;
        if (state.h1Count === 1) inH1 = true;
        currentHeadingBuf = "";
      }
      if (tag === "h2") {
        state.h2Count++;
        inH2 = true;
        currentHeadingBuf = "";
      }
      if (tag === "h3") {
        state.h3Count++;
      }
      if (tag === "img") {
        state.totalImages++;
        if (!attribs.alt || !attribs.alt.trim()) {
          state.imagesMissingAlt++;
        }
      }
      if (tag === "a" && attribs.href) {
        const href = attribs.href.trim();
        if (
          href &&
          !href.startsWith("#") &&
          !href.startsWith("mailto:") &&
          !href.startsWith("tel:") &&
          !href.startsWith("javascript:")
        ) {
          if (href.startsWith("/") || href.startsWith("./") || href.startsWith("../")) {
            state.internalLinks++;
          } else {
            try {
              const host = new URL(href).hostname.toLowerCase().replace(/^www\./, "");
              if (host === domain || host.endsWith(`.${domain}`)) {
                state.internalLinks++;
              } else {
                state.externalLinks++;
              }
            } catch {
              state.internalLinks++;
            }
          }
        }
      }
      if (tag === "meta") {
        const metaName = (attribs.name ?? "").toLowerCase();
        const prop = (attribs.property ?? "").toLowerCase();
        const content = (attribs.content ?? "").trim();
        if (metaName === "description" && content && !state.metaDescription) {
          state.metaDescription = content;
        } else if (metaName === "viewport" && content) {
          state.hasViewport = true;
        } else if (metaName === "robots" && /\bnoindex\b/i.test(content)) {
          state.hasNoindex = true;
        } else if (metaName === "twitter:card" && content) {
          state.hasTwitterCard = true;
        }
        if (prop === "og:title" && content) state.hasOgTitle = true;
        if (prop === "og:description" && content) state.hasOgDescription = true;
        if (prop === "og:image" && content) state.hasOgImage = true;
      }
      if (tag === "link") {
        const rel = (attribs.rel ?? "").toLowerCase();
        if (rel.split(/\s+/).includes("canonical") && attribs.href) {
          state.hasCanonical = true;
          state.canonicalUrl = attribs.href.trim();
        }
      }
      if (tag === "script") {
        const type = (attribs.type ?? "").toLowerCase();
        if (type === "application/ld+json") {
          state.hasJsonLdSchema = true;
          inJsonLd = true;
          jsonLdBuf = "";
        }
      }
    },
    ontext(text) {
      if (inTitle) titleBuf += text;
      if (inH1) firstH1Buf += text;
      if (inH1 || inH2) currentHeadingBuf += text;
      if (inJsonLd) jsonLdBuf += text;
      if (ignoreDepth === 0) visibleText += ` ${text}`;
    },
    onclosetag(name) {
      const tag = name.toLowerCase();
      if (tag === "script" || tag === "style" || tag === "noscript" || tag === "svg") {
        ignoreDepth = Math.max(0, ignoreDepth - 1);
      }
      if (tag === "title") inTitle = false;
      if (tag === "h1") {
        const cleaned = currentHeadingBuf.replace(/\s+/g, " ").trim();
        if (cleaned && state.topHeadings.length < 6) {
          state.topHeadings.push(`H1: ${cleaned.slice(0, 90)}`);
        }
        inH1 = false;
      }
      if (tag === "h2") {
        const cleaned = currentHeadingBuf.replace(/\s+/g, " ").trim();
        if (cleaned && state.topHeadings.length < 6) {
          state.topHeadings.push(`H2: ${cleaned.slice(0, 90)}`);
        }
        inH2 = false;
      }
      if (tag === "script" && inJsonLd) {
        state.schemaTypes.push(...extractSchemaTypes(jsonLdBuf));
        inJsonLd = false;
      }
    },
  });

  parser.write(html);
  parser.end();

  const title = titleBuf.replace(/\s+/g, " ").trim() || null;
  const firstH1 = firstH1Buf.replace(/\s+/g, " ").trim() || null;
  const words = visibleText
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .filter((w) => w.length > 1);

  return {
    title,
    titleLength: title?.length ?? 0,
    metaDescription: state.metaDescription,
    metaDescriptionLength: state.metaDescription?.length ?? 0,
    h1Count: state.h1Count,
    firstH1,
    h2Count: state.h2Count,
    h3Count: state.h3Count,
    topHeadings: state.topHeadings,
    wordCount: words.length,
    totalImages: state.totalImages,
    imagesMissingAlt: state.imagesMissingAlt,
    internalLinks: state.internalLinks,
    externalLinks: state.externalLinks,
    hasCanonical: state.hasCanonical,
    canonicalUrl: state.canonicalUrl,
    hasViewport: state.hasViewport,
    hasNoindex: state.hasNoindex,
    hasLangAttr: state.hasLangAttr,
    hasOgTags: state.hasOgTitle && state.hasOgDescription,
    hasOgImage: state.hasOgImage,
    hasTwitterCard: state.hasTwitterCard,
    hasJsonLdSchema: state.hasJsonLdSchema,
    schemaTypes: [...new Set(state.schemaTypes)].slice(0, 10),
  };
}

function analyzeRobotsTxt(text: string): {
  sitemapUrls: string[];
  aiCrawlersBlocked: string[];
} {
  const sitemapUrls: string[] = [];
  const aiBots = ["gptbot", "claudebot", "perplexitybot", "google-extended"];
  const blocked = new Set<string>();
  let activeAgents: string[] = [];

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, "").trim();
    if (!line) {
      activeAgents = [];
      continue;
    }
    const colon = line.indexOf(":");
    if (colon === -1) continue;
    const key = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();

    if (key === "sitemap" && /^https?:\/\//i.test(value)) {
      sitemapUrls.push(value);
    } else if (key === "user-agent") {
      activeAgents.push(value.toLowerCase());
    } else if (key === "disallow" && value === "/") {
      for (const agent of activeAgents) {
        if (aiBots.includes(agent)) blocked.add(agent);
      }
    }
  }

  return {
    sitemapUrls,
    aiCrawlersBlocked: Array.from(blocked),
  };
}

async function checkLlmsTxt(origin: string): Promise<{
  llmsTxtFound: boolean;
  llmsTxtBytes: number;
}> {
  for (const path of ["/llms.txt", "/llms-full.txt"]) {
    try {
      const res = await fetchWithRedirects(
        `${origin}${path}`,
        AUX_TIMEOUT_MS,
        MAX_TEXT_BYTES,
      );
      const looksLikeHtml = /^\s*<!doctype\s+html|^\s*<html\b/i.test(res.text);
      if (
        res.status >= 200 &&
        res.status < 300 &&
        res.text.trim().length > 20 &&
        !looksLikeHtml
      ) {
        return { llmsTxtFound: true, llmsTxtBytes: res.bytes };
      }
    } catch {
      // try next path
    }
  }
  return { llmsTxtFound: false, llmsTxtBytes: 0 };
}

async function checkRobotsAndSitemap(origin: string): Promise<{
  robotsTxtFound: boolean;
  sitemapFound: boolean;
  sitemapUrlCount: number | null;
  llmsTxtFound: boolean;
  llmsTxtBytes: number;
  aiCrawlersBlocked: string[];
}> {
  let robotsTxtFound = false;
  let aiCrawlersBlocked: string[] = [];
  let candidateSitemaps: string[] = [`${origin}/sitemap.xml`];

  const [robotsResult, llmsResult] = await Promise.all([
    fetchWithRedirects(`${origin}/robots.txt`, AUX_TIMEOUT_MS, MAX_TEXT_BYTES).catch(
      () => null,
    ),
    checkLlmsTxt(origin),
  ]);

  if (
    robotsResult &&
    robotsResult.status >= 200 &&
    robotsResult.status < 300 &&
    robotsResult.text.trim()
  ) {
    robotsTxtFound = true;
    const parsed = analyzeRobotsTxt(robotsResult.text);
    aiCrawlersBlocked = parsed.aiCrawlersBlocked;
    if (parsed.sitemapUrls.length > 0) {
      candidateSitemaps = [...parsed.sitemapUrls, `${origin}/sitemap.xml`];
    }
  }

  for (const sitemapUrl of [...new Set(candidateSitemaps)].slice(0, 2)) {
    try {
      const res = await fetchWithRedirects(
        sitemapUrl,
        AUX_TIMEOUT_MS,
        MAX_TEXT_BYTES,
      );
      if (
        res.status >= 200 &&
        res.status < 300 &&
        /<(urlset|sitemapindex)\b/i.test(res.text)
      ) {
        const locs = res.text.match(/<loc>/gi)?.length ?? 0;
        return {
          robotsTxtFound,
          sitemapFound: true,
          sitemapUrlCount: locs,
          ...llmsResult,
          aiCrawlersBlocked,
        };
      }
    } catch {
      // try next candidate
    }
  }

  return {
    robotsTxtFound,
    sitemapFound: false,
    sitemapUrlCount: null,
    ...llmsResult,
    aiCrawlersBlocked,
  };
}

export async function runHomepageCheck(
  domain: string,
): Promise<HomepageAuditResult> {
  try {
    const origin = `https://${domain}`;
    const [page, crawl] = await Promise.all([
      fetchWithRedirects(`${origin}/`, FETCH_TIMEOUT_MS, MAX_HTML_BYTES),
      checkRobotsAndSitemap(origin),
    ]);

    const usesHttps = page.finalUrl.startsWith("https://");
    const htmlSizeKb = Math.round((page.bytes / 1024) * 10) / 10;
    const parsed = parseHomepageHtml(page.text, domain);
    const isLikelyJsRendered = parsed.wordCount < 60 && htmlSizeKb > 5;

    const findings: AuditFinding[] = [];
    let technical = 25;
    let onPage = 25;
    let contentMedia = 20;
    let aiSocial = 15;

    // --- Technical & Crawlability (25 pts) ---
    if (page.status >= 400) {
      technical -= 15;
      findings.push({
        severity: "critical",
        category: "Technical & Crawlability",
        title: `Homepage returned HTTP ${page.status}`,
        detail: "Search engines cannot index a homepage returning an error status.",
        fix: "Fix server/routing errors so the homepage returns HTTP 200.",
      });
    } else {
      findings.push({
        severity: "pass",
        category: "Technical & Crawlability",
        title: `HTTP ${page.status} over ${usesHttps ? "HTTPS" : "HTTP"} (${page.elapsedMs} ms)`,
        detail: `Homepage loaded in ${page.elapsedMs} ms (${htmlSizeKb} KB HTML).`,
      });
    }

    if (!usesHttps) {
      technical -= 8;
      findings.push({
        severity: "critical",
        category: "Technical & Crawlability",
        title: "Not served over HTTPS",
        detail: "Insecure HTTP hurts rankings and user trust.",
        fix: "Install an SSL certificate and force 301 redirect from HTTP to HTTPS.",
      });
    }

    if (parsed.hasNoindex) {
      technical -= 15;
      findings.push({
        severity: "critical",
        category: "Technical & Crawlability",
        title: "Homepage has robots noindex directive",
        detail: "Google and AI search engines are explicitly blocked from indexing this page.",
        fix: "Remove `noindex` from the <meta name=\"robots\"> tag immediately.",
      });
    }

    if (!parsed.hasCanonical) {
      technical -= 3;
      findings.push({
        severity: "medium",
        category: "Technical & Crawlability",
        title: "Missing canonical tag",
        detail: "Without <link rel=\"canonical\">, duplicate URL variants (www/non-www/UTM) can split ranking signals.",
        fix: `Add <link rel="canonical" href="${page.finalUrl}" /> in <head>.`,
      });
    }

    if (!parsed.hasViewport) {
      technical -= 3;
      findings.push({
        severity: "high",
        category: "Technical & Crawlability",
        title: "Missing mobile viewport meta tag",
        detail: "Google uses mobile-first indexing; missing viewport hurts mobile usability.",
        fix: 'Add <meta name="viewport" content="width=device-width, initial-scale=1" />.',
      });
    }

    if (!crawl.robotsTxtFound) {
      technical -= 2;
      findings.push({
        severity: "medium",
        category: "Technical & Crawlability",
        title: "Missing robots.txt",
        detail: "No /robots.txt file found to guide search and AI crawlers.",
        fix: "Publish /robots.txt allowing crawlers and referencing your sitemap URL.",
      });
    }

    if (!crawl.sitemapFound) {
      technical -= 3;
      findings.push({
        severity: "high",
        category: "Technical & Crawlability",
        title: "No XML sitemap discovered",
        detail: "Could not find /sitemap.xml or a Sitemap entry in robots.txt, slowing page discovery.",
        fix: "Generate an XML sitemap at /sitemap.xml and declare it in robots.txt and Google Search Console.",
      });
    } else {
      findings.push({
        severity: "pass",
        category: "Technical & Crawlability",
        title: `XML sitemap found (${crawl.sitemapUrlCount ?? 0} URLs/sitemaps listed)`,
        detail: "Search engines can discover your site structure via XML sitemap.",
      });
    }

    if (page.elapsedMs > 2500) {
      technical -= 3;
      findings.push({
        severity: "medium",
        category: "Technical & Crawlability",
        title: `Slow server response (${page.elapsedMs} ms)`,
        detail: "Initial HTML response took over 2.5 seconds, hurting Core Web Vitals (TTFB/LCP).",
        fix: "Enable edge/CDN caching (Cloudflare), compress HTML, and optimize backend queries.",
      });
    }

    // --- On-Page SEO (25 pts) ---
    if (!parsed.title) {
      onPage -= 9;
      findings.push({
        severity: "critical",
        category: "On-Page SEO",
        title: "Missing <title> tag",
        detail: "The title tag is one of the strongest on-page ranking and CTR signals.",
        fix: "Add a unique 45–60 character <title> combining your primary service keyword and brand name.",
      });
    } else if (parsed.titleLength < 25 || parsed.titleLength > 65) {
      onPage -= 4;
      findings.push({
        severity: "medium",
        category: "On-Page SEO",
        title: `Title length suboptimal (${parsed.titleLength} chars)`,
        detail: `Current title: "${parsed.title}". Ideal length is 40–60 characters with primary service keywords.`,
        fix: "Rewrite the title to 45–60 chars leading with your core commercial keyword + brand.",
      });
    }

    if (!parsed.metaDescription) {
      onPage -= 6;
      findings.push({
        severity: "high",
        category: "On-Page SEO",
        title: "Missing meta description",
        detail: "Google will auto-extract random snippet text, reducing organic click-through rate.",
        fix: "Write a compelling 140–160 character meta description stating your core offer and CTA.",
      });
    } else if (
      parsed.metaDescriptionLength < 70 ||
      parsed.metaDescriptionLength > 165
    ) {
      onPage -= 2;
      findings.push({
        severity: "medium",
        category: "On-Page SEO",
        title: `Meta description length suboptimal (${parsed.metaDescriptionLength} chars)`,
        detail: "Target 130–160 characters so search snippets don't truncate or look sparse.",
        fix: "Tighten or expand the meta description to 140–160 characters with a clear value proposition.",
      });
    }

    if (parsed.h1Count === 0) {
      onPage -= 7;
      findings.push({
        severity: "high",
        category: "On-Page SEO",
        title: "Missing <h1> heading",
        detail: "No primary <h1> heading found in server-rendered HTML to signal the page's core topic.",
        fix: "Add one clear <h1> above the fold stating exactly what you sell and who it's for.",
      });
    } else if (parsed.h1Count > 1) {
      onPage -= 3;
      findings.push({
        severity: "medium",
        category: "On-Page SEO",
        title: `Multiple <h1> headings (${parsed.h1Count})`,
        detail: `First H1: "${parsed.firstH1}". Multiple H1s dilute page hierarchy.`,
        fix: "Keep a single <h1> for the main headline and convert secondary headlines to <h2>.",
      });
    }

    if (parsed.h2Count === 0) {
      onPage -= 3;
      findings.push({
        severity: "medium",
        category: "On-Page SEO",
        title: "No <h2> subheadings found",
        detail: "Subheadings help both Google and AI answer engines extract section-level answers.",
        fix: "Structure your services, benefits, and FAQs under clear keyword-rich <h2> headings.",
      });
    }

    // --- Content & Media (20 pts) ---
    if (isLikelyJsRendered) {
      contentMedia -= 8;
      findings.push({
        severity: "high",
        category: "Content & Media",
        title: `Very low server-rendered text (${parsed.wordCount} words) — likely client-side JS rendered`,
        detail: "AI crawlers (GPTBot, ClaudeBot, PerplexityBot) and some search crawlers often do not execute client-side JS, seeing a near-empty page.",
        fix: "Enable SSR / static pre-rendering for core marketing pages so crawlers receive full HTML content immediately.",
      });
    } else if (parsed.wordCount < 250) {
      contentMedia -= 6;
      findings.push({
        severity: "high",
        category: "Content & Media",
        title: `Thin homepage copy (${parsed.wordCount} words)`,
        detail: "Pages under ~300 words rarely provide enough topical depth to rank for competitive service terms or be cited by AI.",
        fix: "Expand copy to 500–900+ words covering core services, proof/results, industries served, and buyer FAQs.",
      });
    } else {
      findings.push({
        severity: "pass",
        category: "Content & Media",
        title: `Substantial server-rendered copy (${parsed.wordCount} words)`,
        detail: `Page contains ${parsed.wordCount} visible words and ${parsed.internalLinks} internal links.`,
      });
    }

    if (parsed.totalImages > 0 && parsed.imagesMissingAlt > 0) {
      const ratio = parsed.imagesMissingAlt / parsed.totalImages;
      contentMedia -= ratio > 0.5 ? 6 : 3;
      findings.push({
        severity: ratio > 0.5 ? "high" : "medium",
        category: "Content & Media",
        title: `${parsed.imagesMissingAlt} of ${parsed.totalImages} images missing alt text`,
        detail: "Missing alt attributes hurt accessibility and image search discovery.",
        fix: "Add concise, descriptive alt text to all meaningful images.",
      });
    }

    if (parsed.internalLinks < 3) {
      contentMedia -= 4;
      findings.push({
        severity: "medium",
        category: "Content & Media",
        title: `Weak internal linking (${parsed.internalLinks} internal links)`,
        detail: "Few internal links limit PageRank flow to service and landing pages.",
        fix: "Link clearly from the homepage to your core service pages, case studies, and key resources.",
      });
    }

    // --- AI & Social Readiness (15 pts) ---
    if (!parsed.hasJsonLdSchema) {
      aiSocial -= 5;
      findings.push({
        severity: "high",
        category: "AI & Social Readiness",
        title: "No JSON-LD structured data (Schema.org)",
        detail: "Structured data helps Google rich results and AI engines (ChatGPT, Claude, Perplexity) verify your entity, services, and reviews.",
        fix: "Add Organization + Service + FAQPage JSON-LD schema to the homepage.",
      });
    } else {
      findings.push({
        severity: "pass",
        category: "AI & Social Readiness",
        title: `JSON-LD schema detected (${parsed.schemaTypes.join(", ") || "present"})`,
        detail: "Machine-readable structured data is present for search and AI engines.",
      });
    }

    if (!crawl.llmsTxtFound) {
      aiSocial -= 4;
      findings.push({
        severity: "high",
        category: "AI & Social Readiness",
        title: "Missing /llms.txt file",
        detail: "No /llms.txt (or /llms-full.txt) found. AI models like ChatGPT, Claude, and Perplexity have no structured map of your key services, pricing, or authoritative pages.",
        fix: "Publish a concise /llms.txt at the site root summarizing your brand, core services, proof points, and canonical URLs.",
      });
    } else {
      findings.push({
        severity: "pass",
        category: "AI & Social Readiness",
        title: `llms.txt found (${Math.round((crawl.llmsTxtBytes / 1024) * 10) / 10} KB)`,
        detail: "Site publishes an AI-readable llms.txt directory for LLM crawlers.",
      });
    }

    if (crawl.aiCrawlersBlocked.length > 0) {
      aiSocial -= 4;
      findings.push({
        severity: "critical",
        category: "AI & Social Readiness",
        title: `AI crawlers blocked in robots.txt (${crawl.aiCrawlersBlocked.join(", ")})`,
        detail: "Blocking AI bots prevents ChatGPT/Claude/Perplexity from indexing and citing your site.",
        fix: "Allow GPTBot, ClaudeBot, and PerplexityBot in /robots.txt if you want AI search visibility.",
      });
    } else {
      findings.push({
        severity: "pass",
        category: "AI & Social Readiness",
        title: "AI crawlers allowed (GPTBot, ClaudeBot, PerplexityBot not blocked)",
        detail: "No Disallow: / blocks detected for major AI search crawlers.",
      });
    }

    if (!parsed.hasOgTags || !parsed.hasOgImage) {
      aiSocial -= 2;
      findings.push({
        severity: "medium",
        category: "AI & Social Readiness",
        title: "Incomplete Open Graph / social preview tags",
        detail: `og:title/description: ${parsed.hasOgTags ? "Yes" : "Missing"}, og:image: ${parsed.hasOgImage ? "Yes" : "Missing"}, Twitter Card: ${parsed.hasTwitterCard ? "Yes" : "Missing"}.`,
        fix: "Add og:title, og:description, og:image (1200×630), and twitter:card tags.",
      });
    }

    const categoryScores = {
      technical: Math.max(0, technical),
      onPage: Math.max(0, onPage),
      contentMedia: Math.max(0, contentMedia),
      aiSocial: Math.max(0, aiSocial),
    };

    const issues = findings
      .filter((f) => f.severity !== "pass")
      .map((f) => `[${f.severity.toUpperCase()}] ${f.title}: ${f.detail}`);

    return {
      reachable: page.status > 0 && page.status < 500,
      httpStatus: page.status,
      finalUrl: page.finalUrl,
      usesHttps,
      responseTimeMs: page.elapsedMs,
      htmlSizeKb,
      ...parsed,
      isLikelyJsRendered,
      ...crawl,
      categoryScores,
      findings,
      issues,
    };
  } catch (error) {
    return {
      reachable: false,
      httpStatus: null,
      finalUrl: `https://${domain}/`,
      usesHttps: true,
      responseTimeMs: null,
      htmlSizeKb: 0,
      title: null,
      titleLength: 0,
      metaDescription: null,
      metaDescriptionLength: 0,
      h1Count: 0,
      firstH1: null,
      h2Count: 0,
      h3Count: 0,
      topHeadings: [],
      wordCount: 0,
      isLikelyJsRendered: false,
      totalImages: 0,
      imagesMissingAlt: 0,
      internalLinks: 0,
      externalLinks: 0,
      hasCanonical: false,
      canonicalUrl: null,
      hasViewport: false,
      hasNoindex: false,
      hasLangAttr: false,
      hasOgTags: false,
      hasOgImage: false,
      hasTwitterCard: false,
      hasJsonLdSchema: false,
      schemaTypes: [],
      robotsTxtFound: false,
      sitemapFound: false,
      sitemapUrlCount: null,
      llmsTxtFound: false,
      llmsTxtBytes: 0,
      aiCrawlersBlocked: [],
      categoryScores: {
        technical: 0,
        onPage: 0,
        contentMedia: 0,
        aiSocial: 0,
      },
      findings: [
        {
          severity: "critical",
          category: "Technical & Crawlability",
          title: "Homepage unreachable or blocked by WAF",
          detail: error instanceof Error ? error.message : String(error),
          fix: "Check DNS/SSL and ensure Growbiz10xSEO-Audit crawler is not blocked by WAF.",
        },
      ],
      issues: ["[CRITICAL] Could not fetch homepage directly (blocked by WAF or unreachable)"],
      error: error instanceof Error ? error.message : String(error),
    };
  }
}
