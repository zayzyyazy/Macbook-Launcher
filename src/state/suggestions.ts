import type { Memory, MemoryPayload, OrbitStatus, Orbit } from "../types";

const DAY = 86400;

function daysSince(ts: number | undefined): number {
  if (ts == null) return 999;
  const now = Date.now() / 1000;
  return Math.max(0, (now - ts) / DAY);
}

function memoryKeys(memory: MemoryPayload) {
  return memory.usageLastOpenUnix ?? {};
}

export function deriveStatus(id: string, memory: MemoryPayload): OrbitStatus {
  const map = memoryKeys(memory);
  const last = map[id];
  if (last == null) return "drifting";
  const days = daysSince(last);
  if (days < 0.85) return "active";
  if (days >= 5) return "drifting";
  return "calm";
}

export function deriveGlow(status: OrbitStatus): number {
  if (status === "drifting") return 1;
  if (status === "active") return 0.35;
  return 0.55;
}

export function heuristicCue(
  id: string,
  orbit: Orbit,
  memory: MemoryPayload,
  status: OrbitStatus,
): string {
  const folder = orbit.linkedFolder ?? undefined;
  const lastOpened =
    memory.lastOpenedTargets?.[id] ??
    memory.lastOpenedProjectPath?.[id];

  switch (status) {
    case "drifting":
      if (folder) return `${orbit.name} is quiet · revisit ${truncate(folder, 54)}`;
      return `Lay rails for ${orbit.name} · link a staging folder`;
    case "active":
      return lastOpened
        ? `Momentum carries · ${truncate(lastOpened, 48)}`
        : folder
          ? `Toolkit warmed · anchored to linked folder`
          : `Tune ${orbit.name} inside Settings`;
    default:
      return folder
        ? `Calm aperture · staged at linked folder`
        : `Maintain ${orbit.name} resources in Settings`;
  }
}

function truncate(s: string, n: number): string {
  if (s.length <= n) return s;
  return `…${s.slice(-n + 1)}`;
}

export function pickSuggestedOrbit(ids: string[], memory: MemoryPayload): string | undefined {
  const map = memoryKeys(memory);
  if (ids.length === 0) return undefined;

  let best: string | undefined;
  let bestScore = -1;

  for (const id of ids) {
    const last = map[id];
    const drift = Math.min(daysSince(last), 30);
    if (drift > bestScore) {
      bestScore = drift;
      best = id;
    }
  }
  return best;
}

export function hydrateMemory(memory: MemoryPayload): Memory {
  return {
    lastOrbitId: memory.lastOrbitId ?? memory.lastWorld ?? null,
    lastOpenedTargets:
      memory.lastOpenedTargets ??
      memory.lastOpenedProjectPath ??
      {},
    usageLastOpenUnix: memory.usageLastOpenUnix ?? {},
  };
}
