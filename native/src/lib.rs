mod rom;
mod storage;
mod transfer;
use rom::*;
use storage::*;
mod bindings;
mod catalog;
use bindings::*;
use pyo3::prelude::*;

#[pymodule]
fn deckystore_native(m: &Bound<'_, PyModule>) -> PyResult<()> {
    m.add_class::<Library>()?;
    m.add_class::<transfer::Transfer>()?;
    m.add_function(wrap_pyfunction!(transfer::digest, m)?)?;
    m.add_class::<PageCache>()?;
    m.add_class::<Results>()?;
    m.add_function(wrap_pyfunction!(download_bytes, m)?)?;
    m.add_function(wrap_pyfunction!(display_size, m)?)?;
    m.add("ROM_EXTENSIONS", formats(m.py())?)?;
    m.add_function(wrap_pyfunction!(normalize_platform, m)?)?;
    m.add_function(wrap_pyfunction!(identify, m)?)?;
    m.add_function(wrap_pyfunction!(index_path, m)?)?;
    m.add_function(wrap_pyfunction!(local_files, m)?)?;
    m.add_function(wrap_pyfunction!(sync_index, m)?)?;
    m.add_function(wrap_pyfunction!(session_key, m)?)?;
    m.add_function(wrap_pyfunction!(personal_id, m)?)?;
    m.add_function(wrap_pyfunction!(read_catalog, m)?)?;
    Ok(())
}
