import { AppHeader } from "@/components/app-header";
import HistoryList from "./history-list";

export default function HistoryPage() {
  return (
    <div className="min-h-dvh bg-background text-foreground">
      <AppHeader />
      <main className="mx-auto max-w-6xl px-4 py-8 pb-safe-area-8 sm:px-6 sm:py-10 lg:px-8">
        <header className="max-w-2xl">
          <h1 className="font-display text-3xl font-bold tracking-[-0.025em] text-foreground md:text-4xl">
            Check history
          </h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground sm:text-base">
            Past checks saved locally in this browser. Nothing is stored on a server.
          </p>
        </header>

        <HistoryList />
      </main>
    </div>
  );
}
