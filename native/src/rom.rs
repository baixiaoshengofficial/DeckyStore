use crate::catalog::platform;
use pyo3::{
    prelude::*,
    types::{PyDict, PySet},
};
use std::path::Path;

const FORMATS: &[(&str, &[&str])] = &[
    ("switch", &[".xci", ".nsp", ".nsz", ".xcz"]),
    (
        "ps1",
        &[".cue", ".chd", ".pbp", ".m3u", ".bin", ".iso", ".img"],
    ),
    ("ps2", &[".iso", ".chd", ".cso", ".gz"]),
    ("ps3", &[".pkg", ".iso"]),
    ("psp", &[".iso", ".cso", ".pbp"]),
    ("3ds", &[".3ds", ".cia", ".cci", ".cxi"]),
    ("gba", &[".gba", ".agb", ".gb", ".gbc"]),
    ("nds", &[".nds", ".ids"]),
    ("fc", &[".nes", ".fds", ".unf", ".unif"]),
    ("md", &[".md", ".bin", ".gen", ".smd", ".32x"]),
];

pub fn formats(py: Python<'_>) -> PyResult<Bound<'_, PyDict>> {
    let out = PyDict::new(py);
    for (name, exts) in FORMATS {
        out.set_item(name, PySet::new(py, *exts)?)?;
    }
    Ok(out)
}

#[pyfunction]
pub fn normalize_platform(platform: &str) -> String {
    crate::catalog::platform(platform)
}

#[pyfunction]
pub fn identify(path: &str) -> Option<(String, String)> {
    let path = Path::new(path);
    let name = path.file_name()?.to_str()?;
    let title = path.file_stem()?.to_str()?;
    let ext = format!(".{}", path.extension()?.to_str()?.to_ascii_lowercase());
    if name.starts_with('.')
        || title.trim_matches(['.', ' ']).is_empty()
        || matches!(ext.as_str(), ".cue" | ".m3u")
    {
        return None;
    }
    if ext == ".rar"
        && title
            .to_ascii_lowercase()
            .rsplit_once(".part")
            .is_some_and(|(_, n)| !n.is_empty() && n.bytes().all(|c| c.is_ascii_digit()))
    {
        return None;
    }
    let hint = path
        .parent()?
        .iter()
        .rev()
        .filter_map(|x| x.to_str())
        .map(platform)
        .find(|p| p == "pc" || FORMATS.iter().any(|(name, _)| name == p));
    if matches!(ext.as_str(), ".zip" | ".rar" | ".7z") {
        return Some((hint.unwrap_or_else(|| "pc".into()), title.into()));
    }
    let mut candidates = FORMATS
        .iter()
        .filter(|(_, extensions)| extensions.contains(&ext.as_str()))
        .map(|(p, _)| *p);
    if let Some(hint) = hint {
        if candidates.clone().any(|p| p == hint) {
            return Some((hint, title.into()));
        }
    }
    let first = candidates.next()?;
    if candidates.next().is_some() || matches!(ext.as_str(), ".md" | ".gz") {
        return None;
    }
    Some((first.into(), title.into()))
}
#[test]
fn ambiguous_extensions_require_a_folder() {
    assert_eq!(identify("/x/demo.iso"), None);
    assert_eq!(
        identify("/x/playstation2/demo.ISO"),
        Some(("ps2".into(), "demo".into()))
    );
    assert_eq!(identify("/x/ns/demo.part001.rar"), None);
    assert_eq!(
        identify("/x/demo.nsp"),
        Some(("switch".into(), "demo".into()))
    );
}
