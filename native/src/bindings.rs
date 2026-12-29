//! Convert Decky host records at the boundary. Keep result pages as indices
//! and only create dictionaries for the page actually being displayed.
use crate::catalog::*;
use pyo3::prelude::*;
use pyo3::types::{PyDict, PyList, PyTuple};
use std::collections::VecDeque;
use std::sync::{Arc, Mutex};

fn string(v: &Bound<'_, PyAny>) -> PyResult<String> {
    if v.is_none() {
        return Ok(String::new());
    }
    if v.is_instance_of::<PyList>() || v.is_instance_of::<PyTuple>() {
        let values = v
            .try_iter()?
            .map(|entry| entry?.str()?.extract::<String>())
            .collect::<PyResult<Vec<_>>>()?;
        return Ok(values.join(" · "));
    }
    v.str()?.extract()
}

fn field(d: &Bound<'_, PyDict>, k: &str) -> PyResult<String> {
    d.get_item(k)?
        .as_ref()
        .map(string)
        .unwrap_or(Ok(String::new()))
}

#[pyfunction]
pub fn download_bytes(d: &Bound<'_, PyDict>) -> PyResult<u64> {
    if d.get_item("multi_disc")?
        .is_some_and(|x| x.is_truthy().unwrap_or(false))
    {
        let mut sum = 0u64;
        if let Some(variants) = d.get_item("variants")? {
            for variant in variants.try_iter()? {
                let row = variant?;
                let n = single_size(row.downcast()?)?;
                if n == 0 {
                    return Ok(0);
                }
                sum = sum.saturating_add(n);
            }
        }
        Ok(sum)
    } else {
        single_size(d)
    }
}

fn single_size(d: &Bound<'_, PyDict>) -> PyResult<u64> {
    for k in ["size_bytes", "filesize_z", "size_text"] {
        let n = bytes(&field(d, k)?);
        if n > 0 {
            return Ok(n);
        }
    }
    Ok(0)
}

#[pyfunction]
pub fn display_size(d: &Bound<'_, PyDict>) -> PyResult<String> {
    let label = field(d, "size_text")?;
    let label = label.trim();
    if !label.is_empty()
        && !label.chars().all(|c| c.is_ascii_digit())
        && !d
            .get_item("multi_disc")?
            .is_some_and(|x| x.is_truthy().unwrap_or(false))
    {
        return Ok(label.into());
    }
    Ok(format_size(download_bytes(d)?))
}

struct Batch {
    origin: String,
    records: Vec<Py<PyDict>>,
    rows: Vec<Row>,
}

const KEYS: [&str; 11] = [
    "title",
    "title_zh",
    "title_en",
    "file_name",
    "version",
    "category_parent",
    "categories",
    "genre",
    "platform",
    "game_id",
    "server",
];

impl Batch {
    fn build(py: Python<'_>, origin: String, items: &Bound<'_, PyAny>) -> PyResult<Self> {
        let mut records = Vec::new();
        let mut values = Vec::new();
        for entry in items.try_iter()? {
            let obj = entry?;
            let dict = if obj.is_instance_of::<PyDict>() {
                obj
            } else {
                obj.call_method0("to_dict")?
            };
            let d = dict.downcast_into::<PyDict>()?;
            let mut fields = Vec::with_capacity(KEYS.len());
            for key in KEYS {
                fields.push(field(&d, key)?);
            }
            // Keep the legacy tie-breaker independent of rounded display sizes.
            let exact = field(&d, "size_bytes")?.parse::<u64>().unwrap_or_default();
            values.push((fields, field(&d, "down_url")?, single_size(&d)?, exact));
            records.push(d.unbind());
        }
        let rows = py.allow_threads(|| {
            values
                .into_iter()
                .map(|(f, url, size, exact)| {
                    let platform = platform(if f[8].is_empty() { "pc" } else { &f[8] });
                    let genre = genre(if f[7].is_empty() { &f[6] } else { &f[7] }).to_owned();
                    let text = normalized(&format!(
                        "{}\0{}\0{}\0{}",
                        f.join("\0"),
                        platform,
                        genre,
                        origin
                    ));
                    let name = [&f[1], &f[2], &f[0]]
                        .into_iter()
                        .find(|s| !s.trim().is_empty());
                    let group = if origin == "官方" {
                        name.map_or_else(String::new, |v| title_key(v))
                    } else {
                        String::new()
                    };
                    let order = Order::new(&f[0], &f[4], exact);
                    Row {
                        platform,
                        genre,
                        id: f[9].clone(),
                        url,
                        file: f[3].clone(),
                        group,
                        names: [normalized(&f[0]), normalized(&f[1]), normalized(&f[2])],
                        text,
                        order,
                        size,
                    }
                })
                .collect()
        });
        Ok(Self {
            origin,
            records,
            rows,
        })
    }
}

#[pyclass(frozen)]
pub struct Results {
    batches: Vec<Arc<Batch>>,
    groups: Vec<Group>,
    enrich: bool,
}

impl Results {
    fn record<'py>(&self, py: Python<'py>, (i, j): Ref) -> PyResult<Bound<'py, PyDict>> {
        let batch = &self.batches[i];
        let row = &batch.rows[j];
        let d = batch.records[j].bind(py).copy()?;
        if self.enrich {
            d.set_item("origin", &batch.origin)?;
            d.set_item("platform", &row.platform)?;
            d.set_item("genre", &row.genre)?;
        }
        Ok(d)
    }

    fn slice<'py>(
        &self,
        py: Python<'py>,
        start: usize,
        limit: usize,
    ) -> PyResult<Bound<'py, PyList>> {
        let out = PyList::empty(py);
        for g in self.groups.iter().skip(start).take(limit) {
            let d = self.record(py, g.items[0])?;
            if g.items.len() > 1 {
                let variants = PyList::empty(py);
                for id in &g.items {
                    variants.append(self.record(py, *id)?)?;
                }
                d.set_item("variants", variants)?;
                d.set_item("variant_count", g.items.len())?;
                d.set_item("grouped", true)?;
                d.set_item("multi_disc", g.discs > 1)?;
                d.set_item("disc_count", g.discs.max(1))?;
            }
            out.append(d)?;
        }
        Ok(out)
    }
}

#[pymethods]
impl Results {
    fn __len__(&self) -> usize {
        self.groups.len()
    }
    fn page<'py>(
        &self,
        py: Python<'py>,
        page: usize,
        size: usize,
    ) -> PyResult<(Bound<'py, PyList>, usize, bool)> {
        let start = page.saturating_sub(1).saturating_mul(size);
        Ok((
            self.slice(py, start, size)?,
            self.groups.len(),
            start.saturating_add(size) < self.groups.len(),
        ))
    }
}

struct Cached {
    input: Py<PyAny>,
    batch: Arc<Batch>,
}

#[pyclass(frozen)]
#[derive(Default)]
pub struct Library {
    public: Mutex<VecDeque<Cached>>,
}

#[pymethods]
impl Library {
    #[new]
    fn new() -> Self {
        Self::default()
    }

    #[getter]
    fn indexed_sources(&self) -> usize {
        self.public.lock().unwrap().len()
    }

    #[pyo3(signature=(sources,query="",platform="all",genre=None,limit=0,group_only=false))]
    fn search(
        &self,
        py: Python<'_>,
        sources: Vec<(String, Py<PyAny>)>,
        query: &str,
        platform: &str,
        genre: Option<&str>,
        limit: u64,
        group_only: bool,
    ) -> PyResult<Results> {
        let mut batches = Vec::new();
        for (origin, input) in sources {
            let items = input.bind(py);
            // The host publishes replacement lists for each official catalog revision.
            // Personal/cloud entries must never enter this long-lived index.
            let keep = origin == "官方" && items.is_instance_of::<PyList>();
            if keep {
                let length = items.len()?;
                let cache = self.public.lock().unwrap();
                if let Some(hit) = cache
                    .iter()
                    .find(|v| v.input.is(items) && v.batch.rows.len() == length)
                {
                    batches.push(hit.batch.clone());
                    continue;
                }
            }
            let batch = Arc::new(Batch::build(py, origin, items)?);
            if keep {
                let mut cache = self.public.lock().unwrap();
                cache.push_front(Cached {
                    input,
                    batch: batch.clone(),
                });
                while cache.len() > 12
                    || cache.iter().map(|c| c.batch.rows.len()).sum::<usize>() > 25000
                {
                    cache.pop_back();
                }
            }
            batches.push(batch);
        }
        let request = Query {
            query,
            platform,
            genre: genre.unwrap_or(""),
            limit,
            dedup: !group_only,
        };
        let groups = py.allow_threads(|| {
            let views = batches
                .iter()
                .map(|b| (b.origin.as_str(), b.rows.as_slice()))
                .collect::<Vec<_>>();
            request.run(&views)
        });
        Ok(Results {
            groups,
            batches,
            enrich: !group_only,
        })
    }

    fn discs<'py>(
        &self,
        py: Python<'py>,
        items: Py<PyAny>,
        gid: &str,
        url: &str,
    ) -> PyResult<Bound<'py, PyList>> {
        let results = self.search(py, vec![("官方".into(), items)], "", "all", None, 0, true)?;
        let rows = &results.batches[0].rows;
        let out = PyList::empty(py);
        for group in results.groups.iter().filter(|g| g.discs > 1) {
            let candidates = group
                .items
                .iter()
                .filter(|&&(_, j)| rows[j].url == url && rows[j].order.is_disc())
                .copied()
                .collect::<Vec<_>>();
            if candidates.len() > 1 && candidates.iter().any(|&(_, j)| rows[j].id == gid) {
                for pos in candidates {
                    out.append(results.record(py, pos)?)?;
                }
                break;
            }
        }
        Ok(out)
    }
}

#[pyclass]
pub struct PageCache {
    #[pyo3(get)]
    generation: u64,
    pages: Py<PyDict>,
}

#[pymethods]
impl PageCache {
    #[new]
    fn new(py: Python<'_>) -> Self {
        Self {
            generation: 0,
            pages: PyDict::new(py).unbind(),
        }
    }
    #[pyo3(signature=(key,items,warning=""))]
    fn put(&self, py: Python<'_>, key: Py<PyAny>, items: Py<PyAny>, warning: &str) -> PyResult<()> {
        let pages = self.pages.bind(py);
        if pages.contains(&key)? {
            pages.del_item(&key)?;
        }
        pages.set_item(key, (items, warning))?;
        if pages.len() > 8 {
            let oldest = pages.keys().get_item(0)?;
            pages.del_item(oldest)?;
        }
        Ok(())
    }
    fn get(&self, py: Python<'_>, key: Py<PyAny>, page: usize) -> PyResult<Option<Py<PyAny>>> {
        if page <= 1 {
            return Ok(None);
        }
        Ok(self.pages.bind(py).get_item(key)?.map(Bound::unbind))
    }
    fn clear(&mut self, py: Python<'_>) {
        self.pages.bind(py).clear();
        self.generation += 1;
    }
}
