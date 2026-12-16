/**
 * La giornata divisa per sport (Palestra · Corsa · Hyrox): una colonna per
 * sport, con i suoi numeri in testa e le sue attività sotto. Così nessuno
 * sport sparisce dietro "+ N altri esercizi". Vincoli di Satori in share-image-kit.
 */

import type { ShareExercise, ShareSportGroup } from "@/lib/workout-share";
import { BODY, DISPLAY } from "./share-image-kit";

export interface ColumnColors {
  text: string;
  muted: string;
  faint: string;
  line: string;
  /** Solo lo sticker: ombra per leggere il testo sopra la foto */
  shadow?: string;
}

export interface ColumnSizes {
  label: number;
  metric: number;
  rowName: number;
  rowValue: number;
  rowGap: number;
  /** Righe per colonna prima di "+ N altri" */
  maxRows: number;
}

interface Props {
  groups: ShareSportGroup[];
  width: number;
  colors: ColumnColors;
  sizes: ColumnSizes;
}

const COLUMN_GAP = 32;

const withShadow = (shadow?: string) => (shadow ? { textShadow: shadow } : {});

const ellipsis = { overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" } as const;

const hiddenText = (hidden: number) => (hidden === 1 ? "+ 1 altro" : `+ ${hidden} altri`);

function Header({ group, colors, sizes }: { group: ShareSportGroup; colors: ColumnColors; sizes: ColumnSizes }) {
  const accent = group.color ?? colors.text;
  const [first, ...rest] = group.metrics;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: sizes.label * 0.5 }}>
      <div style={{ display: "flex", width: "100%", height: 6, borderRadius: 999, background: accent }} />
      <div
        style={{
          display: "flex",
          fontFamily: BODY,
          fontWeight: 700,
          fontSize: sizes.label,
          letterSpacing: sizes.label * 0.16,
          textTransform: "uppercase",
          // Il colore sta nella barra: il lime su sfondo chiaro non si leggerebbe
          color: colors.muted,
          marginTop: sizes.label * 0.3,
          ...withShadow(colors.shadow),
        }}
      >
        {group.label}
      </div>
      {first && (
        <div
          style={{
            display: "flex",
            fontFamily: DISPLAY,
            fontWeight: 800,
            fontSize: sizes.metric,
            lineHeight: 1,
            color: colors.text,
            ...ellipsis,
            ...withShadow(colors.shadow),
          }}
        >
          {first}
        </div>
      )}
      {rest.length > 0 && (
        <div
          style={{
            display: "flex",
            fontFamily: DISPLAY,
            fontWeight: 700,
            fontSize: sizes.metric * 0.5,
            color: colors.muted,
            ...ellipsis,
            ...withShadow(colors.shadow),
          }}
        >
          {rest.join(" · ")}
        </div>
      )}
    </div>
  );
}

/** Nome sopra e valori sotto: in una colonna stretta il nome resta leggibile */
function Row({ row, colors, sizes }: { row: ShareExercise; colors: ColumnColors; sizes: ColumnSizes }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
      <div
        style={{
          display: "flex",
          fontFamily: BODY,
          fontWeight: 600,
          fontSize: sizes.rowName,
          color: colors.text,
          ...ellipsis,
          ...withShadow(colors.shadow),
        }}
      >
        {row.name}
      </div>
      <div
        style={{
          display: "flex",
          fontFamily: DISPLAY,
          fontWeight: 600,
          fontSize: sizes.rowValue,
          color: colors.muted,
          ...ellipsis,
          ...withShadow(colors.shadow),
        }}
      >
        {row.summary}
      </div>
    </div>
  );
}

function Column({ group, colors, sizes, width }: { group: ShareSportGroup; colors: ColumnColors; sizes: ColumnSizes; width: number }) {
  const visible = group.rows.slice(0, sizes.maxRows);
  const hidden = group.rows.length - visible.length;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: sizes.rowGap, width, minWidth: 0 }}>
      <Header group={group} colors={colors} sizes={sizes} />
      <div style={{ display: "flex", width: "100%", height: 2, background: colors.line }} />
      {visible.map((row, index) => (
        <Row key={`${row.name}-${index}`} row={row} colors={colors} sizes={sizes} />
      ))}
      {hidden > 0 && (
        <div
          style={{
            display: "flex",
            fontFamily: BODY,
            fontWeight: 600,
            fontSize: sizes.rowName * 0.8,
            color: colors.faint,
            ...withShadow(colors.shadow),
          }}
        >
          {hiddenText(hidden)}
        </div>
      )}
    </div>
  );
}

export function SportColumns({ groups, width, colors, sizes }: Props) {
  const columnWidth = Math.floor((width - COLUMN_GAP * (groups.length - 1)) / groups.length);
  return (
    <div style={{ display: "flex", gap: COLUMN_GAP, width, alignItems: "flex-start" }}>
      {groups.map((group) => (
        <Column key={group.sport} group={group} colors={colors} sizes={sizes} width={columnWidth} />
      ))}
    </div>
  );
}
