import {
  type ComponentProps,
  type CSSProperties,
  type ReactNode,
  useEffect,
  useState,
} from "react";
import { game, gameFile } from "../game";
import { useFormat, useT } from "../i18n";
import { LEVELS } from "../modules";
import type { Signer } from "../phigrospp";
import type { Role } from "../roles";
import { useSave } from "../save-context";
import { COPIED_NOTE, shareLink } from "../share";
import type { Credential } from "../store";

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

export function Rank({ score, fc }: { score: number; fc: boolean }) {
  const rank = rankOf(score, fc);
  const t = useT();
  const kind = rank === "φ" ? "phi" : fc ? "fc" : "plain";
  const label = rank === "φ" ? "All Perfect" : fc ? t.menu.fullCombo : t.common.rank(rank);
  return (
    <span className={`rank rank-${kind}`} role="img" aria-label={label} title={label}>
      {rank}
    </span>
  );
}

// a styled <sup> rather than ¹²³, as the Saira subset has no superscript glyphs
export function PhiSlot({ index }: { index: number }) {
  const label = useT().common.phiSlot(index + 1);
  return (
    <sup className="phi-slot" title={label}>
      <span className="sr-only">{label}</span>
      <span aria-hidden="true">{index + 1}</span>
    </sup>
  );
}

export function Difficulty({ level }: { level: string }) {
  return <span className={`difficulty level-${level.toLowerCase()}`}>{level}</span>;
}

export function DifficultyFilter({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const t = useT();
  return (
    <Group label={t.common.difficulty}>
      {[
        ["", "all", t.common.all],
        ...LEVELS.map((level, index) => [String(index), level, level]),
      ].map(([optionValue, kind, label]) => (
        <button
          key={kind}
          type="button"
          className={`seg-option level-${kind!.toLowerCase()}`}
          aria-pressed={value === optionValue}
          onClick={() => onChange(optionValue!)}
        >
          {label}
        </button>
      ))}
    </Group>
  );
}

export function Group({
  label,
  className = "seg",
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset's default styling would need a reset
    <div className={className} role="group" aria-label={label}>
      {children}
    </div>
  );
}

export function Scroll({
  label,
  className = "table-scroll",
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    // biome-ignore lint/a11y/noNoninteractiveTabindex: a region that scrolls must take focus to be scrolled by keys
    <section className={className} tabIndex={0} aria-label={label}>
      {children}
    </section>
  );
}

export function Stat({
  label,
  value,
  total,
  className,
}: {
  label: string;
  value: ReactNode;
  total?: ReactNode;
  className?: string;
}) {
  const format = useFormat();
  const shown = (part: ReactNode) => (typeof part === "number" ? format.number(part) : part);
  return (
    <div className={className ? `stat ${className}` : "stat"}>
      <p>
        <span className="stat-value">{shown(value)}</span>
        {total !== undefined && (
          <span className="stat-total">
            {typeof total === "number" ? `/${shown(total)}` : total}
          </span>
        )}
      </p>
      <span className="stat-label">{label}</span>
    </div>
  );
}

const CHALLENGE_COLOURS = ["White", "Green", "Blue", "Red", "Gold", "Rainbow"] as const;

// saves store the colour as hundreds and the level as the rest (548 is Rainbow 48)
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
    <span className="role-tags">
      {roles.map((role) => (
        <span key={role} className={`role-tag role-${role}`}>
          {role}
        </span>
      ))}
    </span>
  );
}

export function Avatar({ name, className }: { name: string; className?: string }) {
  return (
    <img
      className={className}
      src={avatarUrl(name)}
      alt=""
      width={128}
      height={128}
      onError={(event) => {
        event.currentTarget.hidden = true;
      }}
    />
  );
}

export function Slider({
  value,
  min,
  max,
  step,
  label,
  onChange,
  className = "",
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
    <div
      className={`slider ${className}`}
      style={{ "--p": (value - min) / (max - min) } as CSSProperties}
    >
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={label}
        onChange={(event) => onChange(Number(event.currentTarget.value))}
      />
      <span className="slider-fill" aria-hidden="true" />
      <span className="slider-thumb" aria-hidden="true" />
    </div>
  );
}

export function Switch({
  checked,
  label,
  onChange,
}: {
  checked: boolean;
  label: string;
  onChange: (checked: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className="switch"
      onClick={() => onChange(!checked)}
    >
      <svg className="switch-check" viewBox="0 0 40 27" aria-hidden="true">
        <path d="M2 11.5 15.5 25 38 2" />
      </svg>
      <span className="switch-thumb" aria-hidden="true" />
    </button>
  );
}

export function Select({ label, ...props }: { label: string } & ComponentProps<"select">) {
  return (
    <label className="select">
      <span className="select-label">{label}</span>
      <select className="select-field" {...props} />
    </label>
  );
}

export function TableHead({ names }: { names: string[] }) {
  return (
    <thead>
      <tr>
        {names.map((name) => (
          <th key={name} scope="col">
            {name}
          </th>
        ))}
      </tr>
    </thead>
  );
}

export function DialogHead({ id, title, close }: { id: string; title: string; close: string }) {
  return (
    <form method="dialog" className="dialog-head">
      <h2 id={id}>{title}</h2>
      {/* biome-ignore lint/a11y/useButtonType: the default submit type closes the method="dialog" form. */}
      <button className="dialog-close" aria-label={close}>
        ×
      </button>
    </form>
  );
}

export function Share({ path = "" }: { path?: string }) {
  const t = useT();
  const [copied, setCopied] = useState(0);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(0), COPIED_NOTE);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <button
      type="button"
      className="btn btn-ghost"
      onClick={() =>
        void shareLink(new URL(path, location.href).href).then(
          (done) => done && setCopied(performance.now()),
        )
      }
    >
      {t.common.share}
      <span className="chart-player-copied" role="status">
        {copied > 0 && <span key={copied}>{t.player.linkCopied}</span>}
      </span>
    </button>
  );
}

// reads the profile's data once per profile, then every `poll` ms where a failure keeps the last data
export function useProfileData<T>(
  credential: Credential | undefined,
  read: (signer: Signer) => Promise<T>,
  poll = 0,
) {
  const { fail } = useSave();
  const [data, setData] = useState<T>();
  const signer = credential?.signer;
  // biome-ignore lint/correctness/useExhaustiveDependencies: reads again per profile, not per render (fail, read and the signer are that profile's)
  useEffect(() => {
    setData(undefined);
    if (!signer) return;
    const load = (told: (error: unknown) => void) => read(signer).then(setData, told);
    void load(fail);
    if (!poll) return;
    const timer = setInterval(() => void load(() => undefined), poll);
    return () => clearInterval(timer);
  }, [credential?.playerId]);
  return { data, setData, signer, fail };
}
