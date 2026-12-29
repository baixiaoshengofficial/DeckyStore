//! Streaming file transfer. The host retains directory metadata and publish/rollback policy.
use pyo3::{exceptions::PyValueError, prelude::*, types::PyDict};
use sha2::{Digest, Sha256};
use std::{
    fs::OpenOptions,
    io::{Read, Write},
    os::unix::fs::OpenOptionsExt,
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicBool, AtomicU64, Ordering},
        Mutex,
    },
};

struct Status {
    phase: String,
    total: u64,
    running: bool,
    cancellable: bool,
    success: Option<bool>,
}
#[pyclass(frozen)]
pub struct Transfer {
    gid: String,
    state: Mutex<Status>,
    stopped: AtomicBool,
    done: AtomicU64,
}

#[pymethods]
impl Transfer {
    #[new]
    fn new(gid: String) -> Self {
        Self {
            gid,
            state: Mutex::new(Status {
                phase: "检查目录".into(),
                total: 0,
                running: true,
                cancellable: true,
                success: None,
            }),
            stopped: AtomicBool::new(false),
            done: AtomicU64::new(0),
        }
    }
    #[getter]
    fn status<'py>(&self, py: Python<'py>) -> PyResult<Bound<'py, PyDict>> {
        self.snapshot(py)
    }
    fn snapshot<'py>(&self, py: Python<'py>) -> PyResult<Bound<'py, PyDict>> {
        let d = PyDict::new(py);
        let s = self.state.lock().unwrap();
        d.set_item("game_id", &self.gid)?;
        d.set_item("phase", &s.phase)?;
        d.set_item("running", s.running)?;
        d.set_item("cancellable", s.cancellable)?;
        d.set_item("total", s.total)?;
        d.set_item("done", self.done.load(Ordering::Relaxed))?;
        if let Some(ok) = s.success {
            d.set_item("success", ok)?;
        }
        Ok(d)
    }
    #[pyo3(signature=(*,phase,total=None,running=None,cancellable=None,success=None))]
    fn report(
        &self,
        phase: String,
        total: Option<u64>,
        running: Option<bool>,
        cancellable: Option<bool>,
        success: Option<bool>,
    ) {
        let mut s = self.state.lock().unwrap();
        if self.stopped.load(Ordering::Acquire) && running != Some(false) {
            return;
        }
        s.phase = phase;
        if let Some(v) = total {
            s.total = v;
        }
        if let Some(v) = running {
            s.running = v;
        }
        if let Some(v) = cancellable {
            s.cancellable = v;
        }
        if success.is_some() {
            s.success = success;
        }
    }
    fn cancel(&self) {
        let mut s = self.state.lock().unwrap();
        if s.cancellable {
            self.stopped.store(true, Ordering::Release);
            s.phase = "正在停止".into();
            s.cancellable = false;
        }
    }
    fn check(&self) -> PyResult<()> {
        if self.stopped.load(Ordering::Acquire) {
            return Err(PyValueError::new_err("已取消迁移，原游戏未改动"));
        }
        Ok(())
    }
    fn commit(&self) -> PyResult<()> {
        let mut s = self.state.lock().unwrap();
        self.check()?;
        s.cancellable = false;
        s.phase = "切换路径".into();
        Ok(())
    }
    #[pyo3(signature=(source,destination=None))]
    fn stream(
        &self,
        py: Python<'_>,
        source: PathBuf,
        destination: Option<PathBuf>,
    ) -> PyResult<String> {
        py.allow_threads(|| process(&source, destination.as_deref(), Some(self)))
    }
}

fn process(source: &Path, destination: Option<&Path>, job: Option<&Transfer>) -> PyResult<String> {
    if let Some(job) = job {
        job.check()?;
    }
    let mut input = OpenOptions::new()
        .read(true)
        .custom_flags(libc::O_NOFOLLOW | libc::O_NONBLOCK)
        .open(source)?;
    if !input.metadata()?.is_file() {
        return Err(PyValueError::new_err("目录包含特殊文件"));
    }
    let mut output = destination
        .map(|dest| {
            OpenOptions::new()
                .write(true)
                .create_new(true)
                .mode(0o600)
                .open(dest)
        })
        .transpose()?;
    let mut checksum = Sha256::new();
    let mut buffer = vec![0; 2 * 1024 * 1024];
    loop {
        if let Some(job) = job {
            job.check()?;
        }
        let n = input.read(&mut buffer)?;
        if n == 0 {
            break;
        }
        checksum.update(&buffer[..n]);
        if let Some(file) = output.as_mut() {
            file.write_all(&buffer[..n])?;
        }
        if let Some(job) = job {
            job.done.fetch_add(n as u64, Ordering::Relaxed);
        }
    }
    if let Some(file) = output {
        file.sync_all()?;
    }
    Ok(format!("{:x}", checksum.finalize()))
}

#[pyfunction]
pub fn digest(py: Python<'_>, path: PathBuf) -> PyResult<String> {
    py.allow_threads(|| process(&path, None, None))
}
