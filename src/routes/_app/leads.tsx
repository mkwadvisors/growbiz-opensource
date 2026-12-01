import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Download,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { CopyButton } from "@/client/components/CopyButton";
import { PageHeader } from "@/client/components/PageHeader";
import { Badge } from "@/client/components/ui/badge";
import { Button } from "@/client/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/client/components/ui/card";
import { Input } from "@/client/components/ui/input";
import { pageHead } from "@/client/lib/pageHead";
import {
  getLeadMagnetDashboard,
  type LeadWithChecks,
} from "@/serverFunctions/leadMagnet";

export const Route = createFileRoute("/_app/leads")({
  head: () => pageHead("AI Leads"),
  component: LeadsPage,
});

function csvEscape(value: string | number | null | undefined): string {
  const str = value == null ? "" : String(value);
  if (/[",\r\n]/.test(str)) return `"${str.replaceAll('"', '""')}"`;
  return str;
}

function downloadLeadsCsv(rows: LeadWithChecks[]) {
  const headers = [
    "Name",
    "Email",
    "Source",
    "Website",
    "Checks Used",
    "RAAS Requested",
    "RAAS Notes",
    "Latest Domain Checked",
    "Latest Tool",
    "Latest Summary",
    "Created At",
    "Last Seen At",
  ];
  const lines = [
    headers.join(","),
    ...rows.map(({ lead, checks }) => {
      const latest = checks[0];
      return [
        lead.name,
        lead.email,
        lead.source,
        lead.website ?? "",
        lead.checksUsed,
        lead.raasRequested ? "Yes" : "No",
        lead.raasNotes ?? "",
        latest?.domain ?? "",
        latest?.toolName ?? "",
        latest?.summaryJson ?? "",
        lead.createdAt,
        lead.lastSeenAt,
      ]
        .map(csvEscape)
        .join(",");
    }),
  ];
  const blob = new Blob([lines.join("\n")], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `growbiz10xseo-leads-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function formatSummaryLine(summaryJson: string): string {
  try {
    const parsed = JSON.parse(summaryJson) as Record<string, unknown>;
    return Object.entries(parsed)
      .slice(0, 4)
      .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.length : String(v ?? "—")}`)
      .join(" · ");
  } catch {
    return summaryJson.slice(0, 120);
  }
}

function LeadsPage() {
  const [query, setQuery] = useState("");
  const [sourceFilter, setSourceFilter] = useState<string>("all");
  const [raasOnly, setRaasOnly] = useState(false);
  const [expandedLeadId, setExpandedLeadId] = useState<string | null>(null);

  const dashboardQuery = useQuery({
    queryKey: ["lead-magnet", "dashboard"],
    queryFn: () => getLeadMagnetDashboard(),
  });

  const data = dashboardQuery.data;
  const publicMcpUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/mcp-public`
      : "https://seo.growbiz10x.com/mcp-public";

  const availableSources = useMemo(() => {
    const set = new Set<string>();
    for (const { lead } of data?.leads ?? []) {
      if (lead.source) set.add(lead.source);
    }
    return Array.from(set).sort();
  }, [data?.leads]);

  const filteredLeads = useMemo(() => {
    const list = data?.leads ?? [];
    const q = query.trim().toLowerCase();
    return list.filter(({ lead, checks }) => {
      if (raasOnly && !lead.raasRequested) return false;
      if (sourceFilter !== "all" && lead.source !== sourceFilter) return false;
      if (!q) return true;
      return (
        lead.name.toLowerCase().includes(q) ||
        lead.email.toLowerCase().includes(q) ||
        lead.source.toLowerCase().includes(q) ||
        (lead.website ?? "").toLowerCase().includes(q) ||
        checks.some((c) => c.domain.toLowerCase().includes(q))
      );
    });
  }, [data?.leads, query, sourceFilter, raasOnly]);

  return (
    <div className="h-full overflow-auto px-4 py-4 pb-24 md:px-6 md:py-6 md:pb-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <PageHeader
            title="AI Lead Magnet"
            description="Prospects who connected Growbiz10xSEO from ChatGPT, Claude, or other AI assistants, their saved SEO & AI-visibility findings, and RAAS review requests."
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => void dashboardQuery.refetch()}
              disabled={dashboardQuery.isFetching}
            >
              <RefreshCw
                className={`size-4 ${dashboardQuery.isFetching ? "animate-spin" : ""}`}
              />
              Refresh
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={filteredLeads.length === 0}
              onClick={() => downloadLeadsCsv(filteredLeads)}
            >
              <Download className="size-4" />
              Export CSV
            </Button>
          </div>
        </div>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium">
              Public AI MCP Endpoint (ChatGPT, Claude &amp; MCP Clients)
            </CardTitle>
            <CardDescription>
              Use this URL when configuring your public ChatGPT, Claude, or MCP
              connector. Your private agency MCP remains separate at{" "}
              <code>/mcp</code>.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center justify-between gap-3">
            <code className="rounded-md bg-muted px-2.5 py-1.5 font-mono text-xs">
              {publicMcpUrl}
            </code>
            <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
              {data ? (
                <>
                  <span>
                    Cap: {data.limits.maxChecksPerEmail}/email ·{" "}
                    {data.limits.maxChecksPerIp}/IP ·{" "}
                    {data.limits.dailyGlobalCap}/day
                  </span>
                  <Badge
                    variant={
                      data.limits.webhookConfigured ? "default" : "secondary"
                    }
                  >
                    {data.limits.webhookConfigured
                      ? "Webhook active"
                      : "Webhook not set"}
                  </Badge>
                </>
              ) : null}
              <CopyButton
                value={publicMcpUrl}
                label="Copy MCP URL"
                successMessage="Public MCP URL copied"
                size="sm"
              />
            </div>
          </CardContent>
        </Card>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Total Leads</CardDescription>
              <CardTitle className="text-2xl">
                {data?.stats.totalLeads ?? "—"}
              </CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Total Checks Saved</CardDescription>
              <CardTitle className="text-2xl">
                {data?.stats.totalChecks ?? "—"}
              </CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>RAAS Requests</CardDescription>
              <CardTitle className="text-2xl">
                {data?.stats.raasRequests ?? "—"}
              </CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Paid Checks Today</CardDescription>
              <CardTitle className="text-2xl">
                {data
                  ? `${data.stats.paidChecksToday} / ${data.limits.dailyGlobalCap}`
                  : "—"}
              </CardTitle>
            </CardHeader>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle>Captured Leads ({filteredLeads.length})</CardTitle>
                <CardDescription>
                  Click any lead to inspect their saved SEO, backlink, keyword,
                  and AI-visibility check data.
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filter name, email, source, or domain..."
                  className="w-64"
                />
                {availableSources.length > 0 ? (
                  <div className="flex items-center gap-1">
                    <Button
                      variant={sourceFilter === "all" ? "default" : "outline"}
                      size="sm"
                      onClick={() => setSourceFilter("all")}
                    >
                      All sources
                    </Button>
                    {availableSources.map((src) => (
                      <Button
                        key={src}
                        variant={sourceFilter === src ? "default" : "outline"}
                        size="sm"
                        onClick={() => setSourceFilter(src)}
                      >
                        {src}
                      </Button>
                    ))}
                  </div>
                ) : null}
                <Button
                  variant={raasOnly ? "default" : "outline"}
                  size="sm"
                  onClick={() => setRaasOnly((prev) => !prev)}
                >
                  <Sparkles className="size-4" />
                  RAAS only
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {dashboardQuery.isPending ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                Loading leads...
              </p>
            ) : filteredLeads.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                No leads captured yet. Connect{" "}
                <code>{publicMcpUrl}</code> in ChatGPT to test the lead flow.
              </p>
            ) : (
              <div className="divide-y divide-border rounded-lg border border-border">
                {filteredLeads.map(({ lead, checks }) => {
                  const isOpen = expandedLeadId === lead.id;
                  return (
                    <div key={lead.id} className="bg-card">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedLeadId(isOpen ? null : lead.id)
                        }
                        className="flex w-full items-center justify-between gap-4 px-4 py-3 text-left transition-colors hover:bg-muted/40"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          {isOpen ? (
                            <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
                          ) : (
                            <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                          )}
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-medium text-foreground">
                                {lead.name}
                              </span>
                              <span className="text-xs text-muted-foreground">
                                {lead.email}
                              </span>
                              <Badge variant="outline">{lead.source}</Badge>
                              {lead.raasRequested ? (
                                <Badge variant="default">RAAS Requested</Badge>
                              ) : null}
                            </div>
                            <p className="mt-0.5 truncate text-xs text-muted-foreground">
                              {lead.website ?? "No website provided"} ·{" "}
                              {checks.length} check
                              {checks.length === 1 ? "" : "s"} · Last active{" "}
                              {new Date(lead.lastSeenAt).toLocaleString()}
                            </p>
                          </div>
                        </div>
                        <Badge variant="secondary">
                          {lead.checksUsed} used
                        </Badge>
                      </button>

                      {isOpen ? (
                        <div className="space-y-3 border-t border-border bg-muted/20 px-4 py-4">
                          {lead.raasNotes ? (
                            <div className="rounded-md border border-primary/30 bg-primary/5 p-3 text-xs">
                              <span className="font-semibold text-foreground">
                                RAAS Request Notes:
                              </span>{" "}
                              <span className="text-muted-foreground">
                                {lead.raasNotes}
                              </span>
                            </div>
                          ) : null}

                          {checks.length === 0 ? (
                            <p className="text-xs text-muted-foreground">
                              Connected via ChatGPT, no SEO checks run yet.
                            </p>
                          ) : (
                            <div className="space-y-2">
                              {checks.map((check) => (
                                <details
                                  key={check.id}
                                  className="rounded-md border border-border bg-card p-3"
                                >
                                  <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 text-xs">
                                    <span className="font-mono font-medium text-foreground">
                                      {check.toolName} — {check.domain}
                                    </span>
                                    <span className="text-muted-foreground">
                                      {check.cacheHit ? "cached · " : ""}
                                      {new Date(check.createdAt).toLocaleString()}
                                    </span>
                                  </summary>
                                  <p className="mt-2 text-xs text-muted-foreground">
                                    {formatSummaryLine(check.summaryJson)}
                                  </p>
                                  <pre className="mt-2 max-h-72 overflow-auto rounded bg-muted p-2.5 font-mono text-[11px] leading-relaxed">
                                    {(() => {
                                      try {
                                        return JSON.stringify(
                                          JSON.parse(check.resultJson),
                                          null,
                                          2,
                                        );
                                      } catch {
                                        return check.resultJson;
                                      }
                                    })()}
                                  </pre>
                                </details>
                              ))}
                            </div>
                          )}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
