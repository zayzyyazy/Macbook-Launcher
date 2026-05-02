mod config;
mod launcher;
mod memory;
mod models;
mod pac;
mod paths;

use chrono::Utc;
use models::{AppConfig, Memory, OrbitResource, PacCardLite, UniverseState};
use paths::{config_file, ensure_parent, memory_file};
use serde::Deserialize;
use std::collections::HashSet;
use std::thread;
use std::time::Duration;

fn find_orbit<'a>(
    cfg: &'a AppConfig,
    orbit_id: &str,
) -> Result<(usize, &'a models::Orbit), String> {
    cfg.orbits
        .iter()
        .enumerate()
        .find(|(_, o)| o.id == orbit_id)
        .ok_or_else(|| format!("Unknown orbit `{orbit_id}`"))
}

#[tauri::command]
fn load_state() -> Result<UniverseState, String> {
    Ok(UniverseState {
        config: config::load_or_create_config()?,
        memory: memory::load_memory().unwrap_or_default(),
    })
}

#[tauri::command]
fn save_memory_state(mem: Memory) -> Result<(), String> {
    memory::save_memory(&mem)
}

fn prune_memory_for_removed_orbits(cfg: &AppConfig) -> Result<(), String> {
    let valid_ids: HashSet<String> = cfg.orbits.iter().map(|o| o.id.clone()).collect();
    let mut mem = memory::load_memory().unwrap_or_default();
    let last = mem.last_orbit_id.take();
    mem.last_orbit_id = last.filter(|id| valid_ids.contains(id));
    mem.last_opened_targets
        .retain(|id, _| valid_ids.contains(id));
    mem.usage_last_open_unix
        .retain(|id, _| valid_ids.contains(id));
    memory::save_memory(&mem)
}

#[tauri::command]
fn persist_config(cfg: AppConfig) -> Result<(), String> {
    let sanitized = config::finalize_config_for_disk(cfg);
    config::save_config(&sanitized)?;
    prune_memory_for_removed_orbits(&sanitized)
}

fn touch_visit(mem: &mut Memory, orbit_id: &str, primary_path: Option<String>, kinds: &[String]) {
    let now = Utc::now().timestamp();
    mem.last_orbit_id = Some(orbit_id.to_string());
    mem.usage_last_open_unix
        .insert(orbit_id.to_string(), now);

    if let (Some(path), Some(first_kind)) = (primary_path, kinds.first()) {
        let lk = first_kind.to_ascii_lowercase();
        if matches!(
            lk.as_str(),
            "folder" | "directory" | "cursor" | "localapp"
        ) {
            mem.last_opened_targets
                .insert(orbit_id.to_string(), path);
        }
    }
}

#[tauri::command]
fn launch_orbit_selected(orbit_id: String, resource_ids: Vec<String>) -> Result<(), String> {
    if resource_ids.is_empty() {
        return Err("Select at least one resource · or tap Open baseline.".into());
    }
    launch_internal(&orbit_id, Selection::Ids(HashSet::from_iter(resource_ids)))
}

#[tauri::command]
fn launch_orbit_all(orbit_id: String) -> Result<(), String> {
    launch_internal(&orbit_id, Selection::AllEnabled)
}

#[tauri::command]
fn launch_orbit_defaults(orbit_id: String) -> Result<(), String> {
    launch_internal(&orbit_id, Selection::Defaults)
}

enum Selection {
    AllEnabled,
    Defaults,
    Ids(HashSet<String>),
}

fn launch_internal(orbit_key: &str, selection: Selection) -> Result<(), String> {
    let cfg = config::load_or_create_config()?;
    let (_, orbit) = find_orbit(&cfg, orbit_key)?;

    let mut planned: Vec<&OrbitResource> = Vec::new();
    match &selection {
        Selection::AllEnabled => {
            for res in &orbit.resources {
                if res.enabled {
                    planned.push(res);
                }
            }
        }
        Selection::Defaults => {
            for res in &orbit.resources {
                if res.enabled && res.open_by_default {
                    planned.push(res);
                }
            }
            if planned.is_empty() {
                return Err(
                    "No baseline resources flagged · toggle “Open baseline” inside Settings.".into(),
                );
            }
        }
        Selection::Ids(ids) => {
            if ids.is_empty() {
                return Err("Nothing selected.".into());
            }
            for res in &orbit.resources {
                if res.enabled && ids.contains(&res.id) {
                    planned.push(res);
                }
            }
            if planned.is_empty() {
                return Err(
                    "Selected resources are disabled · re-enable inside Settings.".into(),
                );
            }
        }
    }

    if planned.is_empty() {
        return Err("No launchable tools for this orbit yet · open Settings.".into());
    }

    let mut kinds_log = Vec::new();
    let mut primary_path: Option<String> = None;

    for res in &planned {
        let resolved =
            launcher::resolve_placeholder(orbit.linked_folder.as_ref(), res.target.trim())?;
        let kind_key = res.kind.trim().to_string();
        launcher::launch(&kind_key, &resolved)?;
        thread::sleep(Duration::from_millis(95));
        kinds_log.push(kind_key.clone());

        if primary_path.is_none() {
            let lowered = kind_key.to_ascii_lowercase();
            if matches!(
                lowered.as_str(),
                "folder" | "directory" | "cursor" | "localapp"
            ) {
                primary_path = Some(resolved);
            }
        }
    }

    let mut mem = memory::load_memory().unwrap_or_default();
    touch_visit(&mut mem, orbit_key, primary_path, &kinds_log);
    memory::save_memory(&mem)?;
    Ok(())
}

#[tauri::command]
fn record_orbit_focus(orbit_id: String) -> Result<(), String> {
    let mut mem = memory::load_memory().unwrap_or_default();
    mem.last_orbit_id = Some(orbit_id.clone());
    mem.usage_last_open_unix.insert(orbit_id, Utc::now().timestamp());
    memory::save_memory(&mem)
}

#[tauri::command]
fn optional_ai_hint(area_title: String, signal_line: String) -> Result<Option<String>, String> {
    let Ok(key) = std::env::var("OPENAI_API_KEY") else {
        return Ok(None);
    };
    if key.trim().is_empty() {
        return Ok(None);
    }

    let body = serde_json::json!({
        "model": "gpt-4o-mini",
        "temperature": 0.65,
        "max_tokens": 60,
        "messages": [{
            "role": "system",
            "content": "You reply with ONE short calm sentence recommending how to activate the selected mode toolkit. Maximum 22 words."
        }, {
            "role": "user",
            "content": format!("Mode focus: {}\nSignal: {}", area_title, signal_line),
        }]
    });

    let response: serde_json::Value =
        ureq::post("https://api.openai.com/v1/chat/completions")
            .set(
                "Authorization",
                &(String::from("Bearer ") + &key.trim().to_owned()),
            )
            .set("Content-Type", "application/json")
            .send_json(body)
            .map_err(|e| format!("OpenAI HTTP: {e}"))?
            .into_json()
            .map_err(|e| format!("OpenAI decode: {e}"))?;

    let text = response
        .get("choices")
        .and_then(|c| c.get(0))
        .and_then(|msg| msg.get("message"))
        .and_then(|m| m.get("content"))
        .and_then(|c| c.as_str())
        .map(|s| s.trim().to_string());

    match text {
        Some(t) if !t.is_empty() => Ok(Some(t)),
        _ => Ok(None),
    }
}

#[tauri::command]
fn fetch_related_action_cards(orbit_id: String, limit: usize) -> Result<Vec<PacCardLite>, String> {
    let cfg = config::load_or_create_config()?;
    let (_, orbit) = find_orbit(&cfg, &orbit_id)?;
    if !orbit.pac_integration_enabled {
        return Ok(vec![]);
    }

    let hints = orbit.pac_lane_hints.clone();

    let path = cfg
        .pac
        .data_path
        .as_deref()
        .filter(|candidate| std::path::Path::new(candidate).exists())
        .map(std::path::Path::new);

    Ok(pac::extract_cards(limit.max(1).min(8), &hints, path))
}

#[tauri::command]
fn guess_action_cards_storage() -> Result<Option<String>, String> {
    Ok(pac::guess_pac_json_path().and_then(|p| p.to_str().map(|s| s.to_owned())))
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct PacLaunchInput {
    mac_app_name: Option<String>,
}

#[tauri::command]
fn open_personal_action_cards(input: PacLaunchInput) -> Result<(), String> {
    let name = input
        .mac_app_name
        .unwrap_or_else(|| "Personal Action Cards".into());

    launcher::launch("macApp", &name)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    if let Err(e) = ensure_parent(&config_file()) {
        eprintln!("Universe Launcher: config path error — {e}");
    }
    if let Err(e) = ensure_parent(&memory_file()) {
        eprintln!("Universe Launcher: memory path error — {e}");
    }

    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            load_state,
            save_memory_state,
            persist_config,
            launch_orbit_selected,
            launch_orbit_all,
            launch_orbit_defaults,
            record_orbit_focus,
            optional_ai_hint,
            fetch_related_action_cards,
            guess_action_cards_storage,
            open_personal_action_cards,
            config::rescan_orbits,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Universe Launcher");
}
