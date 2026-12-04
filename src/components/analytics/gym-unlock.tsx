import { Dumbbell, LineChart, Trophy } from "lucide-react";
import { PreviewStat, UnlockPreview } from "@/components/ui/unlock-preview";

/** Fitness senza allenamenti: cosa si vedrà dopo le prime sedute */
export function GymUnlock() {
  return (
    <UnlockPreview
      title="I tuoi progressi"
      intro="Dopo la prima seduta qui vedi volume, costanza e record, settimana dopo settimana."
      preview={
        <div className="grid grid-cols-3 gap-3">
          <PreviewStat label="Sedute" value="3" unit="/sett." />
          <PreviewStat label="Volume" value="12,4" unit="t" />
          <PreviewStat label="Record" value="2" />
        </div>
      }
      items={[
        { icon: Dumbbell, title: "Serie già compilate", text: "Ritrovi i numeri dell'ultima volta e ti diciamo quando salire di peso." },
        { icon: LineChart, title: "Andamento per periodo", text: "Settimana, mese o anno, a confronto con il periodo prima." },
        { icon: Trophy, title: "Record personali", text: "Ogni nuovo massimo viene riconosciuto da solo." },
      ]}
      action={{ href: "/dashboard", label: "Inizia il primo allenamento" }}
    />
  );
}
