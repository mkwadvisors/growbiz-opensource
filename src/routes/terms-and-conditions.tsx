import { Link, createFileRoute } from "@tanstack/react-router";
import { pageHead } from "@/client/lib/pageHead";
import { SUPPORT_EMAIL } from "@/client/lib/support";
import { CURRENT_TERMS_EFFECTIVE_DATE } from "@/shared/terms";

export const Route = createFileRoute("/terms-and-conditions")({
  head: () => pageHead("Terms & Conditions"),
  component: TermsAndConditionsPage,
});

function TermsAndConditionsPage() {
  return (
    <div className="min-h-screen bg-background px-4 py-12 text-foreground sm:px-6">
      <div className="mx-auto max-w-3xl space-y-8">
        <header className="space-y-2 border-b border-border pb-6">
          <p className="text-sm font-medium text-muted-foreground">
            Growbiz10xSEO
          </p>
          <h1 className="text-3xl font-semibold tracking-tight">
            Terms &amp; Conditions
          </h1>
          <p className="text-sm text-muted-foreground">
            Effective date: {CURRENT_TERMS_EFFECTIVE_DATE}
          </p>
        </header>

        <section className="space-y-3 text-sm leading-relaxed text-muted-foreground">
          <h2 className="text-lg font-semibold text-foreground">
            1. Acceptance of Terms
          </h2>
          <p>
            By accessing or using Growbiz10xSEO (including its web dashboard and
            MCP integrations), you agree to be bound by these Terms &amp;
            Conditions and our{" "}
            <Link
              to="/privacy"
              className="text-foreground underline underline-offset-4"
            >
              Privacy Policy
            </Link>
            .
          </p>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-muted-foreground">
          <h2 className="text-lg font-semibold text-foreground">
            2. Acceptable Use
          </h2>
          <ul className="list-disc space-y-1 pl-5">
            <li>
              Use Growbiz10xSEO only for lawful SEO research, auditing, and
              analytics on websites you own or are authorized to analyze.
            </li>
            <li>
              Do not attempt to bypass rate limits, scrape our service
              automatically, probe internal networks, or abuse third-party API
              quotas.
            </li>
            <li>
              Keep your account credentials and API keys confidential. You are
              responsible for activity performed under your account.
            </li>
          </ul>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-muted-foreground">
          <h2 className="text-lg font-semibold text-foreground">
            3. Third-Party Services &amp; Estimates
          </h2>
          <p>
            SEO metrics, search volumes, backlink counts, and AI visibility
            outputs rely on third-party providers and automated crawlers. All
            metrics and recommendations are informational estimates provided
            &ldquo;as is&rdquo; without guarantee of specific search engine
            rankings or traffic outcomes.
          </p>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-muted-foreground">
          <h2 className="text-lg font-semibold text-foreground">
            4. Service Availability &amp; Termination
          </h2>
          <p>
            We may modify, rate-limit, suspend, or discontinue features or
            access at any time to protect platform stability, security, or API
            usage limits.
          </p>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-muted-foreground">
          <h2 className="text-lg font-semibold text-foreground">5. Contact</h2>
          <p>
            For questions regarding these Terms, contact{" "}
            <a
              href={`mailto:${SUPPORT_EMAIL}`}
              className="text-foreground underline underline-offset-4"
            >
              {SUPPORT_EMAIL}
            </a>
            .
          </p>
        </section>

        <footer className="flex items-center justify-between border-t border-border pt-6 text-sm text-muted-foreground">
          <Link to="/" className="underline underline-offset-4 hover:text-foreground">
            Back to Growbiz10xSEO
          </Link>
          <Link
            to="/privacy"
            className="underline underline-offset-4 hover:text-foreground"
          >
            Privacy Policy
          </Link>
        </footer>
      </div>
    </div>
  );
}
