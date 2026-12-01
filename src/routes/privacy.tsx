import { Link, createFileRoute } from "@tanstack/react-router";
import { pageHead } from "@/client/lib/pageHead";
import { SUPPORT_EMAIL } from "@/client/lib/support";
import { CURRENT_TERMS_EFFECTIVE_DATE } from "@/shared/terms";

export const Route = createFileRoute("/privacy")({
  head: () => pageHead("Privacy Policy"),
  component: PrivacyPolicyPage,
});

function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen bg-background px-4 py-12 text-foreground sm:px-6">
      <div className="mx-auto max-w-3xl space-y-8">
        <header className="space-y-2 border-b border-border pb-6">
          <p className="text-sm font-medium text-muted-foreground">
            Growbiz10xSEO
          </p>
          <h1 className="text-3xl font-semibold tracking-tight">
            Privacy Policy
          </h1>
          <p className="text-sm text-muted-foreground">
            Effective date: {CURRENT_TERMS_EFFECTIVE_DATE}
          </p>
        </header>

        <section className="space-y-3 text-sm leading-relaxed text-muted-foreground">
          <h2 className="text-lg font-semibold text-foreground">
            1. Information We Collect
          </h2>
          <p>
            When you use Growbiz10xSEO (including our web application and MCP
            integrations with AI assistants such as ChatGPT, Claude, Cursor, or
            Codex), we may collect:
          </p>
          <ul className="list-disc space-y-1 pl-5">
            <li>
              Account and contact details you provide, such as your name and
              email address.
            </li>
            <li>
              Website URLs, target keywords, competitors, site audit results,
              and SEO reports you submit or generate through the service.
            </li>
            <li>
              Optional third-party integration data (such as Google Search
              Console or Google Analytics metrics) only when you explicitly
              authorize those connections.
            </li>
            <li>
              Basic technical logs (IP address, request timestamps, and error
              diagnostics) needed for security, abuse prevention, and rate
              limiting.
            </li>
          </ul>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-muted-foreground">
          <h2 className="text-lg font-semibold text-foreground">
            2. How We Use Information
          </h2>
          <ul className="list-disc space-y-1 pl-5">
            <li>
              To perform keyword research, technical site audits, backlink and
              competitor analysis, rank tracking, and AI visibility checks.
            </li>
            <li>
              To operate, secure, and prevent abuse of our web application and
              MCP endpoints.
            </li>
            <li>
              To deliver your requested reports and, where you have opted in or
              requested consultation, to follow up regarding SEO recommendations
              and Growbiz10x services.
            </li>
          </ul>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-muted-foreground">
          <h2 className="text-lg font-semibold text-foreground">
            3. Third-Party Data Providers
          </h2>
          <p>
            To generate SEO metrics and AI summaries, submitted domains and
            search queries may be sent to third-party data and AI providers
            (such as DataForSEO, OpenRouter, or Google APIs when connected by
            you). We do not sell your personal information.
          </p>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-muted-foreground">
          <h2 className="text-lg font-semibold text-foreground">
            4. Data Retention &amp; Deletion
          </h2>
          <p>
            We retain project and report data while your account or workspace
            remains active, or as needed to provide the service. You may request
            access to, correction of, or deletion of your personal data at any
            time by emailing{" "}
            <a
              href={`mailto:${SUPPORT_EMAIL}`}
              className="text-foreground underline underline-offset-4"
            >
              {SUPPORT_EMAIL}
            </a>
            .
          </p>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-muted-foreground">
          <h2 className="text-lg font-semibold text-foreground">5. Contact</h2>
          <p>
            Questions about this Privacy Policy can be directed to{" "}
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
            to="/terms-and-conditions"
            className="underline underline-offset-4 hover:text-foreground"
          >
            Terms &amp; Conditions
          </Link>
        </footer>
      </div>
    </div>
  );
}
