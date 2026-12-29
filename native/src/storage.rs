use pyo3::{
    exceptions::PyValueError,
    prelude::*,
    types::{PyBytes, PyDict},
};
use pythonize::{depythonize, pythonize};
use rusqlite::{params, Connection, OptionalExtension};
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::{
    collections::HashSet,
    fs,
    os::unix::fs::OpenOptionsExt,
    path::{Path, PathBuf},
};

fn load(cache: &Path, bundled: &Path) -> Vec<Value> {
    if let Some(rows) = fs::read(cache)
        .ok()
        .and_then(|b| serde_json::from_slice::<Vec<Value>>(&b).ok())
    {
        if !rows.is_empty() && rows.iter().all(Value::is_object) {
            return rows;
        }
    }
    let Ok(mut reader) = csv::ReaderBuilder::new().flexible(true).from_path(bundled) else {
        return vec![];
    };
    let Ok(headers) = reader.headers().cloned() else {
        return vec![];
    };
    let mut games = Vec::new();
    for record in reader.records() {
        let Ok(record) = record else { return vec![] };
        let mut row = Value::Object(
            headers
                .iter()
                .zip(record.iter())
                .map(|(k, v)| (k.to_owned(), Value::from(v)))
                .collect(),
        );
        let field = |key: &str| row[key].as_str().filter(|s| !s.is_empty());
        if field("title").is_none() || field("down_url").is_none() {
            continue;
        }
        let platform = field("platform").unwrap_or("pc").trim().to_lowercase();
        let genre = field("categories").unwrap_or("").to_owned();
        let size = field("size_text")
            .or_else(|| field("filesize_z"))
            .unwrap_or("")
            .to_owned();
        row["platform"] = platform.into();
        row["genre"] = genre.into();
        row["size_text"] = size.into();
        games.push(row);
    }
    games
}

#[pyfunction]
pub fn read_catalog(
    py: Python<'_>,
    cache: PathBuf,
    bundled: PathBuf,
) -> PyResult<Bound<'_, PyAny>> {
    let rows = py.allow_threads(|| load(&cache, &bundled));
    Ok(pythonize(py, &rows)?)
}

#[pyfunction]
pub fn session_key<'py>(
    py: Python<'py>,
    auth: &Bound<'py, PyAny>,
) -> PyResult<Bound<'py, PyBytes>> {
    let cookie = auth.getattr("cookie").or_else(|e| {
        if e.is_instance_of::<pyo3::exceptions::PyAttributeError>(py) {
            Ok(auth.clone())
        } else {
            Err(e)
        }
    })?;
    Ok(PyBytes::new(
        py,
        &Sha256::digest(cookie.str()?.extract::<String>()?.as_bytes()),
    ))
}

#[pyfunction]
pub fn personal_id(provider: &str, key: &str, full: &str) -> String {
    let hex = format!("{:x}", Sha256::digest(format!("{provider}/{key}/{full}")));
    format!("personal_{}", &hex[..24])
}

fn db_path(state: PathBuf, provider: &str) -> PyResult<PathBuf> {
    Ok(state.join(match provider {
        "天翼" => "library-0.sqlite3",
        "百度" => "library-1.sqlite3",
        _ => return Err(PyValueError::new_err("不支持此云盘")),
    }))
}
#[pyfunction]
pub fn index_path<'py>(
    py: Python<'py>,
    state: PathBuf,
    provider: &str,
) -> PyResult<Bound<'py, PyAny>> {
    py.import("pathlib")?
        .getattr("Path")?
        .call1((db_path(state, provider)?,))
}

const FIELDS: [&str; 10] = [
    "game_id",
    "title",
    "file_name",
    "platform",
    "size_bytes",
    "origin",
    "server",
    "category_parent",
    "remote_id",
    "parent",
];
type Entries = Vec<(String, Value)>;
type DbResult<T> = Result<T, Box<dyn std::error::Error>>;

fn sync(
    db: &Path,
    session: &str,
    path: &str,
    entries: Option<Entries>,
) -> DbResult<Option<Entries>> {
    if entries.is_none() && !db.exists() {
        return Err("还没有本地索引，请先扫描并保存".into());
    }
    if let Some(parent) = db.parent() {
        fs::create_dir_all(parent)?;
    }
    fs::OpenOptions::new()
        .create(true)
        .append(true)
        .mode(0o600)
        .open(db)?;
    let mut conn = Connection::open(db)?;
    let tx = conn.transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)?;
    tx.execute_batch(
        "CREATE TABLE IF NOT EXISTS scope (session TEXT, folder TEXT);
                      CREATE TABLE IF NOT EXISTS games (gid TEXT PRIMARY KEY, entry TEXT);",
    )?;
    let matches = tx
        .query_row(
            "SELECT session=? AND folder=? FROM scope",
            params![session, path],
            |row| row.get::<_, bool>(0),
        )
        .optional()?
        .unwrap_or(false);
    let Some(entries) = entries else {
        if !matches {
            return Err("登录或目录已变化，请重新扫描".into());
        }
        let mut stmt = tx.prepare("SELECT gid,entry FROM games ORDER BY rowid")?;
        let mut result = Vec::new();
        for row in stmt.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))? {
            let (gid, json) = row?;
            let mut item: Value = serde_json::from_str(&json)?;
            item.as_object_mut()
                .ok_or("索引损坏")?
                .retain(|k, _| FIELDS.contains(&k.as_str()));
            result.push((gid, item));
        }
        return Ok(Some(result));
    };
    if !matches {
        tx.execute_batch("DELETE FROM games; DELETE FROM scope;")?;
        tx.execute("INSERT INTO scope VALUES (?,?)", params![session, path])?;
    }
    let mut old = tx
        .prepare("SELECT gid FROM games")?
        .query_map([], |r| r.get::<_, String>(0))?
        .collect::<rusqlite::Result<HashSet<_>>>()?;
    {
        let mut write=tx.prepare("INSERT INTO games VALUES (?,?) ON CONFLICT(gid) DO UPDATE SET entry=excluded.entry WHERE entry!=excluded.entry")?;
        for (gid, item) in entries {
            old.remove(&gid);
            write.execute(params![gid, serde_json::to_string(&item)?])?;
        }
        let mut delete = tx.prepare("DELETE FROM games WHERE gid=?")?;
        for gid in old {
            delete.execute([gid])?;
        }
    }
    tx.commit()?;
    Ok(None)
}

#[pyfunction(signature=(state,provider,key,path,entries=None))]
pub fn sync_index<'py>(
    py: Python<'py>,
    state: PathBuf,
    provider: &str,
    key: &[u8],
    path: &str,
    entries: Option<&Bound<'py, PyDict>>,
) -> PyResult<Option<Bound<'py, PyDict>>> {
    let db = db_path(state, provider)?;
    let session = key.iter().map(|b| format!("{b:02x}")).collect::<String>();
    let rows = entries
        .map(|items| {
            items
                .iter()
                .map(|(gid, item)| {
                    let item = item.downcast::<PyDict>()?;
                    let mut obj = serde_json::Map::new();
                    for field in FIELDS {
                        if let Some(v) = item.get_item(field)? {
                            obj.insert(field.into(), depythonize(&v)?);
                        }
                    }
                    Ok((gid.extract::<String>()?, Value::Object(obj)))
                })
                .collect::<PyResult<Entries>>()
        })
        .transpose()?;
    let saved = py.allow_threads(|| {
        sync(&db, &session, path, rows).map_err(|e| PyValueError::new_err(e.to_string()))
    })?;
    let Some(saved) = saved else { return Ok(None) };
    let out = PyDict::new(py);
    for (gid, item) in saved {
        out.set_item(gid, pythonize(py, &item)?)?;
    }
    Ok(Some(out))
}

#[pyfunction]
pub fn local_files(py: Python<'_>, parent: PathBuf) -> PyResult<Vec<(PathBuf, String, bool, u64)>> {
    py.allow_threads(|| {
        let mut rows = Vec::new();
        for entry in fs::read_dir(parent)? {
            let entry = entry?;
            let Some(name) = entry.file_name().to_str().map(String::from) else {
                continue;
            };
            let kind = entry.file_type()?;
            if name.starts_with('.') || !(kind.is_file() || kind.is_dir()) {
                continue;
            }
            let size = if kind.is_file() {
                entry.metadata()?.len()
            } else {
                0
            };
            rows.push((entry.path(), name, kind.is_dir(), size));
        }
        rows.sort_unstable();
        Ok(rows)
    })
}
