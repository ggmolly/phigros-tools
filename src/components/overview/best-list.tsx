import { Check, cx, Header, HeaderLine, HeaderNote, HeaderTitle } from "judgeline";
import { useState } from "react";
import { useT } from "../../i18n";
import type { ChartMetric, RankingResult } from "../../metrics";
import { GLOW, PhiSlot, Rank } from "../primitives";

function Row({
  record,
  slot,
  phi,
  selected,
  verified,
  onPick,
}: {
  record: ChartMetric;
  slot: string;
  phi?: number;
  selected: boolean;
  verified: boolean;
  onPick: () => void;
}) {
  const t = useT();
  return (
    <button
      type="button"
      className={cx(
        "plate flex w-full items-center gap-2.5 text-start md:gap-3.5",
        selected
          ? "my-2.5 min-h-27 plate-[rgb(0_0_0/0.72)] ps-5 md:ps-6.5"
          : "min-h-14.5 plate-clear px-3 hover:plate-[rgb(0_0_0/0.25)] md:px-4",
      )}
      aria-pressed={selected}
      onClick={onPick}
    >
      <span
        className={cx("w-7 shrink-0 text-sm md:w-8.5", phi === undefined ? "text-dim" : GLOW.phi)}
      >
        {phi === undefined ? (
          slot
        ) : (
          <>
            φ<PhiSlot index={phi} />
          </>
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span
          className={cx(
            "block truncate leading-tight",
            selected ? "text-2xl md:text-[2.125rem]" : "text-lg md:text-[1.375rem]",
          )}
        >
          {verified && (
            <span
              role="img"
              aria-label={t.song.replayStatus.verified}
              title={t.song.replayStatus.verified}
              className="me-[0.375em] text-glow"
            >
              <Check strokeWidth={3} className="inline size-[0.75em] align-baseline" />
            </span>
          )}
          {record.title}
        </span>
        {selected && <span className="block truncate">{record.artist}</span>}
      </span>
      <Rank score={record.score} fc={record.fc} />
      <span
        className={cx(
          "grid shrink-0 text-center leading-tight",
          selected
            ? "plate w-25 place-content-center self-stretch plate-white text-ink md:w-36"
            : "w-14 md:w-18",
        )}
      >
        <span className={selected ? "text-[1.75rem] md:text-4xl" : "text-[1.625rem]"}>
          {record.rks.toFixed(2)}
        </span>
        <span className={selected ? "text-sm" : "text-dim text-xs"}>
          {record.level}
          {selected && ` ${record.constant.toFixed(1)}`}
        </span>
      </span>
    </button>
  );
}

export function BestList({
  ranking,
  selectedKey,
  onPick,
  verified,
}: {
  ranking: RankingResult;
  selectedKey: string;
  onPick: (key: string) => void;
  verified: (key: string) => boolean;
}) {
  const t = useT();
  const entries: { record: ChartMetric; slot: string; phi?: number }[] = [
    ...ranking.phi.map((record, index) => ({ record, slot: `φ${index + 1}`, phi: index })),
    ...ranking.best.map((record, index) => ({ record, slot: String(index + 1).padStart(2, "0") })),
  ];
  // a φ chart is often in the Best list too: highlight only the clicked row (else its first row)
  // because white marks the one selected item
  const [pickedSlot, setPickedSlot] = useState<string>();
  const selectedSlot = (
    entries.find(({ record, slot }) => slot === pickedSlot && record.key === selectedKey) ??
    entries.find(({ record }) => record.key === selectedKey)
  )?.slot;
  return (
    <section
      className="min-w-0 animate-rise bg-black/45 max-md:overflow-clip"
      aria-labelledby="best-heading"
    >
      <Header className="px-4 pt-4 sm:px-7 sm:pt-5">
        <HeaderTitle id="best-heading">Best {ranking.best.length}</HeaderTitle>
        <HeaderNote>
          {(ranking.phi.length === 1 ? t.overview.phiSlotOne : t.overview.phiSlotMany)(
            ranking.phi.length,
          )}
        </HeaderNote>
        <HeaderLine />
      </Header>
      {/* a phone's page scrolls it, elsewhere it has a height of its own and fades at both ends */}
      <ol className="px-3 pt-3 pb-5 [scrollbar-width:none] md:h-130 md:overflow-y-auto md:mask-[linear-gradient(transparent,#000_2.25rem,#000_calc(100%-4rem),transparent)] md:px-7 md:pt-6.5 md:pb-15 lg:h-[min(51.25rem,calc(100svh-var(--topbar)-3.625rem))] lg:min-h-115">
        {entries.map(({ record, slot, phi }) => (
          <li key={`${slot}:${record.key}`} className="animate-slide-in stagger">
            <Row
              record={record}
              slot={slot}
              phi={phi}
              selected={slot === selectedSlot}
              verified={verified(record.key)}
              onPick={() => {
                setPickedSlot(slot);
                onPick(record.key);
              }}
            />
          </li>
        ))}
      </ol>
    </section>
  );
}
