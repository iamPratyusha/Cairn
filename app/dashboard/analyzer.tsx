"use client";

import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  Clipboard,
  FileDown,
  LoaderCircle,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { FileUploadCard, type UploadedFile } from "@/components/ui/file-upload-card";
import { Progress } from "@/components/ui/progress";
import { saveHistoryRecord } from "@/lib/history-store";
import { downloadAnalysisPdf } from "@/lib/pdf-export";
import { getOrCreateUserId } from "@/lib/user-id";
import { cn } from "@/lib/utils";

type AnalysisResult = {
  isScopeCreep: boolean;
  riskLevel: "LOW" | "MEDIUM" | "HIGH";
  violatedClause: string;
  analysis: string;
  estimatedExtraHours: number;
  suggestedEmailResponse: string;
};

type ReplyTone = "firm" | "friendly" | "formal";

const TONES: { value: ReplyTone; label: string; hint: string }[] = [
  { value: "firm", label: "Firm", hint: "Direct about boundaries and additional costs." },
  { value: "friendly", label: "Friendly", hint: "Warm and collaborative while staying clear." },
  { value: "formal", label: "Formal", hint: "Businesslike and cites the agreed terms." },
];

const STAGES = [
  "Reading your agreement…",
  "Comparing against the request…",
  "Checking for scope changes…",
  "Drafting your response…",
];

const EXAMPLES = {
  contract:
    "The project includes a responsive marketing website with up to five pages. Copywriting, ongoing content updates, and new integrations are excluded from this engagement.",
  request:
    "Could you also add a customer portal with login, billing history, and a dashboard for the sales team? We would love to have this in the first release.",
};

const CONTRACT_ACCEPT =
  "application/pdf,.pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.docx";

const RISK_STYLES: Record<
  AnalysisResult["riskLevel"],
  {
    label: string;
    progress: number;
    tone: "success" | "warning" | "destructive";
    textClass: string;
    badgeClass: string;
    dotClass: string;
  }
> = {
  LOW: {
    label: "Low",
    progress: 33,
    tone: "success",
    textClass: "text-[var(--success)]",
    badgeClass:
      "border-[var(--success-border)] bg-[var(--success-bg)] text-[var(--success)]",
    dotClass: "bg-[var(--success)]",
  },
  MEDIUM: {
    label: "Medium",
    progress: 66,
    tone: "warning",
    textClass: "text-[var(--warning)]",
    badgeClass:
      "border-[var(--warning-border)] bg-[var(--warning-bg)] text-[var(--warning)]",
    dotClass: "bg-[var(--warning)]",
  },
  HIGH: {
    label: "High",
    progress: 100,
    tone: "destructive",
    textClass: "text-destructive",
    badgeClass:
      "border-[var(--destructive-border)] bg-[var(--destructive-soft)] text-destructive",
    dotClass: "bg-destructive",
  },
};

const FOCUS_RING_CLASS =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

function CompressLinks() {
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <a
        href="https://www.ilovepdf.com/compress_pdf"
        target="_blank"
        rel="noreferrer noopener"
        className={cn(
          "rounded-sm font-medium text-foreground underline underline-offset-2 transition-colors duration-150 hover:text-[var(--brand)]",
          FOCUS_RING_CLASS,
        )}
      >
        iLovePDF
      </a>
      <span>or</span>
      <a
        href="https://www.ihatepdf.cv/compress-pdf"
        target="_blank"
        rel="noreferrer noopener"
        className={cn(
          "rounded-sm font-medium text-foreground underline underline-offset-2 transition-colors duration-150 hover:text-[var(--brand)]",
          FOCUS_RING_CLASS,
        )}
      >
        IHatePDF
      </a>
    </span>
  );
}

export default function Analyzer() {
  const [uploads, setUploads] = useState<UploadedFile[]>([]);
  const file = uploads[0]?.file ?? null;
  const [contractText, setContractText] = useState("");
  const [clientRequest, setClientRequest] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [error, setError] = useState<ReactNode>("");
  const [canRetry, setCanRetry] = useState(false);
  const [copied, setCopied] = useState(false);
  const [tone, setTone] = useState<ReplyTone>("formal");
  const [stageIndex, setStageIndex] = useState(0);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [liveStatus, setLiveStatus] = useState("");

  const resultRef = useRef<HTMLElement | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const scrollTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!loading) {
      setStageIndex(0);
      return;
    }
    const timer = window.setInterval(() => {
      setStageIndex((index) => (index + 1) % STAGES.length);
    }, 2600);
    return () => window.clearInterval(timer);
  }, [loading]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      if (scrollTimerRef.current !== null) {
        window.clearTimeout(scrollTimerRef.current);
      }
    };
  }, []);

  const hasBaseline = Boolean(file || contractText.trim());
  const hasRequest = Boolean(clientRequest.trim());
  const showBaselineError = submitted && !hasBaseline;
  const showRequestError = submitted && !hasRequest;

  const selectedToneIndex = useMemo(
    () => Math.max(0, TONES.findIndex((option) => option.value === tone)),
    [tone],
  );
  const selectedTone = TONES[selectedToneIndex] ?? TONES[2];

  const toneClipInset = useMemo(() => {
    const leftPct = (selectedToneIndex * 100) / TONES.length;
    const rightPct = 100 - ((selectedToneIndex + 1) * 100) / TONES.length;
    return `inset(0 ${rightPct.toFixed(4)}% 0 ${leftPct.toFixed(4)}% round 6px)`;
  }, [selectedToneIndex]);

  const handleFilesChange = (selected: File[]) => {
    setSubmitted(false);
    setResult(null);
    setCopied(false);
    setCanRetry(false);
    const selectedFile = selected[0];
    if (!selectedFile) return;

    const lowerName = selectedFile.name.toLowerCase();
    const isPdf = selectedFile.type === "application/pdf" || lowerName.endsWith(".pdf");
    const isDocx =
      selectedFile.type ===
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
      lowerName.endsWith(".docx");

    if (!isPdf && !isDocx) {
      setUploads([
        { id: `contract-${Date.now()}`, file: selectedFile, progress: 0, status: "error" },
      ]);
      setError("Only PDF or DOCX contracts are supported.");
      return;
    }

    if (selectedFile.size > 10 * 1024 * 1024) {
      setUploads([
        { id: `contract-${Date.now()}`, file: selectedFile, progress: 0, status: "error" },
      ]);
      setError(
        <span>
          That file is over 10 MB. Shrink it with <CompressLinks />.
        </span>,
      );
      return;
    }

    setError("");
    setUploads([{ id: `contract-${Date.now()}`, file: selectedFile, progress: 0, status: "pending" }]);
    setLiveStatus(`Attached ${selectedFile.name}.`);
  };

  const handleFileRemove = (id: string) => {
    setUploads((current) => current.filter((uploaded) => uploaded.id !== id));
    setError("");
    setCanRetry(false);
    setLiveStatus("Removed uploaded agreement file.");
  };

  const loadExample = () => {
    setContractText(EXAMPLES.contract);
    setClientRequest(EXAMPLES.request);
    setUploads([]);
    setError("");
    setCanRetry(false);
    setResult(null);
    setCopied(false);
    setSubmitted(false);
    setLiveStatus("Loaded sample agreement and client request.");
  };

  const handleContractText = (value: string) => {
    setContractText(value);
    setResult(null);
    setCopied(false);
    setCanRetry(false);
    if (error && (file || value.trim()) && clientRequest.trim()) {
      setError("");
    }
  };

  const handleClientRequest = (value: string) => {
    setClientRequest(value);
    setResult(null);
    setCopied(false);
    setCanRetry(false);
    if (error && hasBaseline && value.trim()) {
      setError("");
    }
  };

  const handleAnalyze = async () => {
    setSubmitted(true);
    const activeUpload = uploads[0];
    const usableFile = activeUpload && activeUpload.status !== "error" ? activeUpload.file : null;

    if (!clientRequest.trim() || (!usableFile && !contractText.trim())) {
      setCanRetry(false);
      if (!usableFile && !contractText.trim() && !clientRequest.trim()) {
        setError("Add your agreement and the client request first.");
      } else if (!usableFile && !contractText.trim()) {
        setError("Upload a valid PDF or DOCX, or paste your agreement text.");
      } else {
        setError("Paste the client's new request first.");
      }
      return;
    }

    setError("");
    setCanRetry(false);
    setLoading(true);
    setResult(null);
    setCopied(false);
    setLiveStatus("Checking the request against your agreement.");

    setUploads((current) =>
      current.map((uploaded) => ({ ...uploaded, status: "uploading", progress: 0 })),
    );

    const formData = new FormData();
    if (usableFile) {
      formData.append("contractFile", usableFile);
    }
    formData.append("contractText", usableFile ? "" : contractText);
    formData.append("clientRequest", clientRequest);
    formData.append("tone", tone);
    formData.append("userId", getOrCreateUserId());

    try {
      const response = await fetch("/api/analyze", { method: "POST", body: formData });
      const rawText = await response.text();
      let data: { error?: string } & Partial<AnalysisResult> = {};
      if (rawText) {
        try {
          data = JSON.parse(rawText) as { error?: string } & Partial<AnalysisResult>;
        } catch {
          const err = new Error(
            response.ok
              ? "The analysis service returned an invalid response. Please try again."
              : `Analysis service error (HTTP ${response.status}). Please try again.`,
          ) as Error & { status?: number };
          err.status = response.status;
          throw err;
        }
      }
      if (!response.ok) {
        const err = new Error(
          data.error || `Analysis failed (HTTP ${response.status}).`,
        ) as Error & { status?: number };
        err.status = response.status;
        throw err;
      }
      const analysis = data as AnalysisResult;
      setResult(analysis);
      setUploads((current) =>
        current.map((uploaded) => ({ ...uploaded, progress: 100, status: "completed" })),
      );

      saveHistoryRecord({
        id:
          typeof crypto !== "undefined" && "randomUUID" in crypto
            ? crypto.randomUUID()
            : `h-${Date.now()}`,
        timestamp: new Date().toISOString(),
        tone,
        clientRequest,
        isScopeCreep: analysis.isScopeCreep,
        riskLevel: analysis.riskLevel,
        violatedClause: analysis.violatedClause,
        analysis: analysis.analysis,
        estimatedExtraHours: analysis.estimatedExtraHours,
        suggestedEmailResponse: analysis.suggestedEmailResponse,
      });
      window.dispatchEvent(new Event("nova-history-change"));

      setLiveStatus(
        `Scope check complete. ${
          analysis.isScopeCreep ? "Out of scope" : "Within scope"
        }, ${analysis.riskLevel.toLowerCase()} risk.`,
      );

      if (scrollTimerRef.current !== null) {
        window.clearTimeout(scrollTimerRef.current);
      }
      scrollTimerRef.current = window.setTimeout(() => {
        resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
        resultRef.current?.focus({ preventScroll: true });
        scrollTimerRef.current = null;
      }, 120);
    } catch (requestError) {
      const status =
        requestError instanceof Error && "status" in requestError
          ? (requestError as { status?: number }).status
          : undefined;
      const isFileError = Boolean(usableFile && status && (status === 400 || status === 413 || status === 415 || status === 422));
      setUploads((current) =>
        current.map((uploaded) => ({
          ...uploaded,
          status: isFileError ? "error" : "pending",
          progress: 0,
        })),
      );
      setCanRetry(!isFileError);
      const message =
        requestError instanceof Error
          ? requestError.message
          : "Could not connect to the analysis service.";
      setError(message);
      setLiveStatus(`Analysis failed: ${message}`);
    } finally {
      setLoading(false);
    }
  };

  const copyResponse = async () => {
    if (!result) return;
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error("Clipboard unavailable");
      }
      await navigator.clipboard.writeText(result.suggestedEmailResponse);
      setCopied(true);
      setLiveStatus("Reply copied to clipboard.");
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopied(false);
        copyTimerRef.current = null;
      }, 2000);
    } catch {
      setCopied(false);
      setError("Could not copy automatically. Select and copy the draft reply below.");
      setLiveStatus("Copy failed. Please copy the draft reply manually.");
    }
  };

  const downloadPdf = async () => {
    if (!result || pdfBusy) return;
    setPdfBusy(true);
    try {
      await downloadAnalysisPdf(result, clientRequest);
      setLiveStatus("PDF summary downloaded.");
    } catch {
      setError("Could not build the PDF. Try again.");
      setLiveStatus("Could not build the PDF.");
    } finally {
      setPdfBusy(false);
    }
  };

  const resultSummary = useMemo(() => {
    if (!result) return null;
    return {
      scopeStatus: result.isScopeCreep ? "Out of scope" : "Within scope",
      riskStyle: RISK_STYLES[result.riskLevel],
    };
  }, [result]);

  const agreementDescribedBy = [
    "agreement-status",
    showBaselineError ? "agreement-error" : null,
  ]
    .filter(Boolean)
    .join(" ");

  const requestDescribedBy = [
    "request-status",
    showRequestError ? "request-error" : null,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <>
      <div className="sr-only" role="status" aria-live="polite">
        {liveStatus}
      </div>

      <header className="max-w-2xl">
        <h1 className="font-display text-3xl font-bold tracking-[-0.025em] text-foreground md:text-4xl">
          Is this extra work?
        </h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground sm:text-base">
          Compare a client ask against your signed agreement. Files stay encrypted and expire after
          24 hours.
        </p>
      </header>

      <section className="mt-6 grid gap-6 lg:grid-cols-[1.05fr_0.95fr]">
        <div className="flex flex-col rounded-xl border border-border bg-card p-6 shadow-xs md:p-7">
          <FileUploadCard
            files={uploads}
            onFilesChange={handleFilesChange}
            onFileRemove={handleFileRemove}
            title="Agreement"
            description="Upload the signed PDF or DOCX your client approved"
            dropHint="Drop contract here, or click to browse"
            sizeHint="PDF or DOCX up to 10 MB"
            accept={CONTRACT_ACCEPT}
            multiple={false}
          >
            <p className="mt-2.5 text-xs text-muted-foreground">
              Large PDF? Compress with <CompressLinks />.
            </p>
          </FileUploadCard>

          <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
            <span className="h-px flex-1 bg-border" />
            <span>or paste text</span>
            <span className="h-px flex-1 bg-border" />
          </div>

          {file && uploads[0]?.status !== "error" && (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-secondary px-3.5 py-2.5 text-xs text-foreground">
              <span className="min-w-0 truncate">
                Using <span className="font-semibold">{file.name}</span> instead of pasted text.
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => uploads[0] && handleFileRemove(uploads[0].id)}
                className="h-8 shrink-0 gap-1 px-2.5 text-xs"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                Remove
              </Button>
            </div>
          )}

          <label htmlFor="agreement-text" className="sr-only">
            Agreement text
          </label>
          <textarea
            id="agreement-text"
            value={contractText}
            onChange={(event) => handleContractText(event.target.value)}
            disabled={Boolean(file && uploads[0]?.status !== "error")}
            aria-invalid={showBaselineError}
            aria-describedby={agreementDescribedBy}
            rows={7}
            placeholder={
              file && uploads[0]?.status !== "error"
                ? "Uploaded document will be analyzed. Remove the file above to paste text instead."
                : "Paste what you agreed to deliver…"
            }
            className={cn(
              "w-full resize-y rounded-lg border bg-background p-3.5 text-sm leading-6 text-foreground placeholder:text-muted-foreground/70 transition-colors duration-150 disabled:cursor-not-allowed disabled:bg-secondary/60 disabled:opacity-70",
              FOCUS_RING_CLASS,
              showBaselineError
                ? "border-destructive"
                : contractText.trim() && !file
                  ? "border-foreground"
                  : "border-input",
            )}
          />

          <div
            id="agreement-status"
            className="mt-2 flex items-center justify-between gap-3 text-xs"
          >
            <span
              className={
                hasBaseline && uploads[0]?.status !== "error"
                  ? "font-medium text-[var(--success)]"
                  : "text-muted-foreground"
              }
            >
              {file && uploads[0]?.status !== "error"
                ? "Document attached"
                : contractText.trim()
                  ? "Text ready"
                  : "Attach a file or paste agreement text"}
            </span>
            <span className="font-mono tabular-nums text-muted-foreground">
              {contractText.length} chars
            </span>
          </div>

          {showBaselineError && (
            <p id="agreement-error" role="alert" className="mt-2 text-xs font-medium text-destructive">
              Upload a valid agreement file or paste your agreement text.
            </p>
          )}
        </div>

        <div className="flex flex-col rounded-xl border border-border bg-card p-6 shadow-xs md:p-7">
          <div className="mb-4">
            <h2 className="font-display text-lg font-bold tracking-tight text-foreground">
              Client request
            </h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Paste the new ask exactly as the client sent it
            </p>
          </div>

          <label htmlFor="client-request" className="sr-only">
            Client request
          </label>
          <textarea
            id="client-request"
            value={clientRequest}
            onChange={(event) => handleClientRequest(event.target.value)}
            aria-invalid={showRequestError}
            aria-describedby={requestDescribedBy}
            rows={9}
            placeholder="Paste the client's message here…"
            className={cn(
              "min-h-48 w-full flex-1 resize-y rounded-lg border bg-background p-3.5 text-sm leading-6 text-foreground placeholder:text-muted-foreground/70 transition-colors duration-150",
              FOCUS_RING_CLASS,
              showRequestError
                ? "border-destructive"
                : hasRequest
                  ? "border-foreground"
                  : "border-input",
            )}
          />

          <div
            id="request-status"
            className="mt-2 flex items-center justify-between gap-3 text-xs"
          >
            <span
              className={hasRequest ? "font-medium text-[var(--success)]" : "text-muted-foreground"}
            >
              {hasRequest ? "Request ready" : "Waiting for request"}
            </span>
            <span className="font-mono tabular-nums text-muted-foreground">
              {clientRequest.length} chars
            </span>
          </div>

          {showRequestError && (
            <p id="request-error" role="alert" className="mt-2 text-xs font-medium text-destructive">
              Paste the client&apos;s new request to check.
            </p>
          )}

          <div className="mt-5">
            <div
              id="tone-group-label"
              className="mb-2 text-xs font-medium text-foreground"
            >
              Reply tone
            </div>

            <div className="relative rounded-lg border border-border bg-secondary p-1">
              <div
                className="grid grid-cols-3"
                role="group"
                aria-labelledby="tone-group-label"
              >
                {TONES.map((option) => {
                  const active = tone === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setTone(option.value)}
                      aria-pressed={active}
                      className={cn(
                        "min-h-9 cursor-pointer rounded-md px-2.5 py-1.5 font-display text-xs font-semibold text-muted-foreground transition-colors duration-150 hover:text-foreground",
                        FOCUS_RING_CLASS,
                      )}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>

              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-1 grid grid-cols-3 rounded-md bg-primary text-primary-foreground shadow-xs transition-[clip-path] duration-200 ease-[var(--ease-in-out)]"
                style={{ clipPath: toneClipInset }}
              >
                {TONES.map((option) => (
                  <span
                    key={option.value}
                    className="flex min-h-9 items-center justify-center px-2.5 py-1.5 font-display text-xs font-semibold"
                  >
                    {option.label}
                  </span>
                ))}
              </div>
            </div>

            <p className="mt-2 text-xs leading-5 text-muted-foreground">{selectedTone.hint}</p>
          </div>

          <Button
            type="button"
            onClick={handleAnalyze}
            disabled={loading}
            size="lg"
            className="mt-5 w-full font-display font-semibold"
          >
            {loading ? (
              <>
                <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>{STAGES[stageIndex]}</span>
              </>
            ) : (
              <span>Check request</span>
            )}
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={loadExample}
            className="mt-2 self-center text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground"
          >
            Try an example
          </Button>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          aria-live="assertive"
          className="animate-reveal mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--destructive-border)] bg-[var(--destructive-soft)] px-4 py-3 text-sm leading-6 text-destructive"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-1 h-4 w-4 shrink-0" aria-hidden="true" />
            <div className="font-medium">{error}</div>
          </div>
          {canRetry && !loading && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleAnalyze}
              className="shrink-0 gap-1.5 border-[var(--destructive-border)] bg-card text-destructive hover:bg-card"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Retry
            </Button>
          )}
        </div>
      )}

      {loading && !result && (
        <section
          aria-hidden="true"
          className="mt-8 rounded-xl border border-border bg-card p-6 shadow-xs md:p-8"
        >
          <div className="flex flex-col gap-5 border-b border-border pb-6 md:flex-row md:items-center md:justify-between">
            <div className="flex items-center gap-4">
              <div className="h-9 w-9 animate-pulse rounded-full bg-secondary" />
              <div className="h-7 w-44 animate-pulse rounded-md bg-secondary" />
            </div>
            <div className="flex items-center gap-8">
              <div className="h-11 w-24 animate-pulse rounded-md bg-secondary" />
              <div className="h-11 w-20 animate-pulse rounded-md bg-secondary" />
            </div>
          </div>
          <div className="mt-6 grid gap-5 md:grid-cols-2">
            <div className="h-28 animate-pulse rounded-md bg-secondary" />
            <div className="h-28 animate-pulse rounded-md bg-secondary" />
          </div>
          <div className="mt-6 h-40 animate-pulse rounded-md bg-secondary" />
          <p className="mt-4 text-xs font-medium text-muted-foreground">{STAGES[stageIndex]}</p>
        </section>
      )}

      {result && resultSummary && (
        <section
          ref={resultRef}
          tabIndex={-1}
          aria-labelledby="result-heading"
          className={cn(
            "animate-reveal mt-8 scroll-mt-6 rounded-xl border border-border bg-card p-6 shadow-xs md:p-8",
            FOCUS_RING_CLASS,
          )}
        >
          <div className="flex flex-col gap-5 border-b border-border pb-6 md:flex-row md:items-center md:justify-between">
            <div className="flex items-center gap-3.5">
              {result.isScopeCreep ? (
                <ShieldAlert className="h-8 w-8 shrink-0 text-destructive" aria-hidden="true" />
              ) : (
                <ShieldCheck
                  className="h-8 w-8 shrink-0 text-[var(--success)]"
                  aria-hidden="true"
                />
              )}
              <h2
                id="result-heading"
                className={cn(
                  "font-display text-2xl font-bold tracking-tight sm:text-3xl",
                  result.isScopeCreep ? "text-destructive" : "text-[var(--success)]",
                )}
              >
                {resultSummary.scopeStatus}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-6 sm:gap-8">
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold",
                      resultSummary.riskStyle.badgeClass,
                    )}
                  >
                    <span
                      className={cn("h-2 w-2 rounded-full", resultSummary.riskStyle.dotClass)}
                      aria-hidden="true"
                    />
                    <span>{resultSummary.riskStyle.label} risk</span>
                  </span>
                </div>
                <Progress
                  value={resultSummary.riskStyle.progress}
                  tone={resultSummary.riskStyle.tone}
                  aria-label={`Risk level ${resultSummary.riskStyle.label}`}
                  className="mt-2 h-1.5 w-28"
                />
              </div>

              <div>
                <div className="font-mono text-2xl font-semibold tabular-nums text-foreground sm:text-3xl">
                  {result.estimatedExtraHours}h
                </div>
                <div className="mt-0.5 text-xs text-muted-foreground">Estimated extra</div>
              </div>
            </div>
          </div>

          <div className="mt-6 grid gap-5 md:grid-cols-2">
            <div>
              <h3 className="mb-2 text-xs font-semibold text-muted-foreground">
                Matching clause
              </h3>
              <p
                className={cn(
                  "rounded-lg border border-border border-l-2 bg-background p-4 text-sm leading-6 text-foreground",
                  result.isScopeCreep ? "border-l-destructive" : "border-l-[var(--success)]",
                )}
              >
                {result.violatedClause}
              </p>
            </div>
            <div>
              <h3 className="mb-2 text-xs font-semibold text-muted-foreground">Assessment</h3>
              <p className="rounded-lg border border-border border-l-2 border-l-[var(--brand)] bg-background p-4 text-sm leading-6 text-foreground">
                {result.analysis}
              </p>
            </div>
          </div>

          <div className="mt-6">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-xs font-semibold text-muted-foreground">
                Draft reply ({selectedTone.label.toLowerCase()})
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={downloadPdf}
                  disabled={pdfBusy}
                  className="min-h-9 gap-1.5 text-xs font-semibold"
                >
                  <FileDown className="h-4 w-4" aria-hidden="true" />
                  <span>{pdfBusy ? "Building PDF…" : "Download PDF"}</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={copyResponse}
                  className="min-h-9 gap-1.5 text-xs font-semibold"
                >
                  {copied ? (
                    <Check className="h-4 w-4 text-[var(--success)]" aria-hidden="true" />
                  ) : (
                    <Clipboard className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>{copied ? "Copied" : "Copy reply"}</span>
                </Button>
              </div>
            </div>
            <p className="whitespace-pre-wrap rounded-lg border border-border bg-background p-5 text-sm leading-7 text-foreground">
              {result.suggestedEmailResponse}
            </p>
          </div>
        </section>
      )}
    </>
  );
}
