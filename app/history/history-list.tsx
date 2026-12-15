"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Check,
  ChevronDown,
  Clipboard,
  FileDown,
  History,
  LoaderCircle,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  clearHistory,
  deleteHistoryRecord,
  loadHistory,
  type HistoryRecord,
} from "@/lib/history-store";
import { downloadAnalysisPdf } from "@/lib/pdf-export";
import { cn } from "@/lib/utils";

type ScopeFilter = "all" | "creep" | "inscope";
type RiskFilter = "all" | "LOW" | "MEDIUM" | "HIGH";

const HISTORY_CHANGE_EVENT = "nova-history-change";

const RISK_META: Record<
  HistoryRecord["riskLevel"],
  { label: string; badgeClass: string }
> = {
  LOW: {
    label: "Low risk",
    badgeClass:
      "border-[var(--success-border)] bg-[var(--success-bg)] text-[var(--success)]",
  },
  MEDIUM: {
    label: "Medium risk",
    badgeClass:
      "border-[var(--warning-border)] bg-[var(--warning-bg)] text-[var(--warning)]",
  },
  HIGH: {
    label: "High risk",
    badgeClass:
      "border-[var(--destructive-border)] bg-[var(--destructive-soft)] text-destructive",
  },
};

function formatDate(iso: string) {
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

function notifyHistoryChange() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(HISTORY_CHANGE_EVENT));
  }
}

export default function HistoryList() {
  const [entries, setEntries] = useState<HistoryRecord[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [scopeFilter, setScopeFilter] = useState<ScopeFilter>("all");
  const [riskFilter, setRiskFilter] = useState<RiskFilter>("all");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmingClear, setConfirmingClear] = useState(false);
  const [pdfBusyIds, setPdfBusyIds] = useState<Record<string, boolean>>({});
  const [itemErrors, setItemErrors] = useState<Record<string, string>>({});
  const [liveStatus, setLiveStatus] = useState("");

  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setEntries(loadHistory());
    setLoaded(true);
  }, []);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const filtered = useMemo(() => {
    return entries.filter((entry) => {
      if (scopeFilter === "creep" && !entry.isScopeCreep) return false;
      if (scopeFilter === "inscope" && entry.isScopeCreep) return false;
      if (riskFilter !== "all" && entry.riskLevel !== riskFilter) return false;
      return true;
    });
  }, [entries, scopeFilter, riskFilter]);

  const clearItemError = (id: string) => {
    setItemErrors((prev) => {
      if (!(id in prev)) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const copyReply = async (entry: HistoryRecord) => {
    clearItemError(entry.id);
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error("Clipboard unavailable");
      }
      await navigator.clipboard.writeText(entry.suggestedEmailResponse);
      setCopiedId(entry.id);
      setLiveStatus("Reply copied to clipboard.");
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedId((current) => (current === entry.id ? null : current));
        copyTimerRef.current = null;
      }, 1800);
    } catch {
      setCopiedId(null);
      setItemErrors((prev) => ({
        ...prev,
        [entry.id]: "Could not copy automatically. Select and copy the reply text above.",
      }));
      setLiveStatus("Copy failed. Please copy the reply manually.");
    }
  };

  const handleDownloadPdf = async (entry: HistoryRecord) => {
    if (pdfBusyIds[entry.id]) return;
    clearItemError(entry.id);
    setPdfBusyIds((prev) => ({ ...prev, [entry.id]: true }));
    try {
      await downloadAnalysisPdf(
        {
          isScopeCreep: entry.isScopeCreep,
          riskLevel: entry.riskLevel,
          violatedClause: entry.violatedClause,
          analysis: entry.analysis,
          estimatedExtraHours: entry.estimatedExtraHours,
          suggestedEmailResponse: entry.suggestedEmailResponse,
        },
        entry.clientRequest,
      );
      setLiveStatus("PDF summary downloaded.");
    } catch {
      setItemErrors((prev) => ({
        ...prev,
        [entry.id]: "Could not generate the PDF. Please try again.",
      }));
      setLiveStatus("Could not generate the PDF. Please try again.");
    } finally {
      setPdfBusyIds((prev) => {
        const next = { ...prev };
        delete next[entry.id];
        return next;
      });
    }
  };

  const handleDelete = (id: string) => {
    const next = deleteHistoryRecord(id);
    setEntries(next);
    if (expanded === id) setExpanded(null);
    clearItemError(id);
    notifyHistoryChange();
    setLiveStatus("Check deleted from history.");
  };

  const handleClearAll = () => {
    clearHistory();
    setEntries([]);
    setExpanded(null);
    setConfirmingClear(false);
    setItemErrors({});
    notifyHistoryChange();
    setLiveStatus("All saved checks cleared.");
  };

  const resetFilters = () => {
    setScopeFilter("all");
    setRiskFilter("all");
    setLiveStatus("Filters reset. Showing all saved checks.");
  };

  const pillClass = (active: boolean) =>
    cn(
      "inline-flex min-h-9 cursor-pointer items-center justify-center rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-[background-color,border-color,color,transform] duration-150 ease-[var(--ease-out)] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
      active
        ? "border-primary bg-primary text-primary-foreground font-semibold"
        : "border-border bg-secondary/50 text-muted-foreground hover:border-[var(--border-strong)] hover:bg-secondary hover:text-foreground",
    );

  const hasActiveFilters = scopeFilter !== "all" || riskFilter !== "all";

  return (
    <div className="mt-6">
      <div className="sr-only" role="status" aria-live="polite">
        {liveStatus}
      </div>

      {!loaded ? (
        <div className="space-y-3" aria-busy="true" aria-label="Loading saved checks">
          <div className="h-20 animate-pulse rounded-xl border border-border bg-card" />
          <div className="h-20 animate-pulse rounded-xl border border-border bg-card" />
        </div>
      ) : entries.length === 0 ? (
        <div className="rounded-xl border border-border bg-card p-8 text-center shadow-xs sm:p-10">
          <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-lg border border-border bg-secondary text-muted-foreground">
            <History size={20} aria-hidden="true" />
          </div>
          <h2 className="font-display text-xl font-bold text-foreground">No past checks yet</h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted-foreground">
            Run your first scope check in the analyzer and the verdict, cited clause, and draft
            reply will appear here.
          </p>
          <div className="mt-6">
            <Button asChild>
              <Link href="/dashboard">Run a scope check</Link>
            </Button>
          </div>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-3.5 shadow-xs sm:p-4">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by scope">
                <button
                  type="button"
                  aria-pressed={scopeFilter === "all"}
                  onClick={() => setScopeFilter("all")}
                  className={pillClass(scopeFilter === "all")}
                >
                  All
                </button>
                <button
                  type="button"
                  aria-pressed={scopeFilter === "creep"}
                  onClick={() => setScopeFilter("creep")}
                  className={pillClass(scopeFilter === "creep")}
                >
                  Out of scope
                </button>
                <button
                  type="button"
                  aria-pressed={scopeFilter === "inscope"}
                  onClick={() => setScopeFilter("inscope")}
                  className={pillClass(scopeFilter === "inscope")}
                >
                  In scope
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by risk">
                <button
                  type="button"
                  aria-pressed={riskFilter === "all"}
                  onClick={() => setRiskFilter("all")}
                  className={pillClass(riskFilter === "all")}
                >
                  Any risk
                </button>
                {(
                  [
                    { value: "LOW", label: "Low" },
                    { value: "MEDIUM", label: "Medium" },
                    { value: "HIGH", label: "High" },
                  ] as const
                ).map((risk) => (
                  <button
                    key={risk.value}
                    type="button"
                    aria-pressed={riskFilter === risk.value}
                    onClick={() =>
                      setRiskFilter(riskFilter === risk.value ? "all" : risk.value)
                    }
                    className={pillClass(riskFilter === risk.value)}
                  >
                    {risk.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {confirmingClear ? (
                <div
                  className="flex flex-wrap items-center gap-2"
                  role="group"
                  aria-label="Confirm clearing history"
                >
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    onClick={handleClearAll}
                  >
                    Confirm clear all
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setConfirmingClear(false)}
                  >
                    Cancel
                  </Button>
                </div>
              ) : (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setConfirmingClear(true)}
                  className="text-muted-foreground hover:text-destructive"
                >
                  <Trash2 size={14} aria-hidden="true" />
                  Clear all
                </Button>
              )}
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <p role="status">
              Showing{" "}
              <span className="font-mono font-medium tabular-nums text-foreground">
                {filtered.length}
              </span>{" "}
              of{" "}
              <span className="font-mono font-medium tabular-nums text-foreground">
                {entries.length}
              </span>{" "}
              {entries.length === 1 ? "check" : "checks"}
            </p>
            {hasActiveFilters && filtered.length > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={resetFilters}
                className="text-muted-foreground"
              >
                <RotateCcw size={13} aria-hidden="true" />
                Reset filters
              </Button>
            )}
          </div>

          {filtered.length === 0 ? (
            <div className="mt-4 rounded-xl border border-border bg-card p-8 text-center shadow-xs">
              <p className="font-display text-base font-bold text-foreground">
                No checks match these filters
              </p>
              <p className="mx-auto mt-1.5 max-w-sm text-sm text-muted-foreground">
                Adjust the scope or risk filter, or reset to view all saved checks.
              </p>
              <Button
                type="button"
                variant="outline"
                size="default"
                onClick={resetFilters}
                className="mt-4"
              >
                <RotateCcw size={15} aria-hidden="true" />
                Reset filters
              </Button>
            </div>
          ) : (
            <ul className="mt-4 space-y-3">
              {filtered.map((entry) => {
                const open = expanded === entry.id;
                const panelId = `history-panel-${entry.id}`;
                const isPdfBusy = Boolean(pdfBusyIds[entry.id]);
                const itemError = itemErrors[entry.id];
                const riskMeta = RISK_META[entry.riskLevel];

                return (
                  <li
                    key={entry.id}
                    className="rounded-xl border border-border bg-card shadow-xs transition-colors duration-150 hover:border-[var(--border-strong)]"
                  >
                    <button
                      type="button"
                      onClick={() => setExpanded(open ? null : entry.id)}
                      aria-expanded={open}
                      aria-controls={panelId}
                      className="flex w-full cursor-pointer items-start justify-between gap-3 rounded-xl p-4 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:items-center sm:p-5"
                    >
                      <div className="flex min-w-0 flex-1 items-start gap-3 sm:items-center">
                        {entry.isScopeCreep ? (
                          <ShieldAlert
                            className="mt-0.5 h-5 w-5 shrink-0 text-destructive sm:mt-0"
                            aria-hidden="true"
                          />
                        ) : (
                          <ShieldCheck
                            className="mt-0.5 h-5 w-5 shrink-0 text-[var(--success)] sm:mt-0"
                            aria-hidden="true"
                          />
                        )}

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={cn(
                                "font-display text-sm font-bold",
                                entry.isScopeCreep ? "text-destructive" : "text-[var(--success)]",
                              )}
                            >
                              {entry.isScopeCreep ? "Out of scope" : "In scope"}
                            </span>
                            <span
                              className={cn(
                                "inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium",
                                riskMeta.badgeClass,
                              )}
                            >
                              {riskMeta.label}
                            </span>
                            <span className="font-mono text-xs font-medium tabular-nums text-muted-foreground">
                              {entry.estimatedExtraHours}h
                            </span>
                          </div>
                          <p className="mt-1.5 truncate text-xs leading-5 text-muted-foreground sm:text-sm">
                            {entry.clientRequest}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2 pt-0.5 sm:pt-0">
                        <time
                          dateTime={entry.timestamp}
                          className="font-mono text-xs tabular-nums text-muted-foreground"
                        >
                          {formatDate(entry.timestamp)}
                        </time>
                        <ChevronDown
                          size={16}
                          aria-hidden="true"
                          className={cn(
                            "text-muted-foreground transition-transform duration-150 ease-[var(--ease-out)]",
                            open && "rotate-180",
                          )}
                        />
                      </div>
                    </button>

                    {open && (
                      <div
                        id={panelId}
                        className="animate-reveal border-t border-border px-4 pt-4 pb-5 sm:px-5"
                      >
                        <h3 className="mb-1.5 text-xs font-semibold text-muted-foreground">
                          Client request
                        </h3>
                        <p className="whitespace-pre-wrap text-sm leading-6 text-foreground">
                          {entry.clientRequest}
                        </p>

                        <div className="mt-4 grid gap-4 md:grid-cols-2">
                          <div>
                            <h3 className="mb-1.5 text-xs font-semibold text-muted-foreground">
                              Matching clause
                            </h3>
                            <p
                              className={cn(
                                "rounded-lg border border-border border-l-2 bg-secondary/50 p-3.5 text-sm leading-6 text-foreground",
                                entry.isScopeCreep
                                  ? "border-l-destructive"
                                  : "border-l-[var(--success)]",
                              )}
                            >
                              {entry.violatedClause}
                            </p>
                          </div>
                          <div>
                            <h3 className="mb-1.5 text-xs font-semibold text-muted-foreground">
                              Assessment
                            </h3>
                            <p className="rounded-lg border border-border border-l-2 border-l-[var(--brand)] bg-secondary/50 p-3.5 text-sm leading-6 text-foreground">
                              {entry.analysis}
                            </p>
                          </div>
                        </div>

                        <h3 className="mb-1.5 mt-4 text-xs font-semibold text-muted-foreground">
                          Draft reply ({entry.tone})
                        </h3>
                        <p className="whitespace-pre-wrap rounded-lg border border-border bg-secondary/40 p-4 text-sm leading-7 text-foreground">
                          {entry.suggestedEmailResponse}
                        </p>

                        {itemError && (
                          <div
                            role="alert"
                            className="mt-3 flex items-center gap-2 rounded-lg border border-[var(--destructive-border)] bg-[var(--destructive-soft)] px-3 py-2 text-xs font-medium text-destructive"
                          >
                            <AlertCircle size={14} className="shrink-0" aria-hidden="true" />
                            <span>{itemError}</span>
                          </div>
                        )}

                        <div className="mt-4 flex flex-wrap items-center gap-2.5">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => copyReply(entry)}
                          >
                            {copiedId === entry.id ? (
                              <Check
                                size={14}
                                className="text-[var(--success)]"
                                aria-hidden="true"
                              />
                            ) : (
                              <Clipboard size={14} aria-hidden="true" />
                            )}
                            {copiedId === entry.id ? "Copied" : "Copy reply"}
                          </Button>

                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={isPdfBusy}
                            onClick={() => handleDownloadPdf(entry)}
                          >
                            {isPdfBusy ? (
                              <LoaderCircle size={14} className="animate-spin" aria-hidden="true" />
                            ) : (
                              <FileDown size={14} aria-hidden="true" />
                            )}
                            {isPdfBusy ? "Exporting…" : "Download PDF"}
                          </Button>

                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => handleDelete(entry.id)}
                            className="ml-auto text-muted-foreground hover:text-destructive"
                          >
                            <Trash2 size={14} aria-hidden="true" />
                            Delete
                          </Button>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
