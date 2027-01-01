import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Cross,
  Ellipsis,
  Eye,
  Icon,
  Minus,
  Play,
  PlaySolid,
  Plus,
  Retry,
  Search,
  Sliders,
  Star,
  Trophy,
  Upload,
  Users,
} from "../../../src";
import type { Values } from "../../controls";

export const about =
  "The icons the kit has, drawn in the color of the text. Any other one can be made with Icon.";

export const controls = {
  size: { min: 16, max: 96, step: 4, value: 48 },
  stroke: { min: 0.5, max: 3, step: 0.25, value: 1.5 },
  color: ["text-white", "text-gold", "text-glow"],
} as const;

export function Sandbox({ size, stroke, color }: Values<typeof controls>) {
  return (
    <div className={`flex flex-wrap justify-center gap-6 ${color}`}>
      {[Star, Trophy, Retry, Sliders].map((Each, index) => (
        <Each key={index} strokeWidth={stroke} style={{ width: size, height: size }} />
      ))}
    </div>
  );
}

export function AllOfThem() {
  const icons = {
    ArrowLeft,
    ArrowRight,
    ArrowDown,
    ChevronLeft,
    ChevronRight,
    ChevronDown,
    ChevronUp,
    Check,
    Cross,
    Minus,
    Plus,
    Search,
    Star,
    Trophy,
    Ellipsis,
    Eye,
    Upload,
    Users,
    Play,
    PlaySolid,
    Retry,
    Sliders,
  };
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(7rem,1fr))] gap-5">
      {Object.entries(icons).map(([name, Each]) => (
        <li key={name} className="grid justify-items-center gap-2 text-dim text-sm">
          <Each className="size-7 text-white" />
          {name}
        </li>
      ))}
    </ul>
  );
}

export function YourOwn() {
  return (
    <Icon className="size-16 justify-self-center text-gold">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </Icon>
  );
}
