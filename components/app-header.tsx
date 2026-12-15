"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import ThemeToggle from "@/app/components/ThemeToggle";
import { NovaLogo } from "@/components/logo";
import { historyCount } from "@/lib/history-store";
import { cn } from "@/lib/utils";

const HISTORY_CHANGE_EVENT = "nova-history-change";

export function readHistoryCount(): number {
  if (typeof window === "undefined") return 0;
  return historyCount();
}

function subscribeHistoryCount(onStoreChange: () => void) {
  if (typeof window === "undefined") return () => {};

  const handleStorage = (event: StorageEvent) => {
    if (!event.key || event.key === "nova-history-v1") {
      onStoreChange();
    }
  };

  window.addEventListener("storage", handleStorage);
  window.addEventListener(HISTORY_CHANGE_EVENT, onStoreChange);
  window.addEventListener("focus", onStoreChange);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(HISTORY_CHANGE_EVENT, onStoreChange);
    window.removeEventListener("focus", onStoreChange);
  };
}

function getServerHistoryCount(): number {
  return 0;
}

export interface AppHeaderProps {
  className?: string;
  rightSlot?: React.ReactNode;
}

export function AppHeader({ className, rightSlot }: AppHeaderProps) {
  const pathname = usePathname();
  const count = React.useSyncExternalStore(
    subscribeHistoryCount,
    readHistoryCount,
    getServerHistoryCount,
  );

  React.useEffect(() => {
    window.dispatchEvent(new Event(HISTORY_CHANGE_EVENT));
  }, [pathname]);

  const isAnalyzerActive =
    pathname === "/dashboard" || pathname?.startsWith("/dashboard/");
  const isHistoryActive =
    pathname === "/history" || pathname?.startsWith("/history/");
  const showHistoryLink = count > 0 || isHistoryActive;

  const navLinkClass = (active: boolean) =>
    cn(
      "inline-flex min-h-9 items-center rounded-lg px-2.5 py-1.5 text-xs whitespace-nowrap transition-colors duration-150 sm:px-3 sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
      active
        ? "bg-secondary font-semibold text-foreground"
        : "font-medium text-muted-foreground hover:bg-secondary/70 hover:text-foreground",
    );

  return (
    <header
      className={cn(
        "sticky top-0 z-40 border-b border-border bg-background pt-safe-area-0",
        className,
      )}
    >
      <div className="mx-auto flex min-h-14 max-w-6xl flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-2 sm:px-6 lg:px-8">
        <Link
          href="/"
          aria-label="Nova AI home"
          className="inline-flex min-h-9 shrink-0 items-center rounded-lg py-1 pr-1 transition-opacity duration-150 hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          <NovaLogo markSize={24} textClassName="text-lg sm:text-xl" />
        </Link>

        <nav aria-label="Primary" className="flex items-center gap-1 sm:gap-2">
          <Link
            href="/dashboard"
            aria-current={isAnalyzerActive ? "page" : undefined}
            className={navLinkClass(Boolean(isAnalyzerActive))}
          >
            Analyzer
          </Link>

          {showHistoryLink && (
            <Link
              href="/history"
              aria-current={isHistoryActive ? "page" : undefined}
              className={navLinkClass(Boolean(isHistoryActive))}
            >
              <span>History</span>
              {count > 0 && (
                <span
                  aria-label={`${count} saved`}
                  className="ml-1.5 font-mono text-xs tabular-nums text-muted-foreground"
                >
                  ({count})
                </span>
              )}
            </Link>
          )}

          {rightSlot}

          <div className="pl-1">
            <ThemeToggle />
          </div>
        </nav>
      </div>
    </header>
  );
}

export default AppHeader;
