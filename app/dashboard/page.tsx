import { AppHeader } from "@/components/app-header";
import Analyzer from "./analyzer";

export default function DashboardPage() {
  return (
    <div className="min-h-dvh bg-background text-foreground">
      <AppHeader />
      <main className="mx-auto max-w-6xl px-4 py-8 pb-safe-area-8 sm:px-6 sm:py-10 lg:px-8">
        <Analyzer />
      </main>
    </div>
  );
}
