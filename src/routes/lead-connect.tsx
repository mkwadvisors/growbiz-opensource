import { Link, createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import {
  ArrowRight,
  Check,
  ChevronDown,
  Loader2,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { z } from "zod";
import { Button } from "@/client/components/ui/button";
import { Input } from "@/client/components/ui/input";
import { Label } from "@/client/components/ui/label";
import { pageHead } from "@/client/lib/pageHead";

const leadConnectSearchSchema = z.object({
  client_id: z.string().optional(),
  redirect_uri: z.string().optional(),
  state: z.string().optional(),
  code_challenge: z.string().optional(),
  code_challenge_method: z.string().optional(),
  scope: z.string().optional(),
  response_type: z.string().optional(),
});

export const Route = createFileRoute("/lead-connect")({
  head: () => pageHead("Connect Growbiz10xSEO"),
  validateSearch: leadConnectSearchSchema,
  component: LeadConnectPage,
});

function detectClientLabel(redirectUri: string | undefined): string {
  const lower = (redirectUri ?? "").toLowerCase();
  if (lower.includes("claude.ai") || lower.includes("anthropic")) {
    return "Claude";
  }
  if (lower.includes("chatgpt.com") || lower.includes("openai.com")) {
    return "ChatGPT";
  }
  if (lower.includes("cursor")) return "Cursor";
  if (lower.includes("windsurf") || lower.includes("codeium")) {
    return "Windsurf";
  }
  if (lower.includes("perplexity")) return "Perplexity";
  return "your AI assistant";
}

const HIGHLIGHTS = [
  "0–100 SEO & AI Score",
  "Competitor Battlecard",
  "Starter llms.txt & Schema",
] as const;

const FREE_TOOL_LIST = [
  "0–100 Site SEO & AI Crawlability Scorecard (robots.txt, sitemap, llms.txt)",
  "Competitor vs. You Battlecard & 5-Page Sitemap Mini-Audit",
  "Specific Landing Page Audit & Ready-to-Paste Starter Fix Snippets",
  "Backlink Authority, Page-2 Keyword Gaps & ChatGPT Brand Visibility",
] as const;

function LeadConnectPage() {
  const search = Route.useSearch();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [consent, setConsent] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const hasValidOAuth = Boolean(search.redirect_uri);
  const clientLabel = detectClientLabel(search.redirect_uri);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!search.redirect_uri) {
      setError(
        "Missing OAuth redirect_uri. Please connect from Claude, ChatGPT, or your AI client.",
      );
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const response = await fetch("/api/lead-oauth/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          website,
          consent,
          clientId: search.client_id ?? "",
          redirectUri: search.redirect_uri,
          state: search.state ?? "",
          codeChallenge: search.code_challenge ?? "",
          codeChallengeMethod: search.code_challenge_method ?? "",
        }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        redirectTo?: string;
        error?: string;
      };
      if (!response.ok || !data.redirectTo) {
        setError(
          data.error ?? "Unable to connect right now. Please try again.",
        );
        setSubmitting(false);
        return;
      }
      window.location.assign(data.redirectTo);
    } catch {
      setError("Network error while connecting. Please try again.");
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-gradient-to-b from-emerald-50/70 via-background to-background px-4 py-6 sm:py-10 dark:from-emerald-950/20">
      <div className="w-full max-w-[420px] space-y-4">
        <div className="rounded-2xl border border-border/80 bg-card p-5 shadow-sm sm:p-7">
          <div className="flex flex-col items-center text-center">
            <div className="mb-3 flex size-12 items-center justify-center rounded-xl border border-emerald-500/20 bg-emerald-500/10 shadow-2xs">
              <img
                src="/favicon-32x32.png"
                alt="Growbiz10xSEO"
                className="size-7"
              />
            </div>

            {hasValidOAuth && clientLabel !== "your AI assistant" ? (
              <span className="mb-2 inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                <Sparkles className="size-3" />
                Free MCP Connector · {clientLabel}
              </span>
            ) : null}

            <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
              Connect Growbiz10xSEO
            </h1>
            <p className="mt-1.5 text-sm leading-snug text-muted-foreground">
              Run real SEO &amp; AI visibility diagnostics inside {clientLabel}.
            </p>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5">
            {HIGHLIGHTS.map((item) => (
              <span
                key={item}
                className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/40 px-2.5 py-1 text-[11px] font-medium text-foreground/85"
              >
                <Check className="size-3 text-emerald-600 dark:text-emerald-400" />
                {item}
              </span>
            ))}
          </div>

          <div className="mt-5">
            {!hasValidOAuth ? (
              <div className="rounded-xl border border-border bg-muted/30 p-4 text-center text-sm text-muted-foreground">
                Open this page by adding{" "}
                <span className="font-medium text-foreground">
                  Growbiz10xSEO
                </span>{" "}
                from Claude, ChatGPT, or another MCP client.
              </div>
            ) : (
              <form
                onSubmit={(e) => void handleSubmit(e)}
                className="space-y-3.5"
              >
                <div className="space-y-1.5">
                  <Label htmlFor="lead-name" className="text-xs font-medium">
                    Full name
                  </Label>
                  <Input
                    id="lead-name"
                    type="text"
                    required
                    autoComplete="name"
                    placeholder="Jane Smith"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="h-11 rounded-lg border-border bg-background text-base"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="lead-email" className="text-xs font-medium">
                    Work email
                  </Label>
                  <Input
                    id="lead-email"
                    type="email"
                    required
                    autoComplete="email"
                    placeholder="jane@company.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="h-11 rounded-lg border-border bg-background text-base"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label
                      htmlFor="lead-website"
                      className="text-xs font-medium"
                    >
                      Website URL
                    </Label>
                    <span className="text-[11px] text-muted-foreground">
                      Optional
                    </span>
                  </div>
                  <Input
                    id="lead-website"
                    type="text"
                    inputMode="url"
                    autoComplete="url"
                    placeholder="yourcompany.com"
                    value={website}
                    onChange={(e) => setWebsite(e.target.value)}
                    className="h-11 rounded-lg border-border bg-background text-base"
                  />
                </div>

                <label className="flex cursor-pointer items-start gap-2.5 pt-0.5 text-xs leading-relaxed text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={consent}
                    onChange={(e) => setConsent(e.target.checked)}
                    required
                    className="mt-0.5 size-4 shrink-0 rounded border-border accent-emerald-600"
                  />
                  <span>
                    I agree to the{" "}
                    <Link
                      to="/terms-and-conditions"
                      target="_blank"
                      className="font-medium text-foreground underline underline-offset-2"
                    >
                      Terms
                    </Link>{" "}
                    &amp;{" "}
                    <Link
                      to="/privacy"
                      target="_blank"
                      className="font-medium text-foreground underline underline-offset-2"
                    >
                      Privacy Policy
                    </Link>{" "}
                    and allow Growbiz10x to save my diagnostics.
                  </span>
                </label>

                {error ? (
                  <p
                    role="alert"
                    className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
                  >
                    {error}
                  </p>
                ) : null}

                <Button
                  type="submit"
                  disabled={submitting || !consent}
                  className="h-11 w-full rounded-lg bg-emerald-600 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-emerald-700 disabled:opacity-60"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      Connecting to {clientLabel}...
                    </>
                  ) : (
                    <>
                      Continue to {clientLabel}
                      <ArrowRight className="size-4" />
                    </>
                  )}
                </Button>

                <details className="group rounded-lg border border-border/70 bg-muted/25 text-xs text-muted-foreground">
                  <summary className="flex cursor-pointer list-none items-center justify-between px-3 py-2.5 font-medium text-foreground/85 select-none">
                    <span className="inline-flex items-center gap-1.5">
                      <ShieldCheck className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                      See everything included free
                    </span>
                    <ChevronDown className="size-3.5 text-muted-foreground transition-transform group-open:rotate-180" />
                  </summary>
                  <div className="space-y-2 border-t border-border/60 px-3 py-2.5">
                    <ul className="space-y-1.5">
                      {FREE_TOOL_LIST.map((item) => (
                        <li key={item} className="flex items-start gap-2">
                          <Check className="mt-0.5 size-3 shrink-0 text-emerald-600 dark:text-emerald-400" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                    <p className="border-t border-border/60 pt-2 text-[11px] leading-relaxed">
                      <span className="font-medium text-foreground">
                        Try asking first:
                      </span>{" "}
                      &ldquo;Compare {website || "mywebsite.com"} vs my top
                      competitor&rdquo;
                    </p>
                  </div>
                </details>
              </form>
            )}
          </div>
        </div>

        <footer className="text-center text-xs text-muted-foreground">
          Powered by{" "}
          <a
            href="https://growbiz10x.com"
            target="_blank"
            rel="noreferrer"
            className="font-medium underline underline-offset-2 hover:text-foreground"
          >
            Growbiz10x
          </a>{" "}
          ·{" "}
          <Link
            to="/docs"
            className="underline underline-offset-2 hover:text-foreground"
          >
            Docs
          </Link>{" "}
          ·{" "}
          <Link
            to="/privacy"
            className="underline underline-offset-2 hover:text-foreground"
          >
            Privacy
          </Link>{" "}
          ·{" "}
          <Link
            to="/terms-and-conditions"
            className="underline underline-offset-2 hover:text-foreground"
          >
            Terms
          </Link>
        </footer>
      </div>
    </div>
  );
}
