import { Link, createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { z } from "zod";
import {
  AuthPageCard,
  AuthPageShell,
  authInputClassName,
  authSubmitClassName,
} from "@/client/features/auth/AuthPage";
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

function LeadConnectPage() {
  const search = Route.useSearch();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [consent, setConsent] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const hasValidOAuth = Boolean(search.redirect_uri);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!search.redirect_uri) {
      setError("Missing OAuth redirect_uri. Please connect from ChatGPT or your AI client.");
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
        setError(data.error ?? "Unable to connect right now. Please try again.");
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
    <AuthPageShell>
      <AuthPageCard
        className="max-w-sm"
        title="Connect Growbiz10xSEO"
        helperText="Unlock free SEO & AI visibility checks for your website directly inside ChatGPT, Claude, or your AI assistant."
        footer={
          <p className="text-xs text-muted-foreground">
            Powered by{" "}
            <a
              href="https://growbiz10x.com"
              target="_blank"
              rel="noreferrer"
              className="underline underline-offset-2 hover:text-foreground"
            >
              Growbiz10x
            </a>{" "}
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
          </p>
        }
      >
        {!hasValidOAuth ? (
          <div className="rounded-lg border border-border bg-card p-4 text-center text-sm text-muted-foreground">
            Open this page by connecting{" "}
            <span className="font-medium text-foreground">Growbiz10xSEO</span>{" "}
            from ChatGPT or another MCP client.
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="lead-name">Full name</Label>
              <Input
                id="lead-name"
                type="text"
                required
                autoComplete="name"
                placeholder="Jane Smith"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={authInputClassName}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="lead-email">Work email</Label>
              <Input
                id="lead-email"
                type="email"
                required
                autoComplete="email"
                placeholder="jane@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={authInputClassName}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="lead-website">Website URL</Label>
              <Input
                id="lead-website"
                type="text"
                autoComplete="url"
                placeholder="example.com"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                className={authInputClassName}
              />
            </div>

            <label className="flex items-start gap-2.5 text-xs leading-relaxed text-muted-foreground">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                required
                className="mt-0.5 size-4 rounded border-border accent-primary"
              />
              <span>
                I agree to the{" "}
                <Link
                  to="/terms-and-conditions"
                  target="_blank"
                  className="text-foreground underline underline-offset-2"
                >
                  Terms
                </Link>{" "}
                and{" "}
                <Link
                  to="/privacy"
                  target="_blank"
                  className="text-foreground underline underline-offset-2"
                >
                  Privacy Policy
                </Link>{" "}
                and allow Growbiz10x to save my SEO results and send growth
                recommendations.
              </span>
            </label>

            {error ? (
              <p
                role="alert"
                className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
              >
                {error}
              </p>
            ) : null}

            <Button
              type="submit"
              variant="outline"
              disabled={submitting || !consent}
              className={authSubmitClassName}
            >
              {submitting ? "Connecting..." : "Continue to your AI assistant"}
            </Button>

            <div className="rounded-lg border border-border bg-muted/30 p-3.5 text-xs text-muted-foreground">
              <p className="font-semibold text-foreground">
                What&apos;s included free:
              </p>
              <ul className="mt-1.5 list-disc space-y-1 pl-4">
                <li>0–100 Site SEO &amp; AI Crawlability Scorecard (robots, sitemap, llms.txt)</li>
                <li>Competitor vs. You Battlecard &amp; 5-Page Mini-Audit</li>
                <li>Specific Landing Page Audit &amp; Starter llms.txt / Schema Preview</li>
                <li>Backlinks, Page-2 Keyword Gaps &amp; ChatGPT Brand Visibility</li>
                <li>Free Growbiz10x RAAS Growth Review</li>
              </ul>
              <p className="mt-2 border-t border-border pt-2 text-[11px]">
                <span className="font-medium text-foreground">
                  After connecting, try asking:
                </span>{" "}
                &ldquo;What can Growbiz10xSEO do?&rdquo; or &ldquo;Compare{" "}
                {website || "mywebsite.com"} vs my top competitor&rdquo;
              </p>
            </div>
          </form>
        )}
      </AuthPageCard>
    </AuthPageShell>
  );
}
