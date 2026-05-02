use crate::models::Memory;
use crate::paths::{ensure_parent, memory_file};

pub fn load_memory() -> Result<Memory, String> {
    let path = memory_file();
    if !path.exists() {
        return Ok(Memory::default());
    }
    let txt = std::fs::read_to_string(&path).map_err(|e| e.to_string())?;
    serde_json::from_str(&txt).map_err(|e| e.to_string())
}

pub fn save_memory(memory: &Memory) -> Result<(), String> {
    let path = memory_file();
    ensure_parent(&path).map_err(|e| e.to_string())?;
    let txt = serde_json::to_string_pretty(memory).map_err(|e| e.to_string())?;
    std::fs::write(path, txt).map_err(|e| e.to_string())
}
