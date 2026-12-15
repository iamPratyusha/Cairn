import Link from "next/link";
import { ArrowUpRight, Lock, ShieldCheck, Timer } from "lucide-react";

import { AppHeader } from "@/components/app-header";
import { Button } from "@/components/ui/button";

const WORKFLOW_STEPS = [
  {
    number: "1",
    title: "Add the agreement",
    body: "Upload a PDF or DOCX contract, or paste your signed SOW.",
  },
  {
    number: "2",
    title: "Paste the request",
    body: "Drop in the client message and pick a reply tone.",
  },
  {
    number: "3",
    title: "Review and reply",
    body: "Get a scope verdict, cited clause, hour estimate, and draft reply.",
  },
] as const;

const TRUST_ITEMS = [
  {
    icon: Lock,
    iconTone: "text-[var(--brand)]",
    title: "Encrypted in transit",
    body: "Encrypted connections with no public sharing links.",
  },
  {
    icon: Timer,
    iconTone: "text-[var(--warning)]",
    title: "Auto-deleted in 24h",
    body: "Server records expire in 24 hours; saved history stays local.",
  },
  {
    icon: ShieldCheck,
    iconTone: "text-[var(--success)]",
    title: "Never used for training",
    body: "Checked on demand and never used to train models.",
  },
] as const;

export default function LandingPage() {
  return (
    <div className="min-h-dvh bg-background text-foreground">
      <AppHeader />

      <main>
        <section className="mx-auto max-w-6xl px-4 pb-16 pt-12 sm:px-6 sm:pb-20 sm:pt-16 lg:px-8 lg:pb-24 lg:pt-20">
          <div className="grid items-start gap-10 lg:grid-cols-[1.05fr_0.95fr] lg:gap-12">
            <div className="min-w-0 animate-hero">
              <h1 className="font-display text-[clamp(2.5rem,5.2vw,4.25rem)] font-bold leading-[1.03] tracking-[-0.03em] text-foreground">
                Stop giving away
                <br />
                the work.
              </h1>
              <p className="mt-5 max-w-lg text-base leading-7 text-muted-foreground sm:text-lg">
                Compare any client request against your signed agreement. Get an hour estimate and
                a ready-to-send reply in seconds.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Button asChild size="lg" className="group font-display font-semibold">
                  <Link href="/dashboard">
                    Check a request
                    <ArrowUpRight
                      className="h-4 w-4 transition-transform duration-150 ease-[var(--ease-out)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                      aria-hidden="true"
                    />
                  </Link>
                </Button>
                <Button asChild variant="outline" size="lg" className="font-medium">
                  <a href="#how-it-works">How it works</a>
                </Button>
              </div>
            </div>

            <div className="min-w-0 animate-hero-delay">
              <article
                aria-label="Sample scope check"
                className="overflow-hidden rounded-xl border border-border bg-card shadow-xs"
              >
                <div className="flex items-center justify-between gap-3 border-b border-border bg-secondary px-5 py-3">
                  <span className="text-xs font-medium text-muted-foreground">
                    Website SOW vs. Client Email
                  </span>
                  <span className="font-mono text-xs font-medium tabular-nums text-foreground">
                    ~18h extra
                  </span>
                </div>

                <div className="space-y-4 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 rounded-md border border-[var(--destructive-border)] bg-[var(--destructive-soft)] px-2.5 py-1 text-xs font-semibold text-destructive">
                      <span className="h-2 w-2 rounded-full bg-destructive" aria-hidden="true" />
                      Out of scope
                    </span>
                    <span className="text-xs font-semibold text-destructive">High risk</span>
                  </div>

                  <div className="rounded-lg border border-border border-l-2 border-l-destructive bg-secondary/50 p-3.5">
                    <p className="mb-1 text-xs font-medium text-muted-foreground">
                      Agreement clause
                    </p>
                    <p className="text-sm leading-6 text-foreground">
                      &ldquo;Section 2.1: Five-page marketing site; portal &amp; user accounts
                      excluded.&rdquo;
                    </p>
                  </div>

                  <div className="border-t border-border pt-3.5">
                    <p className="mb-1 text-xs font-medium text-muted-foreground">
                      Suggested reply (formal)
                    </p>
                    <p className="text-sm leading-6 text-muted-foreground">
                      &ldquo;Under Section 2.1, portal features are outside our current scope (~18h
                      extra). Happy to send a change order.&rdquo;
                    </p>
                  </div>
                </div>
              </article>
            </div>
          </div>
        </section>

        <section id="how-it-works" className="border-y border-border bg-secondary">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
            <div className="mb-10 flex flex-col justify-between gap-4 md:flex-row md:items-end">
              <h2 className="max-w-xl font-display text-3xl font-bold leading-tight tracking-[-0.025em] text-foreground sm:text-4xl">
                Less guessing.
                <br />
                Grounded replies.
              </h2>
              <p className="max-w-xs text-sm leading-6 text-muted-foreground">
                Built for freelancers, students, and small teams.
              </p>
            </div>

            <div className="grid gap-6 md:grid-cols-3">
              {WORKFLOW_STEPS.map((step) => (
                <article
                  key={step.number}
                  className="rounded-xl border border-border bg-card p-6"
                >
                  <div className="mb-5 font-mono text-sm font-semibold text-foreground">
                    {step.number}.
                  </div>
                  <h3 className="mb-1.5 font-display text-lg font-bold text-foreground">
                    {step.title}
                  </h3>
                  <p className="text-sm leading-6 text-muted-foreground">{step.body}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
          <div className="flex flex-col items-start justify-between gap-6 rounded-xl border border-border bg-card p-6 sm:p-10 md:flex-row md:items-center">
            <div>
              <h2 className="font-display text-2xl font-bold leading-tight tracking-[-0.025em] text-foreground sm:text-3xl">
                Your scope is worth defending.
              </h2>
              <p className="mt-2 max-w-lg text-sm leading-6 text-muted-foreground sm:text-base">
                Bring your agreement and the next ask. Leave with a verdict and reply.
              </p>
            </div>

            <Button asChild size="lg" className="group shrink-0 font-display font-semibold">
              <Link href="/dashboard">
                Check a request
                <ArrowUpRight
                  className="h-4 w-4 transition-transform duration-150 ease-[var(--ease-out)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                  aria-hidden="true"
                />
              </Link>
            </Button>
          </div>
        </section>

        <section className="border-t border-border bg-secondary">
          <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-3 lg:px-8">
            {TRUST_ITEMS.map(({ icon: Icon, iconTone, title, body }) => (
              <div key={title} className="flex items-start gap-3">
                <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${iconTone}`} aria-hidden="true" />
                <div>
                  <h3 className="font-display text-sm font-bold text-foreground">{title}</h3>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">{body}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-background pb-safe-area-4">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-6 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <span className="font-medium text-foreground">Nova AI</span>
          <span>Files stay encrypted and expire after 24 hours.</span>
        </div>
      </footer>
    </div>
  );
}
