export type ResourceKind =
  | "localApp"
  | "macApp"
  | "url"
  | "folder"
  | "cursor";

export interface OrbitResource {
  id: string;
  label: string;
  kind: ResourceKind;
  target: string;
  description?: string | null;
  enabled: boolean;
  openByDefault?: boolean;
}

export interface Orbit {
  id: string;
  name: string;
  tagline: string;
  accentFrom: string;
  accentTo: string;
  scanNames: string[];
  linkedFolder?: string | null;
  pacIntegrationEnabled: boolean;
  pacLaneHints: string[];
  resources: OrbitResource[];
}

export interface PacSettings {
  autoDetect: boolean;
  dataPath?: string | null;
  macAppName?: string | null;
}

export interface AppConfig {
  /** Persisted migrations (current bundle writes `3`). */
  schemaVersion: number;
  pac: PacSettings;
  /** User-defined workspace list · persisted as saved (new installs seed from bundled defaults). */
  orbits: Orbit[];
}

export interface Memory {
  lastOrbitId: string | null;
  lastOpenedTargets: Record<string, string>;
  usageLastOpenUnix: Record<string, number>;
}

/** Back-compat for older payloads */
export type MemoryPayload = Memory & {
  lastWorld?: string | null;
  lastOpenedProjectPath?: Record<string, string>;
};

export interface UniversePayload {
  config: AppConfig;
  memory: MemoryPayload;
}

export interface PacCardLite {
  id: string;
  title: string;
  status?: string | null;
  lane?: string | null;
}

export type OrbitStatus = "drifting" | "active" | "calm";

export interface OrbitViewModel extends Orbit {
  status: OrbitStatus;
  glow: number;
  cueLine: string;
}
