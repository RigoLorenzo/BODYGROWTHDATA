"use client";

import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/analytics/ui";
import { TabStrip, useUrlTab } from "@/components/analytics/tab-strip";
import { WellnessSourcePicker } from "@/components/devices/wellness-source-picker";
import type { WellnessResponse } from "@/lib/wellness/types";
import { ActivityTab } from "./activity-tab";
import { HeartTab } from "./heart-tab";
import { useWellness } from "./queries";
import { SleepTab } from "./sleep-tab";
import { WellnessSummary } from "./summary";
import { TrainingFormCard } from "./training-form";
import { HistoryProgress, SyncStatus, WellnessEmpty } from "./sync-status";
import { useWellnessBackfill } from "./use-wellness-backfill";
import { VitalsTab } from "./vitals-tab";
import { WellnessPeriodBar, useWellnessPeriod, type WellnessPeriod } from "./period";

// La linea sotto la scheda ha il colore della sua area (come le icone)
const TABS = [
  { value: "sonno", label: "Sonno", accent: "bg-indigo-500" },
  { value: "battiti", label: "Battiti", accent: "bg-rose-500" },
  { value: "attivita", label: "Passi", accent: "bg-brand" },
  { value: "vitali", label: "Stress e SpO₂", accent: "bg-amber-500" },
] as const;
type Tab = (typeof TABS)[number]["value"];

/** La vecchia Panoramica ora è il riepilogo in cima: i link salvati aprono il sonno */
const ALIASES = { panoramica: "sonno" } as const;

function TabContent({ tab, data, period }: { tab: Tab; data: WellnessResponse; period: WellnessPeriod }) {
  switch (tab) {
    case "battiti":
      return <HeartTab data={data} period={period} />;
    case "attivita":
      return <ActivityTab data={data} period={period} />;
    case "vitali":
      return <VitalsTab data={data} period={period} />;
    default:
      return <SleepTab data={data} period={period} />;
  }
}

/** Testata fissa: schede e periodo insieme, così restano a portata mentre scorri */
function StickyHeader({ children }: { children: React.ReactNode }) {
  return (
    <div className="sticky top-0 z-30 -mx-4 border-b border-border/60 bg-background/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/80">
      {children}
    </div>
  );
}

/** Sezione Benessere: dati dello smartwatch, scheda scelta nell'URL (?tab=) */
export function WellnessTabs() {
  const [tab, select] = useUrlTab(TABS, ALIASES);
  const { data, isLoading, isError } = useWellness();
  const backfill = useWellnessBackfill(data);
  const period = useWellnessPeriod(data);
  const hasData = !!data && (data.days.length > 0 || data.sleeps.length > 0);
  const tabs = <TabStrip tabs={TABS} value={tab} onChange={select} label="Sezioni di Benessere" variant="underline" />;

  return (
    <div className="space-y-5">
      <StickyHeader>
        {tabs}
        {hasData && <WellnessPeriodBar data={data} period={period} />}
      </StickyHeader>
      {isLoading ? (
        <Skeleton className="h-96 rounded-3xl" />
      ) : isError || !data ? (
        <EmptyState>Dati non disponibili: riprova tra poco.</EmptyState>
      ) : (
        <>
          <WellnessSourcePicker connected={data.sources} value={data.source} />
          <HistoryProgress data={data} progress={backfill.progress} active={backfill.active} />
          {!hasData ? (
            <>
              <WellnessEmpty connected={data.connected} source={data.source} />
              {/* La forma viene dalle corse: si vede anche senza dati dell'orologio */}
              {tab === "battiti" && <TrainingFormCard />}
            </>
          ) : (
            <>
              <WellnessSummary data={data} period={period} tab={tab} onSelect={select} />
              {/* Niente scorrimento per cambiare periodo: i grafici si esplorano trascinando */}
              <TabContent tab={tab} data={data} period={period} />
            </>
          )}
          {data.connected && <SyncStatus data={data} />}
        </>
      )}
    </div>
  );
}
