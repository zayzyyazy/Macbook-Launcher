import type { OrbitStatus } from "../types";

interface PlanetNodeProps {
  title: string;
  subtitle: string;
  tertiary?: string;
  glow: number;
  status: OrbitStatus;
  accentFrom: string;
  accentTo: string;
  isSuggested: boolean;
  animationDelay?: string;
  onActivate: () => void;
}

const statusCopy: Record<OrbitStatus, string> = {
  drifting: "gentle drift",
  active: "active field",
  calm: "steady calm",
};

function teaser(source: string, max = 90) {
  if (source.length <= max) return source;
  return `${source.slice(0, max - 1)}…`;
}

export default function PlanetNode({
  title,
  subtitle,
  tertiary,
  glow,
  status,
  accentFrom,
  accentTo,
  isSuggested,
  animationDelay = "0ms",
  onActivate,
}: PlanetNodeProps) {
  const blur = 28 + glow * 54;
  const jitter = glow * 1.35;

  return (
    <button
      type="button"
      onClick={onActivate}
      className="group relative flex min-h-[15.5rem] w-52 shrink-0 flex-col justify-end rounded-[44px] border border-white/12 bg-black/35 px-7 pb-7 pt-28 text-center shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] backdrop-blur-md outline-none transition-[border-color,background-color,transform] duration-150 hover:border-white/25 hover:bg-black/50 active:scale-[0.985] focus-visible:border-white/35 animate-float selection:bg-transparent"
      style={{
        animationDelay,
      }}
    >
      <span
        className="pointer-events-none absolute inset-2 rounded-[38px] opacity-95 animate-pulse-glow duration-[7s]"
        style={{
          background: `radial-gradient(circle at 42% 32%, ${accentFrom}AF, transparent 72%)`,
          filter: `blur(${blur}px)`,
          animationDelay: jitter ? `${Math.round(jitter * 120)}ms` : undefined,
        }}
      />

      <span
        className="pointer-events-none absolute inset-[3.65rem] rounded-full opacity-[0.9] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)] transition duration-500 group-hover:opacity-100 group-hover:shadow-[inset_0_0_0_1px_rgba(255,255,255,0.35)]"
        style={{
          background: `linear-gradient(135deg, ${accentFrom}, ${accentTo})`,
          boxShadow: `0 0 ${26 + glow * 30}px rgba(255,255,255,${0.09 + glow * 0.32})`,
        }}
      />

      <div className="relative mt-auto flex flex-col gap-2 text-left">
        {isSuggested && (
          <span className="text-[10px] font-semibold uppercase tracking-[0.44em] text-violet-200/90">
            Suggested
          </span>
        )}
        <span className="text-xl font-semibold tracking-tight text-white">{title}</span>
        <span className="text-[13px] text-zinc-300/92">{subtitle}</span>
        {tertiary && (
          <span className="text-[12px] leading-relaxed text-zinc-500">
            Signal · {teaser(tertiary)}
          </span>
        )}
        <div className="pt-4 text-[10px] uppercase tracking-[0.35em] text-zinc-500">
          {statusCopy[status]}
        </div>
      </div>
    </button>
  );
}
