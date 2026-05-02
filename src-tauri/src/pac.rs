use crate::models::PacCardLite;
use serde_json::Value;
use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};

fn home_support_root() -> Option<PathBuf> {
    dirs::home_dir().map(|h| h.join("Library/Application Support"))
}

pub fn guess_pac_json_path() -> Option<PathBuf> {
    let base = home_support_root()?;

    let mut dirs_to_scan = vec![
        base.join("Personal Action Cards"),
        base.join("PersonalActionCards"),
        base.join("com.personalactioncards.desktop"),
        base.join("personal-action-cards"),
    ];

    if let Ok(rd) = fs::read_dir(&base) {
        for entry in rd.flatten() {
            let name = entry.file_name().to_string_lossy().to_lowercase();
            if name.contains("personal") && name.contains("action") {
                dirs_to_scan.push(entry.path());
            }
        }
    }

    for dir in dirs_to_scan {
        if !dir.is_dir() {
            continue;
        }
        for file in probe_files(&dir) {
            if sniff_cards_json(&file) {
                return Some(file);
            }
        }
        for name in ["cards.json", "data.json", "storage.json"] {
            let candidate = dir.join(name);
            if sniff_cards_json(&candidate) {
                return Some(candidate);
            }
        }
    }

    None
}

fn probe_files(dir: &Path) -> Vec<PathBuf> {
    let mut out = Vec::new();
    if let Ok(entries) = fs::read_dir(dir) {
        for entry in entries.flatten() {
            if entry.path().extension().and_then(|s| s.to_str()) == Some("json") {
                out.push(entry.path());
            }
        }
    }
    out.sort();
    out
}

fn sniff_cards_json(path: &Path) -> bool {
    if !path.is_file() {
        return false;
    }
    let Ok(text) = fs::read_to_string(path) else {
        return false;
    };
    let Ok(value) = serde_json::from_str::<Value>(&text) else {
        return false;
    };
    pac_array_from_root(&value).is_some()
}

fn pac_array_from_root(root: &Value) -> Option<&Vec<Value>> {
    match root {
        Value::Array(arr) => (!arr.is_empty()).then_some(arr),
        Value::Object(map) => preferred_array(map)
            .or_else(|| fallback_nested_array(map))
            .or_else(|| scan_object_arrays(map)),
        _ => None,
    }
}

fn preferred_array(map: &serde_json::Map<String, Value>) -> Option<&Vec<Value>> {
    for key in [
        "cards",
        "items",
        "documents",
        "openCards",
        "open_cards",
        "tasks",
        "entries",
        "records",
    ] {
        if let Some(Value::Array(arr)) = map.get(key) {
            if !arr.is_empty() {
                return Some(arr);
            }
        }
    }
    None
}

fn fallback_nested_array(map: &serde_json::Map<String, Value>) -> Option<&Vec<Value>> {
    for key in ["payload", "store", "data", "boards", "board"] {
        if let Some(Value::Object(inner)) = map.get(key) {
            if let Some(arr) = preferred_array(inner) {
                return Some(arr);
            }
        }
    }
    None
}

fn scan_object_arrays(map: &serde_json::Map<String, Value>) -> Option<&Vec<Value>> {
    map.values().find_map(|val| match val {
        Value::Array(arr) if looks_like_cards(arr) => Some(arr),
        Value::Object(sub) => sub.values().find_map(|nested| match nested {
            Value::Array(arr) if looks_like_cards(arr) => Some(arr),
            _ => None,
        }),
        _ => None,
    })
}

fn looks_like_cards(arr: &[Value]) -> bool {
    arr.iter().any(|candidate| pac_card(candidate).is_some())
}

fn read_string(map: &serde_json::Map<String, Value>, keys: &[&str]) -> Option<String> {
    for key in keys {
        if let Some(value) = map.get(*key) {
            match value {
                Value::String(s) if !s.trim().is_empty() => return Some(s.trim().to_owned()),
                Value::Null => continue,
                Value::Number(num) => return Some(num.to_string()),
                Value::Bool(b) if matches!(*key, "done" | "isDone" | "completed") => {
                    return Some(if *b { "done".into() } else { "open".into() })
                }
                _ => continue,
            }
        }
    }
    None
}

fn pac_card(candidate: &Value) -> Option<PacCardLite> {
    let obj = candidate.as_object()?;
    let id = read_string(
        obj,
        &[
            "id",
            "_id",
            "uuid",
            "uid",
            "cardId",
            "card_id",
            "key",
            "slug",
        ],
    )?;

    let title = read_string(
        obj,
        &[
            "title",
            "name",
            "headline",
            "label",
            "summary",
            "descriptor",
            "descriptorLabel",
            "descriptorText",
            "description",
            "body",
            "text",
            "notes",
        ],
    )?;

    let status = read_string(obj, &["status", "state", "phase", "stage", "bucket"]);
    let lane = read_string(
        obj,
        &[
            "lane",
            "area",
            "group",
            "tag",
            "category",
            "context",
            "project",
            "stream",
            "board",
            "track",
            "mode",
            "queue",
        ],
    );

    Some(PacCardLite {
        id,
        title,
        status,
        lane,
    })
}

fn normalized_open(card: &PacCardLite) -> bool {
    match &card.status {
        None => true,
        Some(text) => {
            let lowered = text.to_ascii_lowercase();
            if lowered.trim().is_empty() {
                return true;
            }

            !(lowered.contains("done")
                || lowered.contains("closed")
                || lowered.contains("complete")
                || lowered.contains("archived"))
        }
    }
}

fn matches_hints(card: &PacCardLite, hints: &[String]) -> bool {
    if hints.is_empty() {
        return true;
    }

    let title = card.title.to_ascii_lowercase();
    let lane = card.lane.clone().unwrap_or_default().to_ascii_lowercase();

    hints.iter().any(|hint| {
        let needle = hint.trim().to_ascii_lowercase();
        !needle.is_empty() && (title.contains(&needle) || lane.contains(&needle))
    })
}

pub fn extract_cards(limit: usize, hints: &[String], path_override: Option<&Path>) -> Vec<PacCardLite> {
    let path = path_override
        .map(PathBuf::from)
        .or_else(guess_pac_json_path);

    let Some(path) = path.filter(|candidate| candidate.is_file()) else {
        return vec![];
    };

    let Ok(text) = fs::read_to_string(&path) else {
        return vec![];
    };
    let Ok(value) = serde_json::from_str::<Value>(&text) else {
        return vec![];
    };

    let Some(arr) = pac_array_from_root(&value) else {
        return vec![];
    };

    let mut seen: HashSet<String> = HashSet::new();

    arr.iter()
        .filter_map(pac_card)
        .filter(|card| normalized_open(card))
        .filter(|card| matches_hints(card, hints))
        .filter(|card| seen.insert(card.id.clone()))
        .take(limit)
        .collect()
}
