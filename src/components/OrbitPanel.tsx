import { useMemo } from "react";
import type { OrbitResource, OrbitViewModel, PacCardLite } from "../types";

interface OrbitPanelProps {
  orbit: OrbitViewModel;
  linkedPreview: string | null;
  selection: Set<string>;
  toggle: (id: string) => void;
  selectRecommended: () => void;
  clearSelection: () => void;
  onOpenSelected: () => void;
  onOpenAll: () => void;
  onOpenBaseline: () => void;
  onOpenSingle: (resourceId: string) => void;
  aiLine: string | null;
  pacCards: PacCardLite[];
  pacVisible: boolean;
  pacSource?: string | null;
  onOpenPacApp: () => void;
  onClose: () => void;
}

const kindTone: Record<string, string> = {
  macApp: "text-sky-200/80",
  localApp: "text-emerald-200/85",
  url: "text-violet-200/80",
  folder: "text-amber-200/80",
  cursor: "text-cyan-200/85",
};

function resourceKindShort(kind: string): string {
  switch (kind) {
    case "localApp":
      return "Local app";
    case "macApp":
      return "Mac app";
    case "folder":
      return "Folder";
    case "url":
      return "URL";
    case "cursor":
      return "Cursor";
    default:
      return kind;
  }
}

export default function OrbitPanel({
  orbit,
  linkedPreview,
  selection,
  toggle,
  selectRecommended,
  clearSelection,
  onOpenSelected,
  onOpenAll,
  onOpenBaseline,
  onOpenSingle,
  aiLine,
  pacCards,
  pacVisible,
  pacSource,
  onOpenPacApp,
  onClose,
}: OrbitPanelProps) {
  const enabledResources = useMemo(
    () => orbit.resources.filter((r) => r.enabled),
    [orbit.resources],
  );

  const defaultResources = useMemo(
    () => enabledResources.filter((r) => Boolean(r.openByDefault)),
    [enabledResources],
  );

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 px-8 py-10 backdrop-blur-2xl"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
    >
      <div className="relative grid max-h-[90vh] w-full max-w-3xl gap-10 overflow-y-auto rounded-[36px] border border-white/10 bg-gradient-to-br from-black/92 via-black/82 to-black/94 p-10 text-white shadow-[0_55px_120px_-65px_rgb(146,169,251)] lg:grid-cols-[260px,minmax(0,1fr)]">
        <div className="space-y-4">
          <p className="text-[11px] uppercase tracking-[0.52em] text-zinc-500">
            Workspace
          </p>
          <h2 className="text-[2.65rem] font-semibold tracking-tight text-transparent bg-gradient-to-b from-white via-zinc-200 to-zinc-400 bg-clip-text leading-tight">
            {orbit.name}
          </h2>
          <p className="text-sm leading-relaxed text-zinc-300">{orbit.tagline}</p>
          <div className="rounded-3xl border border-white/15 bg-white/5 px-4 py-3 text-[11px] uppercase tracking-[0.28em] text-zinc-500">
            {orbit.status} · orbital glow {Math.round(orbit.glow * 100)}%
          </div>
          <p className="text-xs text-zinc-500 leading-relaxed">
            Anchor path ·{" "}
            <span className="uppercase tracking-[0.3em] text-zinc-300">
              {linkedPreview ?? "rescan directories to bind a workspace"}
            </span>
          </p>
          {aiLine && (
            <p className="rounded-3xl border border-violet-500/30 bg-violet-500/10 px-4 py-3 text-sm italic leading-relaxed text-violet-50/95">
              {aiLine}
            </p>
          )}
        </div>

        <div className="space-y-5">
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={onOpenBaseline}
              className="rounded-2xl border border-white/20 bg-white/10 px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.32em] text-white transition hover:bg-white/20"
            >
              Open baseline ({defaultResources.length})
            </button>
            <button
              type="button"
              onClick={onOpenAll}
              className="rounded-2xl border border-white/10 px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.32em] text-zinc-200 transition hover:border-white/35 hover:bg-white/5"
            >
              Open all ({enabledResources.length})
            </button>
            <button
              type="button"
              onClick={selectRecommended}
              className="rounded-2xl border border-white/10 px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.32em] text-zinc-300 transition hover:border-white/30"
            >
              Select baseline
            </button>
            <button
              type="button"
              onClick={() => clearSelection()}
              className="rounded-2xl border border-transparent px-3 py-2 text-[11px] uppercase tracking-[0.26em] text-zinc-500 hover:text-white"
            >
              Clear
            </button>
          </div>

          <button
            type="button"
            onClick={() => selection.size > 0 && onOpenSelected()}
            disabled={selection.size === 0}
            className="disabled:opacity-35 w-full rounded-3xl border border-white/20 bg-white/15 px-4 py-3 text-sm font-semibold tracking-wide text-white transition hover:bg-white/25 disabled:pointer-events-none"
          >
            Open selected ({selection.size})
          </button>

          <div className="space-y-3">
            <p className="text-[11px] uppercase tracking-[0.36em] text-zinc-500">
              Toolkit
            </p>
            <div className="divide-y divide-white/5 rounded-[30px] border border-white/10 bg-black/55">
              {enabledResources.map((resource) => (
                <ResourceRow
                  key={resource.id}
                  resource={resource}
                  checked={selection.has(resource.id)}
                  onToggle={() => toggle(resource.id)}
                  onQuickOpen={() => onOpenSingle(resource.id)}
                />
              ))}
              {!enabledResources.length && (
                <p className="px-6 py-6 text-center text-xs text-zinc-500">
                  No enabled resources yet · open Settings to stage this orbit.
                </p>
              )}
            </div>
          </div>

          {pacVisible && (
            <div className="rounded-[30px] border border-emerald-500/20 bg-emerald-900/15 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] uppercase tracking-[0.4em] text-emerald-200/85">
                    Personal Action Cards
                  </p>
                  <p className="mt-2 text-[12px] text-emerald-100/85">
                    {pacSource
                      ? `Reading · ${truncate(pacSource, 44)}`
                      : "Locate storage in Settings to populate cards"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onOpenPacApp}
                  className="rounded-full border border-emerald-300/35 px-5 py-2 text-[11px] font-semibold uppercase tracking-[0.32em] text-emerald-50 transition hover:border-emerald-200"
                >
                  Open PAC app
                </button>
              </div>
              <div className="mt-4 space-y-3">
                {pacCards.slice(0, 6).map((card) => (
                  <article
                    key={card.id}
                    className="rounded-3xl border border-white/12 bg-black/55 px-4 py-3"
                  >
                    <p className="text-[11px] uppercase tracking-[0.32em] text-zinc-500">
                      {(card.status ?? "open").toLowerCase()}
                    </p>
                    <p className="text-sm text-white">{card.title}</p>
                    <p className="text-[11px] text-zinc-500">
                      {card.lane ? `Lane · ${card.lane}` : "No lane"}
                    </p>
                  </article>
                ))}
                {!pacCards.length && (
                  <p className="rounded-3xl border border-dashed border-white/12 px-5 py-4 text-[13px] text-zinc-500">
                    No matching open cards surfaced yet · confirm PAC storage Path or widen lane hints in Settings.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="absolute right-6 top-6 rounded-2xl border border-white/10 px-4 py-2 text-xs uppercase tracking-[0.32em] text-zinc-300 transition hover:border-white/30 hover:bg-white/5 hover:text-white"
        >
          Close
        </button>
      </div>
    </div>
  );
}

function ResourceRow({
  resource,
  checked,
  onToggle,
  onQuickOpen,
}: {
  resource: OrbitResource;
  checked: boolean;
  onToggle: () => void;
  onQuickOpen: () => void;
}) {
  const tone = kindTone[resource.kind] ?? "text-zinc-400";
  return (
    <div className="flex flex-col gap-2 px-4 py-4 sm:flex-row sm:items-center">
      <label className="flex flex-1 cursor-pointer items-start gap-3 text-left">
        <input
          type="checkbox"
          className="mt-1 accent-violet-300"
          checked={checked}
          onChange={(e) => {
            e.stopPropagation();
            onToggle();
          }}
        />
        <span>
          <span className="block text-[11px] font-semibold uppercase tracking-[0.24em] text-zinc-500">
            <span className={tone}>{resourceKindShort(resource.kind)}</span>
          </span>
          <span className="block text-base text-white">{resource.label}</span>
          {(resource.description || resource.target) && (
            <span className="block text-xs text-zinc-500">{resource.description ?? resource.target}</span>
          )}
        </span>
      </label>
      <button
        type="button"
        className="self-start rounded-full border border-white/15 px-4 py-1 text-[11px] uppercase tracking-[0.28em] text-zinc-300 transition hover:border-white/35 hover:bg-white/5"
        onClick={onQuickOpen}
      >
        Open
      </button>
    </div>
  );
}

function truncate(value: string, max: number) {
  if (value.length <= max) return value;
  return `${value.slice(0, max - 3)} ···`;
}
