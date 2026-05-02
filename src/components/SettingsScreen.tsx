import { useCallback, useEffect, useMemo, useState } from "react";
import type { AppConfig, Orbit, OrbitResource, ResourceKind } from "../types";

interface SettingsScreenProps {
  config: AppConfig;
  onSave: (draft: AppConfig) => Promise<void>;
  onClose: () => void;
  detectPacPath: () => Promise<string | null>;
}

function newResourceId() {
  return `res-${crypto.randomUUID().slice(0, 8)}`;
}

function duplicateOrbits(config: AppConfig): AppConfig {
  try {
    return structuredClone(config);
  } catch {
    return JSON.parse(JSON.stringify(config)) as AppConfig;
  }
}

const RESOURCE_KIND_OPTIONS: ResourceKind[] = [
  "localApp",
  "macApp",
  "folder",
  "url",
  "cursor",
];

function resourceKindLabel(kind: ResourceKind): string {
  switch (kind) {
    case "localApp":
      return "Local .app bundle";
    case "macApp":
      return "Mac app (name or path)";
    case "folder":
      return "Folder / project path";
    case "url":
      return "URL";
    case "cursor":
      return "Cursor (opens folder)";
    default:
      return kind;
  }
}

export default function SettingsScreen({
  config,
  onSave,
  onClose,
  detectPacPath,
}: SettingsScreenProps) {
  const [draft, setDraft] = useState(() => duplicateOrbits(config));
  const [activeId, setActiveId] = useState(() => config.orbits[0]?.id ?? "");
  const [saving, setSaving] = useState(false);
  /** Orbit awaiting inline “Yes — delete” · cancelled by switching workspace or Cancel */
  const [deletePendingId, setDeletePendingId] = useState<string | null>(null);
  const [deleteBlockedHint, setDeleteBlockedHint] = useState<string | null>(null);

  function selectWorkspace(orbitId: string) {
    setDeletePendingId(null);
    setDeleteBlockedHint(null);
    setActiveId(orbitId);
  }

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setDeletePendingId(null);
        setDeleteBlockedHint(null);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const activeOrbit = useMemo(
    () => draft.orbits.find((orbit) => orbit.id === activeId) ?? draft.orbits[0],
    [draft.orbits, activeId],
  );

  const patchActive = useCallback(
    (partial: Partial<Orbit>) => {
      const target = activeId;
      setDraft((prev) => ({
        ...prev,
        orbits: prev.orbits.map((orbit) =>
          orbit.id === target ? { ...orbit, ...partial } : orbit,
        ),
      }));
    },
    [activeId],
  );

  async function handleSave() {
    setSaving(true);
    try {
      await onSave({
        ...draft,
        schemaVersion: 3,
      });
    } catch {
      /* parent shows banner */
    } finally {
      setSaving(false);
    }
  }

  async function handleDetectPac() {
    try {
      const path = await detectPacPath();
      if (path) {
        setDraft((prev) => ({
          ...prev,
          pac: { ...prev.pac, dataPath: path, autoDetect: true },
        }));
      }
    } catch {
      /* banner handled upstream */
    }
  }

  function updateResource(nextResource: OrbitResource) {
    const target = activeId;
    setDraft((prev) => ({
      ...prev,
      orbits: prev.orbits.map((orbit) =>
        orbit.id !== target
          ? orbit
          : {
              ...orbit,
              resources: orbit.resources.map((resource) =>
                resource.id === nextResource.id ? nextResource : resource,
              ),
            },
      ),
    }));
  }

  function addResource() {
    const parentId = activeId;
    const blank: OrbitResource = {
      id: newResourceId(),
      label: "New resource",
      kind: "macApp",
      target: "Safari",
      description: null,
      enabled: true,
      openByDefault: false,
    };

    setDraft((prev) => ({
      ...prev,
      orbits: prev.orbits.map((orbit) =>
        orbit.id === parentId ? { ...orbit, resources: [...orbit.resources, blank] } : orbit,
      ),
    }));
  }

  function removeResource(resourceId: string) {
    const parentId = activeId;
    setDraft((prev) => ({
      ...prev,
      orbits: prev.orbits.map((orbit) =>
        orbit.id === parentId
          ? {
              ...orbit,
              resources: orbit.resources.filter((resource) => resource.id !== resourceId),
            }
          : orbit,
      ),
    }));
  }

  function moveResource(index: number, direction: -1 | 1) {
    const parentId = activeId;
    const nextIndex = index + direction;
    setDraft((prev) => ({
      ...prev,
      orbits: prev.orbits.map((orbit) => {
        if (orbit.id !== parentId) return orbit;
        if (nextIndex < 0 || nextIndex >= orbit.resources.length) return orbit;
        const list = [...orbit.resources];
        const temp = list[nextIndex];
        list[nextIndex] = list[index];
        list[index] = temp;
        return { ...orbit, resources: list };
      }),
    }));
  }

  function beginDeleteWorkspace(idToRemove: string) {
    if (draft.orbits.length <= 1) {
      setDeleteBlockedHint("Keep at least one workspace.");
      setDeletePendingId(null);
      return;
    }
    setDeleteBlockedHint(null);
    setDeletePendingId(idToRemove);
  }

  function cancelDeleteWorkspace() {
    setDeletePendingId(null);
    setDeleteBlockedHint(null);
  }

  function confirmRemoveWorkspace(idToRemove: string) {
    if (draft.orbits.length <= 1) return;

    const nextOrbits = draft.orbits.filter((orbit) => orbit.id !== idToRemove);

    setDraft((prev) => ({
      ...prev,
      orbits: nextOrbits,
    }));

    const firstRemaining = nextOrbits[0]?.id ?? "";

    setActiveId((current) => {
      if (current !== idToRemove) return current;
      return firstRemaining;
    });

    setDeletePendingId(null);
    setDeleteBlockedHint(null);
  }

  if (!activeOrbit) {
    return (
      <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/85 text-zinc-400">
        Nothing to edit · reopen from home.
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-40 overflow-y-auto bg-[#07060c] px-6 py-8 text-white sm:px-10">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 pb-28">
        <header className="flex flex-wrap items-start justify-between gap-4 rounded-[34px] border border-white/10 bg-white/5 px-8 py-6 backdrop-blur-2xl">
          <div>
            <p className="text-[11px] uppercase tracking-[0.48em] text-zinc-500">
              Workspace editor
            </p>
            <h1 className="mt-2 text-4xl font-semibold tracking-tight text-white">
              Configure launcher
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-zinc-400">
              Changes apply when you tap Save · written to disk for the next launch. You can delete whole workspaces (kept to at least one slot so the launcher stays usable).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              className="rounded-3xl border border-white/10 px-5 py-2 text-[11px] font-semibold uppercase tracking-[0.32em] text-zinc-200 transition hover:border-white/30 hover:text-white"
              onClick={onClose}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              className="rounded-3xl border border-white/30 bg-white/15 px-6 py-2 text-[11px] font-semibold uppercase tracking-[0.32em] text-white hover:bg-white/25 disabled:opacity-35"
              onClick={() => void handleSave()}
            >
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
        </header>

        <div className="grid gap-6 lg:grid-cols-[272px,minmax(0,1fr)]">
          <aside className="h-fit rounded-[32px] border border-white/10 bg-black/50 p-5">
            <p className="text-[11px] uppercase tracking-[0.34em] text-zinc-500">Workspaces</p>
            <div className="mt-5 space-y-2">
              {draft.orbits.map((orbit) => (
                <button
                  type="button"
                  key={orbit.id}
                  onClick={() => selectWorkspace(orbit.id)}
                  className={`w-full rounded-3xl border px-5 py-3 text-left transition ${
                    orbit.id === activeOrbit.id
                      ? "border-white/35 bg-white/10"
                      : "border-transparent bg-black/35 hover:border-white/12"
                  }`}
                >
                  <div className="text-sm font-semibold text-white">{orbit.name}</div>
                  <div className="text-[11px] uppercase tracking-[0.26em] text-zinc-500">
                    {
                      orbit.resources.filter((resource) => resource.enabled)
                        .length
                    }
                    /
                    {orbit.resources.length} tools
                  </div>
                </button>
              ))}
            </div>
          </aside>

          <section className="rounded-[34px] border border-white/10 bg-gradient-to-br from-black/92 via-black/94 to-black/90 px-8 py-7 shadow-inner shadow-black/40">
            <div className="flex flex-wrap items-start justify-between gap-4 pb-8">
              <div>
                <p className="text-[11px] uppercase tracking-[0.42em] text-zinc-500">
                  Editing
                </p>
                <h2 className="text-4xl font-semibold tracking-tight">{activeOrbit.name}</h2>
                <p className="text-xs uppercase tracking-[0.32em] text-zinc-600">
                  Internal id · {activeOrbit.id}
                </p>
              </div>
              <div className="flex max-w-xs flex-col items-end gap-2 text-right">
                {deletePendingId === activeOrbit.id ? (
                  <>
                    <p className="text-sm leading-snug text-red-100/95">
                      Remove “{activeOrbit.name}” from Settings and home? Save to write to disk.
                    </p>
                    <div className="flex flex-wrap justify-end gap-2 pt-1">
                      <button
                        type="button"
                        className="rounded-3xl border border-white/20 px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.28em] text-zinc-200 transition hover:border-white/40 hover:text-white"
                        onClick={cancelDeleteWorkspace}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        className="rounded-3xl border border-red-500/50 bg-red-500/15 px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.28em] text-red-100 transition hover:bg-red-500/25"
                        onClick={() => confirmRemoveWorkspace(activeOrbit.id)}
                      >
                        Yes — delete
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => beginDeleteWorkspace(activeOrbit.id)}
                      className="rounded-3xl border border-red-500/35 px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.32em] text-red-300 transition hover:bg-red-500/10"
                    >
                      Delete workspace
                    </button>
                    {deleteBlockedHint ? (
                      <p className="text-[11px] leading-relaxed text-amber-200/85">
                        {deleteBlockedHint}
                      </p>
                    ) : null}
                  </>
                )}
              </div>
            </div>

            <div className="grid gap-5 md:grid-cols-2">
              <Field
                label="Workspace name"
                value={activeOrbit.name}
                onChange={(value) => patchActive({ name: value })}
              />
              <Field
                label="Short description"
                value={activeOrbit.tagline}
                hint="Shows under the orbit on the home constellation"
                onChange={(value) => patchActive({ tagline: value })}
              />
            </div>

            <div className="mt-5 grid gap-5 md:grid-cols-2">
              <Field
                label="Accent color (start)"
                value={activeOrbit.accentFrom}
                onChange={(value) => patchActive({ accentFrom: value })}
              />
              <Field
                label="Accent color (end)"
                value={activeOrbit.accentTo}
                onChange={(value) => patchActive({ accentTo: value })}
              />
            </div>

            <div className="mt-5 grid gap-5 md:grid-cols-2">
              <Field
                label="Folder scan hints (comma-separated)"
                value={activeOrbit.scanNames.join(", ")}
                onChange={(value) =>
                  patchActive({
                    scanNames: value
                      .split(",")
                      .map((hint) => hint.trim())
                      .filter(Boolean),
                  })
                }
              />
              <Field
                label="Manual folder override"
                placeholder="/absolute/path or leave blank"
                value={activeOrbit.linkedFolder ?? ""}
                onChange={(value) =>
                  patchActive({
                    linkedFolder: value.trim() ? value.trim() : null,
                  })
                }
              />
            </div>

            <ToggleRow
              label="Personal Action Cards"
              subtitle="Show related cards pulled from PAC storage"
              checked={activeOrbit.pacIntegrationEnabled}
              onChange={(pacIntegrationEnabled) => patchActive({ pacIntegrationEnabled })}
            />

            <div className="mt-5 rounded-[28px] border border-white/10 bg-black/45 p-5">
              <p className="text-[11px] uppercase tracking-[0.36em] text-zinc-500">
                PAC lane hints
              </p>
              <textarea
                className="mt-3 w-full rounded-3xl border border-white/12 bg-black/40 px-4 py-3 text-sm text-white"
                rows={2}
                value={activeOrbit.pacLaneHints.join(", ")}
                placeholder="research, study, job"
                onChange={(evt) =>
                  patchActive({
                    pacLaneHints: evt.target.value
                      .split(",")
                      .map((hint) => hint.trim())
                      .filter(Boolean),
                  })
                }
              />
            </div>

            <div className="mt-7 rounded-[28px] border border-white/10 bg-black/45 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] uppercase tracking-[0.36em] text-zinc-500">
                    PAC storage path
                  </p>
                  <p className="text-xs text-zinc-500">
                    Point this at the JSON datastore Personal Action Cards writes to.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDetectPac()}
                  className="rounded-full border border-white/20 px-4 py-2 text-[11px] uppercase tracking-[0.32em] text-zinc-200"
                >
                  Auto-detect
                </button>
              </div>
              <div className="mt-4 space-y-4">
                <Field
                  label="Path"
                  value={draft.pac.dataPath ?? ""}
                  onChange={(value) =>
                    setDraft((prev) => ({
                      ...prev,
                      pac: {
                        ...prev.pac,
                        dataPath: value.trim() === "" ? null : value.trim(),
                      },
                    }))
                  }
                />
                <Field
                  label="PAC macOS app name"
                  value={draft.pac.macAppName ?? "Personal Action Cards"}
                  onChange={(label) =>
                    setDraft((prev) => ({
                      ...prev,
                      pac: {
                        ...prev.pac,
                        macAppName: label.trim() === "" ? null : label.trim(),
                      },
                    }))
                  }
                />
                <ToggleRow
                  label="Auto-bind PAC path on launch"
                  subtitle="Continues trying to discover storage when missing"
                  checked={draft.pac.autoDetect ?? true}
                  onChange={(autoDetect) =>
                    setDraft((prev) => ({
                      ...prev,
                      pac: { ...prev.pac, autoDetect },
                    }))
                  }
                />
              </div>
            </div>

            <div className="mt-10 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] uppercase tracking-[0.36em] text-zinc-500">
                    Linked tools
                  </p>
                  <p className="text-xs text-zinc-500">
                    Local apps (.app bundles), native macOS apps, URLs, folders, Cursor projects.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={addResource}
                  className="rounded-full border border-white/20 px-5 py-2 text-[11px] font-semibold uppercase tracking-[0.32em] text-white"
                >
                  Add resource
                </button>
              </div>

              <div className="space-y-4">
                {activeOrbit.resources.map((resource, index) => (
                  <div
                    key={resource.id}
                    className="space-y-4 rounded-[30px] border border-white/10 bg-black/50 p-5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex gap-2">
                        <IconButton
                          label="↑"
                          disabled={index === 0}
                          onPress={() => moveResource(index, -1)}
                        />
                        <IconButton
                          label="↓"
                          disabled={index === activeOrbit.resources.length - 1}
                          onPress={() => moveResource(index, 1)}
                        />
                      </div>
                      <button
                        type="button"
                        className="text-[11px] uppercase tracking-[0.32em] text-red-300"
                        onClick={() => removeResource(resource.id)}
                      >
                        Remove
                      </button>
                    </div>

                    <Field
                      label="Label"
                      value={resource.label}
                      onChange={(value) =>
                        updateResource({
                          ...resource,
                          label: value,
                        })
                      }
                    />

                    <div className="grid gap-4 md:grid-cols-[210px,minmax(0,1fr)]">
                      <div>
                        <span className="text-[11px] uppercase tracking-[0.34em] text-zinc-500">
                          Kind
                        </span>
                        <select
                          className="mt-3 w-full rounded-3xl border border-white/12 bg-neutral-950 px-3 py-3 text-[12px] font-medium text-white"
                          value={resource.kind}
                          onChange={(evt) =>
                            updateResource({
                              ...resource,
                              kind: evt.target.value as ResourceKind,
                            })
                          }
                        >
                          {RESOURCE_KIND_OPTIONS.map((kindOption) => (
                            <option key={kindOption} value={kindOption} className="bg-neutral-950">
                              {resourceKindLabel(kindOption)}
                            </option>
                          ))}
                        </select>
                      </div>
                      <Field
                        label="Target"
                        hint="mac app name · https://… · absolute path · __ORBIT_FOLDER__"
                        value={resource.target}
                        onChange={(value) =>
                          updateResource({
                            ...resource,
                            target: value,
                          })
                        }
                      />
                    </div>

                    <Field
                      label="Description (optional)"
                      value={resource.description ?? ""}
                      onChange={(value) =>
                        updateResource({
                          ...resource,
                          description: value.trim() === "" ? null : value.trim(),
                        })
                      }
                    />

                    <div className="flex flex-wrap gap-6 text-[11px] uppercase tracking-[0.32em] text-zinc-400">
                      <label className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          className="accent-emerald-300"
                          checked={resource.enabled}
                          onChange={(evt) =>
                            updateResource({
                              ...resource,
                              enabled: evt.target.checked,
                            })
                          }
                        />
                        enabled
                      </label>
                      <label className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          className="accent-emerald-300"
                          checked={Boolean(resource.openByDefault)}
                          onChange={(evt) =>
                            updateResource({
                              ...resource,
                              openByDefault: evt.target.checked,
                            })
                          }
                        />
                        include in baseline
                      </label>
                    </div>
                  </div>
                ))}
                {!activeOrbit.resources.length && (
                  <p className="rounded-[28px] border border-dashed border-white/15 px-5 py-6 text-center text-sm text-zinc-500">
                    No resources yet · add your first tool.
                  </p>
                )}
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

function IconButton({
  label,
  disabled,
  onPress,
}: {
  label: string;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onPress}
      className="h-9 w-9 rounded-2xl border border-white/15 text-sm text-zinc-200 transition hover:border-white/35 disabled:opacity-30"
    >
      {label}
    </button>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  hint,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  hint?: string;
}) {
  return (
    <label className="flex flex-col text-sm">
      <span className="text-[11px] uppercase tracking-[0.34em] text-zinc-500">{label}</span>
      <input
        placeholder={placeholder}
        className="mt-3 rounded-3xl border border-white/12 bg-black/40 px-4 py-3 text-sm text-white"
        value={value}
        onChange={(evt) => onChange(evt.target.value)}
      />
      {hint && <span className="mt-2 text-[11px] text-zinc-500">{hint}</span>}
    </label>
  );
}

function ToggleRow({
  label,
  subtitle,
  checked,
  onChange,
}: {
  label: string;
  subtitle: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-[28px] border border-white/10 bg-black/45 px-6 py-4">
      <div>
        <p className="text-sm font-semibold text-white">{label}</p>
        <p className="text-[12px] text-zinc-500">{subtitle}</p>
      </div>
      <label className="inline-flex items-center gap-2">
        <input
          type="checkbox"
          className="h-6 w-6 accent-emerald-300"
          checked={checked}
          onChange={(evt) => onChange(evt.target.checked)}
        />
      </label>
    </div>
  );
}
