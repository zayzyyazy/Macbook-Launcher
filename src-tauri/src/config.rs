use crate::models::{AppConfig, Orbit, OrbitResource};
use crate::paths::{config_file, ensure_parent};
use serde::Deserialize;
use serde_json::Value;
use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};

const DEFAULT_EMBED: &str = include_str!("../default_config.json");

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct LegacyWorld {
    title: String,
    #[serde(default)]
    scan_names: Vec<String>,
    #[serde(default)]
    folder_path: Option<String>,
    #[serde(default)]
    actions: Vec<LegacyAction>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct LegacyAction {
    id: String,
    label: String,
    kind: String,
    target: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct LegacyAppConfig {
    #[serde(default)]
    #[allow(dead_code)]
    version: u32,
    #[serde(default)]
    worlds: HashMap<String, LegacyWorld>,
}

fn normalize_name(s: &str) -> String {
    s.trim()
        .to_lowercase()
        .chars()
        .filter(|c| c.is_alphanumeric())
        .collect()
}

fn directory_matches(candidate: &str, needles: &[String]) -> bool {
    let cand = normalize_name(candidate);
    for n in needles {
        let nn = normalize_name(n);
        if nn.is_empty() {
            continue;
        }
        if cand == nn || cand.contains(&nn) {
            return true;
        }
    }
    false
}

pub fn root_dirs() -> Vec<PathBuf> {
    let mut v = Vec::new();
    if let Some(h) = dirs::home_dir() {
        for rel in [
            "Desktop",
            "Documents",
            "Projects",
            "Developer",
            "dev",
            "Code",
        ] {
            v.push(h.join(rel));
        }
    }
    v
}

fn scan_for_folder(scan_names: &[String]) -> Option<String> {
    if scan_names.is_empty() {
        return None;
    }
    let roots = root_dirs();
    for root in roots {
        if let Ok(entries) = std::fs::read_dir(&root) {
            for e in entries.flatten() {
                if !e.file_type().map(|t| t.is_dir()).unwrap_or(false) {
                    continue;
                }
                let fname = e.file_name().to_string_lossy().to_string();
                if directory_matches(&fname, scan_names) {
                    return e.path().to_str().map(|s| s.to_owned());
                }
            }
        }
    }
    None
}

fn apply_linked_scan(config: &mut AppConfig) {
    for orbit in &mut config.orbits {
        if orbit.linked_folder.is_none()
            || orbit
                .linked_folder
                .as_deref()
                .map_or(false, |p| !Path::new(p).exists())
        {
            if let Some(found) = scan_for_folder(&orbit.scan_names) {
                orbit.linked_folder = Some(found);
            }
        }
    }
}

pub fn default_app_config() -> AppConfig {
    serde_json::from_str(DEFAULT_EMBED).unwrap_or_else(|_| AppConfig {
        schema_version: 3,
        pac: crate::models::PacSettings::default(),
        orbits: vec![],
    })
}

/// Persisted sanitization only: bump schema, dedupe orbit ids (first occurrence wins).
/// Does **not** re-insert bundled defaults · user-removable orbits stay removed.
pub fn finalize_config_for_disk(mut cfg: AppConfig) -> AppConfig {
    dedupe_orbits_by_id(&mut cfg);
    cfg.schema_version = 3;
    cfg
}

fn dedupe_orbits_by_id(config: &mut AppConfig) {
    let mut seen: HashSet<String> = HashSet::new();
    config.orbits.retain(|o| seen.insert(o.id.clone()));
}

fn migrate_v1(legacy: LegacyAppConfig) -> AppConfig {
    let mut orbits = vec![];
    for (key, w) in legacy.worlds.into_iter() {
        let orbit_id = format!("orbit-{key}");
        let mut resources = vec![];
        for action in w.actions {
            resources.push(map_legacy_action(action, &orbit_id));
        }
        let accent = accents_for_migration_key(&key);
        orbits.push(Orbit {
            id: orbit_id.clone(),
            name: w.title,
            tagline: format!("Imported mode · `{key}`"),
            accent_from: accent.0.into(),
            accent_to: accent.1.into(),
            scan_names: w.scan_names.clone(),
            linked_folder: w.folder_path.clone(),
            pac_integration_enabled: false,
            pac_lane_hints: pac_hints_for_migration(&key),
            resources,
        });
    }

    AppConfig {
        schema_version: 3,
        pac: crate::models::PacSettings {
            auto_detect: true,
            ..Default::default()
        },
        orbits,
    }
}

fn pac_hints_for_migration(key: &str) -> Vec<String> {
    match key {
        "study" => vec!["study".into(), "uni".into()],
        "research" => vec!["research".into()],
        "build" | "plan" => vec!["build".into(), "admin".into(), "shipping".into()],
        _ => vec![],
    }
}

fn accents_for_migration_key(key: &str) -> (&'static str, &'static str) {
    match key {
        "plan" => ("rgba(123,247,247,1)", "rgba(79,131,246,1)"),
        "study" => ("rgba(125,207,255,1)", "rgba(99,126,246,1)"),
        "research" => ("rgba(237,173,255,1)", "rgba(139,148,247,1)"),
        "build" => ("rgba(157,239,207,1)", "rgba(56,239,217,1)"),
        _ => ("rgba(200,221,253,1)", "rgba(120,169,246,1)"),
    }
}

fn map_legacy_action(action: LegacyAction, orbit_slug: &str) -> OrbitResource {
    let kind = match action.kind.as_str() {
        "folder" | "directory" => "folder",
        "url" => "url",
        "cursor" => "cursor",
        _ => "macApp",
    };

    OrbitResource {
        id: format!("legacy-{orbit_slug}-{}", action.id),
        label: action.label.clone(),
        kind: kind.into(),
        target: normalize_legacy_target(kind, action.target.trim()),
        description: Some("Imported from Launcher v1".into()),
        enabled: true,
        open_by_default: false,
    }
}

fn normalize_legacy_target(_kind: &str, target: &str) -> String {
    if target == "__WORLD_FOLDER__" {
        return "__ORBIT_FOLDER__".into();
    }
    target.into()
}

pub fn load_or_create_config() -> Result<AppConfig, String> {
    let path = config_file();
    if !path.exists() {
        let cfg = apply_scan_wrap(default_app_config());
        save_config(&cfg)?;
        return Ok(cfg);
    }

    let txt = std::fs::read_to_string(&path).map_err(|e| e.to_string())?;
    let parsed: Value = serde_json::from_str(&txt).map_err(|e| e.to_string())?;

    let mut config =
        if parsed.get("schemaVersion").and_then(|v| v.as_u64()).is_some_and(|ver| ver >= 2)
            || parsed.get("schema_version").and_then(|v| v.as_u64()).is_some_and(|ver| ver >= 2)
            || parsed.get("orbits").is_some()
        {
            serde_json::from_value::<AppConfig>(parsed.clone()).map_err(|e| e.to_string())?
        } else {
            let legacy: LegacyAppConfig = serde_json::from_value(parsed).map_err(|e| e.to_string())?;
            let migrated = migrate_v1(legacy);
            save_config(&migrated).ok();
            migrated
        };

    let previous_schema = config.schema_version;
    config.schema_version = 3;

    hydrate_pac_path(&mut config);

    let hydrated = apply_scan_wrap(config);

    if previous_schema < 3 {
        let _ = save_config(&hydrated);
    }

    Ok(hydrated)
}

fn hydrate_pac_path(config: &mut AppConfig) {
    if config.pac.data_path.as_ref().map_or(true, |p| !Path::new(p).exists())
        && config.pac.auto_detect
    {
        if let Some(p) = crate::pac::guess_pac_json_path() {
            if let Some(path) = p.to_str() {
                config.pac.data_path = Some(path.to_owned());
            }
        }
    }
}

fn apply_scan_wrap(mut cfg: AppConfig) -> AppConfig {
    apply_linked_scan(&mut cfg);
    cfg
}

pub fn save_config(config: &AppConfig) -> Result<(), String> {
    let path = config_file();
    ensure_parent(&path).map_err(|e| e.to_string())?;

    let txt = serde_json::to_string_pretty(config).map_err(|e| e.to_string())?;
    std::fs::write(path, txt).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn rescan_orbits() -> Result<AppConfig, String> {
    let mut cfg = load_or_create_config()?;
    for orbit in &mut cfg.orbits {
        orbit.linked_folder = None;
    }
    hydrate_pac_path(&mut cfg);
    apply_linked_scan(&mut cfg);
    let finalized = finalize_config_for_disk(cfg);
    save_config(&finalized)?;
    Ok(finalized)
}
