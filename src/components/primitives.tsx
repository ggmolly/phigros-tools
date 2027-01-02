import {
  Button,
  cx,
  FieldLabel,
  Avatar as KitAvatar,
  Section as KitSection,
  Select as KitSelect,
  Slider as KitSlider,
  Plate,
  ScrollArea,
  Segment,
  Segments,
  Setting,
  SliderFill,
  SliderThumb,
  Spinner,
  TableHeader,
  TableRow,
  toast,
} from "judgeline";
import type { ComponentProps, ReactNode } from "react";
import { game, gameFile } from "../game";
import { useT } from "../i18n";
import { LEVELS } from "../modules";
import type { Author } from "../roadmap";
import { ROLE_TAGS, ROLES, type Role } from "../roles";
import { shareLink } from "../share";
import { DISCORD_MARK } from "../site";

// toLocaleDateString rejects timeStyle, so the time is asked for field by field
export const DATE_TIME: Intl.DateTimeFormatOptions = {
  year: "numeric",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
};

const RANKS: [number, string][] = [
  [960_000, "V"],
  [920_000, "S"],
  [880_000, "A"],
  [820_000, "B"],
  [700_000, "C"],
];

export const EMPTY = "—";

export function score7(score: number) {
  return String(Math.round(score)).padStart(7, "0");
}
export function signed(value: number, digits: number) {
  return `${value >= 0 ? "+" : ""}${value.toFixed(digits)}`;
}

export function rankOf(score: number, fc: boolean) {
  if (score >= 1_000_000) return "φ";
  if (fc) return "V";
  return RANKS.find(([min]) => score >= min)?.[1] ?? "F";
}

// the light of an All Perfect and of a Full Combo
export const GLOW = {
  phi: "text-phi text-shadow-[0_0_0.3125rem_rgb(245_242_91/0.85),0_0_1rem_rgb(245_242_91/0.5)]",
  fc: "text-fc text-shadow-[0_0_0.625rem_rgb(79_141_245/0.65)]",
};

export function Rank({
  score,
  fc,
  className = "text-2xl",
}: {
  score: number;
  fc: boolean;
  className?: string;
}) {
  const rank = rankOf(score, fc);
  const t = useT();
  const label = rank === "φ" ? "All Perfect" : fc ? t.menu.fullCombo : t.common.rank(rank);
  return (
    <span
      className={cx(
        "inline-grid min-w-[1.15em] place-items-center font-semibold leading-none",
        rank === "φ" ? GLOW.phi : fc && GLOW.fc,
        className,
      )}
      role="img"
      aria-label={label}
      title={label}
    >
      {rank}
    </span>
  );
}

// a styled <sup> rather than ¹²³, as the Saira subset has no superscript glyphs
export function PhiSlot({ index }: { index: number }) {
  const label = useT().common.phiSlot(index + 1);
  return (
    <sup className={cx("ms-px text-[0.6em] leading-none", GLOW.phi)} title={label}>
      <span className="sr-only">{label}</span>
      <span aria-hidden="true">{index + 1}</span>
    </sup>
  );
}

// a level's color, and those of what is shown in the place of a level: a fan chart, a song of a custom chapter
const LEVEL_PLATES: Record<string, string> = {
  ez: "plate-ez",
  hd: "plate-hd",
  in: "plate-in",
  at: "plate-at",
  sp: "plate-at",
  fan: "plate-white text-ink",
  custom: "plate-white text-ink",
  nostalgia: "plate-nostalgia text-black",
  removed: "plate-removed text-black",
  fools: "plate-fools text-black",
};
export const levelPlate = (level: string) => LEVEL_PLATES[level.toLowerCase()];

export function Difficulty({
  level,
  kind = level,
  className,
}: {
  level: string;
  /** what gives it its color when that isn't its name */
  kind?: string;
  className?: string;
}) {
  return (
    <Plate
      className={cx(
        "min-w-10 px-2.5 font-semibold text-xs base:text-white",
        levelPlate(kind),
        className,
      )}
    >
      {level}
    </Plate>
  );
}

/** The color of a level, for the tab or the Segment that picks it. */
export const PICKED: Record<string, string> = {
  EZ: "picked-ez",
  HD: "picked-hd",
  IN: "picked-in",
  AT: "picked-at",
  SP: "picked-at",
};

export function DifficultyFilter({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const t = useT();
  return (
    <Segments aria-label={t.common.difficulty}>
      <Segment checked={value === ""} onChange={() => onChange("")}>
        {t.common.all}
      </Segment>
      {LEVELS.map((level, index) => (
        <Segment
          key={level}
          checked={value === String(index)}
          onChange={() => onChange(String(index))}
          className={PICKED[level]}
        >
          {level}
        </Segment>
      ))}
    </Segments>
  );
}

/** The kit's, which comes up as its page opens. */
export const Section = ({ className, ...props }: ComponentProps<typeof KitSection>) => (
  <KitSection {...props} className={cx("animate-rise stagger", className)} />
);

/** Small print under something. */
export function Note({ className, ...props }: ComponentProps<"p">) {
  return <p {...props} className={cx("base:text-dim base:text-sm", className)} />;
}

/** The kit's, which the router puts back where it was. */
export const Scroll = (props: ComponentProps<typeof ScrollArea>) => (
  <ScrollArea data-column {...props} />
);

const CHALLENGE_COLOURS = ["White", "Green", "Blue", "Red", "Gold", "Rainbow"] as const;

// saves store the color as hundreds and the level as the rest (548 is Rainbow 48)
export function challengeRank(value: number) {
  const colour = CHALLENGE_COLOURS[Math.floor(value / 100)];
  const level = value % 100;
  return colour && level > 0 ? { colour, level } : undefined;
}

const DATA_UNITS = ["KB", "MB", "GB", "TB", "PB"];

// `money` is [KB, MB, GB, TB, PB], 1024 each, shown in its largest unit with one decimal
// rounded down, so 1023 KB never reads as a full unit
export function dataAmount(money: readonly number[]) {
  const top = Math.max(
    0,
    money.findLastIndex((amount) => amount > 0),
  );
  const amount = (money[top] ?? 0) + (top > 0 ? (money[top - 1] ?? 0) / 1024 : 0);
  return {
    value: top > 0 ? (Math.floor(amount * 10) / 10).toFixed(1) : String(amount),
    unit: ` ${DATA_UNITS[top]}`,
  };
}

// "" and names the site doesn't have yet (from a newer game) show the default, like in Phigros++
// the avatars come from scripts/build-avatars.ts
export function avatarUrl(name: string) {
  const { avatars } = game();
  const file = avatars[name] ?? avatars.Introduction!;
  return gameFile(`/avatars/${encodeURIComponent(file)}.avif`);
}

export function RoleTags({ roles }: { roles?: Role[] }) {
  if (!roles?.length) return null;
  return (
    <span className="inline-flex flex-wrap gap-1">
      {ROLES.filter((role) => roles.includes(role)).map((role) => (
        <Plate
          key={role}
          className="font-semibold text-white text-xs"
          style={{ "--plate": ROLE_TAGS[role].colour }}
        >
          {ROLE_TAGS[role].label}
        </Plate>
      ))}
    </span>
  );
}

export function Avatar({ name, className }: { name: string; className?: string }) {
  return (
    <KitAvatar
      className={className}
      src={avatarUrl(name)}
      width={128}
      height={128}
      onError={(event) => {
        event.currentTarget.hidden = true;
      }}
    />
  );
}

/** One value on a scale. */
export function Slider({
  value,
  min,
  max,
  step,
  label,
  onChange,
  className,
}: {
  value: number;
  min: number;
  max: number;
  step: number;
  label: string;
  onChange: (value: number) => void;
  className?: string;
}) {
  return (
    <KitSlider min={min} max={max} step={step} className={className}>
      <SliderFill to={value} />
      <SliderThumb aria-label={label} value={value} onValueChange={onChange} />
    </KitSlider>
  );
}

export function Loading({ className }: { className?: string }) {
  const t = useT();
  return <Spinner className={className}>{t.player.loading}</Spinner>;
}

/** How many a tab or a filter holds, after its name. */
export const Count = ({ children }: { children: ReactNode }) => (
  <small className="ms-2 text-sm opacity-60">{children}</small>
);

/** A Select after its label. */
export function Select({
  label,
  className,
  ...props
}: { label: string } & ComponentProps<typeof KitSelect>) {
  return (
    <Setting className={className}>
      <FieldLabel className="text-dim text-sm">{label}</FieldLabel>
      <KitSelect {...props} />
    </Setting>
  );
}

// a Discord user wears Discord's mark, a profile of the site nothing
export function By({ by }: { by: Author }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      {!by.player && (
        <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4 shrink-0 fill-current">
          <path d={DISCORD_MARK} />
        </svg>
      )}
      <span className="truncate">{by.name}</span>
    </span>
  );
}

export function TableHead({ names }: { names: string[] }) {
  return (
    <thead>
      <TableRow>
        {names.map((name) => (
          <TableHeader key={name}>{name}</TableHeader>
        ))}
      </TableRow>
    </thead>
  );
}

export function Share({ path = "" }: { path?: string }) {
  const t = useT();
  return (
    <Button
      look="glass"
      onClick={() =>
        void shareLink(new URL(path, location.href).href).then(
          (done) => done && toast(t.player.linkCopied),
        )
      }
    >
      {t.common.share}
    </Button>
  );
}

/** Takes something away. A list has one per row, so it's red only once it's pointed at. */
export function RemoveButton({ className, ...props }: ComponentProps<"button">) {
  return (
    <Button
      look="glass"
      {...props}
      className={cx("hover:plate-in! hover:text-white!", className)}
    />
  );
}
