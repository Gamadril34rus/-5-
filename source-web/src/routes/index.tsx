import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ShiftApp } from "@/components/shift-app";
import { useShift } from "@/lib/shift-store";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (useShift.persist.hasHydrated()) {
      setReady(true);
      return;
    }
    return useShift.persist.onFinishHydration(() => setReady(true));
  }, []);

  if (!ready) {
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col px-5 py-8">
        <p className="font-display text-sm text-brass">Смена</p>
        <h1 className="mt-2 font-display text-3xl">Два через два</h1>
        <p className="mt-3 max-w-sm text-muted">Будильник на график: два рабочих, два выходных.</p>
      </main>
    );
  }

  return <ShiftApp />;
}
