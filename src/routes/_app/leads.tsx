import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Download,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/client/components/ui/dialog";
import { Input } from "@/client/components/ui/input";
import { Label } from "@/client/components/ui/label";
import { pageHead } from "@/client/lib/pageHead";
import {
  deleteLeadRecords,
  getLeadMagnetDashboard,
  resetLeadLimits,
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
    "Deep Checks Used",
    "Total Checks Used",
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
    ...rows.map(({ lead, checks, paidChecksUsed }) => {
      const latest = checks[0];
      return [
        lead.name,
        lead.email,
        lead.source,
        lead.website ?? "",
        paidChecksUsed,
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

type DeleteDialogState = {
  leadIds: string[];
  title: string;
  description: string;
  requiredPhrase: string;
} | null;

function LeadsPage() {
  const queryClient = useQueryClient();
  const [query, setQuery] = useState("");
  const [sourceFilter, setSourceFilter] = useState<string>("all");
  const [raasOnly, setRaasOnly] = useState(false);
  const [expandedLeadId, setExpandedLeadId] = useState<string | null>(null);
  const [confirmResetBulk, setConfirmResetBulk] = useState(false);
  const [deleteDialog, setDeleteDialog] = useState<DeleteDialogState>(null);
  const [deleteConfirmInput, setDeleteConfirmInput] = useState("");

  const dashboardQuery = useQuery({
    queryKey: ["lead-magnet", "dashboard"],
    queryFn: () => getLeadMagnetDashboard(),
  });

  const resetMutation = useMutation({
    mutationFn: (leadIds: string[]) => resetLeadLimits({ data: { leadIds } }),
    onSuccess: ({ resetCount }) => {
      setConfirmResetBulk(false);
      toast.success(
        `Reset limits for ${resetCount} lead${resetCount === 1 ? "" : "s"} (saved check history kept).`,
      );
      void queryClient.invalidateQueries({
        queryKey: ["lead-magnet", "dashboard"],
      });
    },
    onError: () => {
      toast.error("Could not reset lead limits. Please try again.");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (leadIds: string[]) => deleteLeadRecords({ data: { leadIds } }),
    onSuccess: ({ deletedCount }) => {
      setDeleteDialog(null);
      setDeleteConfirmInput("");
      setExpandedLeadId(null);
      toast.success(
        `Deleted ${deletedCount} lead${deletedCount === 1 ? "" : "s"}.`,
      );
      void queryClient.invalidateQueries({
        queryKey: ["lead-magnet", "dashboard"],
      });
    },
    onError: () => {
      toast.error("Could not delete lead(s). Please try again.");
    },
  });

  function openSingleDeleteDialog(lead: LeadWithChecks["lead"]) {
    setDeleteConfirmInput("");
    setDeleteDialog({
      leadIds: [lead.id],
      title: `Delete ${lead.name}?`,
      description: `This permanently deletes ${lead.email}, all saved SEO & AI-visibility checks, and their OAuth session. This action cannot be undone.`,
      requiredPhrase: "DELETE",
    });
  }

  function openBulkDeleteDialog() {
    const count = filteredLeadIds.length;
    setDeleteConfirmInput("");
    setDeleteDialog({
      leadIds: filteredLeadIds,
      title: `Delete ${count} ${filterScopeLabel} lead${count === 1 ? "" : "s"}?`,
      description: `This permanently deletes ${count} matching lead${count === 1 ? "" : "s"}, all of their saved checks, and their active OAuth sessions. This action cannot be undone.`,
      requiredPhrase: count === 1 ? "DELETE" : `DELETE ${count} LEADS`,
    });
  }

  const isMutating = resetMutation.isPending || deleteMutation.isPending;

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

  const filteredLeadIds = useMemo(
    () => filteredLeads.map(({ lead }) => lead.id),
    [filteredLeads],
  );

  const hasActiveFilter =
    sourceFilter !== "all" || raasOnly || query.trim().length > 0;

  const filterScopeLabel = useMemo(() => {
    if (sourceFilter !== "all" && !raasOnly && !query.trim()) {
      return sourceFilter;
    }
    if (hasActiveFilter) return "filtered";
    return "all";
  }, [sourceFilter, raasOnly, query, hasActiveFilter]);

  const maxDeepChecks = data?.limits.maxChecksPerEmail ?? 3;

  return (
    <div className="h-full overflow-auto px-3 py-4 pb-24 sm:px-4 md:px-6 md:py-6 md:pb-8">
      <div className="mx-auto max-w-7xl space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <PageHeader
            title="AI Leads"
            description="Prospects connecting Growbiz10xSEO from Claude, ChatGPT, or other AI assistants — manage limits, inspect scans, and track RAAS requests."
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
          <CardContent className="flex flex-col gap-3 pt-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Public AI MCP
                </span>
                {data ? (
                  <Badge
                    variant={
                      data.limits.webhookConfigured ? "default" : "secondary"
                    }
                    className="text-[11px]"
                  >
                    {data.limits.webhookConfigured
                      ? "Webhook active"
                      : "Webhook not set"}
                  </Badge>
                ) : null}
              </div>
              <code className="block truncate rounded-md bg-muted px-2.5 py-1.5 font-mono text-xs">
                {publicMcpUrl}
              </code>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
              {data ? (
                <span className="text-xs text-muted-foreground">
                  Caps: {data.limits.maxChecksPerEmail}/email ·{" "}
                  {data.limits.maxChecksPerIp}/IP · {data.limits.dailyGlobalCap}
                  /day
                </span>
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

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
          <Card>
            <CardHeader className="p-4 pb-2">
              <CardDescription className="text-xs">Total Leads</CardDescription>
              <CardTitle className="text-xl sm:text-2xl">
                {data?.stats.totalLeads ?? "—"}
              </CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="p-4 pb-2">
              <CardDescription className="text-xs">
                Checks Saved
              </CardDescription>
              <CardTitle className="text-xl sm:text-2xl">
                {data?.stats.totalChecks ?? "—"}
              </CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="p-4 pb-2">
              <CardDescription className="text-xs">
                RAAS Requests
              </CardDescription>
              <CardTitle className="text-xl sm:text-2xl">
                {data?.stats.raasRequests ?? "—"}
              </CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="p-4 pb-2">
              <CardDescription className="text-xs">
                Paid Checks Today
              </CardDescription>
              <CardTitle className="text-xl sm:text-2xl">
                {data
                  ? `${data.stats.paidChecksToday} / ${data.limits.dailyGlobalCap}`
                  : "—"}
              </CardTitle>
            </CardHeader>
          </Card>
        </div>

        <Card>
          <CardHeader className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle>Captured Leads ({filteredLeads.length})</CardTitle>
                <CardDescription>
                  Click a lead to inspect saved checks, or reset limits without
                  losing scan history.
                </CardDescription>
              </div>

              {filteredLeads.length > 0 ? (
                <div className="flex flex-wrap items-center gap-2">
                  {confirmResetBulk ? (
                    <div className="flex items-center gap-1.5 rounded-md border border-border bg-muted/60 px-2 py-1">
                      <span className="text-xs font-medium text-foreground">
                        Reset {filterScopeLabel} ({filteredLeadIds.length})?
                      </span>
                      <Button
                        size="xs"
                        disabled={isMutating}
                        onClick={() => resetMutation.mutate(filteredLeadIds)}
                      >
                        Confirm
                      </Button>
                      <Button
                        size="xs"
                        variant="ghost"
                        disabled={isMutating}
                        onClick={() => setConfirmResetBulk(false)}
                      >
                        Cancel
                      </Button>
                    </div>
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={isMutating}
                      onClick={() => setConfirmResetBulk(true)}
                    >
                      <RotateCcw className="size-3.5" />
                      Reset {filterScopeLabel} limits ({filteredLeadIds.length})
                    </Button>
                  )}

                  <Button
                    variant="outline"
                    size="sm"
                    disabled={isMutating}
                    className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                    onClick={openBulkDeleteDialog}
                  >
                    <Trash2 className="size-3.5" />
                    Delete {filterScopeLabel} ({filteredLeadIds.length})
                  </Button>
                </div>
              ) : null}
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
              <Input
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setConfirmResetBulk(false);
                }}
                placeholder="Search name, email, source, or domain..."
                className="w-full sm:w-64"
              />
              <div className="flex flex-wrap items-center gap-1.5">
                {availableSources.length > 0 ? (
                  <>
                    <Button
                      variant={sourceFilter === "all" ? "default" : "outline"}
                      size="sm"
                      onClick={() => {
                        setSourceFilter("all");
                        setConfirmResetBulk(false);
                      }}
                    >
                      All sources
                    </Button>
                    {availableSources.map((src) => (
                      <Button
                        key={src}
                        variant={sourceFilter === src ? "default" : "outline"}
                        size="sm"
                        onClick={() => {
                          setSourceFilter(src);
                          setConfirmResetBulk(false);
                        }}
                      >
                        {src}
                      </Button>
                    ))}
                  </>
                ) : null}
                <Button
                  variant={raasOnly ? "default" : "outline"}
                  size="sm"
                  onClick={() => {
                    setRaasOnly((prev) => !prev);
                    setConfirmResetBulk(false);
                  }}
                >
                  <Sparkles className="size-3.5" />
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
                {hasActiveFilter ? (
                  "No leads match the current filters."
                ) : (
                  <>
                    No leads captured yet. Connect <code>{publicMcpUrl}</code>{" "}
                    in Claude or ChatGPT to test the lead flow.
                  </>
                )}
              </p>
            ) : (
              <div className="divide-y divide-border rounded-lg border border-border">
                {filteredLeads.map(({ lead, checks, paidChecksUsed }) => {
                  const isOpen = expandedLeadId === lead.id;
                  const quotaMaxed = paidChecksUsed >= maxDeepChecks;

                  return (
                    <div key={lead.id} className="bg-card">
                      <div className="flex flex-col gap-3 px-3 py-3 transition-colors hover:bg-muted/30 sm:flex-row sm:items-center sm:justify-between sm:px-4">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedLeadId(isOpen ? null : lead.id)
                          }
                          className="flex min-w-0 flex-1 items-start gap-2.5 text-left sm:items-center"
                        >
                          {isOpen ? (
                            <ChevronDown className="mt-0.5 size-4 shrink-0 text-muted-foreground sm:mt-0" />
                          ) : (
                            <ChevronRight className="mt-0.5 size-4 shrink-0 text-muted-foreground sm:mt-0" />
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-medium text-foreground">
                                {lead.name}
                              </span>
                              <span className="truncate text-xs text-muted-foreground">
                                {lead.email}
                              </span>
                              <Badge variant="outline" className="text-[11px]">
                                {lead.source}
                              </Badge>
                              {lead.raasRequested ? (
                                <Badge
                                  variant="default"
                                  className="text-[11px]"
                                >
                                  RAAS Requested
                                </Badge>
                              ) : null}
                            </div>
                            <p className="mt-0.5 truncate text-xs text-muted-foreground">
                              {lead.website ?? "No website"} · {checks.length}{" "}
                              saved ·{" "}
                              {new Date(lead.lastSeenAt).toLocaleString()}
                            </p>
                          </div>
                        </button>

                        <div className="flex flex-wrap items-center justify-between gap-2 pl-6 sm:justify-end sm:pl-0">
                          <Badge
                            variant={quotaMaxed ? "destructive" : "secondary"}
                            className="text-[11px]"
                          >
                            {paidChecksUsed}/{maxDeepChecks} deep ·{" "}
                            {lead.checksUsed} total
                          </Badge>

                          <div className="flex items-center gap-1.5">
                            <Button
                              type="button"
                              variant="outline"
                              size="xs"
                              disabled={
                                isMutating ||
                                (paidChecksUsed === 0 && lead.checksUsed === 0)
                              }
                              title="Reset this lead's deep & preview check limits without deleting saved scan data"
                              onClick={() => resetMutation.mutate([lead.id])}
                            >
                              <RotateCcw className="size-3" />
                              Reset limit
                            </Button>

                            <Button
                              type="button"
                              variant="ghost"
                              size="xs"
                              disabled={isMutating}
                              title="Delete lead and all saved checks"
                              aria-label={`Delete ${lead.email}`}
                              className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                              onClick={() => openSingleDeleteDialog(lead)}
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          </div>
                        </div>
                      </div>

                      {isOpen ? (
                        <div className="space-y-3 border-t border-border bg-muted/20 px-3 py-4 sm:px-4">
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
                              Connected via {lead.source}, no SEO checks run
                              yet.
                            </p>
                          ) : (
                            <div className="space-y-2">
                              {checks.map((check) => (
                                <details
                                  key={check.id}
                                  className="rounded-md border border-border bg-card p-3"
                                >
                                  <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 text-xs">
                                    <span className="break-all font-mono font-medium text-foreground">
                                      {check.toolName} — {check.domain}
                                    </span>
                                    <span className="text-muted-foreground">
                                      {check.cacheHit ? "cached/free · " : ""}
                                      {new Date(
                                        check.createdAt,
                                      ).toLocaleString()}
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

      <Dialog
        open={deleteDialog !== null}
        onOpenChange={(open) => {
          if (!open && !deleteMutation.isPending) {
            setDeleteDialog(null);
            setDeleteConfirmInput("");
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{deleteDialog?.title}</DialogTitle>
            <DialogDescription>{deleteDialog?.description}</DialogDescription>
          </DialogHeader>

          {deleteDialog ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (
                  deleteConfirmInput.trim() === deleteDialog.requiredPhrase &&
                  !deleteMutation.isPending
                ) {
                  deleteMutation.mutate(deleteDialog.leadIds);
                }
              }}
              className="space-y-4"
            >
              <div className="space-y-2">
                <Label htmlFor="delete-confirm-phrase" className="text-xs">
                  Type{" "}
                  <code className="rounded bg-destructive/10 px-1.5 py-0.5 font-mono font-semibold text-destructive">
                    {deleteDialog.requiredPhrase}
                  </code>{" "}
                  to confirm permanent deletion:
                </Label>
                <Input
                  id="delete-confirm-phrase"
                  value={deleteConfirmInput}
                  onChange={(e) => setDeleteConfirmInput(e.target.value)}
                  placeholder={deleteDialog.requiredPhrase}
                  autoComplete="off"
                  autoFocus
                  className="font-mono text-base sm:text-sm"
                />
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={deleteMutation.isPending}
                  onClick={() => {
                    setDeleteDialog(null);
                    setDeleteConfirmInput("");
                  }}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="destructive"
                  disabled={
                    deleteMutation.isPending ||
                    deleteConfirmInput.trim() !== deleteDialog.requiredPhrase
                  }
                >
                  {deleteMutation.isPending
                    ? "Deleting..."
                    : "Permanently Delete"}
                </Button>
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
