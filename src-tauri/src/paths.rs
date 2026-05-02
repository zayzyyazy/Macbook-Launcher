use std::path::{Path, PathBuf};

const APP_FOLDER: &str = "Universe Launcher";

pub fn config_file() -> PathBuf {
    dirs::home_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join(format!("Library/Application Support/{}/config.json", APP_FOLDER))
}

pub fn memory_file() -> PathBuf {
    dirs::home_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join(format!(
            "Library/Application Support/{}/memory.json",
            APP_FOLDER
        ))
}

pub fn ensure_parent(path: &Path) -> Result<(), std::io::Error> {
    if let Some(p) = path.parent() {
        std::fs::create_dir_all(p)?;
    }
    Ok(())
}
