use std::path::Path;
use std::process::Command;

pub fn expand_path(target: &str) -> Result<String, String> {
    if target.starts_with("~/") {
        let home = dirs::home_dir().ok_or_else(|| "Could not resolve home directory".to_string())?;
        let stripped = target.trim_start_matches("~/");
        return Ok(home.join(stripped).to_string_lossy().to_string());
    }
    if target == "~" {
        let home = dirs::home_dir().ok_or_else(|| "Could not resolve home directory".to_string())?;
        return Ok(home.to_string_lossy().to_string());
    }
    Ok(target.to_owned())
}

pub fn resolve_placeholder(
    orbit_folder: Option<&String>,
    target: &str,
) -> Result<String, String> {
    if target == "__WORLD_FOLDER__" || target == "__ORBIT_FOLDER__" {
        let path = orbit_folder.ok_or_else(|| {
            "This orbit needs a linked folder · run Rescan or set a path in Settings.".to_string()
        })?;
        let expanded = expand_path(path)?;
        if !Path::new(&expanded).exists() {
            return Err(format!("Linked folder missing: {}", expanded));
        }
        return Ok(expanded);
    }
    expand_path(target)
}

fn run_open(args: &[&str]) -> Result<(), String> {
    let mut c = Command::new("open");
    for a in args {
        c.arg(a);
    }
    c.spawn()
        .map_err(|e| format!("open failed ({e}) · verify macOS permissions."))?;
    Ok(())
}

pub fn launch(kind: &str, resolved: &str) -> Result<(), String> {
    let k = kind.to_ascii_lowercase();
    match k.as_str() {
        "folder" | "directory" => {
            if !Path::new(resolved).exists() {
                return Err(format!("Path not found: {resolved}"));
            }
            run_open(&[resolved])?;
        }
        "url" => {
            run_open(&[resolved])?;
        }
        "macapp" | "app" => {
            let p = Path::new(resolved);
            if resolved.ends_with(".app") || p.exists() {
                run_open(&[resolved])?;
            } else {
                run_open(&["-a", resolved])?;
            }
        }
        "localapp" => {
            let p = Path::new(resolved);
            if resolved.ends_with(".app") || p.exists() {
                run_open(&[resolved])?;
            } else if !resolved.contains('/') && !resolved.contains('\\') {
                run_open(&["-a", resolved])?;
            } else if !Path::new(resolved).exists() {
                return Err(format!("Local bundle missing at {resolved}"));
            } else {
                run_open(&[resolved])?;
            }
        }
        "cursor" => {
            run_open(&["-a", "Cursor", resolved])?;
        }
        other => return Err(format!("Unknown launch kind: {other}")),
    }
    Ok(())
}
