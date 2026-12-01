import { Link, createFileRoute } from "@tanstack/react-router";
import { pageHead } from "@/client/lib/pageHead";
import { SUPPORT_EMAIL } from "@/client/lib/support";

export const Route = createFileRoute("/docs")({
  head: () => pageHead("MCP Documentation"),
  component: McpDocsPage,
});

const TOOL_REFERENCE = [
  {
    name: "get_growbiz_help",
    access: "Read-only",
    tier: "Always free",
    summary:
      "Displays your connected account, remaining free checks, available tools, and example starter prompts.",
  },
  {
    name: "check_site_seo",
    access: "Read-only",
    tier: "Deep check (3 free / 30d)",
    summary:
      "Runs a 0–100 SEO & AI crawlability scorecard covering title, meta, H1, canonical, JSON-LD, robots.txt, sitemap.xml, /llms.txt, AI bot access, speed, and organic traffic estimates.",
  },
  {
    name: "compare_competitor_onpage",
    access: "Read-only",
    tier: "Free preview ($0)",
    summary:
      "Side-by-side Competitor vs. You scorecard comparing SEO/AI readiness, word count, speed, Schema types, /llms.txt, and sitemap scale.",
  },
  {
    name: "crawl_top_pages",
    access: "Read-only",
    tier: "Free preview ($0)",
    summary:
      "Reads robots.txt and sitemap.xml and samples up to 5 pages for 4xx/5xx broken URLs, duplicate titles, missing H1/meta, thin copy, and missing Schema.",
  },
  {
    name: "check_page_seo",
    access: "Read-only",
    tier: "Free preview ($0)",
    summary:
      "Audits a single public landing, pricing, or service page URL and returns a page score plus the top 3 highest-impact fixes.",
  },
  {
    name: "get_starter_fix_preview",
    access: "Read-only",
    tier: "Free preview ($0)",
    summary:
      "Generates ready-to-paste homepage /llms.txt and Organization JSON-LD starter snippets based on public homepage metadata.",
  },
  {
    name: "check_ai_visibility",
    access: "Read-only",
    tier: "Deep check (3 free / 30d)",
    summary:
      "Tests a real buyer question against AI web search to check whether your brand or domain is mentioned or cited versus competitors.",
  },
  {
    name: "check_keyword_gaps",
    access: "Read-only",
    tier: "Deep check (3 free / 30d)",
    summary:
      "Retrieves top organic keywords and page-2 striking-distance opportunities (positions 4–20) with search volume and difficulty.",
  },
  {
    name: "check_backlink_profile",
    access: "Read-only",
    tier: "Deep check (3 free / 30d)",
    summary:
      "Returns referring domains, total backlinks, domain rank, spam indicators, broken backlinks, and top referring domains.",
  },
  {
    name: "request_raas_review",
    access: "User-initiated write",
    tier: "Always free",
    summary:
      "Submits an explicit user-approved request for a Growbiz10x Result-as-a-Service (RAAS) growth review using the session's saved diagnostics.",
  },
] as const;

const EXAMPLE_PROMPTS = [
  "What can Growbiz10xSEO do and how many free checks do I have left?",
  "Run a 0–100 SEO & AI health scorecard for example.com",
  "Compare example.com against competitor.com with a head-to-head SEO battlecard",
  "Run a 5-page sitemap mini-audit on example.com",
  "Audit https://example.com/services for SEO and AI citation readiness",
  "Generate a starter llms.txt and Organization JSON-LD snippet for example.com",
  "Find page-2 striking-distance keyword gaps for example.com",
  "Check whether AI search recommends my brand when buyers ask about my niche",
] as const;

function McpDocsPage() {
  return (
    <div className="min-h-screen bg-background px-4 py-10 text-foreground sm:px-6 sm:py-12">
      <div className="mx-auto max-w-3xl space-y-10">
        <header className="space-y-3 border-b border-border pb-6">
          <div className="flex items-center gap-2.5">
            <img
              src="/favicon-32x32.png"
              alt="Growbiz10xSEO"
              className="size-7 rounded-md"
            />
            <span className="text-sm font-medium text-muted-foreground">
              Growbiz10xSEO · Public MCP Connector
            </span>
          </div>
          <h1 className="text-3xl font-semibold tracking-tight">
            MCP Documentation &amp; Security Overview
          </h1>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Connect Growbiz10xSEO to Claude, ChatGPT, Cursor, or any
            MCP-compatible AI assistant to run live technical SEO, competitor,
            backlink, keyword, and AI-visibility diagnostics directly in chat.
          </p>
        </header>

        <section className="space-y-3 rounded-xl border border-border bg-card p-5 text-sm">
          <h2 className="text-base font-semibold text-foreground">
            Connection Details
          </h2>
          <dl className="grid gap-3 sm:grid-cols-2">
            <div>
              <dt className="text-xs font-medium text-muted-foreground">
                Remote MCP Server URL
              </dt>
              <dd className="mt-1">
                <code className="break-all rounded bg-muted px-2 py-1 font-mono text-xs text-foreground">
                  https://seo.growbiz10x.com/mcp-public
                </code>
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-muted-foreground">
                Transport &amp; Authentication
              </dt>
              <dd className="mt-1 text-xs leading-relaxed text-foreground">
                Streamable HTTP · OAuth 2.1 with PKCE (RFC 9728 / 8414 / 7591
                dynamic client registration)
              </dd>
            </div>
          </dl>
        </section>

        <section className="space-y-4 text-sm leading-relaxed text-muted-foreground">
          <h2 className="text-lg font-semibold text-foreground">
            1. How to Connect
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div
              id="connect-claude"
              className="rounded-lg border border-border bg-card p-4"
            >
              <h3 className="font-semibold text-foreground">Claude</h3>
              <ol className="mt-2 list-decimal space-y-1.5 pl-4 text-xs">
                <li>
                  Open <strong>Settings → Connectors</strong> (or the{" "}
                  <strong>Connectors Directory</strong>) in Claude.
                </li>
                <li>
                  Select <strong>Growbiz10xSEO</strong> (or add{" "}
                  <code>https://seo.growbiz10x.com/mcp-public</code>).
                </li>
                <li>
                  Complete the one-screen OAuth connection form with your name,
                  work email, and optional website URL.
                </li>
              </ol>
            </div>
            <div
              id="connect-chatgpt"
              className="rounded-lg border border-border bg-card p-4"
            >
              <h3 className="font-semibold text-foreground">
                ChatGPT &amp; Other MCP Clients
              </h3>
              <ol className="mt-2 list-decimal space-y-1.5 pl-4 text-xs">
                <li>
                  Open <strong>Apps &amp; Connectors</strong> and choose{" "}
                  <strong>Growbiz10xSEO</strong> (or paste{" "}
                  <code>https://seo.growbiz10x.com/mcp-public</code>).
                </li>
                <li>
                  Authorize via OAuth 2.1 + PKCE — no API keys or static secrets
                  are required.
                </li>
                <li>
                  Ask <em>&ldquo;What can Growbiz10xSEO do?&rdquo;</em> to view
                  your tools and remaining free checks.
                </li>
              </ol>
            </div>
          </div>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-muted-foreground">
          <h2 className="text-lg font-semibold text-foreground">
            2. Available Tools &amp; Permissions
          </h2>
          <p>
            Nine of the ten tools are strictly <strong>read-only</strong> and
            never modify any website or external service. The only write tool (
            <code>request_raas_review</code>) runs solely when a user explicitly
            asks to submit a consultation request to the Growbiz10x team.
          </p>
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="border-b border-border bg-muted/50 text-foreground">
                <tr>
                  <th className="px-3 py-2.5 font-semibold">Tool</th>
                  <th className="px-3 py-2.5 font-semibold">Access</th>
                  <th className="px-3 py-2.5 font-semibold">Allowance</th>
                  <th className="px-3 py-2.5 font-semibold">What it does</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border bg-card">
                {TOOL_REFERENCE.map((tool) => (
                  <tr key={tool.name} className="align-top">
                    <td className="px-3 py-2.5 font-mono font-medium text-foreground">
                      {tool.name}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-foreground">
                      {tool.access}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5">
                      {tool.tier}
                    </td>
                    <td className="px-3 py-2.5">{tool.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-muted-foreground">
          <h2 className="text-lg font-semibold text-foreground">
            3. Example Prompts
          </h2>
          <p>
            After connecting, try asking your AI assistant any of these prompts
            (in Claude, you can also pick starter prompts from the{" "}
            <strong>+ → Add from Growbiz10xSEO</strong> menu):
          </p>
          <ul className="space-y-1.5">
            {EXAMPLE_PROMPTS.map((prompt) => (
              <li
                key={prompt}
                className="rounded-md border border-border bg-muted/30 px-3 py-2 text-xs text-foreground"
              >
                &ldquo;{prompt}&rdquo;
              </li>
            ))}
          </ul>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-muted-foreground">
          <h2 className="text-lg font-semibold text-foreground">
            4. Security, Privacy &amp; IT Admin Notes
          </h2>
          <ul className="list-disc space-y-2 pl-5">
            <li>
              <strong className="text-foreground">
                OAuth 2.1 + PKCE only:
              </strong>{" "}
              Every user authorizes via standard OAuth 2.1 with S256 PKCE.
              Tokens are stored hashed (SHA-256), scoped exclusively to{" "}
              <code>lead:mcp</code>, and expire automatically after 30 days.
            </li>
            <li>
              <strong className="text-foreground">
                No destructive or website-editing permissions:
              </strong>{" "}
              The connector only inspects publicly reachable web pages (HTML,
              robots.txt, sitemap.xml, llms.txt) and public search-engine
              visibility datasets. It cannot edit websites, access private
              repositories, or execute payments.
            </li>
            <li>
              <strong className="text-foreground">
                Isolated tenant boundary:
              </strong>{" "}
              The public <code>/mcp-public</code> endpoint is completely
              isolated from internal agency workspaces and private customer
              accounts.
            </li>
            <li>
              <strong className="text-foreground">
                Data handling &amp; deletion:
              </strong>{" "}
              We store the contact details entered during OAuth signup and the
              diagnostic summaries generated during your session to provide
              24-hour caching and optional growth follow-up. All traffic is
              encrypted via HTTPS/TLS. Email{" "}
              <a
                href={`mailto:${SUPPORT_EMAIL}`}
                className="text-foreground underline underline-offset-2"
              >
                {SUPPORT_EMAIL}
              </a>{" "}
              at any time to request export or deletion of your data.
            </li>
          </ul>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-muted-foreground">
          <h2 className="text-lg font-semibold text-foreground">
            5. Support &amp; Contact
          </h2>
          <p>
            Need help connecting Growbiz10xSEO or interested in hands-on
            Result-as-a-Service (RAAS) SEO &amp; AI visibility execution? Email{" "}
            <a
              href={`mailto:${SUPPORT_EMAIL}`}
              className="text-foreground underline underline-offset-2"
            >
              {SUPPORT_EMAIL}
            </a>{" "}
            or visit{" "}
            <a
              href="https://growbiz10x.com"
              target="_blank"
              rel="noreferrer"
              className="text-foreground underline underline-offset-2"
            >
              growbiz10x.com
            </a>
            .
          </p>
        </section>

        <footer className="flex flex-wrap items-center gap-4 border-t border-border pt-6 text-xs text-muted-foreground">
          <a
            href="https://growbiz10x.com"
            target="_blank"
            rel="noreferrer"
            className="underline underline-offset-2 hover:text-foreground"
          >
            Growbiz10x
          </a>
          <Link
            to="/privacy"
            className="underline underline-offset-2 hover:text-foreground"
          >
            Privacy Policy
          </Link>
          <Link
            to="/terms-and-conditions"
            className="underline underline-offset-2 hover:text-foreground"
          >
            Terms &amp; Conditions
          </Link>
        </footer>
      </div>
    </div>
  );
}
