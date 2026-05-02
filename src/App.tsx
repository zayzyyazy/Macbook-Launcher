import { invoke } from "@tauri-apps/api/core";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import OrbitPanel from "./components/OrbitPanel";
import PlanetNode from "./components/PlanetNode";
import SettingsScreen from "./components/SettingsScreen";
import {
  deriveGlow,
  deriveStatus,
  heuristicCue,
  hydrateMemory,
  pickSuggestedOrbit,
} from "./state/suggestions";
import type {
  AppConfig,
  Memory,
  MemoryPayload,
  OrbitViewModel,
  PacCardLite,
  UniversePayload,
} from "./types";

type Screen = "home" | "settings";

function greetingPhrase() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning.";
  if (hour < 17) return "Good afternoon.";
  return "Good evening.";
}

function formatPathPreview(path?: string | null, max = 56) {
  if (!path) return null;
  if (path.length <= max) return path;
  return `…${path.slice(-max + 1)}`;
}

export default function App() {
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [memory, setMemory] = useState<Memory | null>(null);
  const [screen, setScreen] = useState<Screen>("home");
  const [activeOrbitId, setActiveOrbitId] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [aiLine, setAiLine] = useState<string | null>(null);
  const [pacCards, setPacCards] = useState<PacCardLite[]>([]);
  const [loginOpen, setLoginOpen] = useState(false);
  const [selection, setSelection] = useState<Set<string>>(() => new Set());
  const [settingsSession, bumpSettingsSession] = useState(0);

  const refresh = useCallback(async () => {
    const payload = await invoke<UniversePayload>("load_state");
    setConfig(payload.config);
    setMemory(hydrateMemory(payload.memory));
    const ids = new Set(payload.config.orbits.map((o) => o.id));
    setActiveOrbitId((current) =>
      current != null && ids.has(current) ? current : null,
    );
  }, []);

  const configRef = useRef(config);
  const memoryRef = useRef(memory);

  useEffect(() => {
    configRef.current = config;
  }, [config]);

  useEffect(() => {
    memoryRef.current = memory;
  }, [memory]);

  useEffect(() => {
    refresh().catch((err) => {
      console.error(err);
      setBanner("Unable to load Universe state.");
    });
  }, [refresh]);

  useEffect(() => {
    if (!banner) return undefined;
    const timer = window.setTimeout(() => setBanner(null), 6400);
    return () => window.clearTimeout(timer);
  }, [banner]);

  useEffect(() => {
    function esc(e: KeyboardEvent) {
      if (e.key === "Escape") setActiveOrbitId(null);
    }
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, []);

  const orbitViews = useMemo<OrbitViewModel[]>(() => {
    if (!config || !memory) return [];

    return config.orbits.map((orbit) => {
      const status = deriveStatus(orbit.id, memory as MemoryPayload);
      return {
        ...orbit,
        linkedFolder: orbit.linkedFolder ?? null,
        pacLaneHints: orbit.pacLaneHints ?? [],
        resources: orbit.resources ?? [],
        status,
        glow: deriveGlow(status),
        cueLine: heuristicCue(orbit.id, orbit, memory as MemoryPayload, status),
      };
    });
  }, [config, memory]);

  const suggestedId = useMemo(() => {
    if (!memory) return undefined;
    return pickSuggestedOrbit(
      orbitViews.map((orbit) => orbit.id),
      memory as MemoryPayload,
    );
  }, [memory, orbitViews]);

  const activeOrbitModel = orbitViews.find((orbit) => orbit.id === activeOrbitId) ?? null;

  /** Only rebuild selection when swapping workspaces · avoid wiping manual picks after memory refresh */
  useEffect(() => {
    if (!activeOrbitId) return;
    const snapshot = configRef.current;
    const orbit = snapshot?.orbits.find((item) => item.id === activeOrbitId);
    if (!orbit) return;

    const defaults = new Set(
      orbit.resources
        .filter(
          (resource) => resource.enabled && Boolean(resource.openByDefault),
        )
        .map((resource) => resource.id),
    );
    setSelection(defaults);
  }, [activeOrbitId]);

  /** Deps: active orbit only — avoids PAC/AI reset when config refreshes after a launch while the panel stays open */
  useEffect(() => {
    if (!activeOrbitId) {
      setPacCards([]);
      setAiLine(null);
      return;
    }

    let alive = true;
    const orbitKey = activeOrbitId;

    setPacCards([]);
    setAiLine(null);

    const focusTimer = window.setTimeout(() => {
      if (!alive) return;
      void invoke("record_orbit_focus", { orbitId: orbitKey }).catch(() => {});
    }, 0);

    const pacTimer = window.setTimeout(() => {
      if (!alive) return;
      invoke<PacCardLite[]>("fetch_related_action_cards", {
        orbitId: orbitKey,
        limit: 5,
      })
        .then((cards) => alive && setPacCards(cards ?? []))
        .catch(() => alive && setPacCards([]));
    }, 48);

    const aiTimer = window.setTimeout(() => {
      if (!alive) return;
      const snapshotMemory = memoryRef.current;
      const snapConfig = configRef.current;
      const baseOrbit = snapConfig?.orbits.find((o) => o.id === orbitKey);
      if (!snapshotMemory || !baseOrbit) return;

      const status = deriveStatus(orbitKey, snapshotMemory as MemoryPayload);
      const cue = heuristicCue(
        orbitKey,
        baseOrbit,
        snapshotMemory as MemoryPayload,
        status,
      );
      invoke<string | null>("optional_ai_hint", {
        areaTitle: baseOrbit.name,
        signalLine: cue,
      })
        .then((line) => {
          if (!alive) return;
          setAiLine(
            typeof line === "string" && line.trim().length ? line.trim() : null,
          );
        })
        .catch(() => alive && setAiLine(null));
    }, 640);

    return () => {
      alive = false;
      window.clearTimeout(focusTimer);
      window.clearTimeout(pacTimer);
      window.clearTimeout(aiTimer);
    };
  }, [activeOrbitId]);

  function toggleSelection(id: string) {
    setSelection((prev) => {
      const clone = new Set(prev);
      if (clone.has(id)) clone.delete(id);
      else clone.add(id);
      return clone;
    });
  }

  function selectRecommended() {
    if (!activeOrbitModel) return;
    const next = new Set(
      activeOrbitModel.resources
        .filter((resource) => resource.enabled && Boolean(resource.openByDefault))
        .map((resource) => resource.id),
    );
    setSelection(next);
  }

  function clearSelectionInternal() {
    setSelection(() => new Set());
  }

  function activateOrbit(orbitId: string) {
    setAiLine(null);
    setPacCards([]);
    setActiveOrbitId(orbitId);
  }

  async function refreshAfter(fn: () => Promise<void>) {
    try {
      await fn();
      await refresh();
    } catch (err) {
      setBanner(`${err}`);
    }
  }

  async function handleOpenSelected() {
    if (!activeOrbitModel) return;
    const ids = [...selection.values()];
    await refreshAfter(() =>
      invoke("launch_orbit_selected", {
        orbitId: activeOrbitModel.id,
        resourceIds: ids,
      }),
    );
    setBanner("Selected tools launched.");
  }

  async function handleOpenAll() {
    if (!activeOrbitModel) return;
    await refreshAfter(() =>
      invoke("launch_orbit_all", { orbitId: activeOrbitModel.id }),
    );
    setBanner("Entire toolkit launched.");
  }

  async function handleOpenBaseline() {
    if (!activeOrbitModel) return;
    await refreshAfter(() =>
      invoke("launch_orbit_defaults", { orbitId: activeOrbitModel.id }),
    );
    setBanner("Baseline stack launched.");
  }

  async function handleOpenSingle(id: string) {
    if (!activeOrbitModel) return;
    await refreshAfter(() =>
      invoke("launch_orbit_selected", {
        orbitId: activeOrbitModel.id,
        resourceIds: [id],
      }),
    );
    setBanner("Focused resource launched.");
  }

  async function handleRescan() {
    await refreshAfter(async () => {
      await invoke("rescan_orbits");
    });
    setBanner("Staging folders rebound.");
  }

  async function handlePersist(next: AppConfig) {
    try {
      await invoke("persist_config", { cfg: next });
      await refresh();
      setScreen("home");
      setBanner("Modes saved locally.");
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setBanner(`Save failed · ${message}`);
      throw err;
    }
  }

  async function handleDetectPac() {
    try {
      const guess = await invoke<string | null>("guess_action_cards_storage");
      if (guess) setBanner(`Detected PAC datastore · ${guess}`);
      else setBanner("PAC datastore not detected yet.");
      return guess;
    } catch (err) {
      setBanner(`${err}`);
      return null;
    }
  }

  async function handlePacApp() {
    const label = config?.pac.macAppName ?? "Personal Action Cards";
    try {
      await invoke("open_personal_action_cards", { macAppName: label });
    } catch (err) {
      setBanner(`${err}`);
    }
  }

  if (!config || !memory) {
    return (
      <main className="flex h-screen items-center justify-center text-sm uppercase tracking-[0.45em] text-zinc-500">
        Arriving…
      </main>
    );
  }

  const lastOrbitName =
    config.orbits.find((orbit) => orbit.id === memory.lastOrbitId)?.name ??
    "Not yet chosen";

  const relatedPreview = pacCards.slice(0, 2).map((card) => card.title);

  return (
    <main className="relative flex h-screen flex-col overflow-hidden text-white">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_15%_15%,rgba(76,93,237,0.22),transparent_60%)] opacity-95" />

      {screen === "settings" && (
        <SettingsScreen
          key={settingsSession}
          config={config}
          onClose={() => setScreen("home")}
          onSave={(draft) => handlePersist(draft)}
          detectPacPath={handleDetectPac}
        />
      )}

      <header className="relative z-20 flex shrink-0 items-start justify-between gap-8 px-12 pt-10">
        <div>
          <p className="text-xs uppercase tracking-[0.54em] text-zinc-500">
            Universe Launcher · v2
          </p>
          <h1 className="mt-4 max-w-2xl text-[2.75rem] font-semibold leading-snug tracking-tight text-transparent bg-gradient-to-r from-[#cdd7ff] via-[#eae6ff] to-[#cfd8ff] bg-clip-text">
            {greetingPhrase()}
            <br />
            What world are you entering?
          </h1>
        </div>

        <div className="flex flex-col items-end gap-3 text-xs text-zinc-400">
          <div className="flex flex-wrap justify-end gap-3">
            <button
              type="button"
              onClick={() => {
                bumpSettingsSession((value) => value + 1);
                setScreen("settings");
              }}
              className="rounded-3xl border border-white/15 bg-black/55 px-5 py-2 text-[11px] font-semibold uppercase tracking-[0.36em] text-zinc-100 transition hover:border-white/35 hover:text-white"
            >
              Settings
            </button>
            <button
              type="button"
              onClick={handleRescan}
              className="rounded-3xl border border-white/10 px-5 py-2 text-[11px] font-semibold uppercase tracking-[0.36em] text-zinc-300 transition hover:border-white/25"
            >
              Rescan staging
            </button>
            <button
              type="button"
              onClick={() => refresh().catch(console.error)}
              className="rounded-3xl border border-transparent px-4 py-2 text-[11px] uppercase tracking-[0.32em] text-zinc-500 hover:text-white"
            >
              Refresh
            </button>
          </div>
          <button
            type="button"
            onClick={() => setLoginOpen((v) => !v)}
            className="text-[11px] uppercase tracking-[0.32em] text-zinc-500 underline-offset-4 hover:text-white"
          >
            Open at login hint
          </button>
          {loginOpen && (
            <p className="max-w-xs text-[13px] normal-case tracking-normal leading-relaxed text-zinc-500">
              System Settings ▸ General ▸ Login Items ▸ add Universe Launcher. Run from Xcode / Terminal builds can also register helpers if you automate it later.
            </p>
          )}
        </div>
      </header>

      {banner && (
        <div className="relative z-40 px-12 pt-3 text-[12px] text-amber-200/90">{banner}</div>
      )}

      <section className="relative z-30 flex flex-1 items-center justify-center gap-8 overflow-x-auto px-12 pb-20 pt-8">
        {orbitViews.length === 0 ? (
          <p className="max-w-md text-center text-sm leading-relaxed text-zinc-500">
            No workspaces in your saved config. Open Settings to rebuild your list, or restore from a backup of{" "}
            <span className="text-zinc-400">config.json</span>.
          </p>
        ) : (
          orbitViews.map((orbit, index) => (
            <PlanetNode
              key={orbit.id}
              title={orbit.name}
              subtitle={orbit.tagline}
              tertiary={orbit.cueLine}
              glow={orbit.glow}
              status={orbit.status}
              accentFrom={orbit.accentFrom}
              accentTo={orbit.accentTo}
              animationDelay={`${index * 70}ms`}
              isSuggested={orbit.id === suggestedId}
              onActivate={() => activateOrbit(orbit.id)}
            />
          ))
        )}
      </section>

      <footer className="relative z-30 flex shrink-0 flex-wrap items-start gap-10 border-t border-white/12 bg-black/55 px-10 py-6 text-[12px] text-zinc-500 backdrop-blur-2xl">
        <div>
          <p className="text-[11px] uppercase tracking-[0.36em] text-zinc-500">Last orbit</p>
          <p className="mt-2 text-lg text-white">{lastOrbitName}</p>
        </div>

        <div>
          <p className="text-[11px] uppercase tracking-[0.36em] text-zinc-500">PAC bridge</p>
          <p className="mt-2 text-sm text-zinc-300">{formatPathPreview(config.pac.dataPath, 74)}</p>
          <p className="mt-2 max-w-xl text-[12px] text-zinc-500">
            Hinted cues · {relatedPreview.length ? relatedPreview.join(" · ") : "quiet for now"}
          </p>
        </div>

        <div className="ml-auto flex max-w-xl flex-col text-[12px]">
          <p>
            Settings file ·{" "}
            <span className="text-zinc-300">
              ~/Library/Application Support/Universe Launcher/config.json
            </span>
          </p>
          <p className="mt-2">
            Memory ·{" "}
            <span className="text-zinc-300">
              ~/Library/Application Support/Universe Launcher/memory.json
            </span>
          </p>
        </div>
      </footer>

      {activeOrbitModel && (
        <OrbitPanel
          orbit={activeOrbitModel}
          linkedPreview={formatPathPreview(activeOrbitModel.linkedFolder)}
          selection={selection}
          toggle={toggleSelection}
          selectRecommended={() => selectRecommended()}
          clearSelection={() => clearSelectionInternal()}
          onOpenSelected={() => void handleOpenSelected()}
          onOpenAll={() => void handleOpenAll()}
          onOpenBaseline={() => void handleOpenBaseline()}
          onOpenSingle={(id) => void handleOpenSingle(id)}
          aiLine={aiLine}
          pacCards={pacCards}
          pacVisible={Boolean(activeOrbitModel.pacIntegrationEnabled)}
          pacSource={config.pac.dataPath}
          onOpenPacApp={() => void handlePacApp()}
          onClose={() => setActiveOrbitId(null)}
        />
      )}
    </main>
  );
}
