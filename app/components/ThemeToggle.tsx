"use client";

import { useCallback, useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";

const THEME_STORAGE_KEY = "nova-theme";
const THEME_EVENT = "nova-theme-change";

type Theme = "light" | "dark";

function readThemeSnapshot(): Theme {
  if (typeof document === "undefined") return "light";
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

function getServerThemeSnapshot(): Theme {
  return "light";
}

function subscribeTheme(onStoreChange: () => void) {
  if (typeof window === "undefined") return () => {};

  const handleStorage = (event: StorageEvent) => {
    if (event.key === THEME_STORAGE_KEY) {
      const next: Theme = event.newValue === "dark" ? "dark" : "light";
      document.documentElement.dataset.theme = next;
      onStoreChange();
    }
  };

  window.addEventListener("storage", handleStorage);
  window.addEventListener(THEME_EVENT, onStoreChange);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(THEME_EVENT, onStoreChange);
  };
}

export default function ThemeToggle() {
  const theme = useSyncExternalStore(
    subscribeTheme,
    readThemeSnapshot,
    getServerThemeSnapshot,
  );
  const isDark = theme === "dark";

  const toggle = useCallback(() => {
    const current = readThemeSnapshot();
    const next: Theme = current === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Ignore storage errors in restricted environments.
    }
    window.dispatchEvent(new Event(THEME_EVENT));
  }, []);

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={isDark}
      aria-label={isDark ? "Switch to Cream theme" : "Switch to Cobalt Blue theme"}
      title={isDark ? "Switch to Cream theme" : "Switch to Cobalt Blue theme"}
      className="relative inline-grid h-9 w-[66px] shrink-0 cursor-pointer grid-cols-2 items-center gap-[2px] rounded-full border border-border bg-secondary p-[3px] text-muted-foreground transition-colors duration-150 hover:border-[var(--border-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-[3px] left-[3px] h-7 w-7 rounded-full bg-primary shadow-xs transition-transform duration-150 ease-[var(--ease-out)] [html[data-theme=dark]_&]:translate-x-[30px]"
      />
      <span
        aria-hidden="true"
        className="relative z-10 flex h-7 w-7 items-center justify-center text-primary-foreground transition-colors duration-150 [html[data-theme=dark]_&]:text-foreground/80"
      >
        <Sun size={15} strokeWidth={2} />
      </span>
      <span
        aria-hidden="true"
        className="relative z-10 flex h-7 w-7 items-center justify-center text-foreground/75 transition-colors duration-150 [html[data-theme=dark]_&]:text-primary-foreground"
      >
        <Moon size={15} strokeWidth={2} />
      </span>
    </button>
  );
}
