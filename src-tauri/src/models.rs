use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// v2 root config (orbits array, fully editable in Settings).
#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct AppConfig {
    pub schema_version: u32,
    #[serde(default)]
    pub pac: PacSettings,
    #[serde(default)]
    pub orbits: Vec<Orbit>,
}

#[derive(Debug, Serialize, Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct PacSettings {
    #[serde(default)]
    pub data_path: Option<String>,
    /// Preferred macOS app name to open Personal Action Cards.
    #[serde(default)]
    pub mac_app_name: Option<String>,
    #[serde(default)]
    pub auto_detect: bool,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct OrbitResource {
    pub id: String,
    pub label: String,
    pub kind: String,
    pub target: String,
    #[serde(default)]
    pub description: Option<String>,
    #[serde(default = "default_true")]
    pub enabled: bool,
    #[serde(default)]
    pub open_by_default: bool,
}

fn default_true() -> bool {
    true
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Orbit {
    pub id: String,
    pub name: String,
    pub tagline: String,
    #[serde(default)]
    pub accent_from: String,
    #[serde(default)]
    pub accent_to: String,
    #[serde(default)]
    pub scan_names: Vec<String>,
    #[serde(default)]
    pub linked_folder: Option<String>,
    #[serde(default)]
    pub pac_integration_enabled: bool,
    #[serde(default)]
    pub pac_lane_hints: Vec<String>,
    #[serde(default)]
    pub resources: Vec<OrbitResource>,
}

#[derive(Debug, Serialize, Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct Memory {
    #[serde(default, rename = "lastOrbitId", alias = "lastWorld")]
    pub last_orbit_id: Option<String>,
    #[serde(
        default,
        rename = "lastOpenedTargets",
        alias = "lastOpenedProjectPath"
    )]
    pub last_opened_targets: HashMap<String, String>,
    #[serde(default)]
    pub usage_last_open_unix: HashMap<String, i64>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct UniverseState {
    pub config: AppConfig,
    pub memory: Memory,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct PacCardLite {
    pub id: String,
    pub title: String,
    pub status: Option<String>,
    pub lane: Option<String>,
}
