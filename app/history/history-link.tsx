"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { History } from "lucide-react";
import { historyCount } from "@/lib/history-store";

const HISTORY_CHANGE_EVENT = "nova-history-change";

function readVisible(): boolean {
  if (typeof window === "undefined") return false;
  return historyCount() > 0;
}

function getServerVisible(): boolean {
  return false;
}

function subscribeHistory(onStoreChange: () => void) {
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

// Renders nothing for first-time visitors (empty local history).
// Returning users with prior checks see a History link.
export default function HistoryLink() {
  const visible = useSyncExternalStore(
    subscribeHistory,
    readVisible,
    getServerVisible,
  );

  if (!visible) return null;

  return (
    <Link
      href="/history"
      className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors duration-150 hover:bg-secondary/70 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:px-3 sm:text-sm"
    >
      <History size={14} aria-hidden="true" /> History
    </Link>
  );
}
